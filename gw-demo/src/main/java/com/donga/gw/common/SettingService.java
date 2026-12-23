package com.donga.gw.common;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 환경설정. 바깥 API 키처럼 사람이 바꾸는 값을 담는다.
 *
 * <b>설정 파일이 아니라 DB 에 둔다.</b> 파일에 키를 적으면 그 파일이 커밋에 섞여 나간다.
 * 여기 두면 키는 DB 에만 남고, 관리자가 화면에서 바꾼다. 서버를 다시 띄울 필요도 없다.
 *
 * 값은 잠깐 들고 있는다. 바꾸면 그 자리에서 버린다.
 */
@Service
public class SettingService {

    private static final Logger log = LoggerFactory.getLogger(SettingService.class);
    private static final long CACHE_MS = 30_000;

    private final JdbcTemplate jdbc;
    private final Map<String, String> cache = new ConcurrentHashMap<>();
    private volatile long cachedAt;

    public SettingService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** 값. 비었으면 fallback */
    public String get(String code, String fallback) {
        String v = all().get(code);
        return v == null || v.isBlank() ? fallback : v;
    }

    private Map<String, String> all() {
        if (System.currentTimeMillis() - cachedAt < CACHE_MS && !cache.isEmpty()) {
            return cache;
        }
        try {
            cache.clear();
            for (Map<String, Object> r : jdbc.queryForList(
                    "select setting_cd, coalesce(setting_val, '') as setting_val from gw_setting")) {
                cache.put(String.valueOf(r.get("setting_cd")), String.valueOf(r.get("setting_val")));
            }
            cachedAt = System.currentTimeMillis();
        } catch (Exception e) {
            log.debug("환경설정을 못 읽었습니다: {}", e.getMessage());
        }
        return cache;
    }

    public void clear() {
        cachedAt = 0;
        cache.clear();
    }

    /** 관리자 화면용 목록. 비밀값은 가려서 준다 */
    public List<Map<String, Object>> list() {
        return jdbc.queryForList("""
                select setting_cd, setting_nm, coalesce(setting_val,'') as setting_val,
                       secret_yn, coalesce(remark,'') as remark, updated_at, updated_by
                  from gw_setting order by sort_no, setting_cd
                """).stream().map(r -> {
            Map<String, Object> m = new java.util.LinkedHashMap<>(r);
            String val = String.valueOf(r.get("setting_val"));
            boolean secret = "Y".equals(String.valueOf(r.get("secret_yn")));
            m.put("filled", !val.isBlank());
            // 비밀값은 통째로 내보내지 않는다. 뒤 4자리만
            m.put("setting_val", secret ? mask(val) : val);
            return m;
        }).toList();
    }

    private static String mask(String v) {
        if (v == null || v.isBlank()) {
            return "";
        }
        return v.length() <= 4 ? "••••" : "•".repeat(8) + v.substring(v.length() - 4);
    }

    public void save(String code, String value, String who) {
        int n = jdbc.update("""
                update gw_setting set setting_val = ?, updated_at = now(), updated_by = ?
                 where setting_cd = ?
                """, value == null ? "" : value.trim(), who, code);
        if (n == 0) {
            throw new IllegalArgumentException("없는 설정입니다: " + code);
        }
        clear();
        log.info("환경설정 [{}] 을 {} 님이 바꿨습니다", code, who);
    }
}
