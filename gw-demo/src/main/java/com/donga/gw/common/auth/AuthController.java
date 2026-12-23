package com.donga.gw.common.auth;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    public record LoginRequest(String loginId, String password) {
    }

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody LoginRequest req, HttpServletRequest http) {
        AuthService.LoginUser u = auth.login(req.loginId(), req.password(), http);
        return Map.of("user", u, "menus", auth.menus(u.roleCd()));
    }

    @PostMapping("/logout")
    public Map<String, String> logout(HttpServletRequest http) {
        auth.logout(http);
        return Map.of("result", "ok");
    }

    /** 새로고침했을 때 로그인 상태를 되살린다 */
    @GetMapping("/me")
    public Map<String, Object> me(HttpServletRequest http) {
        AuthService.LoginUser u = auth.current(http);
        if (u == null) {
            return Map.of("user", "", "menus", List.of());
        }
        return Map.of("user", u, "menus", auth.menus(u.roleCd()));
    }

    /** 결재선·참조자에서 사람 고르기 */
    @GetMapping("/users")
    public List<AuthService.LoginUser> users() {
        return auth.working();
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public Map<String, String> badLogin(IllegalArgumentException e) {
        return Map.of("message", e.getMessage());
    }

    @ExceptionHandler(AuthService.NotLoggedIn.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public Map<String, String> notLoggedIn(AuthService.NotLoggedIn e) {
        return Map.of("message", e.getMessage());
    }
}
