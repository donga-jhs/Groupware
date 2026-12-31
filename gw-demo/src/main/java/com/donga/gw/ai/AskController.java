package com.donga.gw.ai;

import com.donga.gw.common.auth.AuthService;
import com.donga.gw.search.SearchService;
import jakarta.servlet.http.HttpServletRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 사내 문서를 찾아 읽고 답하는 창구.
 *
 *   질문 ─▶ 통합검색(글자+뜻) ─▶ 위 몇 건의 본문 ─▶ 모델 ─▶ 답 + 근거 문서 링크
 *
 * 글 초안을 쓰는 {@link DraftController} 와 하는 일이 다르다.
 * 저쪽은 사람이 준 내용으로 글을 짓고, 이쪽은 회사에 이미 있는 문서를 근거로 답한다.
 * 찾은 문서가 없으면 지어내지 말고 없다고 답하게 시킨다 — 규정을 묻는 자리에서 지어낸 답이 제일 위험하다.
 */
@RestController
@RequestMapping("/api/ai")
public class AskController {

    private static final Logger log = LoggerFactory.getLogger(AskController.class);

    /** 근거로 읽힐 문서 수. 늘리면 더 많이 보지만 모델이 읽는 시간이 그만큼 길어진다 */
    private static final int BASE_SOURCES = 4;
    /** 문서 한 건에서 읽어 줄 길이. 문단 하나가 이 아래라 보통 그대로 들어간다 */
    private static final int BASE_CHARS_PER_SOURCE = 1000;
    /**
     * 답 길이. GPU 가 없어 글 쓰는 속도가 초당 서너 글자라, 길게 잡으면 그만큼 기다린다.
     * 사내 안내 답은 몇 줄이면 되므로 짧게 끊는다.
     */
    private static final int BASE_OUTPUT_TOKENS = 1200;
    /**
     * 답을 준 뒤에도 모델을 메모리에 두는 시간.
     *
     * 0 으로 두면 답할 때마다 7GB 짜리 모델 파일을 처음부터 다시 읽는다 — 그 시간이
     * 100 초가 넘어 답 쓰는 시간보다 길었다. 30 분 두면 이어서 묻는 사람은 한 번만 겪는다.
     * 안 쓰면 알아서 내려가 메모리를 돌려준다.
     */
    private static final String BASE_KEEP_ALIVE = "30m";

    private static final String BASE_RULES = """
            너는 사내 그룹웨어의 안내자다. 아래 <문서> 안에 적힌 내용만 가지고 답하라.
            - 문서에 없는 것은 지어내지 말고 "사내 문서에서 찾지 못했습니다" 라고 답하라.
            - 답에 쓴 내용은 [1] [2] 처럼 몇 번 문서에서 가져왔는지 표시하라.
            - 군더더기 인사말 없이 본론만 쓰라.
            """;

