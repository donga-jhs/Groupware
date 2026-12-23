package com.donga.gw.widget;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * 사원의 생년월일을 찾아 준다. 운세가 사람마다 다르게 나오는 근거다.
 *
 * 생년월일이 비어 있는 사원은 <b>서버가 뜰 때 한 번 채워 넣는다.</b>
 * 사번을 섞어 만든 값이라 <b>서버를 다시 띄워도 같은 사람은 같은 날짜</b>다 —
 * 매번 달라지면 어제와 운세가 달라져 아무도 믿지 않는다.
 *
 * 지어낸 값이라는 점은 숨기지 않는다. 화면에 「임의로 넣은 값」이라고 적고,
 * 사용자 관리에서 실제 날짜로 고칠 수 있게 해 둔다.
 */
@Service
public class BirthBook {

    private static final Logger log = LoggerFactory.getLogger(BirthBook.class);

    private final JdbcTemplate jdbc;

    public BirthBook(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record Birth(String date, String time, String gender, String calendar, boolean made) {
    }

    /** 로그인한 사람의 생년월일. 없으면 null */
    public Birth of(String loginId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select birth_dt, birth_time, gender_cd, calendar_cd, birth_made
                  from gw_emp where login_id = ?
                """, loginId);
        if (rows.isEmpty() || rows.get(0).get("birth_dt") == null) {
            return null;
        }
        Map<String, Object> r = rows.get(0);
        Object t = r.get("birth_time");
        return new Birth(
                String.valueOf(r.get("birth_dt")),
                t == null ? null : String.valueOf(t),
                "F".equals(String.valueOf(r.get("gender_cd"))) ? "female" : "male",
                "L".equals(String.valueOf(r.get("calendar_cd"))) ? "lunar" : "solar",
                Boolean.TRUE.equals(r.get("birth_made")));
    }

    /**
     * 비어 있는 사람을 채운다. 뜰 때 한 번만 돈다.
     *
     * 사번을 섞어 숫자를 하나 만들고 거기서 해·달·날·시각을 뽑는다.
     * 무작위가 아니라 섞는 규칙이라 같은 사번이면 늘 같은 날짜가 나온다.
     */
    @Bean
    ApplicationRunner fillMissingBirths(JdbcTemplate jdbc) {
        return args -> {
            List<Map<String, Object>> empty = jdbc.queryForList(
                    "select emp_no, login_id from gw_emp where birth_dt is null");
            if (empty.isEmpty()) {
                return;
            }
            for (Map<String, Object> e : empty) {
                String empNo = String.valueOf(e.get("emp_no"));
                long seed = mix(empNo.hashCode());

                int year = 1965 + (int) (seed % 36);                 // 1965~2000
                int month = 1 + (int) ((seed >> 7) % 12);
                int day = 1 + (int) ((seed >> 13) % 28);             // 28일까지만 — 달 길이를 안 따져도 된다
                int hour = (int) ((seed >> 19) % 24);
                int minute = (int) ((seed >> 25) % 12) * 5;
                boolean female = ((seed >> 31) & 1) == 1;

                jdbc.update("""
                        update gw_emp set birth_dt = ?, birth_time = ?, gender_cd = ?,
                               calendar_cd = 'S', birth_made = true
                         where emp_no = ?
                        """,
                        LocalDate.of(year, month, day),
                        String.format("%02d:%02d", hour, minute),
                        female ? "F" : "M",
                        empNo);
            }
            log.info("생년월일이 없던 사원 {}명에게 임의 값을 넣었습니다 (화면에 임의 값이라고 표시됩니다)",
                    empty.size());
        };
    }

    /** 가까운 사번끼리 비슷한 날짜가 나오지 않게 흩뜨린다 */
    private static long mix(long v) {
        v ^= (v >>> 33);
        v *= 0xff51afd7ed558ccdL;
        v ^= (v >>> 33);
        v *= 0xc4ceb9fe1a85ec53L;
        v ^= (v >>> 33);
        return v & Long.MAX_VALUE;
    }
}
