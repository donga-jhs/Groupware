package com.donga.gw.common;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 사람 이름을 화면 표기로 바꿔 준다.
 *
 * 전에는 자바 소스에 7명이 박혀 있었다. 지금은 gw_emp 를 본다.
 * 사람을 더 넣거나 부서를 옮기면 소스를 고치지 않아도 화면이 따라간다.
 */
@Service
public class Directory {

    private final JdbcTemplate jdbc;
    private volatile Map<String, String> cache = Map.of();
    private volatile long loadedAt = 0;

    public Directory(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** 홍길동 사원 (전산팀) */
    public String label(String loginId) {
        if (loginId == null || loginId.isBlank()) {
            return "";
        }
        return map().getOrDefault(loginId, loginId);
    }

    private Map<String, String> map() {
        // 조직은 자주 바뀌지 않는다. 30초만 들고 있는다.
        if (System.currentTimeMillis() - loadedAt < 30_000 && !cache.isEmpty()) {
            return cache;
        }
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select e.login_id, e.emp_nm, coalesce(e.title_nm, '') as title_nm,
                       coalesce(d.dept_nm, '') as dept_nm
                  from gw_emp e
                  left join gw_dept d on d.dept_cd = e.dept_cd
                """);
        Map<String, String> m = new HashMap<>();
        for (Map<String, Object> r : rows) {
            String dept = String.valueOf(r.get("dept_nm"));
            String label = (r.get("emp_nm") + " " + r.get("title_nm")).trim();
            m.put(String.valueOf(r.get("login_id")),
                    dept.isBlank() ? label : label + " (" + dept + ")");
        }
        cache = Map.copyOf(m);
        loadedAt = System.currentTimeMillis();
        return cache;
    }

    public void clear() {
        loadedAt = 0;
    }
}
