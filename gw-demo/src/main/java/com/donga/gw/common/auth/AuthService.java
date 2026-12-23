package com.donga.gw.common.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Optional;

interface EmpRepository extends JpaRepository<Emp, String> {
    Optional<Emp> findByLoginId(String loginId);

    @Query("select e from Emp e where e.retireYn = 'N' order by e.deptCd, e.empNo")
    List<Emp> findWorking();
}

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    public static final String SESSION_KEY = "LOGIN_USER";

    private final EmpRepository repo;
    private final JdbcTemplate jdbc;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public AuthService(EmpRepository repo, JdbcTemplate jdbc) {
        this.repo = repo;
        this.jdbc = jdbc;
    }

    /**
     * 처음 뜰 때 평문으로 들어 있는 비밀번호를 BCrypt 로 바꾼다.
     * 시드 SQL 에 해시를 박아 두면 그 값이 무엇인지 아무도 확신하지 못하므로
     * 평문으로 넣고 여기서 한 번 바꾼다. 평문은 DB 에 남지 않는다.
     */
    @Bean
    ApplicationRunner encodeSeedPasswords() {
        return args -> {
            List<Map<String, Object>> rows = jdbc.queryForList(
                    "select emp_no, password from gw_emp where password not like '$2%'");
            for (Map<String, Object> r : rows) {
                jdbc.update("update gw_emp set password = ?, updated_at = now() where emp_no = ?",
                        encoder.encode(String.valueOf(r.get("password"))), r.get("emp_no"));
            }
            if (!rows.isEmpty()) {
                log.info("비밀번호 {}건을 BCrypt 로 저장했습니다", rows.size());
            }
        };
    }

    public record LoginUser(String empNo, String loginId, String empNm,
                            String deptCd, String deptNm, String titleNm,
                            String roleCd) implements java.io.Serializable {
    }

    @Transactional
    public LoginUser login(String loginId, String password, HttpServletRequest request) {
        String id = loginId == null ? "" : loginId.trim().toLowerCase();
        Emp emp = repo.findByLoginId(id).orElse(null);

        boolean ok = emp != null
                && !emp.isRetired()
                && encoder.matches(password == null ? "" : password, emp.getPassword());

        jdbc.update("insert into gw_login_hist (login_id, result_cd, ip) values (?, ?, ?)",
                id, ok ? "OK" : "FAIL", request.getRemoteAddr());

        if (!ok) {
            throw new IllegalArgumentException("아이디 또는 비밀번호가 맞지 않습니다.");
        }

        LoginUser user = toUser(emp);
        HttpSession session = request.getSession(true);
        request.changeSessionId();
        session.setAttribute(SESSION_KEY, user);
        return user;
    }

    public void logout(HttpServletRequest request) {
        HttpSession s = request.getSession(false);
        if (s != null) {
            s.invalidate();
        }
    }

    public LoginUser current(HttpServletRequest request) {
        HttpSession s = request.getSession(false);
        return s == null ? null : (LoginUser) s.getAttribute(SESSION_KEY);
    }

    public LoginUser require(HttpServletRequest request) {
        LoginUser u = current(request);
        if (u == null) {
            throw new NotLoggedIn();
        }
        return u;
    }

    public LoginUser toUser(Emp e) {
        String deptNm = e.getDeptCd() == null ? "" : deptName(e.getDeptCd());
        return new LoginUser(e.getEmpNo(), e.getLoginId(), e.getEmpNm(),
                e.getDeptCd(), deptNm, e.getTitleNm(), e.getRoleCd());
    }

    private String deptName(String deptCd) {
        List<String> n = jdbc.queryForList(
                "select dept_nm from gw_dept where dept_cd = ?", String.class, deptCd);
        return n.isEmpty() ? "" : n.get(0);
    }

    /** 결재선·참조자 고르기에 쓰는 재직자 목록 */
    public List<LoginUser> working() {
        return repo.findWorking().stream().map(this::toUser).toList();
    }

    /** 로그인한 사람이 볼 수 있는 메뉴 */
    public List<Map<String, Object>> menus(String roleCd) {
        return jdbc.queryForList("""
                select m.menu_cd, m.menu_nm, m.url, m.icon
                  from gw_menu m
                  join gw_menu_auth a on a.menu_cd = m.menu_cd and a.role_cd = ?
                 where m.use_yn = 'Y' and a.read_yn = 'Y'
                 order by m.sort_no
                """, roleCd);
    }

    public static class NotLoggedIn extends RuntimeException {
        public NotLoggedIn() {
            super("로그인이 필요합니다.");
        }
    }
}
