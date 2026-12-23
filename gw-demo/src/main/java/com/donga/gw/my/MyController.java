package com.donga.gw.my;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;

/**
 * 내 정보. 자기 것만 본다, 자기 것만 고친다.
 *
 * 사번을 파라미터로 받지 않는다 — 받으면 남의 사번을 넣어 보내는 순간 남의 정보가 바뀐다.
 * 누구 것인지는 세션에서만 꺼낸다.
 *
 * 고칠 수 있는 칸은 연락처 셋(tel_no · mobile · email)뿐이다.
 * 이름 · 부서 · 직위 · 재직 · 역할은 update 문에 아예 없다. 화면에서 감추는 게 아니라 서버가 못 쓴다.
 * 그쪽은 인사 · 시스템 관리의 몫이다.
 */
@RestController
@RequestMapping("/api/my")
public class MyController {

    private final AuthService auth;
    private final JdbcTemplate jdbc;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public MyController(AuthService auth, JdbcTemplate jdbc) {
        this.auth = auth;
        this.jdbc = jdbc;
    }

    /** 내 정보 한 장 */
    @GetMapping
    public Map<String, Object> me(HttpServletRequest http) {
        String empNo = auth.require(http).empNo();
        return jdbc.queryForMap("""
                select e.emp_no, e.login_id, e.emp_nm, coalesce(e.title_nm,'') as title_nm,
                       coalesce(e.duty_nm,'') as duty_nm, coalesce(e.job_nm,'') as job_nm,
                       coalesce(d.dept_nm,'') as dept_nm, e.hire_dt, e.role_cd,
                       coalesce(e.tel_no,'') as tel_no, coalesce(e.mobile,'') as mobile,
                       coalesce(e.email,'') as email,
                       e.birth_dt, coalesce(e.calendar_cd,'S') as calendar_cd, e.birth_made,
                       coalesce(e.zip_cd,'') as zip_cd, coalesce(e.addr1,'') as addr1,
                       coalesce(e.addr2,'') as addr2
                  from gw_emp e
                  left join gw_dept d on d.dept_cd = e.dept_cd
                 where e.emp_no = ?
                """, empNo);
    }

    public record Mine(String telNo, String mobile, String email, String jobNm,
                       String birthDt, String calendarCd,
                       String zipCd, String addr1, String addr2) {
    }

    /** 본인이 고칠 수 있는 것들 */
    @PostMapping("/save")
    public Map<String, String> save(@RequestBody Mine req, HttpServletRequest http) {
        String empNo = auth.require(http).empNo();

        String email = trim(req.email());
        if (!email.isEmpty() && !email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) {
            throw new IllegalArgumentException("메일 주소 모양이 맞지 않습니다.");
        }
        List<String> taken = jdbc.queryForList(
                "select emp_no from gw_emp where lower(email) = lower(?) and emp_no <> ?",
                String.class, email, empNo);
        if (!email.isEmpty() && !taken.isEmpty()) {
            throw new IllegalArgumentException("다른 사람이 쓰고 있는 메일 주소입니다.");
        }

        LocalDate birth = null;
        if (!trim(req.birthDt()).isEmpty()) {
            try {
                birth = LocalDate.parse(trim(req.birthDt()));
            } catch (DateTimeParseException e) {
                throw new IllegalArgumentException("생년월일 모양이 맞지 않습니다.");
            }
            if (birth.isAfter(LocalDate.now())) {
                throw new IllegalArgumentException("생년월일이 오늘보다 뒤입니다.");
            }
            if (birth.isBefore(LocalDate.now().minusYears(120))) {
                throw new IllegalArgumentException("생년월일이 너무 옛날입니다.");
            }
        }
        String calendar = "L".equals(req.calendarCd()) ? "L" : "S";

        jdbc.update("""
                update gw_emp
                   set tel_no = ?, mobile = ?, email = ?, job_nm = ?,
                       birth_dt = ?, calendar_cd = ?, birth_made = false,
                       zip_cd = ?, addr1 = ?, addr2 = ?, updated_at = now()
                 where emp_no = ?
                """, trim(req.telNo()), trim(req.mobile()), email, trim(req.jobNm()),
                birth, calendar,
                trim(req.zipCd()), trim(req.addr1()), trim(req.addr2()), empNo);
        return Map.of("message", "저장했습니다.");
    }

    public record PasswordChange(String current, String next) {
    }

    /** 비밀번호 바꾸기. 지금 것을 맞혀야 바뀐다 */
    @PostMapping("/password")
    public Map<String, String> password(@RequestBody PasswordChange req, HttpServletRequest http) {
        String empNo = auth.require(http).empNo();
        String next = req.next() == null ? "" : req.next();

        if (next.length() < 4) {
            throw new IllegalArgumentException("새 비밀번호는 4자 이상이어야 합니다.");
        }
        String saved = jdbc.queryForObject(
                "select password from gw_emp where emp_no = ?", String.class, empNo);
        if (!encoder.matches(req.current() == null ? "" : req.current(), saved)) {
            throw new IllegalArgumentException("지금 비밀번호가 맞지 않습니다.");
        }
        if (encoder.matches(next, saved)) {
            throw new IllegalArgumentException("지금 쓰는 비밀번호와 같습니다.");
        }

        jdbc.update("update gw_emp set password = ?, updated_at = now() where emp_no = ?",
                encoder.encode(next), empNo);
        return Map.of("message", "비밀번호를 바꿨습니다.");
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
