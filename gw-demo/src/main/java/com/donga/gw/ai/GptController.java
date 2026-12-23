package com.donga.gw.ai;

import com.donga.gw.common.auth.AuthService;
import com.donga.gw.my.MyAiKeyController;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

@RestController
@RequestMapping("/api/gpt")
public class GptController {
    private final JdbcTemplate db;
    private final AuthService auth;
    private final MyAiKeyController keys;
    private final String model;
    private final RestClient openai;
    private final Object[] locks = new Object[64];

    public GptController(JdbcTemplate db, AuthService auth, MyAiKeyController keys,
                         @Value("${gw.ai.openai-model:gpt-4.1-mini}") String model) {
        this.db = db;
        this.auth = auth;
        this.keys = keys;
        this.model = model;
        var factory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(90000);
        openai = RestClient.builder().baseUrl("https://api.openai.com/v1").requestFactory(factory).build();
        Arrays.setAll(locks, i -> new Object());
    }

    record Turn(String content) {}
    record Message(String role, String content) {}

    @GetMapping
    public List<Map<String,Object>> list(HttpServletRequest req) {
        return db.queryForList("select id,title from gw_gpt_conversation where emp_no=? order by updated_at desc",
                auth.require(req).empNo());
    }

    private Optional<String> remote(UUID id, String owner) {
        return db.queryForList("select remote_id from gw_gpt_conversation where id=? and emp_no=?",
                String.class,id,owner).stream().findFirst();
    }

    @GetMapping("/{id}")
    public List<Message> history(@PathVariable UUID id, HttpServletRequest req) {
        String owner = auth.require(req).empNo();
        String conversation = remote(id,owner).orElseThrow(() -> new IllegalArgumentException("대화를 찾을 수 없습니다."));
        String key = keys.openAiKey(owner);
        List<Message> result = new ArrayList<>();
        String after = "";
        while (true) {
            JsonNode page = openai.get().uri("/conversations/" + conversation + "/items?order=asc&limit=100" + after)
                    .headers(h -> h.setBearerAuth(key)).retrieve().body(JsonNode.class);
            for (JsonNode item : page.path("data")) {
                String role = item.path("role").asText();
                if (!Set.of("assistant","user").contains(role)) continue;
                String content = content(item);
                if (!content.isEmpty()) result.add(new Message(role,content));
            }
            if (!page.path("has_more").asBoolean()) return result;
            String cursor = page.path("last_id").asText();
            if (cursor.isBlank() || after.equals("&after=" + cursor)) throw new IllegalStateException("대화 목록을 읽지 못했습니다.");
            after = "&after=" + cursor;
        }
    }

    private String content(JsonNode message) {
        StringJoiner text = new StringJoiner("\n");
        for (JsonNode part : message.path("content")) {
            if (part.has("text")) text.add(part.path("text").asText());
            else if (part.has("refusal")) text.add(part.path("refusal").asText());
        }
        return text.toString();
    }

    private JsonNode post(String path, String key, Map<String,?> body) {
        return openai.post().uri(path).headers(h -> h.setBearerAuth(key))
                .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
    }

    @PostMapping("/{id}")
    public Message send(@PathVariable UUID id, @RequestBody Turn turn, HttpServletRequest req) {
        String owner = auth.require(req).empNo();
        if (turn.content()==null || turn.content().isBlank() || turn.content().length()>4000)
            throw new IllegalArgumentException("메시지는 1~4,000자로 입력하세요.");
        String key = keys.openAiKey(owner);
        synchronized (locks[Math.floorMod(id.hashCode(),locks.length)]) {
            String conversation = remote(id,owner).orElseGet(() -> {
                if (db.queryForObject("select count(*) from gw_gpt_conversation where id=?",Integer.class,id)>0)
                    throw new IllegalArgumentException("대화를 찾을 수 없습니다.");
                String newId = post("/conversations",key,Map.of()).path("id").asText();
                if (!newId.startsWith("conv_")) throw new IllegalStateException("대화를 만들지 못했습니다.");
                String title = turn.content().strip().lines().findFirst().orElse("새 대화");
                db.update("insert into gw_gpt_conversation(id,emp_no,title,remote_id) values(?,?,?,?)",
                        id,owner,title.substring(0,Math.min(title.length(),40)),newId);
                return newId;
            });
            JsonNode response = post("/responses",key,Map.of("model",model,"conversation",conversation,
                    "input",turn.content(),"instructions","한국어 그룹웨어 문서 작성 도우미입니다."));
            StringJoiner answer = new StringJoiner("\n");
            for (JsonNode item : response.path("output"))
                if ("message".equals(item.path("type").asText())) answer.add(content(item));
            if (answer.toString().isBlank()) throw new IllegalStateException("답변을 확인하지 못했습니다. 대화를 다시 열어주세요.");
            db.update("update gw_gpt_conversation set updated_at=now() where id=? and emp_no=?",id,owner);
            return new Message("assistant",answer.toString());
        }
    }

    @ExceptionHandler(AuthService.NotLoggedIn.class)
    ResponseEntity<?> login() { return ResponseEntity.status(401).body(Map.of("message","로그인이 필요합니다.")); }

    @ExceptionHandler({IllegalArgumentException.class,IllegalStateException.class})
    ResponseEntity<?> invalid(RuntimeException e) { return ResponseEntity.badRequest().body(Map.of("message",e.getMessage())); }

    @ExceptionHandler(RestClientException.class)
    ResponseEntity<?> upstream(RestClientException e) {
        String message = "OpenAI 응답을 확인하지 못했습니다. 다시 보내기 전에 대화를 다시 열어주세요.";
        if (e instanceof RestClientResponseException status) {
            message = switch (status.getStatusCode().value()) {
                case 401,403 -> "내 정보에서 OpenAI API 키와 프로젝트 권한을 확인하세요.";
                case 404 -> "현재 키로 대화 또는 모델에 접근할 수 없습니다.";
                case 429 -> "OpenAI API 사용 한도 또는 결제 설정을 확인하세요.";
                default -> message;
            };
        }
        return ResponseEntity.status(502).body(Map.of("message",message));
    }
}