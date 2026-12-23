package com.donga.gw.common.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/**
 * 서버에서 거는 권한 검사.
 *
 * 메뉴를 화면에서 감추는 것만으로는 막히지 않는다. 주소를 직접 치면 그대로 열린다.
 * 그래서 메뉴마다 담당 API 경로(gw_menu.api_pattern)를 적어 두고,
 * 요청이 올 때마다 그 메뉴를 볼 권한이 있는지 gw_menu_auth 를 본다.
 *
 *   읽기(GET)      → read_yn = 'Y'
 *   쓰기(그 외)    → write_yn = 'Y'
 *
 * 어느 메뉴도 책임지지 않는 경로는 로그인만 확인하고 통과시킨다.
 */
@Component
public class MenuAuthInterceptor implements HandlerInterceptor {

    /** 로그인 없이 열어 두는 곳 */
    private static final List<String> OPEN = List.of(
            "/api/auth/login", "/api/auth/logout", "/api/auth/me");

    private final AuthService auth;
    private final JdbcTemplate jdbc;
    private final AntPathMatcher matcher = new AntPathMatcher();

    public MenuAuthInterceptor(AuthService auth, JdbcTemplate jdbc) {
        this.auth = auth;
        this.jdbc = jdbc;
    }

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) throws Exception {
        String path = req.getRequestURI();

        // Collabora 가 되돌려 보내는 호출. 자기 토큰으로 돈다
        if (path.startsWith("/wopi/")) {
            return true;
        }
        if (!path.startsWith("/api/") || OPEN.contains(path)) {
            return true;
        }

        AuthService.LoginUser user = auth.current(req);
        if (user == null) {
            return deny(res, 401, "로그인이 필요합니다.");
        }

        boolean write = !"GET".equalsIgnoreCase(req.getMethod());
        List<Map<String, Object>> owners = ownersOf(path);
        if (owners.isEmpty()) {
            return true;    // 어느 메뉴도 책임지지 않는 공용 호출
        }

        for (Map<String, Object> m : owners) {
            if (allowed(user.roleCd(), String.valueOf(m.get("menu_cd")), write)) {
                return true;
            }
        }

        String nm = String.valueOf(owners.get(0).get("menu_nm"));
        return deny(res, 403, "[" + nm + "] 권한이 없습니다.");
    }

    /** 이 경로를 책임지는 메뉴들 */
    private List<Map<String, Object>> ownersOf(String path) {
        return jdbc.queryForList(
                "select menu_cd, menu_nm, api_pattern from gw_menu"
                        + " where use_yn = 'Y' and api_pattern is not null")
                .stream()
                .filter(m -> matcher.match(String.valueOf(m.get("api_pattern")), path))
                .toList();
    }

    private boolean allowed(String roleCd, String menuCd, boolean write) {
        List<String> yn = jdbc.queryForList(
                "select " + (write ? "write_yn" : "read_yn")
                        + " from gw_menu_auth where role_cd = ? and menu_cd = ?",
                String.class, roleCd, menuCd);
        return !yn.isEmpty() && "Y".equals(yn.get(0));
    }

    private boolean deny(HttpServletResponse res, int status, String message) throws Exception {
        res.setStatus(status);
        res.setContentType("application/json;charset=UTF-8");
        res.getOutputStream().write(
                ("{\"message\":\"" + message + "\"}").getBytes(StandardCharsets.UTF_8));
        return false;
    }
}
