package com.donga.gw.ai;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 보고서 만들기.
 *
 * <p>CPU 로 도는 동안 글 한 편에 몇 분이 걸린다. 화면이 그동안 묶여 있으면 아무도 안 쓴다.
 * 그래서 <b>요청만 받아 두고 뒤에서 만든다.</b> 사용자는 다른 메뉴로 가도 되고,
 * 돌아와서 카드를 열면 결과가 있다. 창을 닫아도 DB 에 남는다.
 */
@RestController
@RequestMapping("/api/ai/report")
public class ReportController {

    private static final Logger log = LoggerFactory.getLogger(ReportController.class);
    /** 보고서는 길다. 짧게 끊으면 문단 중간에서 멈춘다. */
    private static final int OUTPUT_TOKENS = 4000;
    private static final int PROMPT_LIMIT = 12000;

    /** 한 번에 한 건만 만든다. 두 건이 겹치면 CPU 를 나눠 써 둘 다 느려진다. */
    private final ExecutorService worker = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "ai-report");
        thread.setDaemon(true);
        return thread;
    });

    private final JdbcTemplate jdbc;
    private final AuthService auth;
    private final DraftController writer;

    public ReportController(JdbcTemplate jdbc, AuthService auth, DraftController writer) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.writer = writer;
    }

    /**
     * 서버가 뜰 때, 만들다 끊긴 문서를 이어서 만든다.
     *
     * <p>문서는 서버 안에서 만들어진다. 재기동하면 만들던 것이 통째로 사라지는데
     * DB 에는 만드는 중으로 남아 카드가 영원히 돌아간다. 그래서 다시 집어넣는다.
     * 너무 오래된 것은 되살리지 않고 실패로 적는다 — 그 사이 내용이 바뀌었을 수 있다.
     */
    @org.springframework.context.event.EventListener(
            org.springframework.boot.context.event.ApplicationReadyEvent.class)
    void resumeUnfinished() {
        jdbc.update("""
                update gw_ai_report set status = 'FAIL', fail_msg = '서버가 다시 떠서 멈췄습니다. 다시 요청해 주세요.',
                       done_at = now()
                 where status = 'WORKING' and created_at < now() - interval '6 hours'
                """);
        List<Map<String, Object>> left = jdbc.queryForList("""
                select id, form_name, prompt, model from gw_ai_report where status = 'WORKING' order by id
                """);
        if (left.isEmpty()) return;
        log.info("만들다 끊긴 문서 {}건을 이어서 만듭니다", left.size());
        for (Map<String, Object> row : left) {
            long id = ((Number) row.get("id")).longValue();
            String kind = String.valueOf(row.get("form_name"));
            String prompt = String.valueOf(row.get("prompt"));
            String model = row.get("model") == null ? null : String.valueOf(row.get("model"));
            worker.submit(() -> write(id, kind, "", prompt, model));
        }
    }

    public record NewReport(Long formId, String prompt, String model) {}

    /** 요청을 받아 카드를 만들고 바로 돌려준다. 글은 뒤에서 만든다. */
    @PostMapping
    public ResponseEntity<Map<String, Object>> create(@RequestBody NewReport input, HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        if (input.prompt() == null || input.prompt().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "무엇을 만들지 적어 주세요."));
        }
        if (input.prompt().length() > PROMPT_LIMIT) {
            return ResponseEntity.badRequest().body(Map.of("message", "내용이 너무 깁니다. " + PROMPT_LIMIT + "자까지 넣을 수 있습니다."));
        }

        String formName = "일반 기안";
        String formBody = "";
        if (input.formId() != null) {
            List<Map<String, Object>> forms = jdbc.queryForList(
                    "select name, body from gw_approval_form where id = ?", input.formId());
            if (forms.isEmpty()) return ResponseEntity.badRequest().body(Map.of("message", "없는 양식입니다."));
            formName = String.valueOf(forms.get(0).get("name"));
            formBody = String.valueOf(forms.get(0).get("body"));
        }

        String model = DraftController.pickModel(input.model());
        Long id = jdbc.queryForObject("""
                insert into gw_ai_report (login_id, form_id, form_name, prompt, model)
                values (?, ?, ?, ?, ?) returning id
                """, Long.class, me.loginId(), input.formId(), formName, input.prompt().trim(), model);

        final String kind = formName;
        final String outline = formBody.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
        worker.submit(() -> write(id, kind, outline, input.prompt().trim(), model));
        return ResponseEntity.ok(Map.of("id", id, "status", "WORKING", "formName", formName));
    }

    /** 내 보고서 목록. 화면은 이것만 다시 읽어 카드 상태를 갱신한다. */
    @GetMapping
    public ResponseEntity<?> list(HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        return ResponseEntity.ok(jdbc.queryForList("""
                select id, form_name, status, title, fail_msg, model, created_at, done_at
                  from gw_ai_report where login_id = ? order by id desc limit 30
                """, me.loginId()));
    }

    /** 카드를 눌렀을 때 보여 줄 본문. */
    @GetMapping("/{id}")
    public ResponseEntity<?> one(@PathVariable long id, HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select id, form_id, form_name, prompt, title, content, status, fail_msg, model, created_at, done_at
                  from gw_ai_report where id = ? and login_id = ?
                """, id, me.loginId());
        if (rows.isEmpty()) return ResponseEntity.status(404).body(Map.of("message", "없는 보고서입니다."));
        return ResponseEntity.ok(rows.get(0));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> remove(@PathVariable long id, HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        jdbc.update("delete from gw_ai_report where id = ? and login_id = ?", id, me.loginId());
        return ResponseEntity.noContent().build();
    }

    /** 뒤에서 도는 부분. 실패해도 카드에 까닭을 남긴다 — 빈 채로 두면 왜 안 됐는지 알 길이 없다. */
    private void write(long id, String formName, String outline, String prompt, String model) {
        try {
            String ask = "다음 내용을 바탕으로 " + formName + " 한 편을 작성하세요.\n"
                    + (outline.isBlank() ? "" : "양식의 항목: " + outline + "\n")
                    + "첫 줄에 제목만 쓰고, 다음 줄부터 본문을 쓰세요. 항목이 있으면 그 순서를 지키세요.\n\n"
                    + "내용:\n" + prompt;
            String written = writer.writeText(model, ask, OUTPUT_TOKENS);
            if (written.isBlank()) {
                fail(id, "내용이 비어 있습니다. 적은 내용을 더 자세히 해 주세요.");
                return;
            }
            int cut = written.indexOf('\n');
            // 모델이 제목에 마크다운 기호를 붙일 때가 있다. 문서 제목에 #, ** 가 남으면 안 된다.
            String title = (cut < 0 ? written : written.substring(0, cut))
                    .replaceAll("^\\s*#+\\s*", "").replace("*", "").trim();
            String content = cut < 0 ? "" : written.substring(cut + 1).trim();
            if (title.length() > 200) {
                content = written;
                title = title.substring(0, 200);
            }
            jdbc.update("""
                    update gw_ai_report set title = ?, content = ?, status = 'DONE', done_at = now()
                     where id = ?
                    """, title, content, id);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            fail(id, "만드는 중에 중단됐습니다.");
        } catch (Exception ex) {
            log.warn("보고서 {} 만들기 실패: {}", id, ex.toString());
            fail(id, "AI 서버에 연결하지 못했거나 시간이 초과됐습니다.");
        }
    }

    private void fail(long id, String why) {
        jdbc.update("update gw_ai_report set status = 'FAIL', fail_msg = ?, done_at = now() where id = ?", why, id);
    }
}
