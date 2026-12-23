package com.donga.gw.work;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.flowable.engine.HistoryService;
import org.flowable.engine.history.HistoricProcessInstance;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 업무관리 — 업무일지와 주간보고.
 *
 * 구조는 「일 하나에 날짜별 기록이 쌓인다」이다.
 *   gw_work_log   일 한 건 (제목 · 상태 · 기한 · 담당)
 *   gw_work_memo  그 일로 그날 한 것 한 줄
 * 그래서 사흘에 걸친 일도 주간보고엔 한 번만 나오고, 밑에 그 주 기록이 붙는다.
 *
 * 그리고 적을 거리를 사람이 머리에서 꺼내지 않게 한다 — 그날 올린 결재 · 일정 · 게시글을
 * 긁어 와서 고르기만 하면 되게 한다(/candidates). 일지가 안 써지는 이유는 입력칸이 불편해서가
 * 아니라 요약하는 것 자체가 일이기 때문이다.
 *
 * 누구 일지인지는 세션에서만 꺼낸다.
 */
@RestController
@RequestMapping("/api/work")
public class WorkController {

    private final AuthService auth;
    private final JdbcTemplate jdbc;
    private final HistoryService history;

    public WorkController(AuthService auth, JdbcTemplate jdbc, HistoryService history) {
        this.auth = auth;
        this.jdbc = jdbc;
        this.history = history;
    }

    /* ─────────────────────────── 일 보기 */

