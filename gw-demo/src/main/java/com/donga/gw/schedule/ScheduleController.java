package com.donga.gw.schedule;

import com.donga.gw.common.Directory;
import com.donga.gw.common.auth.AuthService;
import com.donga.gw.notify.NotifyService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 일정.
 *
 * 누구 것을 보여 주는가가 전부다.
 *   개인(P) — 만든 사람만
 *   부서(D) — 같은 부서 사람
 *   전사(C) — 모두
 * 거르는 일은 서버가 한다. 화면에서 거르면 통째로 받아 간 뒤 숨기는 꼴이 된다.
 */
@RestController
@RequestMapping("/api/schedule")
public class ScheduleController {

    private final JdbcTemplate jdbc;
    private final AuthService auth;
    private final Directory directory;
    private final NotifyService notify;

    public ScheduleController(JdbcTemplate jdbc, AuthService auth,
                              Directory directory, NotifyService notify) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.directory = directory;
        this.notify = notify;
    }

    @GetMapping("/groups")
    public List<Map<String, Object>> groups(HttpServletRequest http) {
        String user = auth.require(http).loginId();
        return jdbc.queryForList("""
                select g.group_id, g.group_name, g.color, g.owner_id = ? as managed, (g.owner_id = ? or exists (
                    select 1 from gw_schedule_group_member w where w.group_id = g.group_id and w.login_id = ? and not w.can_view
                )) as can_register
                from gw_schedule_group g
                where g.owner_id = ? or exists (
                    select 1 from gw_schedule_group_member m where m.group_id = g.group_id and m.login_id = ?
                ) order by g.group_name
                """, user, user, user, user, user).stream().map(row -> {
            Map<String, Object> result = new LinkedHashMap<>(row);
            if (Boolean.TRUE.equals(row.get("managed"))) {
                result.put("members", jdbc.queryForList("""
                        select login_id, can_view from gw_schedule_group_member where group_id = ? order by login_id
                        """, row.get("group_id")));
            }
            return result;
        }).toList();
    }

    record GroupInput(Long id, String name, String color, List<String> users, List<String> viewers) {}

    @PostMapping("/groups")
    @Transactional
    public Map<String, Object> createGroup(@RequestBody GroupInput req, HttpServletRequest http) {
        String owner = auth.require(http).loginId();
        String name = req.name() == null ? "" : req.name().trim();
        if (name.isEmpty() || name.length() > 40) throw new Denied("그룹 이름은 1~40자로 입력하세요.");
        var users = new java.util.LinkedHashSet<>(req.users() == null ? List.<String>of() : req.users());
        var viewers = new java.util.HashSet<>(req.viewers() == null ? List.<String>of() : req.viewers());
        users.addAll(viewers);
        if (users.size() > 500) throw new Denied("그룹 구성원은 500명까지 지정할 수 있습니다.");
        for (String user : users) {
            if (user == null || jdbc.queryForList(
                    "select login_id from gw_emp where login_id = ? and retire_yn = 'N'", String.class, user).isEmpty()) {
                throw new Denied("사용할 수 없는 구성원이 포함되어 있습니다.");
            }
        }
        String color = req.color();
        if (color != null && !color.matches("#[0-9a-fA-F]{6}")) throw new Denied("캘린더 색상을 확인하세요.");
        Long id = req.id();
        if (id == null) {
            List<Long> ids = jdbc.queryForList("""
                    insert into gw_schedule_group(owner_id, group_name, color) values (?, ?, ?)
                    on conflict (owner_id, group_name) do nothing returning group_id
                    """, Long.class, owner, name, color);
            if (ids.isEmpty()) throw new Denied("같은 이름의 그룹이 있습니다.");
            id = ids.get(0);
        } else {
            int changed = jdbc.update("update gw_schedule_group set group_name = ?, color = ? where group_id = ? and owner_id = ?",
                    name, color, id, owner);
            if (changed == 0) throw new Denied("그룹을 수정할 권한이 없습니다.");
        }
        jdbc.update("delete from gw_schedule_group_member where group_id = ?", id);
        for (String user : users) {
            jdbc.update("insert into gw_schedule_group_member(group_id, login_id, can_view) values (?, ?, ?)",
                    id, user, viewers.contains(user));
        }
        return Map.of("group_id", id);
    }

    @GetMapping("/kinds")
    public List<Map<String, Object>> kinds() {
        return jdbc.queryForList("""
                select code_cd, code_nm, coalesce(etc1, '#1b4ea8') as color
                  from gw_code where group_cd = 'SCHED_KIND' and use_yn = 'Y' order by sort_no
                """);
    }

    /** FullCalendar 가 보이는 기간을 주면 그만큼만 내려 준다 */
    @GetMapping("/list")
    public List<Map<String, Object>> list(@RequestParam(required = false) String from,
                                          @RequestParam(required = false) String to,
                                          HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        LocalDate f = from == null || from.isBlank() ? LocalDate.now().withDayOfMonth(1) : LocalDate.parse(from.substring(0, 10));
        LocalDate t = to == null || to.isBlank() ? f.plusMonths(2) : LocalDate.parse(to.substring(0, 10));

        List<Map<String, Object>> rows = jdbc.queryForList("""
                select s.sched_id, s.title, s.start_at, s.end_at, s.all_day, s.kind_cd, s.group_id,
                       s.owner_id, coalesce(s.dept_cd,'') as dept_cd,
                       coalesce(s.place,'') as place, coalesce(s.content,'') as content,
                       s.remind_min, s.rep_id, s.rep_fg, s.rep_until,
                       coalesce(s.event_color, g.color, c.etc1, '#1b4ea8') as color, s.event_color
                  from gw_schedule s
                  left join gw_schedule_group g on g.group_id = s.group_id
                  left join gw_code c on c.group_cd = 'SCHED_KIND' and c.code_cd = s.kind_cd
                 where s.start_at < ? and s.end_at > ?
                   and (s.owner_id = ?
                     or exists (select 1 from gw_schedule_att a where a.sched_id = s.sched_id and a.login_id = ?)
                     or (s.group_id is not null and exists (select 1 from gw_schedule_group_member gm where gm.group_id = s.group_id and gm.login_id = ? and gm.can_view)) or (s.group_id is null and (s.kind_cd = 'C'
                     or (s.kind_cd = 'D' and s.dept_cd = ?))))

                 order by s.start_at
                """, t.atStartOfDay(), f.atStartOfDay(), me.loginId(), me.loginId(), me.loginId(), me.deptCd());

        Map<Long, List<Map<String, Object>>> guests = attendeesOf(rows.stream().map(r -> num(r.get("sched_id"))).toList());

        return rows.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>(r);
            m.put("owner_nm", directory.label(String.valueOf(r.get("owner_id"))));
            m.put("mine", me.loginId().equals(r.get("owner_id")));
            List<Map<String, Object>> list = guests.getOrDefault(num(r.get("sched_id")), List.of());
            m.put("attendees", list);
            m.put("my_reply", list.stream().filter(a -> me.loginId().equals(a.get("login_id")))
                    .map(a -> a.get("reply_cd")).findFirst().orElse(null));
            return m;
        }).toList();
    }

    /**
     * 일정 찾기. 기간을 가리지 않고 제목 · 장소 · 내용에서 찾는다.
     * 누가 무엇을 보는지는 목록과 똑같이 서버가 거른다 — 찾기라고 남의 일정이 나오면 안 된다.
     */
    @GetMapping("/search")
    public List<Map<String, Object>> search(@RequestParam String q, HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        String word = q == null ? "" : q.trim();
        if (word.length() < 2) throw new Denied("두 글자 이상 넣어 주세요.");
        String like = "%" + word.toLowerCase() + "%";

        List<Map<String, Object>> rows = jdbc.queryForList("""
                select s.sched_id, s.title, s.start_at, s.end_at, s.all_day, s.kind_cd, s.group_id,
                       s.owner_id, coalesce(s.dept_cd,'') as dept_cd,
                       coalesce(s.place,'') as place, coalesce(s.content,'') as content,
                       s.remind_min, s.rep_id, s.rep_fg, s.rep_until,
                       coalesce(s.event_color, g.color, c.etc1, '#1b4ea8') as color, s.event_color
                  from gw_schedule s
                  left join gw_schedule_group g on g.group_id = s.group_id
                  left join gw_code c on c.group_cd = 'SCHED_KIND' and c.code_cd = s.kind_cd
                 where (lower(s.title) like ? or lower(coalesce(s.place,'')) like ? or lower(coalesce(s.content,'')) like ?)
                   and (s.owner_id = ?
                     or exists (select 1 from gw_schedule_att a where a.sched_id = s.sched_id and a.login_id = ?)
                     or (s.group_id is not null and exists (select 1 from gw_schedule_group_member gm where gm.group_id = s.group_id and gm.login_id = ? and gm.can_view)) or (s.group_id is null and (s.kind_cd = 'C'
                     or (s.kind_cd = 'D' and s.dept_cd = ?))))
                 order by s.start_at desc
                 limit 200
                """, like, like, like, me.loginId(), me.loginId(), me.loginId(), me.deptCd());

        Map<Long, List<Map<String, Object>>> guests = attendeesOf(rows.stream().map(r -> num(r.get("sched_id"))).toList());
        return rows.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>(r);
            m.put("owner_nm", directory.label(String.valueOf(r.get("owner_id"))));
            m.put("mine", me.loginId().equals(r.get("owner_id")));
            List<Map<String, Object>> list = guests.getOrDefault(num(r.get("sched_id")), List.of());
            m.put("attendees", list);
            m.put("my_reply", list.stream().filter(a -> me.loginId().equals(a.get("login_id")))
                    .map(a -> a.get("reply_cd")).findFirst().orElse(null));
            return m;
        }).toList();
    }

    /** 참여자를 일정별로 한 번에 읽어 붙인다 — 일정마다 따로 물으면 줄 수만큼 질의가 간다 */
    private Map<Long, List<Map<String, Object>>> attendeesOf(List<Long> ids) {
        if (ids.isEmpty()) return Map.of();
        String marks = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
        Map<Long, List<Map<String, Object>>> out = new LinkedHashMap<>();
        for (Map<String, Object> a : jdbc.queryForList(
                "select sched_id, login_id, reply_cd from gw_schedule_att where sched_id in (" + marks + ") order by login_id",
                ids.toArray())) {
            Map<String, Object> one = new LinkedHashMap<>(a);
            one.put("emp_nm", directory.label(String.valueOf(a.get("login_id"))));
            out.computeIfAbsent(num(a.get("sched_id")), k -> new java.util.ArrayList<>()).add(one);
        }
        return out;
    }

    private static Long num(Object v) {
        return v == null ? null : ((Number) v).longValue();
    }

    @PostMapping("/save")
    @Transactional
    public Map<String, Object> save(@RequestBody Map<String, Object> req, HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);

        Long id = blank(req.get("sched_id")) ? null : Long.valueOf(String.valueOf(req.get("sched_id")));
        String title = str(req, "title");
        if (title.isBlank()) {
            throw new Denied("제목을 비울 수 없습니다.");
        }
        LocalDateTime start = LocalDateTime.parse(str(req, "start_at"));
        LocalDateTime end = LocalDateTime.parse(str(req, "end_at"));
        if (!end.isAfter(start)) {
            throw new Denied("끝나는 때가 시작보다 빠릅니다.");
        }
        String kind = str(req, "kind_cd").isBlank() ? "P" : str(req, "kind_cd");
        Long groupId = blank(req.get("group_id")) ? null : Long.valueOf(str(req, "group_id"));
        String groupOwner = id == null ? me.loginId() : jdbc.queryForObject(
                "select owner_id from gw_schedule where sched_id = ?", String.class, id);
        if (groupId != null && jdbc.queryForList(
                "select g.group_id from gw_schedule_group g where g.group_id = ? and (g.owner_id = ? or exists (select 1 from gw_schedule_group_member m where m.group_id = g.group_id and m.login_id = ? and not m.can_view))",
                Long.class, groupId, groupOwner, groupOwner).isEmpty()) throw new Denied("사용할 수 없는 일정 그룹입니다.");
        // 일정별 색은 받지 않는다. 색은 그룹(또는 내 캘린더)이 정한다 —
        // 일정마다 따로 고르게 두면 그룹 색이 뜻을 잃는다
        boolean allDay = Boolean.TRUE.equals(req.get("all_day"));

        Integer remind = remindOf(req);
        List<String> guests = guestsOf(req, me);

        if (id == null) {
            String repFg = str(req, "rep_fg");
            LocalDate repUntil = blank(req.get("rep_until")) ? null
                    : LocalDate.parse(str(req, "rep_until").substring(0, 10));
            List<LocalDateTime> starts = occurrences(start, repFg, repUntil);
            long span = java.time.Duration.between(start, end).getSeconds();
            boolean repeating = starts.size() > 1;

            Long first = null;
            for (LocalDateTime when : starts) {
                Long newId = jdbc.queryForObject("""
                        insert into gw_schedule (title, start_at, end_at, all_day, kind_cd,
                                                 owner_id, dept_cd, place, content, group_id,
                                                 remind_min, rep_id, rep_fg, rep_until)
                        values (?, ?, ?, ?, ?, ?, ?, nullif(?,''), nullif(?,''), ?, ?, ?, ?, ?) returning sched_id
                        """, Long.class, title, when, when.plusSeconds(span), allDay, kind,
                        me.loginId(), me.deptCd(), str(req, "place"), str(req, "content"), groupId,
                        remind, first, repeating ? repFg : null, repeating ? repUntil : null);
                if (first == null) {
                    first = newId;
                    if (repeating) {
                        jdbc.update("update gw_schedule set rep_id = ? where sched_id = ?", newId, newId);
                    }
                }
                putGuests(newId, guests, null);
            }

            if (groupId == null && !"P".equals(kind)) {
                announce(kind, me, title, start);
            }
            inviteGuests(guests, me, title, start, starts.size());
            return Map.of("result", "ok", "sched_id", first, "made", starts.size());
        }

        mustBeMine(id, me);
        List<String> before = jdbc.queryForList(
                "select login_id from gw_schedule_att where sched_id = ?", String.class, id);
        jdbc.update("""
                update gw_schedule set title = ?, start_at = ?, end_at = ?, all_day = ?,
                       kind_cd = ?, place = nullif(?,''), content = nullif(?,''), group_id = ?,
                       remind_min = ?, event_color = null, updated_at = now()
                 where sched_id = ?
                """, title, start, end, allDay, kind,
                str(req, "place"), str(req, "content"), groupId, remind, id);
        if (req.containsKey("attendees")) {
            putGuests(id, guests, before);
            inviteGuests(guests.stream().filter(g -> !before.contains(g)).toList(), me, title, start, 1);
        }
        return Map.of("result", "ok", "sched_id", id);
    }

    /** 참여자가 「참석 · 불참」을 누른다 */
    @PostMapping("/reply")
    @Transactional
    public Map<String, Object> reply(@RequestBody Map<String, Object> req, HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        Long id = Long.valueOf(str(req, "sched_id"));
        String answer = str(req, "reply_cd");
        if (!List.of("Y", "N", "W").contains(answer)) throw new Denied("참석 여부를 확인하세요.");
        int changed = jdbc.update(
                "update gw_schedule_att set reply_cd = ?, replied_at = now() where sched_id = ? and login_id = ?",
                answer, id, me.loginId());
        if (changed == 0) throw new Denied("이 일정의 참여자가 아닙니다.");

        Map<String, Object> row = jdbc.queryForMap(
                "select title, owner_id from gw_schedule where sched_id = ?", id);
        String owner = String.valueOf(row.get("owner_id"));
        if (!owner.equals(me.loginId()) && !"W".equals(answer)) {
            String word = "Y".equals(answer) ? "참석" : "불참";
            notify.send(owner, word, String.valueOf(row.get("title")),
                    directory.label(me.loginId()) + " 님이 " + word + "합니다.", "/cal");
        }
        return Map.of("result", "ok");
    }

    /** scope=all 이면 반복 묶음을 통째로 지운다 */
    @DeleteMapping("/{id}")
    @Transactional
    public Map<String, Object> delete(@PathVariable Long id,
                                      @RequestParam(required = false) String scope,
                                      HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        mustBeMine(id, me);
        if ("all".equals(scope)) {
            Long rep = jdbc.queryForObject("select rep_id from gw_schedule where sched_id = ?", Long.class, id);
            if (rep != null) {
                int n = jdbc.update("delete from gw_schedule where rep_id = ? and owner_id = ?", rep, me.loginId());
                return Map.of("result", "ok", "removed", n);
            }
        }
        jdbc.update("delete from gw_schedule where sched_id = ?", id);
        return Map.of("result", "ok", "removed", 1);
    }

    // ───────────────────────── 반복 · 참여자 · 알림 시각

    /** 한 번에 만들 수 있는 반복 횟수. 넘기면 거기서 멈춘다 */
    static final int MAX_REPEAT = 200;

    /** 반복 규칙을 실제 날짜 목록으로 편다. 규칙이 없으면 한 건이다 */
    static List<LocalDateTime> occurrences(LocalDateTime start, String repFg, LocalDate until) {
        if (repFg == null || repFg.isBlank() || until == null) return List.of(start);
        if (!List.of("D", "W", "M").contains(repFg)) throw new Denied("반복 주기를 확인하세요.");
        if (until.isBefore(start.toLocalDate())) throw new Denied("반복을 끝낼 날이 시작보다 빠릅니다.");
        List<LocalDateTime> out = new java.util.ArrayList<>();
        LocalDateTime when = start;
        while (!when.toLocalDate().isAfter(until) && out.size() < MAX_REPEAT) {
            out.add(when);
            when = switch (repFg) {
                case "D" -> when.plusDays(1);
                case "W" -> when.plusWeeks(1);
                default -> when.plusMonths(1);
            };
        }
        return out;
    }

    private Integer remindOf(Map<String, Object> req) {
        if (!req.containsKey("remind_min") || blank(req.get("remind_min"))) return null;
        int m = Integer.parseInt(str(req, "remind_min").trim());
        if (m < 0 || m > 10080) throw new Denied("알림은 일주일 안으로 정하세요.");
        return m;
    }

    /** 참여자 목록을 받아 걸러 낸다. 만든 사람은 참여자로 따로 넣지 않는다 */
    private List<String> guestsOf(Map<String, Object> req, AuthService.LoginUser me) {
        if (!(req.get("attendees") instanceof List<?> list)) return List.of();
        var ids = new java.util.LinkedHashSet<String>();
        for (Object o : list) {
            String one = String.valueOf(o).trim();
            if (one.isEmpty() || one.equals(me.loginId())) continue;
            ids.add(one);
        }
        if (ids.size() > 200) throw new Denied("참여자는 200명까지 넣을 수 있습니다.");
        for (String one : ids) {
            if (jdbc.queryForList("select login_id from gw_emp where login_id = ? and retire_yn = 'N'",
                    String.class, one).isEmpty()) throw new Denied("사용할 수 없는 참여자가 있습니다.");
        }
        return List.copyOf(ids);
    }

    /** 참여자를 다시 적는다. 이미 대답한 사람의 대답은 건드리지 않는다 */
    private void putGuests(Long schedId, List<String> guests, List<String> before) {
        if (before != null) {
            for (String gone : before) {
                if (!guests.contains(gone)) {
                    jdbc.update("delete from gw_schedule_att where sched_id = ? and login_id = ?", schedId, gone);
                }
            }
        }
        for (String one : guests) {
            jdbc.update("""
                    insert into gw_schedule_att (sched_id, login_id) values (?, ?)
                    on conflict (sched_id, login_id) do nothing
                    """, schedId, one);
        }
    }

    private void inviteGuests(List<String> guests, AuthService.LoginUser me, String title,
                              LocalDateTime start, int howMany) {
        if (guests.isEmpty()) return;
        String when = start.toLocalDate() + " " + start.toLocalTime().toString().substring(0, 5);
        String body = directory.label(me.loginId()) + " · " + when
                + (howMany > 1 ? " 외 " + (howMany - 1) + "회" : "");
        notify.send(guests, "일정 참여 요청", title, body, "/cal");
    }

    /** 부서·전사 일정은 보게 될 사람에게 알린다 */
    private void announce(String kind, AuthService.LoginUser me, String title, LocalDateTime start) {
        String when = start.toLocalDate() + " " + start.toLocalTime().toString().substring(0, 5);
        String body = directory.label(me.loginId()) + " · " + when;
        if ("C".equals(kind)) {
            notify.broadcast("전사 일정", title, body, "/cal", me.loginId());
            return;
        }
        List<String> mates = jdbc.queryForList(
                "select login_id from gw_emp where dept_cd = ? and retire_yn = 'N' and login_id <> ?",
                String.class, me.deptCd(), me.loginId());
        notify.send(mates, "부서 일정", title, body, "/cal");
    }

    private void mustBeMine(Long id, AuthService.LoginUser me) {
        String owner = jdbc.queryForObject(
                "select owner_id from gw_schedule where sched_id = ?", String.class, id);
        if (!me.loginId().equals(owner) && !"ADMIN".equals(me.roleCd())) {
            throw new Denied(directory.label(owner) + " 님의 일정입니다. 본인만 고칠 수 있습니다.");
        }
    }

    /**
     * 데모용. 이번 달이 비어 있으면 볼 거리를 채운다.
     * 실제 운영에서는 이 빈(Bean)을 빼면 된다.
     */
    @Bean
    ApplicationRunner seedSchedules(JdbcTemplate jdbc) {
        return args -> {
            Integer n = jdbc.queryForObject("select count(*) from gw_schedule", Integer.class);
            if (n != null && n > 0) {
                return;
            }
            LocalDate d = LocalDate.now();
            Object[][] seed = {
                    //  일 차이, 시작시, 시간수, 종일, 종류, 제목, 만든이, 부서, 장소
                    {0, 9, 1, false, "D", "테크본부 주간 회의", "jso", "C101222", "소회의실 A"},
                    {1, 14, 2, false, "C", "전사 월례 조회", "sheankim", "C100001", "대회의실"},
                    {2, 10, 3, false, "D", "결산 자료 검토", "iamhappy", "C101189", "재무회계팀"},
                    {3, 0, 24, true, "C", "창립 기념일", "admin", "C101225", ""},
                    {5, 13, 2, false, "P", "개인 업무 정리", "admin", "C101225", ""},
                    {7, 10, 1, false, "D", "신규 입사자 면담", "mungug", "C101188", "소회의실 B"},
                    {9, 15, 2, false, "C", "4분기 실적 발표", "sheankim", "C100001", "대회의실"},
                    {12, 9, 8, false, "P", "연차", "admin", "C101225", ""},
            };
            for (Object[] s : seed) {
                LocalDate day = d.plusDays((int) s[0]);
                LocalDateTime st = day.atTime((int) s[1], 0);
                jdbc.update("""
                        insert into gw_schedule (title, start_at, end_at, all_day, kind_cd,
                                                 owner_id, dept_cd, place)
                        values (?, ?, ?, ?, ?, ?, ?, nullif(?,''))
                        """,
                        s[5], st, st.plusHours((int) s[2]), s[3], s[4], s[6], s[7], s[8]);
            }
        };
    }

    public static class Denied extends RuntimeException {
        public Denied(String message) {
            super(message);
        }
    }

    @ExceptionHandler(Denied.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public Map<String, String> denied(Denied e) {
        return Map.of("message", e.getMessage());
    }

    @ExceptionHandler(AuthService.NotLoggedIn.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public Map<String, String> notLoggedIn(AuthService.NotLoggedIn e) {
        return Map.of("message", e.getMessage());
    }

    private static boolean blank(Object v) {
        return v == null || String.valueOf(v).isBlank();
    }

    private static String str(Map<String, Object> m, String k) {
        Object v = m.get(k);
        return v == null ? "" : String.valueOf(v);
    }
}
