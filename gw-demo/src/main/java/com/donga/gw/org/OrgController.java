package com.donga.gw.org;

import com.donga.gw.common.excel.ExcelWriter;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 조직도. 부서 트리와 부서별 사람.
 *
 * 결재선·참조자·쪽지 받는 사람 — 사람을 고르는 자리는 전부 여기를 쓴다.
 * 화면마다 사람 목록을 따로 만들면 부서가 바뀔 때 전부 틀어진다.
 */
@RestController
@RequestMapping("/api/org")
public class OrgController {

    private final JdbcTemplate jdbc;

    public OrgController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** 부서 트리. 사람 수까지 세어서 준다 */
    @GetMapping("/tree")
    public List<Map<String, Object>> tree() {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select d.dept_cd, d.dept_nm, d.up_dept_cd, d.sort_no,
                       coalesce(h.emp_nm, '') as head_nm,
                       (select count(*) from gw_emp e
                         where e.dept_cd = d.dept_cd and e.retire_yn = 'N') as emp_cnt
                  from gw_dept d
                  left join gw_emp h on h.emp_no = d.head_emp_no
                 where d.use_yn = 'Y'
                 order by d.sort_no, d.dept_cd
                """);

        Map<String, Map<String, Object>> byCd = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) {
            Map<String, Object> node = new LinkedHashMap<>(r);
            node.put("children", new ArrayList<Map<String, Object>>());
            byCd.put(String.valueOf(r.get("dept_cd")), node);
        }

        List<Map<String, Object>> roots = new ArrayList<>();
        for (Map<String, Object> node : byCd.values()) {
            Object up = node.get("up_dept_cd");
            Map<String, Object> parent = up == null ? null : byCd.get(String.valueOf(up));
            if (parent == null) {
                roots.add(node);
            } else {
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> kids = (List<Map<String, Object>>) parent.get("children");
                kids.add(node);
            }
        }
        return roots;
    }

    /**
     * 사람 찾기.
     * deptCd 를 주면 그 부서(아래 부서 포함), q 를 주면 이름·아이디·부서명으로 찾는다.
     * 둘 다 없으면 재직자 전부.
     */
    @GetMapping("/emps")
    public List<Map<String, Object>> emps(@RequestParam(required = false) String deptCd,
                                          @RequestParam(required = false) String q,
                                          @RequestParam(defaultValue = "true") boolean withSub) {
        StringBuilder sql = new StringBuilder("""
                select e.emp_no, e.login_id, e.emp_nm, coalesce(e.title_nm,'') as title_nm,
                       coalesce(e.duty_nm,'') as duty_nm,
                       e.dept_cd, coalesce(d.dept_nm,'') as dept_nm,
                       coalesce(e.email,'') as email, coalesce(e.tel_no,'') as tel_no,
                       coalesce(e.mobile,'') as mobile, e.hire_dt, e.role_cd
                  from gw_emp e
                  left join gw_dept d on d.dept_cd = e.dept_cd
                 where e.retire_yn = 'N'
                """);
        List<Object> args = new ArrayList<>();

        if (deptCd != null && !deptCd.isBlank()) {
            if (withSub) {
                // 상위 부서를 고르면 아래 부서 사람까지 보여 준다
                sql.append("""
                          and e.dept_cd in (
                              with recursive sub as (
                                  select dept_cd from gw_dept where dept_cd = ?
                                  union all
                                  select c.dept_cd from gw_dept c join sub s on c.up_dept_cd = s.dept_cd
                              ) select dept_cd from sub)
                        """);
            } else {
                sql.append(" and e.dept_cd = ? ");
            }
            args.add(deptCd);
        }

        if (q != null && !q.isBlank()) {
            // 대소문자를 가리지 않는다
            sql.append(" and (lower(e.emp_nm) like lower(?) or lower(e.login_id) like lower(?)"
                    + " or lower(coalesce(d.dept_nm,'')) like lower(?)) ");
            String like = "%" + q.trim() + "%";
            args.add(like);
            args.add(like);
            args.add(like);
        }

        sql.append("""
                 order by coalesce(array_position(array['회장','부회장','사장','부사장','전무','상무','이사','부장','차장','과장','대리','주임','사원'], e.title_nm), 99),
                          e.title_nm nulls last,
                          coalesce(array_position(array['대표이사','본부장','실장','부서장','팀장','파트장'], e.duty_nm), 99),
                          e.duty_nm nulls last, e.emp_nm, e.emp_no
                """);
        return jdbc.queryForList(sql.toString(), args.toArray());
    }

    /** 사원 목록을 엑셀로 */
    @GetMapping("/emps/excel")
    public ResponseEntity<byte[]> empsExcel(@RequestParam(required = false) String deptCd,
                                            @RequestParam(required = false) String q,
                                            @RequestParam(defaultValue = "true") boolean withSub) {
        List<Map<String, Object>> rows = emps(deptCd, q, withSub);
        byte[] body = ExcelWriter.write("조직도 — 사원 목록", List.of(
                new ExcelWriter.Col("emp_no", "사번", 10),
                new ExcelWriter.Col("emp_nm", "이름", 12),
                new ExcelWriter.Col("title_nm", "직위", 10),
                new ExcelWriter.Col("dept_nm", "부서", 16),
                new ExcelWriter.Col("login_id", "아이디", 12),
                new ExcelWriter.Col("email", "메일", 24),
                new ExcelWriter.Col("tel_no", "내선", 16),
                new ExcelWriter.Col("mobile", "휴대전화", 16),
                new ExcelWriter.Col("hire_dt", "입사일", 13)), rows);
        return ExcelWriter.download("조직도.xlsx", body);
    }

    /** 사람 한 명 */
    @GetMapping("/emps/{empNo}")
    public Map<String, Object> emp(@PathVariable String empNo) {
        return jdbc.queryForMap("""
                select e.emp_no, e.login_id, e.emp_nm, coalesce(e.title_nm,'') as title_nm,
                       coalesce(e.duty_nm,'') as duty_nm,
                       e.dept_cd, coalesce(d.dept_nm,'') as dept_nm,
                       coalesce(e.email,'') as email, coalesce(e.tel_no,'') as tel_no,
                       coalesce(e.mobile,'') as mobile, e.hire_dt, e.role_cd
                  from gw_emp e
                  left join gw_dept d on d.dept_cd = e.dept_cd
                 where e.emp_no = ?
                """, empNo);
    }
}
