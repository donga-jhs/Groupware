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

import java.util.ArrayList;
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
    /**
     * 보고서는 길다. 짧게 끊으면 문단 중간에서 멈춘다.
     *
     * <p>같은 값이 AI 쪽에도 있어 따로 고치면 한쪽만 바뀐다. 분량은 그쪽 설정을 그대로 쓴다.
     */
    private int outputTokens() { return writer.documentTokens(); }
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
                select id, form_name, prompt, model, tables from gw_ai_report where status = 'WORKING' order by id
                """);
        if (left.isEmpty()) return;
        log.info("만들다 끊긴 문서 {}건을 이어서 만듭니다", left.size());
        for (Map<String, Object> row : left) {
            long id = ((Number) row.get("id")).longValue();
            String kind = String.valueOf(row.get("form_name"));
            String prompt = String.valueOf(row.get("prompt"));
            String model = row.get("model") == null ? null : String.valueOf(row.get("model"));
            worker.submit(() -> write(id, kind, "", prompt, model, readJson(row.get("tables"))));
        }
    }

    public record NewReport(Long formId, String prompt, String model,
            List<List<List<String>>> tables) {}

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

        String model = writer.pickModel(input.model());
        List<List<List<String>>> tables = ReportTables.clean(input.tables());
        Long id = jdbc.queryForObject("""
                insert into gw_ai_report (login_id, form_id, form_name, prompt, model, tables)
                values (?, ?, ?, ?, ?, cast(? as jsonb)) returning id
                """, Long.class, me.loginId(), input.formId(), formName, input.prompt().trim(), model,
                writeJson(tables));

        final String kind = formName;
        final String outline = formBody.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
        worker.submit(() -> write(id, kind, outline, input.prompt().trim(), model, tables));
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
                select id, form_id, form_name, prompt, title, content, status, fail_msg, model, tables, created_at, done_at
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

    /**
     * 뒤에서 도는 부분. 세 단계로 나눈다.
     *
     * <p>1. 줄글을 쓴다 — 표는 자리만 남기고 AI 에 보내지 않는다.
     * 2. 한국어를 다듬는다 — 숫자가 빠지면 다듬기를 버린다.
     * 3. 표를 끼운다 — 붙여넣을 때 떼어 둔 값을 코드가 그대로 넣는다.
     *
     * <p>숫자가 모델을 거치지 않으므로 표에서 틀릴 수가 없다.
     * 실패해도 카드에 까닭을 남긴다 — 빈 채로 두면 왜 안 됐는지 알 길이 없다.
     */
    private void write(long id, String formName, String outline, String givenPrompt, String model,
            List<List<List<String>>> givenTables) {
        try {
            String prompt = givenPrompt;
            List<ReportTables.Block> tables = new ArrayList<>();
            if (givenTables != null) {
                for (var grid : givenTables) tables.add(new ReportTables.Block(grid, ""));
            }
            // 화면에서 표를 떼어내지 못했으면 — 평문으로 붙여넣은 경우 — 여기서 되살린다.
            if (tables.isEmpty()) {
                var rescued = rescueTables(prompt);
                tables = rescued.blocks();
                prompt = rescued.prompt();
            }
            // 표를 계산해 달라는 요청이면 여기서 칸이나 줄을 더한다. 식은 AI 가 쓰고 셈은 코드가 한다.
            String mathNote = "";
            if (!tables.isEmpty()) {
                var counted = countTables(tables, prompt);
                tables = counted.blocks();
                mathNote = counted.note();
            }
            String ask = "다음 내용을 바탕으로 " + formName + " 한 편을 작성하세요.\n"
                    + (outline.isBlank() ? "" : "양식의 항목: " + outline + "\n")
                    + "첫 줄에 제목만 쓰고, 다음 줄부터 본문을 쓰세요. 항목이 있으면 그 순서를 지키세요.\n"
                    + ReportTables.describe(tables) + "\n"
                    + "내용:\n" + prompt;
            String written = writer.writeText(model, ask, outputTokens());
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
            content = ReportTables.fill(writer.polish(content), tables) + mathNote;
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

    /** 표를 DB 에 넣을 모양으로. 표가 없으면 null 을 넣어 빈 배열과 구분한다. */
    private String writeJson(List<List<List<String>>> tables) {
        if (tables == null || tables.isEmpty()) return null;
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(tables);
        } catch (Exception ex) {
            log.warn("표를 저장하지 못했습니다: {}", ex.toString());
            return null;
        }
    }

    /** DB 에 넣어 둔 표를 돌려 읽는다. 읽다 깨지면 표 없이 만든다 — 글이라도 나오는 편이 낫다. */
    @SuppressWarnings("unchecked")
    private List<List<List<String>>> readJson(Object stored) {
        if (stored == null) return List.of();
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper()
                    .readValue(String.valueOf(stored), List.class);
        } catch (Exception ex) {
            log.warn("저장된 표를 읽지 못했습니다: {}", ex.toString());
            return List.of();
        }
    }

    /**
     * 평문으로 들어온 표를 되살려, 글에는 자리표시만 남긴다.
     *
     * <p>되살리기에 실패한 표는 건드리지 않고 글에 그대로 둔다 — AI 가 예전처럼 쓰게 되지만
     * 적어도 숫자가 뒤섞인 표를 사실인 양 끼워 넣지는 않는다.
     */
    private record Rescued(String prompt, List<ReportTables.Block> blocks) {}

    private Rescued rescueTables(String prompt) {
        var candidates = TableRescue.findTables(prompt);
        if (candidates.isEmpty()) return new Rescued(prompt, List.of());
        List<ReportTables.Block> blocks = new ArrayList<>();
        int restored = 0;
        for (var one : candidates) {
            // 먼저 코드가 묶어 본다. 값이 몇 개씩 이어지는지 세면 되는 일이라 아무리 길어도 안 틀리고,
            // AI 를 부르지 않아 곧바로 끝난다. 모양이 특이해 못 묶을 때만 AI 에 맡긴다.
            var rows = TableRescue.weave(one.cells());
            if (rows.isEmpty()) rows = writer.rescueTable(one.cells());
            if (rows.isEmpty()) {
                // 되살리기에 실패해도 원문을 들고 간다. 글에 남겨 두면 AI 가 통째로 건너뛴다.
                blocks.add(new ReportTables.Block(List.of(), String.join("\n", one.cells())));
                log.info("표 되살리기 실패 — 칸 {}개는 원문 그대로 붙입니다", one.cells().size());
                continue;
            }
            blocks.add(new ReportTables.Block(rows, ""));
            restored++;
        }
        log.info("표 {}개 중 {}개를 되살렸습니다", candidates.size(), restored);
        return new Rescued(TableRescue.replaceWithSlots(prompt, candidates, 1), blocks);
    }

    /**
     * 문서에 적을 식을 다듬는다.
     *
     * <p>AI 가 식 칸에 쓰레기를 넣어 보낸 적이 있다. 받을 때 한 번 거르지만, 적을 때도 막는다 —
     * 여기서 새면 결재 문서가 그대로 망가진다. 태그로 읽힐 글자를 지우고 길이를 자른다.
     */
    private static String safe(String text) {
        // 식에 쓰일 수 있는 글자만 남긴다. 꺾쇠만 지우면 그 안에 있던 말이 그대로 남아
        // SUM()]/thinkotlin/thinkotlin… 같은 줄이 문서에 찍힌다.
        String clean = text.replaceAll("[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ_()\\[\\]+\\-*/.,%=\\s]", "")
                .replaceAll("\\s+", " ").trim();
        if (clean.length() > 120) return "(읽을 수 없는 식)";
        return clean.isBlank() ? "(읽을 수 없는 식)" : clean;
    }

    private record Counted(List<ReportTables.Block> blocks, String note) {}

    /**
     * 표를 계산해 달라는 요청이면 칸이나 줄을 더한다.
     *
     * <p>무엇을 계산할지는 AI 가 정하고 셈은 코드가 한다. 쓴 식은 문서 끝에 적는다 —
     * 결재자가 무엇을 어떻게 더했는지 볼 수 있어야 한다. 못 한 식도 적는다.
     * 조용히 넘어가면 넣어 달라고 한 칸이 왜 없는지 아무도 모른다.
     */
    private Counted countTables(List<ReportTables.Block> blocks, String prompt) {
        // 표마다 따로 물으면 AI 를 표 수만큼 부른다. 세 번 부르니 6분이 더 걸렸고
        // 그중 한 번이 헛돌아 문서가 망가졌다. 한 번만 묻고 표 번호로 받는다.
        List<List<List<String>>> restored = new ArrayList<>();
        List<Integer> where = new ArrayList<>();
        for (int i = 0; i < blocks.size(); i++) {
            if (blocks.get(i).restored()) { restored.add(blocks.get(i).table()); where.add(i); }
        }
        if (restored.isEmpty()) return new Counted(blocks, "");
        var answers = writer.askFormulas(prompt, restored);
        if (answers.isEmpty()) return new Counted(blocks, "");

        List<ReportTables.Block> made = new ArrayList<>(blocks);
        List<String> applied = new ArrayList<>();
        List<String> failed = new ArrayList<>();
        for (var entry : answers.entrySet()) {
            int at = where.get(entry.getKey());
            var result = TableMath.apply(blocks.get(at).table(), entry.getValue());
            made.set(at, new ReportTables.Block(result.table(), ""));
            applied.addAll(result.applied());
            failed.addAll(result.failed());
        }
        if (applied.isEmpty() && failed.isEmpty()) return new Counted(blocks, "");
        StringBuilder note = new StringBuilder("\n\n");
        for (String one : applied) note.append("※ ").append(safe(one)).append('\n');
        for (String one : failed) {
            note.append("※ 계산하지 못했습니다: ").append(safe(one)).append('\n');
        }
        log.info("표 계산 — 적용 {}건, 실패 {}건", applied.size(), failed.size());
        return new Counted(made, note.toString());
    }

    private void fail(long id, String why) {
        jdbc.update("update gw_ai_report set status = 'FAIL', fail_msg = ?, done_at = now() where id = ?", why, id);
    }
}
