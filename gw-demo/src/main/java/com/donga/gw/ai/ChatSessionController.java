package com.donga.gw.ai;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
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

/**
 * AI 대화 세션.
 *
 * <p>창을 닫으면 대화가 사라져 어제 무엇을 물었는지 알 길이 없었다.
 * 왼쪽에 지난 대화를 목록으로 두고 고르게 하려고 서버에 남긴다.
 */
@RestController
@RequestMapping("/api/ai/chats")
public class ChatSessionController {

    private static final int TITLE_LIMIT = 60;

    private final JdbcTemplate jdbc;
    private final AuthService auth;

    public ChatSessionController(JdbcTemplate jdbc, AuthService auth) {
        this.jdbc = jdbc;
        this.auth = auth;
    }

    public record NewTurn(String role, String content, Long reportId) {}

    /** 지난 대화 목록. 최근에 쓴 것이 위로 온다. */
    @GetMapping
    public ResponseEntity<?> list(HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        return ResponseEntity.ok(jdbc.queryForList("""
                select id, title, updated_at from gw_ai_chat
                 where login_id = ? order by updated_at desc limit 50
                """, me.loginId()));
    }

    /** 새 대화를 연다. 제목은 첫 질문에서 딴다. */
    @PostMapping
    public ResponseEntity<?> open(@RequestBody Map<String, String> input, HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        String first = input.getOrDefault("title", "").trim();
        String title = first.isBlank() ? "새 대화"
                : first.length() > TITLE_LIMIT ? first.substring(0, TITLE_LIMIT) : first;
        Long id = jdbc.queryForObject(
                "insert into gw_ai_chat (login_id, title) values (?, ?) returning id",
                Long.class, me.loginId(), title.replace("\n", " "));
        return ResponseEntity.ok(Map.of("id", id, "title", title));
    }

    /** 대화 안의 주고받은 내용 */
    @GetMapping("/{id}")
    public ResponseEntity<?> turns(@PathVariable long id, HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        if (!mine(id, me.loginId())) return ResponseEntity.status(404).body(Map.of("message", "없는 대화입니다."));
        return ResponseEntity.ok(jdbc.queryForList("""
                select id, role, content, report_id from gw_ai_chat_turn
                 where chat_id = ? order by id
                """, id));
    }

    /** 한 마디를 더한다. 사용자가 쓴 것과 AI 가 답한 것을 따로 넣는다. */
    @PostMapping("/{id}/turns")
    public ResponseEntity<?> add(@PathVariable long id, @RequestBody NewTurn input, HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        if (!mine(id, me.loginId())) return ResponseEntity.status(404).body(Map.of("message", "없는 대화입니다."));
        jdbc.update("insert into gw_ai_chat_turn (chat_id, role, content, report_id) values (?, ?, ?, ?)",
                id, "ai".equals(input.role()) ? "ai" : "user",
                input.content() == null ? "" : input.content(), input.reportId());
        jdbc.update("update gw_ai_chat set updated_at = now() where id = ?", id);
        return ResponseEntity.noContent().build();
    }

    /** 대화를 통째로 지운다. 그 안의 내용도 같이 지워진다. */
    @DeleteMapping("/{id}")
    public ResponseEntity<?> remove(@PathVariable long id, HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));
        jdbc.update("delete from gw_ai_chat where id = ? and login_id = ?", id, me.loginId());
        return ResponseEntity.noContent().build();
    }

    private boolean mine(long id, String loginId) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "select 1 from gw_ai_chat where id = ? and login_id = ?", id, loginId);
        return !rows.isEmpty();
    }
}
