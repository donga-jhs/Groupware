package com.donga.gw.ai;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 아침 브리핑.
 *
 * <p>출근해서 홈 화면을 열면 밤사이 쌓인 결재와 쪽지, 오늘 일정이 각각 다른 자리에 흩어져 있다.
 * 그것을 한 줄로 묶어 맨 위에 둔다 — 무엇부터 해야 하는지 보고 움직이라고.
 *
 * <p>하루에 한 번만 만든다. 홈 화면은 수시로 열리는데 그때마다 AI 를 부르면 하루에 수십 번이 되고,
 * 같은 내용을 되풀이해 만드는 셈이다. 날이 바뀌면 다시 만든다.
 *
 * <p><b>건수는 코드가 센다.</b> AI 에게는 센 값을 주고 문장으로 풀어 달라고만 한다 —
 * 세는 일을 맡기면 틀린 건수가 홈 화면 맨 위에 걸린다.
 */
@RestController
@RequestMapping("/api/ai/briefing")
public class BriefingController {

    private static final Logger log = LoggerFactory.getLogger(BriefingController.class);

    private final ExecutorService worker = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "ai-briefing");
        thread.setDaemon(true);
        return thread;
    });

    private final JdbcTemplate jdbc;
    private final AuthService auth;
    private final DraftController writer;
    private final PromptStore prompts;

    public BriefingController(JdbcTemplate jdbc, AuthService auth, DraftController writer,
            PromptStore prompts) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.writer = writer;
        this.prompts = prompts;
    }

    /** 오늘 몫을 꺼낸다. 없으면 만들기 시작하고 센 값만 먼저 돌려준다. */
    @GetMapping
    public ResponseEntity<?> briefing(HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));

        LocalDate today = LocalDate.now();
        Counts counts = count(me.loginId(), today);

        List<Map<String, Object>> found = jdbc.queryForList("""
                select summary from gw_ai_briefing where login_id = ? and on_day = ?
                """, me.loginId(), today);
        if (!found.isEmpty()) {
            return ResponseEntity.ok(body("DONE", String.valueOf(found.get(0).get("summary")), counts));
        }
        if (counts.nothing()) {
            // 할 일도 일정도 없으면 AI 를 부를 까닭이 없다.
            return ResponseEntity.ok(body("DONE", "오늘 처리할 결재와 쪽지가 없고, 잡힌 일정도 없습니다.", counts));
        }
        start(me.loginId(), today, counts);
        return ResponseEntity.ok(body("WORKING", "", counts));
    }

    private Map<String, Object> body(String status, String summary, Counts counts) {
        return Map.of("status", status, "summary", summary,
                "approvals", counts.approvals(), "messages", counts.messages(),
                "schedules", counts.schedules());
    }

    /**
     * 오늘 무엇이 쌓였는지 센다.
     *
     * <p>AI 가 아니라 여기서 센다. 틀린 건수가 홈 화면 맨 위에 걸리면
     * 그 뒤로는 아무도 이 카드를 믿지 않는다.
     */
    private Counts count(String loginId, LocalDate today) {
        int approvals = one("""
                select count(*) from act_ru_task where assignee_ = ?
                """, loginId);
        // 한 통을 여러 명에게 보내므로 읽음은 받는 사람 쪽에 있다. 지운 것은 세지 않는다.
        int messages = one("""
                select count(*) from gw_message_to
                 where receiver_id = ? and read_yn = 'N' and del_yn = 'N'
                """, loginId);
        // 내가 만든 일정과 부서·전사 일정을 함께 본다 — 남이 잡아 둔 회의가 빠지면 브리핑이 소용없다.
        List<Map<String, Object>> schedules = rows("""
                select title, start_at from gw_schedule
                 where start_at < ? and end_at >= ?
                   and (owner_id = ?
                        or kind_cd = 'C'
                        or (kind_cd = 'D' and dept_cd = (select dept_cd from gw_emp where login_id = ?)))
                 order by start_at limit 5
                """, today.plusDays(1).atStartOfDay(), today.atStartOfDay(), loginId, loginId);
        return new Counts(approvals, messages, schedules);
    }

    private int one(String sql, Object... args) {
        try {
            Integer got = jdbc.queryForObject(sql, Integer.class, args);
            return got == null ? 0 : got;
        } catch (RuntimeException ex) {
            log.warn("브리핑 건수를 세지 못했습니다: {}", ex.toString());
            return 0;
        }
    }

    private List<Map<String, Object>> rows(String sql, Object... args) {
        try {
            return jdbc.queryForList(sql, args);
        } catch (RuntimeException ex) {
            log.warn("브리핑 일정을 읽지 못했습니다: {}", ex.toString());
            return List.of();
        }
    }

    private record Counts(int approvals, int messages, List<Map<String, Object>> schedules) {
        boolean nothing() {
            return approvals == 0 && messages == 0 && schedules.isEmpty();
        }
    }

    private void start(String loginId, LocalDate today, Counts counts) {
        worker.submit(() -> {
            try {
                StringBuilder ask = new StringBuilder();
                ask.append("결재 대기: ").append(counts.approvals()).append("건\n");
                ask.append("안 읽은 쪽지: ").append(counts.messages()).append("건\n");
                if (counts.schedules().isEmpty()) {
                    ask.append("오늘 일정: 없음\n");
                } else {
                    ask.append("오늘 일정:\n");
                    for (Map<String, Object> one : counts.schedules()) {
                        ask.append("  ").append(time(one.get("start_at")))
                           .append(' ').append(one.get("title")).append('\n');
                    }
                }
                String made = writer.writeText(writer.currentModel(), ask.toString(),
                        prompts.number("BRIEFING_TOKENS", 200),
                        prompts.of("BRIEFING", BASE_BRIEFING));
                if (made.isBlank()) return;
                jdbc.update("""
                        insert into gw_ai_briefing (login_id, on_day, summary) values (?, ?, ?)
                        on conflict (login_id, on_day) do update
                           set summary = excluded.summary, made_at = now()
                        """, loginId, today, made.trim());
            } catch (Exception ex) {
                log.warn("브리핑 만들기 실패 {}: {}", loginId, ex.toString());
            }
        });
    }

    /** 시각만 끊어 낸다 — 브리핑에 날짜까지 적을 자리가 없다. */
    private static String time(Object value) {
        String text = String.valueOf(value);
        return text.length() >= 16 ? text.substring(11, 16) : text;
    }

    private static final String BASE_BRIEFING =
            "출근한 직원에게 오늘 무엇을 해야 하는지 두 문장으로 알립니다.\n"
            + "주어진 건수와 일정만 쓰세요. 없는 일을 지어내지 마세요.\n"
            + "인사말이나 머리말을 쓰지 말고 바로 본론을 쓰세요.";
}