    private final SearchService search;
    private final AuthService auth;
    private final ObjectMapper json;
    private final JdbcTemplate jdbc;
    private final String ollama;
    private final HttpClient client = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(3)).build();

    /** 모델 고르기와 설정은 한 곳에서 본다 — 두 군데에 두면 한쪽만 고치는 일이 생긴다. */
    private final DraftController writer;
    private final PromptStore prompts;

    // 참고 문서 수와 답 길이는 쓰면서 맞춰 가는 값이다. DB 에 있으면 그것을 쓴다.
    private int SOURCES() { return prompts.number("ASK_SOURCES", BASE_SOURCES); }
    private int CHARS_PER_SOURCE() { return prompts.number("ASK_CHARS_PER_SOURCE", BASE_CHARS_PER_SOURCE); }
    private int OUTPUT_TOKENS() { return prompts.number("ASK_TOKENS", BASE_OUTPUT_TOKENS); }
    private String KEEP_ALIVE() { return prompts.text("ASK_KEEP_ALIVE", BASE_KEEP_ALIVE); }
    private String RULES() { return prompts.of("ASK", BASE_RULES); }

    public AskController(SearchService search, AuthService auth, ObjectMapper json,
                         JdbcTemplate jdbc, DraftController writer, PromptStore prompts,
                         @Value("${GW_AI_URL:http://127.0.0.1:11434}") String ollama) {
        this.writer = writer;
        this.prompts = prompts;
        this.search = search;
        this.auth = auth;
        this.json = json;
        this.jdbc = jdbc;
        this.ollama = ollama.replaceAll("/+$", "");
    }

    record AskRequest(String question, String model) {}

    @PostMapping("/ask")
    public ResponseEntity<?> ask(@RequestBody AskRequest input, HttpServletRequest request) {
        if (input.question() == null || input.question().isBlank() || input.question().length() > 1000) {
            return ResponseEntity.badRequest().body(Map.of("message", "질문 내용을 확인하세요."));
        }
        String question = input.question().trim();
        long started = System.currentTimeMillis();
        String model = writer.pickModel(input.model());

        // 볼 수 있는 문서 안에서만 찾는다.
        // 못 볼 문서를 AI 에게 주고 "빼고 답해" 라고 해봐야 지키지 않는다 — 원문을 못 열어도
        // 요약으로 내용이 그대로 샌다. 막는 자리는 AI 가 아니라 검색이다.
        AuthService.LoginUser user = auth.current(request);
        List<String> keys = SearchService.keysOf(user);
        // 문서가 아니라 문단을 받는다. 한 문서에서 걸린 대목이 둘이면 둘 다 읽혀야
        // 5만 글자짜리 명세서에서도 답이 든 대목이 빠지지 않는다.
        List<SearchService.Hit> hits = search.searchChunks(question, keys, SOURCES());
        if (hits.isEmpty()) {
            String none = "사내 문서에서 찾지 못했습니다.";
            note(user, question, none, null, List.of(), model, started);
            return ResponseEntity.ok(Map.of("answer", none, "sources", List.of()));
        }
        StringBuilder prompt = new StringBuilder(RULES()).append("\n<문서>\n");
        List<Map<String, String>> sources = new ArrayList<>();
        Map<String, Map<String, String>> sameText = new LinkedHashMap<>();
        int number = 0;
        for (SearchService.Hit hit : hits) {
            if (number >= SOURCES()) break;
            // 문서 전체가 아니라 걸린 문단만 읽힌다.
            // 5만 글자짜리 명세서를 통째로 주면 앞머리 1500자만 가서 정작 답이 든 대목이 빠지고,
            // 읽는 데만 1분 넘게 간다. 문단은 1000자 아래라 서너 건을 줘도 금방 읽는다.
            String text = hit.chunk();
            if (text.isBlank()) text = search.body(hit.id(), keys);
            if (text.isBlank()) text = hit.snippet();

            // 내용이 글자까지 같은 문서는 한 번만 읽힌다. 같은 글을 네 번 읽혀 봐야
            // AI 가 아는 내용은 그대로이고, 다른 문서가 들어올 자리만 없어진다.
            Map<String, String> already = sameText.get(text);
            if (already != null) {
                already.merge("same", "1", (a, b) -> String.valueOf(Integer.parseInt(a) + 1));
                continue;
            }

            number++;
            prompt.append("[").append(number).append("] ").append(hit.title()).append("\n")
                    .append(text.length() > CHARS_PER_SOURCE() ? text.substring(0, CHARS_PER_SOURCE()) : text)
                    .append("\n\n");
            var one = new LinkedHashMap<String, String>();
            one.put("no", String.valueOf(number));
            one.put("title", hit.title());
            one.put("kind", hit.kind());
            one.put("link", hit.link());
            one.put("same", "1");
            sources.add(one);
            sameText.put(text, one);
        }
        prompt.append("</문서>\n\n질문: ").append(question);

        try {
            String body = json.writeValueAsString(Map.of(
                    "model", model,
                    "stream", false,
                    "keep_alive", KEEP_ALIVE(),
                    "messages", List.of(Map.of("role", "user", "content", prompt.toString())),
                    "options", Map.of("temperature", 0, "num_predict", OUTPUT_TOKENS())));
            HttpRequest req = HttpRequest.newBuilder(URI.create(ollama + "/api/chat"))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .timeout(Duration.ofMinutes(15))
                    .build();
            var res = client.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) {
                String why = "AI 서버가 답하지 못했습니다.";
                note(user, question, null, why, List.of(), model, started);
                return ResponseEntity.status(503).body(Map.of("message", why));
            }
            String answer = json.readTree(res.body()).path("message").path("content").asText("").strip();
            if (answer.isBlank()) {
                String why = "AI 서버가 빈 답을 보냈습니다.";
                note(user, question, null, why, List.of(), model, started);
                return ResponseEntity.status(503).body(Map.of("message", why));
            }
            List<Map<String, String>> shown = used(answer, sources);
            note(user, question, answer, null, shown, model, started);
            return ResponseEntity.ok(Map.of("answer", answer, "sources", shown));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            String why = "답을 기다리다 중단됐습니다.";
            note(user, question, null, why, List.of(), model, started);
            return ResponseEntity.status(503).body(Map.of("message", why));
        } catch (Exception e) {
            log.warn("사내 문서 질문 실패 : {}", e.toString());
            String why = "AI 서버에 연결하지 못했습니다.";
            note(user, question, null, why, List.of(), model, started);
            return ResponseEntity.status(503).body(Map.of("message", why));
        }
    }

    /**
     * 누가 무엇을 묻고 무엇을 답받았는지 남긴다.
     *
     * 남기는 까닭은 두 가지다. 못 볼 문서를 캐내려 한 흔적이 여기 말고는 남지 않고,
     * 틀린 답이 나왔을 때 어느 문서를 근거로 삼았는지 되짚을 데가 없다.
     * 답까지 같이 남기는 것은 모델이 같은 질문에 같은 답을 준다는 보장이 없어서다.
     *
     * 남기다 실패해도 답은 그대로 나간다 — 기록 때문에 AI 가 멈추면 본말이 뒤집힌다.
     * 대신 실패를 로그에 적어, 기록이 비어 가는 것을 모르고 지나치지 않게 한다.
     */
    private void note(AuthService.LoginUser user, String question, String answer, String failMsg,
                      List<Map<String, String>> sources, String model, long started) {
        try {
            StringBuilder cited = new StringBuilder();
            for (Map<String, String> one : sources) {
                cited.append(one.get("kind")).append("|").append(one.get("title"))
                        .append("|").append(one.get("link")).append("\n");
            }
            jdbc.update("""
                            insert into gw_ai_ask_log
                              (emp_no, login_id, question, answer, fail_msg, sources, model, took_ms)
                            values (?, ?, ?, ?, ?, ?, ?, ?)""",
                    user == null ? null : user.empNo(),
                    user == null ? null : user.loginId(),
                    question, answer, failMsg,
                    cited.isEmpty() ? null : cited.toString().strip(),
                    model, (int) (System.currentTimeMillis() - started));
        } catch (Exception e) {
            log.warn("AI 질의응답 기록 실패 : {}", e.toString());
        }
    }

    /**
     * 답에 실제로 쓴 문서만 남긴다.
     *
     * 검색이 모아 준 네 건은 후보일 뿐이고, AI 는 읽어 본 뒤 쓸 것만 골라
     * 답에 [1] 처럼 표시한다. 화면이 네 건을 다 깔면 AI 가 버린 문서까지
     * 근거처럼 보인다 — 단어만 겹쳐 딸려 온 문서가 그렇다.
     *
     * 모델이 표시를 하나도 안 붙였으면 고를 수가 없으니 그때는 전부 둔다.
     */
    private List<Map<String, String>> used(String answer, List<Map<String, String>> sources) {
        List<Map<String, String>> kept = new ArrayList<>();
        for (Map<String, String> one : sources) {
            if (answer.contains("[" + one.get("no") + "]")) kept.add(one);
        }
        if (kept.isEmpty()) kept = sources;
        // 한 문서에서 문단 둘이 쓰였어도 버튼은 하나다. 누르면 같은 곳으로 가니 둘 다 깔 이유가 없다
        Map<String, Map<String, String>> byDoc = new LinkedHashMap<>();
        for (Map<String, String> one : kept) byDoc.putIfAbsent(one.get("link"), one);
        return List.copyOf(byDoc.values());
    }

}