    /**
     * 그 주의 내 일. 그 주에 기록이 있거나 아직 안 끝난 일을 모두 준다.
     * 일마다 그 주 기록(memos)이 붙어 온다.
     */
    @GetMapping("/log")
    public List<Map<String, Object>> logs(@RequestParam String from, @RequestParam String to,
                                          HttpServletRequest http) {
        String empNo = auth.require(http).empNo();
        LocalDate f = date(from, "시작일");
        LocalDate t = date(to, "종료일");

        List<Map<String, Object>> jobs = jdbc.queryForList("""
                select l.log_id, l.title, l.state_cd, l.started_dt, l.done_dt, l.due_dt,
                       coalesce(e.emp_nm, '') as from_nm
                  from gw_work_log l
                  left join gw_emp e on e.emp_no = l.from_emp_no
                 where l.emp_no = ?
                   and (l.state_cd <> 'D' or l.done_dt between ? and ?
                        or exists (select 1 from gw_work_memo m
                                    where m.log_id = l.log_id and m.memo_dt between ? and ?))
                 order by case l.state_cd when 'B' then 0 when 'I' then 1 when 'T' then 2 else 3 end,
                          l.log_id
                """, empNo, f, t, f, t);

        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> job : jobs) {
            Map<String, Object> one = new LinkedHashMap<>(job);
            one.put("memos", jdbc.queryForList("""
                    select memo_id, memo_dt, content, coalesce(src_nm,'') as src_nm
                      from gw_work_memo where log_id = ? and memo_dt between ? and ?
                     order by memo_dt, memo_id
                    """, job.get("log_id"), f, t));
            out.add(one);
        }
        return out;
    }

    public record Job(Long logId, String title, String stateCd, String dueDt,
                      String startedDt, String ownerEmpNo, String memo) {
    }

    /** 새 일 시작 · 고치기 */
    @PostMapping("/log/save")
    public Map<String, Object> saveJob(@RequestBody Job req, HttpServletRequest http) {
        String me = auth.require(http).empNo();
        String title = trim(req.title());
        if (title.isEmpty()) {
            throw new IllegalArgumentException("제목을 적어 주세요.");
        }
        String state = state(req.stateCd());
        LocalDate due = trim(req.dueDt()).isEmpty() ? null : date(req.dueDt(), "기한");

        if (req.logId() != null) {
            int n = jdbc.update("""
                    update gw_work_log
                       set title = ?, state_cd = ?, due_dt = ?,
                           done_dt = case when ? = 'D' then coalesce(done_dt, current_date) else null end,
                           updated_at = now()
                     where log_id = ? and emp_no = ?
                    """, title, state, due, state, req.logId(), me);
            if (n == 0) {
                throw new IllegalArgumentException("내 일이 아닙니다.");
            }
            return Map.of("logId", req.logId(), "message", "고쳤습니다.");
        }

        String owner = trim(req.ownerEmpNo()).isEmpty() ? me : trim(req.ownerEmpNo());
        if (!owner.equals(me) && !exists(owner)) {
            throw new IllegalArgumentException("그런 사원이 없습니다.");
        }
        LocalDate started = trim(req.startedDt()).isEmpty() ? LocalDate.now() : date(req.startedDt(), "시작일");
        Long id = jdbc.queryForObject("""
                insert into gw_work_log (emp_no, started_dt, title, state_cd, due_dt, from_emp_no, done_dt)
                values (?, ?, ?, ?, ?, ?, case when ? = 'D' then ? else null end) returning log_id
                """, Long.class, owner, started, title, state, due,
                owner.equals(me) ? null : me, state, started);

        // 시작하면서 그날 기록도 같이 넣는다. 제목 적고 또 기록을 적게 하지 않는다.
        jdbc.update("insert into gw_work_memo (log_id, memo_dt, content) values (?, ?, ?)",
                id, started, trim(req.memo()).isEmpty() ? title : trim(req.memo()));

        return Map.of("logId", id, "message", owner.equals(me) ? "시작했습니다." : "걸었습니다.");
    }

    @PostMapping("/log/{logId}/delete")
    public Map<String, String> deleteJob(@PathVariable long logId, HttpServletRequest http) {
        if (jdbc.update("delete from gw_work_log where log_id = ? and emp_no = ?",
                logId, auth.require(http).empNo()) == 0) {
            throw new IllegalArgumentException("내 일이 아닙니다.");
        }
        return Map.of("message", "지웠습니다.");
    }

    public record Memo(Long logId, String memoDt, String content, String srcNm) {
    }

    /** 그 일로 오늘 한 것 한 줄 */
    @PostMapping("/memo/save")
    public Map<String, Object> saveMemo(@RequestBody Memo req, HttpServletRequest http) {
        String me = auth.require(http).empNo();
        String content = trim(req.content());
        if (content.isEmpty()) {
            throw new IllegalArgumentException("내용을 적어 주세요.");
        }
        if (!mine(req.logId(), me)) {
            throw new IllegalArgumentException("내 일이 아닙니다.");
        }
        Long id = jdbc.queryForObject("""
                insert into gw_work_memo (log_id, memo_dt, content, src_nm)
                values (?, ?, ?, ?) returning memo_id
                """, Long.class, req.logId(), date(req.memoDt(), "날짜"), content,
                trim(req.srcNm()).isEmpty() ? null : trim(req.srcNm()));
        return Map.of("memoId", id, "message", "적었습니다.");
    }

    @PostMapping("/memo/{memoId}/delete")
    public Map<String, String> deleteMemo(@PathVariable long memoId, HttpServletRequest http) {
        if (jdbc.update("""
                delete from gw_work_memo m using gw_work_log l
                 where m.memo_id = ? and l.log_id = m.log_id and l.emp_no = ?
                """, memoId, auth.require(http).empNo()) == 0) {
            throw new IllegalArgumentException("내 기록이 아닙니다.");
        }
        return Map.of("message", "지웠습니다.");
    }

    /* ─────────────────────────── 적을 거리 꺼내 오기 */

    /** 그날 내가 한 것들 — 결재 · 일정 · 게시글. 이미 적은 것은 뺀다 */
    @GetMapping("/candidates")
    public List<Map<String, Object>> candidates(@RequestParam String date, HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        LocalDate day = date(date, "날짜");
        java.sql.Timestamp dayStart = java.sql.Timestamp.valueOf(day.atStartOfDay());
        java.sql.Timestamp dayEnd = java.sql.Timestamp.valueOf(day.plusDays(1).atStartOfDay());

        List<Map<String, Object>> out = new ArrayList<>();

        for (HistoricProcessInstance p : history.createHistoricProcessInstanceQuery()
                .processDefinitionKey("approval")
                .variableValueEquals("drafterId", me.loginId())
                .startedAfter(dayStart).startedBefore(dayEnd)
                .includeProcessVariables().list()) {
            Object title = p.getProcessVariables().get("title");
            if (title != null) {
                out.add(Map.of("src", "결재", "text", "결재 올림 — " + title));
            }
        }
        for (Map<String, Object> r : jdbc.queryForList("""
                select title from gw_schedule
                 where owner_id = ? and start_at < ? and end_at >= ? order by start_at
                """, me.loginId(), dayEnd, dayStart)) {
            out.add(Map.of("src", "일정", "text", str(r.get("title"))));
        }
        for (Map<String, Object> r : jdbc.queryForList("""
                select title from gw_post
                 where writer = ? and written_at >= ? and written_at < ? order by id
                """, me.loginId(), dayStart, dayEnd)) {
            out.add(Map.of("src", "게시판", "text", "글 올림 — " + str(r.get("title"))));
        }

        // 이미 넣은 것도 지우지 않고 「넣음」으로 표시해 남긴다.
        // 다 넣으면 칸이 통째로 사라져서, 그런 기능이 있는지도 모르고 지나가기 때문이다.
        List<String> already = jdbc.queryForList("""
                select m.content from gw_work_memo m join gw_work_log l on l.log_id = m.log_id
                 where l.emp_no = ? and m.memo_dt = ?
                """, String.class, me.empNo(), day);
        return out.stream().map((c) -> Map.of(
                "src", c.get("src"), "text", c.get("text"),
                "taken", already.contains(str(c.get("text"))))).toList();
    }

    public record Picked(String date, List<Memo> items) {
    }

    /** 고른 후보를 일지로 넣는다. 붙일 일을 고르지 않았으면 새 일로 시작한다 */
    @PostMapping("/candidates/take")
    public Map<String, Object> take(@RequestBody Picked req, HttpServletRequest http) {
        String me = auth.require(http).empNo();
        LocalDate day = date(req.date(), "날짜");
        int made = 0;
        for (Memo item : req.items() == null ? List.<Memo>of() : req.items()) {
            String content = trim(item.content());
            if (content.isEmpty()) {
                continue;
            }
            Long logId = item.logId();
            if (logId == null) {
                // 결재를 올렸고 글을 썼고 회의를 했다 — 전부 이미 끝난 행위다.
                // 「진행 중」으로 넣으면 목록에 쌓이고 매번 닫아 줘야 한다.
                logId = jdbc.queryForObject("""
                        insert into gw_work_log (emp_no, started_dt, title, state_cd, done_dt)
                        values (?, ?, ?, 'D', ?) returning log_id
                        """, Long.class, me, day, content, day);
            } else if (!mine(logId, me)) {
                throw new IllegalArgumentException("내 일이 아닙니다.");
            }
            jdbc.update("""
                    insert into gw_work_memo (log_id, memo_dt, content, src_nm) values (?, ?, ?, ?)
                    """, logId, day, content, trim(item.srcNm()).isEmpty() ? null : trim(item.srcNm()));
            made++;
        }
        return Map.of("count", made, "message", made + "건 넣었습니다.");
    }

    /* ─────────────────────────── 찾기 */

    /**
     * 지난 일지 찾기. 기간과 내용으로 거른다.
     * 「쓰고 나면 다시 못 찾는다」가 이런 시스템의 가장 흔한 불만이다.
     */
    @GetMapping("/search")
    public List<Map<String, Object>> search(@RequestParam String from, @RequestParam String to,
                                            @RequestParam(required = false) String q,
                                            HttpServletRequest http) {
        String empNo = auth.require(http).empNo();
        LocalDate f = date(from, "시작일");
        LocalDate t = date(to, "종료일");
        String like = "%" + trim(q) + "%";
        boolean hasQ = !trim(q).isEmpty();

        return jdbc.queryForList("""
                select l.log_id, l.title, l.state_cd, l.started_dt, l.done_dt,
                       count(m.memo_id) as memo_cnt,
                       min(m.memo_dt) as first_dt, max(m.memo_dt) as last_dt,
                       string_agg(to_char(m.memo_dt, 'MM/DD') || ' ' || m.content, ' · '
                                  order by m.memo_dt, m.memo_id) as memo_txt
                  from gw_work_log l
                  join gw_work_memo m on m.log_id = l.log_id
                 where l.emp_no = ? and m.memo_dt between ? and ?
                   and (? = false or lower(l.title) like lower(?) or lower(m.content) like lower(?))
                 group by l.log_id, l.title, l.state_cd, l.started_dt, l.done_dt
                 order by max(m.memo_dt) desc, l.log_id desc
                 limit 300
                """, empNo, f, t, hasQ, like, like);
    }

    /* ─────────────────────────── 주 보기 */

    /** 그 주 주간보고. 적어 둔 게 없으면 그 주 일과 기록으로 초안을 만든다 */
    @GetMapping("/report")
    public Map<String, Object> report(@RequestParam String week,
                                      @RequestParam(defaultValue = "false") boolean refill,
                                      HttpServletRequest http) {
        String empNo = auth.require(http).empNo();
        LocalDate monday = mondayOf(date(week, "주"));
        LocalDate sunday = monday.plusDays(6);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("weekStart", monday.toString());
        out.put("weekEnd", sunday.toString());

        List<Map<String, Object>> saved = refill ? List.of() : jdbc.queryForList("""
                select done_txt, plan_txt, note_txt, submit_yn, submitted_at
                  from gw_week_report where emp_no = ? and week_start = ?
                """, empNo, monday);

        // 초안 재료 — 그 주에 기록이 있는 일
        List<Map<String, Object>> jobs = jdbc.queryForList("""
                select l.log_id, l.title, l.state_cd, l.done_dt,
                       string_agg(to_char(m.memo_dt, 'MM/DD') || ' ' || m.content, ' · '
                                  order by m.memo_dt, m.memo_id) as memo_txt,
                       count(m.memo_id) as memo_cnt
                  from gw_work_log l
                  join gw_work_memo m on m.log_id = l.log_id and m.memo_dt between ? and ?
                 where l.emp_no = ?
                 group by l.log_id, l.title, l.state_cd, l.done_dt
                 order by l.log_id
                """, monday, sunday, empNo);

        int memoCount = jobs.stream().mapToInt((j) -> ((Number) j.get("memo_cnt")).intValue()).sum();
        out.put("jobCount", jobs.size());
        out.put("memoCount", memoCount);

        if (!saved.isEmpty()) {
            Map<String, Object> r = saved.get(0);
            out.put("made", false);
            out.put("doneTxt", str(r.get("done_txt")));
            out.put("planTxt", str(r.get("plan_txt")));
            out.put("noteTxt", str(r.get("note_txt")));
            out.put("blockTxt", "");
            out.put("submitYn", str(r.get("submit_yn")));
            out.put("submittedAt", r.get("submitted_at"));
            return out;
        }

        StringBuilder done = new StringBuilder();
        StringBuilder doing = new StringBuilder();
        StringBuilder block = new StringBuilder();
        StringBuilder plan = new StringBuilder();
        for (Map<String, Object> j : jobs) {
            String line = "· " + str(j.get("title")) + "\n    " + str(j.get("memo_txt")) + "\n";
            switch (str(j.get("state_cd"))) {
                case "D" -> done.append(line);
                case "B" -> {
                    block.append(line);
                    plan.append("· ").append(str(j.get("title"))).append("\n");
                }
                default -> {
                    doing.append(line);
                    plan.append("· ").append(str(j.get("title"))).append("\n");
                }
            }
        }
        out.put("made", true);
        out.put("doneTxt", done.toString().trim());
        out.put("noteTxt", doing.toString().trim());   // 진행 중
        out.put("blockTxt", block.toString().trim());  // 막힌 것
        out.put("planTxt", plan.toString().trim());
        out.put("submitYn", "N");
        out.put("submittedAt", null);
        return out;
    }

    public record Report(String week, String doneTxt, String noteTxt, String blockTxt,
                         String planTxt, boolean submit) {
    }

    @PostMapping("/report/save")
    public Map<String, String> saveReport(@RequestBody Report req, HttpServletRequest http) {
        String empNo = auth.require(http).empNo();
        LocalDate monday = mondayOf(date(req.week(), "주"));
        if (req.submit() && trim(req.doneTxt()).isEmpty() && trim(req.noteTxt()).isEmpty()) {
            throw new IllegalArgumentException("완료한 일과 진행 중인 일이 모두 비어 있습니다.");
        }
        // 막힌 것은 note 뒤에 붙여 한 칸에 담는다 (표는 세 칸이므로)
        jdbc.update("""
                insert into gw_week_report (emp_no, week_start, done_txt, plan_txt, note_txt,
                                            submit_yn, submitted_at)
                values (?, ?, ?, ?, ?, ?, ?)
                on conflict (emp_no, week_start) do update
                   set done_txt = excluded.done_txt, plan_txt = excluded.plan_txt,
                       note_txt = excluded.note_txt, submit_yn = excluded.submit_yn,
                       submitted_at = excluded.submitted_at, updated_at = now()
                """, empNo, monday, trim(req.doneTxt()), trim(req.planTxt()),
                trim(req.noteTxt()) + (trim(req.blockTxt()).isEmpty() ? ""
                        : "\n[막힌 것]\n" + trim(req.blockTxt())),
                req.submit() ? "Y" : "N",
                req.submit() ? java.sql.Timestamp.valueOf(java.time.LocalDateTime.now()) : null);
        return Map.of("message", req.submit() ? "제출했습니다." : "임시저장했습니다.");
    }

    /* ─────────────────────────── 거드는 것들 */

    private boolean mine(Long logId, String empNo) {
        return logId != null && !jdbc.queryForList(
                "select 1 from gw_work_log where log_id = ? and emp_no = ?", logId, empNo).isEmpty();
    }

    private boolean exists(String empNo) {
        return !jdbc.queryForList("select 1 from gw_emp where emp_no = ? and retire_yn = 'N'",
                empNo).isEmpty();
    }

    private static String state(String v) {
        return switch (v == null ? "T" : v) {
            case "I", "D", "B" -> v;   // 진행 · 끝남 · 막힘
            default -> "T";
        };
    }

    private static LocalDate mondayOf(LocalDate d) {
        return d.minusDays(d.getDayOfWeek().getValue() - DayOfWeek.MONDAY.getValue());
    }

    private static LocalDate date(String v, String what) {
        try {
            return LocalDate.parse(trim(v));
        } catch (DateTimeParseException | NullPointerException e) {
            throw new IllegalArgumentException(what + " 모양이 맞지 않습니다.");
        }
    }

    private static String trim(String v) {
        return v == null ? "" : v.trim();
    }

    private static String str(Object v) {
        return v == null ? "" : String.valueOf(v);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String, String> bad(IllegalArgumentException e) {
        return Map.of("message", e.getMessage());
    }

    @ExceptionHandler(AuthService.NotLoggedIn.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public Map<String, String> notLoggedIn(AuthService.NotLoggedIn e) {
        return Map.of("message", e.getMessage());
    }
}
