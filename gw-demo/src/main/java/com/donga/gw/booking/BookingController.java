package com.donga.gw.booking;

import com.donga.gw.common.Directory;
import com.donga.gw.common.excel.ExcelWriter;
import org.springframework.http.ResponseEntity;
import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * 회의실 · 차량 예약.
 *
 * 전에는 화면 안에 막대가 박혀 있었다. 지금은 gw_booking 에 들어간다.
 * 겹치는지는 서버가 본다 — 화면에서만 막으면 두 사람이 동시에 누를 때 둘 다 들어간다.
 */
@RestController
@RequestMapping("/api/booking")
public class BookingController {

    private final JdbcTemplate jdbc;
    private final AuthService auth;
    private final Directory directory;

    public BookingController(JdbcTemplate jdbc, AuthService auth, Directory directory) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.directory = directory;
    }

    /** 예약할 수 있는 자원. 공통코드 ROOM 그룹을 그대로 쓴다 */
    @GetMapping("/resources")
    public List<Map<String, Object>> resources() {
        return jdbc.queryForList(
                "select code_cd, code_nm from gw_code"
                        + " where group_cd = 'ROOM' and use_yn = 'Y' order by sort_no");
    }

    @GetMapping("/list")
    public List<Map<String, Object>> list(@RequestParam(required = false) String from,
                                          @RequestParam(required = false) String to) {
        LocalDate f = from == null || from.isBlank() ? LocalDate.now() : LocalDate.parse(from);
        LocalDate t = to == null || to.isBlank() ? f.plusDays(7) : LocalDate.parse(to);

        List<Map<String, Object>> rows = jdbc.queryForList("""
                select b.booking_id, b.resource_cd, b.title, b.start_at, b.end_at, b.booker_id
                  from gw_booking b
                 where b.start_at < ? and b.end_at > ?
                 order by b.resource_cd, b.start_at
                """, t.plusDays(1).atStartOfDay(), f.atStartOfDay());

        return rows.stream().map(r -> {
            Map<String, Object> m = new java.util.LinkedHashMap<>(r);
            m.put("booker_nm", directory.label(String.valueOf(r.get("booker_id"))));
            return m;
        }).toList();
    }

    /** 예약 목록을 엑셀로 */
    @GetMapping("/excel")
    public ResponseEntity<byte[]> excel(@RequestParam(required = false) String from,
                                        @RequestParam(required = false) String to) {
        byte[] body = ExcelWriter.write("회의실 · 차량 예약", List.of(
                new ExcelWriter.Col("resource_cd", "자원", 10),
                new ExcelWriter.Col("title", "내용", 28),
                new ExcelWriter.Col("start_at", "시작", 19),
                new ExcelWriter.Col("end_at", "끝", 19),
                new ExcelWriter.Col("booker_nm", "예약자", 22)), list(from, to));
        return ExcelWriter.download("예약목록.xlsx", body);
    }

    @PostMapping("/save")
    @Transactional
    public Map<String, Object> save(@RequestBody Map<String, Object> req, HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);

        Long id = req.get("booking_id") == null || String.valueOf(req.get("booking_id")).isBlank()
                ? null : Long.valueOf(String.valueOf(req.get("booking_id")));
        String resourceCd = String.valueOf(req.get("resource_cd"));
        String title = String.valueOf(req.getOrDefault("title", "예약"));
        LocalDateTime start = LocalDateTime.parse(String.valueOf(req.get("start_at")));
        LocalDateTime end = LocalDateTime.parse(String.valueOf(req.get("end_at")));

        if (!end.isAfter(start)) {
            throw new Clash("끝나는 시각이 시작보다 빠릅니다.");
        }

        // 겹치는 예약이 있으면 막는다
        List<Map<String, Object>> clash = jdbc.queryForList("""
                select title, booker_id from gw_booking
                 where resource_cd = ? and start_at < ? and end_at > ?
                   and (cast(? as bigint) is null or booking_id <> cast(? as bigint))
                """, resourceCd, end, start, id, id);
        if (!clash.isEmpty()) {
            Map<String, Object> c = clash.get(0);
            throw new Clash("이미 [" + c.get("title") + "] 예약이 있습니다 — "
                    + directory.label(String.valueOf(c.get("booker_id"))));
        }

        if (id == null) {
            Long newId = jdbc.queryForObject("""
                    insert into gw_booking (resource_cd, title, start_at, end_at, booker_id)
                    values (?, ?, ?, ?, ?) returning booking_id
                    """, Long.class, resourceCd, title, start, end, me.loginId());
            return Map.of("result", "ok", "booking_id", newId);
        }

        // 남의 예약은 못 고친다. 관리자는 예외
        String owner = jdbc.queryForObject(
                "select booker_id from gw_booking where booking_id = ?", String.class, id);
        if (!me.loginId().equals(owner) && !"ADMIN".equals(me.roleCd())) {
            throw new Clash(directory.label(owner) + " 님의 예약입니다. 본인만 고칠 수 있습니다.");
        }

        jdbc.update("""
                update gw_booking set resource_cd = ?, title = ?, start_at = ?, end_at = ?
                 where booking_id = ?
                """, resourceCd, title, start, end, id);
        return Map.of("result", "ok", "booking_id", id);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public Map<String, Object> delete(@PathVariable Long id, HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        String owner = jdbc.queryForObject(
                "select booker_id from gw_booking where booking_id = ?", String.class, id);
        if (!me.loginId().equals(owner) && !"ADMIN".equals(me.roleCd())) {
            throw new Clash(directory.label(owner) + " 님의 예약입니다. 본인만 취소할 수 있습니다.");
        }
        jdbc.update("delete from gw_booking where booking_id = ?", id);
        return Map.of("result", "ok");
    }

    /**
     * 데모용. 오늘 예약이 하나도 없으면 보여 줄 거리를 채운다.
     * 실제 운영에서는 이 빈(Bean)을 빼면 된다.
     */
    @Bean
    ApplicationRunner seedTodayBookings(JdbcTemplate jdbc) {
        return args -> {
            Integer n = jdbc.queryForObject(
                    "select count(*) from gw_booking where start_at::date = current_date", Integer.class);
            if (n != null && n > 0) {
                return;
            }
            Object[][] seed = {
                    {"R1", "임원 회의", 9, 0, 11, 0, "sheankim"},
                    {"R1", "분기 실적 보고", 14, 0, 16, 0, "sheankim"},
                    {"R2", "테크본부 주간", 10, 0, 11, 0, "jso"},
                    {"R2", "면접", 13, 0, 15, 0, "youn1052"},
                    {"R3", "영업 협의", 9, 30, 12, 0, "golram85"},
                    {"R4", "신입 교육", 9, 0, 18, 0, "youn1052"},
                    {"C1", "출장 — 대전", 8, 0, 17, 0, "golram85"},
                    {"C2", "자재 수령", 13, 0, 15, 0, "youn1052"},
            };
            LocalDate today = LocalDate.now();
            for (Object[] s : seed) {
                jdbc.update("""
                        insert into gw_booking (resource_cd, title, start_at, end_at, booker_id)
                        values (?, ?, ?, ?, ?)
                        """,
                        s[0], s[1],
                        today.atTime((int) s[2], (int) s[3]),
                        today.atTime((int) s[4], (int) s[5]),
                        s[6]);
            }
            // 내일 한 건 — 주 단위로 봤을 때 비어 보이지 않게
            jdbc.update("""
                    insert into gw_booking (resource_cd, title, start_at, end_at, booker_id)
                    values ('R1', '노조 협의', ?, ?, 'choi')
                    """, today.plusDays(1).atTime(10, 0), today.plusDays(1).atTime(12, 0));
        };
    }

    /** 겹침·권한 문제. 화면에 그대로 띄운다 */
    public static class Clash extends RuntimeException {
        public Clash(String message) {
            super(message);
        }
    }

    @ExceptionHandler(Clash.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public Map<String, String> clash(Clash e) {
        return Map.of("message", e.getMessage());
    }

    @ExceptionHandler(AuthService.NotLoggedIn.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public Map<String, String> notLoggedIn(AuthService.NotLoggedIn e) {
        return Map.of("message", e.getMessage());
    }
}
