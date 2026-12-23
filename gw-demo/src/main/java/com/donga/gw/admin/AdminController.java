package com.donga.gw.admin;

import com.donga.gw.common.Directory;
import com.donga.gw.common.SettingService;
import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import com.donga.gw.common.excel.ExcelWriter;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 시스템 관리. 메뉴·권한, 공통코드, 사용자.
 *
 * 이 세 가지를 화면에서 못 고치면 운영 때마다 개발자를 불러야 한다.
 * 권한 검사는 MenuAuthInterceptor 가 gw_menu.api_pattern 으로 건다.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final JdbcTemplate jdbc;
    private final Directory directory;
    private final SettingService settings;
    private final AuthService auth;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public AdminController(JdbcTemplate jdbc, Directory directory,
                           SettingService settings, AuthService auth) {
        this.jdbc = jdbc;
        this.directory = directory;
        this.settings = settings;
        this.auth = auth;
    }

    // ───────────────────────────────── 환경설정

    /** 비밀값은 뒤 4자리만 내려간다 */
    @GetMapping("/setting/list")
    public List<Map<String, Object>> settings() {
        return settings.list();
    }

    @PostMapping("/setting/save")
    @Transactional
    public Map<String, Object> saveSetting(@RequestBody Map<String, Object> req,
                                           HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        settings.save(str(req, "setting_cd"), str(req, "setting_val"), me.loginId());
        return Map.of("result", "ok");
    }

    // ───────────────────────────────── 메뉴 · 권한

    @GetMapping("/menu/roles")
    public List<Map<String, Object>> roles() {
        return jdbc.queryForList("select role_cd, role_nm from gw_role order by sort_no");
    }

    /** 메뉴 한 줄마다 역할별 읽기·쓰기를 같이 준다 */
    @GetMapping("/menu/list")
    public List<Map<String, Object>> menus() {
        return jdbc.queryForList("""
                select m.menu_cd, m.menu_nm, m.up_menu_cd, coalesce(m.url,'') as url,
                       coalesce(m.icon,'') as icon, m.sort_no, m.use_yn,
                       coalesce(m.api_pattern,'') as api_pattern,
                       coalesce((select string_agg(a.role_cd || ':' || a.read_yn || a.write_yn, ',' order by a.role_cd)
                                   from gw_menu_auth a where a.menu_cd = m.menu_cd), '') as auths
                  from gw_menu m
                 order by m.sort_no, m.menu_cd
                """);
    }

    @PostMapping("/menu/save")
    @Transactional
    public Map<String, Object> saveMenu(@RequestBody Map<String, Object> req) {
        String menuCd = str(req, "menu_cd");
        int n = jdbc.update("""
                update gw_menu set menu_nm = ?, url = nullif(?, ''), icon = nullif(?, ''),
                       sort_no = ?, use_yn = ?, api_pattern = nullif(?, '')
                 where menu_cd = ?
                """,
                str(req, "menu_nm"), str(req, "url"), str(req, "icon"),
                num(req, "sort_no"), str(req, "use_yn"), str(req, "api_pattern"), menuCd);
        if (n == 0) {
            jdbc.update("""
                    insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no, use_yn, api_pattern)
                    values (?, ?, nullif(?, ''), nullif(?, ''), nullif(?, ''), ?, ?, nullif(?, ''))
                    """,
                    menuCd, str(req, "menu_nm"), str(req, "up_menu_cd"), str(req, "url"),
                    str(req, "icon"), num(req, "sort_no"), str(req, "use_yn"), str(req, "api_pattern"));
        }
        return Map.of("result", "ok", "menu_cd", menuCd);
    }

    /** 체크 하나를 켜고 끈다 */
    @PostMapping("/menu/auth")
    @Transactional
    public Map<String, Object> saveAuth(@RequestBody Map<String, Object> req) {
        jdbc.update("""
                insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn) values (?, ?, ?, ?)
                on conflict (role_cd, menu_cd) do update set read_yn = excluded.read_yn,
                                                             write_yn = excluded.write_yn
                """,
                str(req, "role_cd"), str(req, "menu_cd"),
                str(req, "read_yn"), str(req, "write_yn"));
        return Map.of("result", "ok");
    }

    // ───────────────────────────────── 공통코드

    @GetMapping("/code/groups")
    public List<Map<String, Object>> codeGroups() {
        return jdbc.queryForList("""
                select g.group_cd, g.group_nm, coalesce(g.remark,'') as remark, g.use_yn,
                       (select count(*) from gw_code c where c.group_cd = g.group_cd) as code_cnt
                  from gw_code_group g
                 order by g.group_cd
                """);
    }

    @GetMapping("/code/list")
    public List<Map<String, Object>> codes(@RequestParam String groupCd) {
        return jdbc.queryForList("""
                select group_cd, code_cd, code_nm, sort_no, use_yn, coalesce(etc1,'') as etc1
                  from gw_code where group_cd = ? order by sort_no, code_cd
                """, groupCd);
    }

    @PostMapping("/code/group/save")
    @Transactional
    public Map<String, Object> saveGroup(@RequestBody Map<String, Object> req) {
        String useYn = str(req, "use_yn");
        jdbc.update("""
                insert into gw_code_group (group_cd, group_nm, remark, use_yn) values (?, ?, nullif(?,''), ?)
                on conflict (group_cd) do update set group_nm = excluded.group_nm,
                                                     remark = excluded.remark,
                                                     use_yn = excluded.use_yn
                """,
                str(req, "group_cd"), str(req, "group_nm"), str(req, "remark"),
                useYn.isBlank() ? "Y" : useYn);
        return Map.of("result", "ok");
    }

    @PostMapping("/code/save")
    @Transactional
    public Map<String, Object> saveCode(@RequestBody Map<String, Object> req) {
        String useYn = str(req, "use_yn");
        jdbc.update("""
                insert into gw_code (group_cd, code_cd, code_nm, sort_no, use_yn, etc1)
                values (?, ?, ?, ?, ?, nullif(?,''))
                on conflict (group_cd, code_cd) do update set code_nm = excluded.code_nm,
                                                              sort_no = excluded.sort_no,
                                                              use_yn  = excluded.use_yn,
                                                              etc1    = excluded.etc1
                """,
                str(req, "group_cd"), str(req, "code_cd"), str(req, "code_nm"),
                num(req, "sort_no"), useYn.isBlank() ? "Y" : useYn, str(req, "etc1"));
        return Map.of("result", "ok");
    }

    @DeleteMapping("/code/{groupCd}/{codeCd}")
    @Transactional
    public Map<String, Object> deleteCode(@PathVariable String groupCd, @PathVariable String codeCd) {
        jdbc.update("delete from gw_code where group_cd = ? and code_cd = ?", groupCd, codeCd);
        return Map.of("result", "ok");
    }

    // ───────────────────────────────── 사용자

    @GetMapping("/user/list")
    public List<Map<String, Object>> users() {
        return jdbc.queryForList("""
                select e.emp_no, e.login_id, e.emp_nm, coalesce(e.title_nm,'') as title_nm,
                       e.dept_cd, coalesce(d.dept_nm,'') as dept_nm, e.role_cd,
                       e.retire_yn, coalesce(e.email,'') as email, e.hire_dt,
                       (select max(h.logged_at) from gw_login_hist h
                         where h.login_id = e.login_id and h.result_cd = 'OK') as last_login
                  from gw_emp e
                  left join gw_dept d on d.dept_cd = e.dept_cd
                 order by d.sort_no, e.emp_no
                """);
    }

    @GetMapping("/user/depts")
    public List<Map<String, Object>> depts() {
        return jdbc.queryForList(
                "select dept_cd, dept_nm from gw_dept where use_yn = 'Y' order by sort_no");
    }

    /** 사용자 목록을 엑셀로 */
    @GetMapping("/user/excel")
    public ResponseEntity<byte[]> usersExcel() {
        byte[] body = ExcelWriter.write("사용자 목록", List.of(
                new ExcelWriter.Col("emp_no", "사번", 10),
                new ExcelWriter.Col("login_id", "아이디", 12),
                new ExcelWriter.Col("emp_nm", "이름", 12),
                new ExcelWriter.Col("title_nm", "직위", 10),
                new ExcelWriter.Col("dept_nm", "부서", 16),
                new ExcelWriter.Col("role_cd", "역할", 10),
                new ExcelWriter.Col("retire_yn", "퇴사", 8),
                new ExcelWriter.Col("email", "메일", 24),
                new ExcelWriter.Col("hire_dt", "입사일", 13),
                new ExcelWriter.Col("last_login", "마지막 접속", 19)), users());
        return ExcelWriter.download("사용자목록.xlsx", body);
    }

    /** 접속 이력을 엑셀로 */
    @GetMapping("/user/login-hist/excel")
    public ResponseEntity<byte[]> histExcel(@RequestParam(defaultValue = "1000") int limit) {
        byte[] body = ExcelWriter.write("접속 이력", List.of(
                new ExcelWriter.Col("login_id", "아이디", 12),
                new ExcelWriter.Col("emp_nm", "이름", 12),
                new ExcelWriter.Col("result_cd", "결과", 10),
                new ExcelWriter.Col("ip", "IP", 18),
                new ExcelWriter.Col("logged_at", "시각", 19)), loginHist(limit));
        return ExcelWriter.download("접속이력.xlsx", body);
    }

    @PostMapping("/user/save")
    @Transactional
    public Map<String, Object> saveUser(@RequestBody Map<String, Object> req) {
        jdbc.update("""
                update gw_emp set emp_nm = ?, title_nm = nullif(?,''), dept_cd = nullif(?,''),
                       role_cd = ?, retire_yn = ?, email = nullif(?,''), updated_at = now()
                 where emp_no = ?
                """,
                str(req, "emp_nm"), str(req, "title_nm"), str(req, "dept_cd"),
                str(req, "role_cd"), str(req, "retire_yn"), str(req, "email"),
                str(req, "emp_no"));
        directory.clear();
        return Map.of("result", "ok");
    }

    /** 비밀번호 초기화. 1234 로 되돌리고 BCrypt 로 저장한다 */
    @PostMapping("/user/{empNo}/reset-password")
    @Transactional
    public Map<String, Object> resetPassword(@PathVariable String empNo) {
        jdbc.update("update gw_emp set password = ?, updated_at = now() where emp_no = ?",
                encoder.encode("1234"), empNo);
        return Map.of("result", "ok", "message", "1234 로 되돌렸습니다.");
    }

    /** 누가 언제 들어왔는지 */
    @GetMapping("/user/login-hist")
    public List<Map<String, Object>> loginHist(@RequestParam(defaultValue = "50") int limit) {
        return jdbc.queryForList("""
                select h.login_id, coalesce(e.emp_nm, '') as emp_nm, h.result_cd,
                       coalesce(h.ip,'') as ip, h.logged_at
                  from gw_login_hist h
                  left join gw_emp e on e.login_id = h.login_id
                 order by h.hist_id desc limit ?
                """, limit);
    }

    private static String str(Map<String, Object> m, String k) {
        Object v = m.get(k);
        return v == null ? "" : String.valueOf(v);
    }

    private static int num(Map<String, Object> m, String k) {
        Object v = m.get(k);
        if (v instanceof Number n) {
            return n.intValue();
        }
        try {
            return Integer.parseInt(String.valueOf(v));
        } catch (RuntimeException e) {
            return 0;
        }
    }
}
