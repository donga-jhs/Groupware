package com.donga.gw.ai;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * AI 지시문을 보고 고치는 창구.
 *
 * <p>지시문을 고치려고 빌드하고 서버를 내렸다 올리던 것을 없애려고 만들었다.
 * 고치면 곧바로 다음 글부터 반영된다.
 *
 * <p>관리자만 쓴다 — 지시문을 바꾸면 전 직원이 받는 문서의 문체와 규칙이 한꺼번에 달라진다.
 */
@RestController
@RequestMapping("/api/ai/prompt")
public class PromptController {

    private final JdbcTemplate jdbc;
    private final AuthService auth;
    private final PromptStore prompts;

    public PromptController(JdbcTemplate jdbc, AuthService auth, PromptStore prompts) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.prompts = prompts;
    }

    @GetMapping
    public ResponseEntity<?> list(HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        if (!admin(me)) return ResponseEntity.status(403).body(Map.of("message", "관리자만 볼 수 있습니다."));
        return ResponseEntity.ok(jdbc.queryForList("""
                select code, name, body, updated_at, updated_by from gw_ai_prompt order by code
                """));
    }

    public record Edit(String body) {}

    @PutMapping("/{code}")
    public ResponseEntity<?> save(@PathVariable String code, @RequestBody Edit input,
            HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        if (!admin(me)) return ResponseEntity.status(403).body(Map.of("message", "관리자만 고칠 수 있습니다."));
        if (input.body() == null || input.body().isBlank()) {
            // 비워 두면 AI 가 아무 규칙 없이 답해 문서가 엉망이 된다.
            return ResponseEntity.badRequest().body(Map.of("message", "지시문을 비울 수 없습니다."));
        }
        int changed = jdbc.update("""
                update gw_ai_prompt set body = ?, updated_at = now(), updated_by = ? where code = ?
                """, input.body().trim(), me.loginId(), code);
        if (changed == 0) return ResponseEntity.status(404).body(Map.of("message", "없는 지시문입니다."));
        prompts.reload();
        return ResponseEntity.ok(Map.of("message", "저장했습니다. 다음 글부터 반영됩니다."));
    }

    /** 관리자 판정은 다른 화면과 같은 방식을 쓴다 — 아이디가 아니라 역할 코드를 본다. */
    @GetMapping("/setting")
    public ResponseEntity<?> settings(HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        if (!admin(me)) return ResponseEntity.status(403).body(Map.of("message", "관리자만 볼 수 있습니다."));
        return ResponseEntity.ok(jdbc.queryForList("""
                select code, name, value, note, updated_at, updated_by from gw_ai_setting order by code
                """));
    }

    public record SettingEdit(String value) {}

    /**
     * 설정값을 고친다.
     *
     * <p>모델 이름과 분량·제한 시간은 장비가 바뀌면 같이 바뀐다. GPU 가 들어오면 여기서 고친다.
     * 값이 잘못 적혀 있어도 읽는 쪽이 코드의 기본값으로 돌아가므로 서버가 멈추지는 않는다.
     */
    @PutMapping("/setting/{code}")
    public ResponseEntity<?> saveSetting(@PathVariable String code, @RequestBody SettingEdit input,
            HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        if (!admin(me)) return ResponseEntity.status(403).body(Map.of("message", "관리자만 고칠 수 있습니다."));
        if (input.value() == null || input.value().isBlank() || input.value().length() > 300) {
            return ResponseEntity.badRequest().body(Map.of("message", "값을 확인해 주세요."));
        }
        int changed = jdbc.update("""
                update gw_ai_setting set value = ?, updated_at = now(), updated_by = ? where code = ?
                """, input.value().trim(), me.loginId(), code);
        if (changed == 0) return ResponseEntity.status(404).body(Map.of("message", "없는 설정입니다."));
        prompts.reload();
        return ResponseEntity.ok(Map.of("message", "저장했습니다. 다음 글부터 반영됩니다."));
    }

    private boolean admin(AuthService.LoginUser me) {
        return "ADMIN".equals(me.roleCd());
    }
}
