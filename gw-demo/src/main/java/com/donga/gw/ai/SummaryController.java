package com.donga.gw.ai;

import com.donga.gw.approval.ApprovalService;
import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 결재 문서 세 줄 요약.
 *
 * <p>결재선에 선 사람은 하루에 문서를 여러 건 연다. 긴 기안서를 끝까지 읽어야 무엇을 승인하는지
 * 알 수 있는데, 그 앞에 세 줄이 있으면 열어 볼지 말지부터 가려진다.
 *
 * <p>만든 요약은 문서마다 한 번만 만들어 두고 나눠 쓴다. CPU 로 돌면 한 건에 몇 분이 걸리는데
 * 결재선에 선 사람마다 다시 만들 이유가 없다. 문서가 고쳐지면 본문 지문이 달라져 다시 만든다.
 *
 * <p><b>볼 수 있는 사람만 본다.</b> 요약을 보여 주기 전에 결재 쪽에 문서를 꺼내 달라고 하고,
 * 그쪽이 거절하면 요약도 주지 않는다 — 요약만 따로 내주면 못 볼 문서의 내용이 그대로 샌다.
 */
@RestController
@RequestMapping("/api/ai/summary")
public class SummaryController {

    private static final Logger log = LoggerFactory.getLogger(SummaryController.class);

    /** 한 번에 한 건만 만든다. 겹치면 둘 다 느려진다. */
    private final ExecutorService worker = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "ai-summary");
        thread.setDaemon(true);
        return thread;
    });

    private final JdbcTemplate jdbc;
    private final AuthService auth;
    private final ApprovalService approval;
    private final DraftController writer;
    private final PromptStore prompts;

    public SummaryController(JdbcTemplate jdbc, AuthService auth, ApprovalService approval,
            DraftController writer, PromptStore prompts) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.approval = approval;
        this.writer = writer;
        this.prompts = prompts;
    }

    /**
     * 요약을 꺼낸다. 없으면 만들기 시작하고 "만드는 중"을 돌려준다.
     *
     * <p>화면을 붙잡아 두지 않는다 — 몇 분 걸리는 동안 결재 화면이 멈춰 있으면 아무도 안 쓴다.
     */
    @GetMapping("/approval/{taskId}")
    public ResponseEntity<?> summary(@PathVariable String taskId, HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));

        ApprovalService.ReferenceDocument document;
        try {
            // 볼 수 있는지는 결재 쪽이 판단한다. 여기서 따로 보면 두 군데 규칙이 어긋난다.
            document = approval.taskDocument(taskId, me.loginId());
        } catch (RuntimeException ex) {
            return ResponseEntity.status(403).body(Map.of("message", "볼 수 없는 문서입니다."));
        }
        String text = plain(document.html());
        if (text.length() < 80) {
            return ResponseEntity.ok(Map.of("status", "SKIP", "message", "요약할 만큼 길지 않습니다."));
        }

        String pid = document.flow() == null ? taskId : document.flow().processInstanceId();
        String hash = fingerprint(text);
        List<Map<String, Object>> found = jdbc.queryForList("""
                select summary, model, made_at from gw_ai_summary where process_id = ? and body_hash = ?
                """, pid, hash);
        if (!found.isEmpty()) {
            return ResponseEntity.ok(Map.of("status", "DONE",
                    "summary", String.valueOf(found.get(0).get("summary")),
                    "model", String.valueOf(found.get(0).get("model"))));
        }
        start(pid, hash, document.title(), text);
        return ResponseEntity.ok(Map.of("status", "WORKING"));
    }

    /** 만들던 것이 끝났는지 묻는다. 화면이 몇 초마다 다시 부른다. */
    @PostMapping("/retry/{processId}")
    public ResponseEntity<?> retry(@PathVariable String processId, HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        jdbc.update("delete from gw_ai_summary where process_id = ?", processId);
        return ResponseEntity.ok(Map.of("message", "다시 만듭니다."));
    }

    private void start(String pid, String hash, String title, String text) {
        worker.submit(() -> {
            try {
                String ask = "제목: " + title + "\n\n본문:\n" + cut(text);
                String made = writer.summarize(ask);
                if (made.isBlank()) return;
                jdbc.update("""
                        insert into gw_ai_summary (process_id, body_hash, summary, model)
                        values (?, ?, ?, ?)
                        on conflict (process_id) do update
                           set body_hash = excluded.body_hash, summary = excluded.summary,
                               model = excluded.model, made_at = now()
                        """, pid, hash, made, writer.currentModel());
            } catch (Exception ex) {
                log.warn("결재 요약 실패 {}: {}", pid, ex.toString());
            }
        });
    }

    /** 본문이 바뀌었는지 보는 지문. 같은 문서를 두 번 만들지 않으려고 쓴다. */
    private static String fingerprint(String text) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(sha.digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            return String.valueOf(text.hashCode());
        }
    }

    /** 태그를 걷어낸 글. 결재 본문은 HTML 로 들어온다. */
    private static String plain(String html) {
        if (html == null) return "";
        return html.replaceAll("(?is)<(script|style)[^>]*>.*?</\\1>", " ")
                .replaceAll("(?i)</(p|div|tr|li|h[1-6])>", "\n")
                .replaceAll("<[^>]+>", " ")
                .replace("&nbsp;", " ").replace("&amp;", "&")
                .replace("&lt;", "<").replace("&gt;", ">")
                .replaceAll("[ \t]+", " ")
                .replaceAll("\n{3,}", "\n\n")
                .trim();
    }

    /** 요약에 보낼 길이. 긴 문서는 앞뒤를 보낸다 — 결론이 끝에 적히는 기안서가 많다. */
    private String cut(String text) {
        int limit = prompts.number("INPUT_LIMIT", 12000);
        if (text.length() <= limit) return text;
        int half = limit / 2;
        return text.substring(0, half) + "\n…(가운데 줄임)…\n" + text.substring(text.length() - half);
    }
}
