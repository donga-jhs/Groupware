package com.donga.gw.my;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.encrypt.Encryptors;
import org.springframework.security.crypto.encrypt.TextEncryptor;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 내 AI 연결 — ChatGPT · Gemini · Claude 키.
 *
 * 키는 돈이 나가는 자격증명이다. 두 가지를 지킨다.
 *   하나, 암호문으로 저장한다. DB 를 들여다봐도 키가 그대로 보이지 않는다.
 *   둘,  화면으로 되돌려 주지 않는다. 넣었는지와 끝 네 자리만 알려 준다.
 * 키로 바깥을 부르는 것은 서버다 — 화면으로 내려가면 그 순간 새어 나간다.
 *
 * 암호 열쇠는 GW_AI_KEY_SECRET 으로 준다. 안 주면 기본값으로 도는데,
 * 그 상태로 운영에 올리면 암호화한 뜻이 없다.
 */
@RestController
@RequestMapping("/api/my/ai")
public class MyAiKeyController {

    /** 화면에서 고를 수 있는 업체 */
    private static final List<String> PROVIDERS = List.of("chatgpt", "gemini", "claude");

    private final AuthService auth;
    private final JdbcTemplate jdbc;
    private final TextEncryptor crypto;

    public MyAiKeyController(AuthService auth, JdbcTemplate jdbc,
                             @Value("${gw.ai.key-secret:gw-demo-ai-key}") String secret) {
        this.auth = auth;
        this.jdbc = jdbc;
        // salt 는 고정값이어야 같은 키로 다시 읽을 수 있다
        this.crypto = Encryptors.text(secret, "6777656d6f6169");
    }

    /** 업체별로 넣었는지와 끝 네 자리 */
    @GetMapping
    public List<Map<String, Object>> list(HttpServletRequest http) {
        String empNo = auth.require(http).empNo();
        Map<String, String> saved = new LinkedHashMap<>();
        for (Map<String, Object> r : jdbc.queryForList(
                "select provider, api_key from gw_ai_key where emp_no = ?", empNo)) {
            saved.put(String.valueOf(r.get("provider")), String.valueOf(r.get("api_key")));
        }
        return PROVIDERS.stream().map((p) -> {
            String enc = saved.get(p);
            String tail = "";
            if (enc != null) {
                try {
                    String plain = crypto.decrypt(enc);
                    tail = plain.length() <= 4 ? plain : plain.substring(plain.length() - 4);
                } catch (Exception e) {
                    tail = "????";   // 열쇠가 바뀌면 못 읽는다. 다시 넣어야 한다
                }
            }
            return Map.<String, Object>of("provider", p, "saved", enc != null, "tail", tail);
        }).toList();
    }

    public String openAiKey(String empNo) {
        String encrypted = jdbc.queryForList("select api_key from gw_ai_key where emp_no=? and provider='chatgpt'",
                String.class, empNo).stream().findFirst()
                .orElseThrow(() -> new IllegalArgumentException("내 정보에서 ChatGPT API 키를 등록하세요."));
        try {
            return crypto.decrypt(encrypted);
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("내 정보에서 ChatGPT API 키를 다시 저장하세요.");
        }
    }

    public record Key(String provider, String apiKey) {
    }

    @PostMapping("/save")
    public Map<String, String> save(@RequestBody Key req, HttpServletRequest http) {
        String empNo = auth.require(http).empNo();
        String provider = trim(req.provider()).toLowerCase();
        if (!PROVIDERS.contains(provider)) {
            throw new IllegalArgumentException("그런 업체가 없습니다.");
        }
        String key = trim(req.apiKey());
        if (key.length() < 8) {
            throw new IllegalArgumentException("키가 너무 짧습니다.");
        }
        jdbc.update("""
                insert into gw_ai_key (emp_no, provider, api_key) values (?, ?, ?)
                on conflict (emp_no, provider) do update
                   set api_key = excluded.api_key, updated_at = now()
                """, empNo, provider, crypto.encrypt(key));
        return Map.of("message", "키를 저장했습니다.");
    }

    @PostMapping("/{provider}/delete")
    public Map<String, String> remove(@PathVariable String provider, HttpServletRequest http) {
        jdbc.update("delete from gw_ai_key where emp_no = ? and provider = ?",
                auth.require(http).empNo(), trim(provider).toLowerCase());
        return Map.of("message", "키를 지웠습니다.");
    }

    private static String trim(String v) {
        return v == null ? "" : v.trim();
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
