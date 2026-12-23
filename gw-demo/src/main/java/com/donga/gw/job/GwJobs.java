package com.donga.gw.job;

import com.donga.gw.common.Directory;
import com.donga.gw.notify.NotifyService;
import com.donga.gw.search.SearchService;
import org.quartz.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

/**
 * 정기 작업 본체.
 *
 * 세 가지를 한다.
 *   회의 10분 전 알림  · 미처리 결재 독촉 · 야간 색인 다시 만들기
 *
 * 「알렸다」는 DB 에 적는다(remind_at). 메모리에만 들고 있으면 서버를 다시 띄울 때마다
 * 같은 걸 또 알린다.
 */
@Component
public class GwJobs {

    private static final Logger log = LoggerFactory.getLogger(GwJobs.class);
    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");

    private final JdbcTemplate jdbc;
    private final NotifyService notify;
    private final Directory directory;
    private final SearchService search;

    public GwJobs(JdbcTemplate jdbc, NotifyService notify, Directory directory, SearchService search) {
        this.jdbc = jdbc;
        this.notify = notify;
        this.directory = directory;
        this.search = search;
    }

    /**
     * 게시글 색인이 비어 있으면 띄울 때 한 번 채운다.
     *
     * 게시글 색인은 새벽 3시 배치로만 돌아서, 색인을 새로 만든 날은 그때까지 검색이 빈다.
     * 색인이 날아갔을 때 손으로 복구할 길이 없는 것도 같은 문제다.
     *
     * "하나라도 들어 있으면 넘어간다" 로 하면 안 된다. 띄울 때 넣는 시드 글 몇 건 때문에
     * 나머지가 통째로 빠져도 찬 것으로 보인다. 글 수와 견줘서 모자랄 때만 돌린다.
     * 긴 글은 여러 조각이 되므로 조각 수는 보통 글 수보다 많다.
     */
    @org.springframework.context.event.EventListener(
            org.springframework.boot.context.event.ApplicationReadyEvent.class)
    void indexOnBootIfEmpty() {
        if (!search.alive()) return;
        fillMissingPosts();
    }

    /**
     * 색인에 빠진 글만 넣는다.
     *
     * <p>예전에는 글 수와 조각 수를 견줘 모자라면 전체를 다시 넣었다. 긴 글이 여러 조각이 되는 탓에
     * 그 비교가 자주 틀렸고, 그때마다 한 시간 동안 CPU 를 다 썼다. 서버를 다시 띄울 때마다 반복됐다.
     * 이제는 이미 들어간 글 번호를 받아 빠진 것만 넣는다 — 다 차 있으면 몇 초에 끝난다.
     */
    private void fillMissingPosts() {
        java.util.Set<String> indexed = search.indexedIds("게시판");
        List<Map<String, Object>> posts = jdbc.queryForList("select id, title, body from gw_post");
        List<Map<String, Object>> missing = posts.stream()
                .filter(post -> !indexed.contains("post-" + post.get("id")))
                .toList();
        if (missing.isEmpty()) {
            log.info("게시글 색인이 다 차 있어 건너뛴다 ({}건)", posts.size());
            return;
        }
        log.info("게시글 색인에 빠진 {}건을 넣는다 (전체 {}건)", missing.size(), posts.size());
        indexPosts(missing);
    }

    /** 글 목록을 색인에 넣는다 */
    private void indexPosts(List<Map<String, Object>> posts) {
        for (Map<String, Object> post : posts) {
            String plain = String.valueOf(post.getOrDefault("body", ""))
                    .replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
            search.indexText("post-" + post.get("id"), String.valueOf(post.get("title")),
                    plain, "게시판", "/board/" + post.get("id"), List.of(SearchService.PUBLIC));
        }
    }

    /** 작업 하나를 돌리고 이력을 남긴다 */
    private void run(String name, Work work) {
        long t0 = System.currentTimeMillis();
        try {
            String detail = work.doIt();
            record(name, t0, "OK", detail);
        } catch (Exception e) {
            log.warn("정기 작업 [{}] 실패: {}", name, e.getMessage());
            record(name, t0, "FAIL", e.getMessage());
        }
    }

    private void record(String name, long t0, String result, String detail) {
        jdbc.update("""
                insert into gw_job_log (job_nm, ms, result_cd, detail)
                values (?, ?, ?, left(?, 500))
                """, name, (int) (System.currentTimeMillis() - t0), result, detail);
    }

    private interface Work {
        String doIt() throws Exception;
    }

    // ───────────────────────────────── 1. 회의 10분 전 알림

    public static class Reminder implements Job {
        @Override
        public void execute(JobExecutionContext ctx) {
            bean(ctx).remind();
        }
    }

    void remind() {
        run("회의 10분 전 알림", () -> {
            int n = 0;

            // 예약 — 예약한 사람에게
            List<Map<String, Object>> books = jdbc.queryForList("""
                    select b.booking_id, b.title, b.start_at, b.booker_id,
                           coalesce(c.code_nm, b.resource_cd) as place
                      from gw_booking b
                      left join gw_code c on c.group_cd = 'ROOM' and c.code_cd = b.resource_cd
                     where b.remind_at is null
                       and b.start_at between now() and now() + interval '10 minute'
                    """);
            for (Map<String, Object> b : books) {
                String when = ((java.sql.Timestamp) b.get("start_at")).toLocalDateTime().format(HM);
                notify.send(String.valueOf(b.get("booker_id")), "곧 시작",
                        String.valueOf(b.get("title")),
                        b.get("place") + " · " + when + " 시작", "/book");
                jdbc.update("update gw_booking set remind_at = now() where booking_id = ?",
                        b.get("booking_id"));
                n++;
            }

            // 일정 — 개인은 본인, 부서는 그 부서, 전사는 모두
            List<Map<String, Object>> scheds = jdbc.queryForList("""
                    select sched_id, title, start_at, kind_cd, owner_id, dept_cd, group_id,
                           coalesce(place, '') as place
                      from gw_schedule
                     where remind_at is null
                       and remind_min is not null
                       and start_at between now() and now() + make_interval(mins => remind_min)
                    """);
            for (Map<String, Object> s : scheds) {
                String when = ((java.sql.Timestamp) s.get("start_at")).toLocalDateTime().format(HM);
                String body = (String.valueOf(s.get("place")).isBlank() ? "" : s.get("place") + " · ")
                        + when + " 시작";
                notify.send(whoFor(s), "곧 시작", String.valueOf(s.get("title")), body, "/cal");
                jdbc.update("update gw_schedule set remind_at = now() where sched_id = ?",
                        s.get("sched_id"));
                n++;
            }

            return n == 0 ? "알릴 것 없음" : n + "건 알림";
        });
    }

    /** 일정 하나를 누구에게 알릴지 */
    private List<String> whoFor(Map<String, Object> s) {
        // 참여자로 불린 사람은 종류와 상관없이 받는다
        List<String> guests = jdbc.queryForList(
                "select login_id from gw_schedule_att where sched_id = ?", String.class, s.get("sched_id"));
        if (!guests.isEmpty()) {
            var all = new java.util.LinkedHashSet<>(guests);
            all.add(String.valueOf(s.get("owner_id")));
            return List.copyOf(all);
        }
        if (s.get("group_id") != null) {
            return jdbc.queryForList("""
                    select login_id from gw_schedule_group_member where group_id = ? and can_view
                    union select cast(? as varchar)
                    """, String.class, s.get("group_id"), s.get("owner_id"));
        }
        String kind = String.valueOf(s.get("kind_cd"));
        if ("C".equals(kind)) {
            return jdbc.queryForList(
                    "select login_id from gw_emp where retire_yn = 'N'", String.class);
        }
        if ("D".equals(kind) && s.get("dept_cd") != null) {
            return jdbc.queryForList(
                    "select login_id from gw_emp where dept_cd = ? and retire_yn = 'N'",
                    String.class, s.get("dept_cd"));
        }
        return List.of(String.valueOf(s.get("owner_id")));
    }

    // ───────────────────────────────── 2. 미처리 결재 독촉

    public static class Nag implements Job {
        @Override
        public void execute(JobExecutionContext ctx) {
            bean(ctx).nag();
        }
    }

    void nag() {
        run("미처리 결재 독촉", () -> {
            // Flowable 이 쓰는 표를 그대로 본다. 사흘 넘게 들고 있는 것만
            List<Map<String, Object>> tasks = jdbc.queryForList("""
                    select assignee_, name_, create_time_
                      from act_ru_task
                     where assignee_ is not null
                       and create_time_ < now() - interval '3 day'
                    """);
            for (Map<String, Object> t : tasks) {
                notify.send(String.valueOf(t.get("assignee_")), "결재 독촉",
                        "사흘 넘게 처리되지 않은 결재가 있습니다",
                        String.valueOf(t.get("name_")), "/inbox");
            }
            return tasks.isEmpty() ? "밀린 결재 없음" : tasks.size() + "건 독촉";
        });
    }

    // ───────────────────────────────── 3. 야간 색인 다시 만들기

    public static class Reindex implements Job {
        @Override
        public void execute(JobExecutionContext ctx) {
            bean(ctx).reindex();
        }
    }

    void reindex() {
        run("야간 색인 다시 만들기", () -> {
            if (!search.alive()) {
                return "검색 서버가 꺼져 있어 건너뜀";
            }
            List<Map<String, Object>> posts = jdbc.queryForList(
                    "select id, title, body from gw_post");
            indexPosts(posts);
            return "게시글 " + posts.size() + "건 다시 색인";
        });
    }

    // ───────────────────────────────── 속

    /** Quartz 가 만든 Job 안에서 이 빈을 꺼내 쓴다 */
    private static GwJobs bean(JobExecutionContext ctx) {
        try {
            return (GwJobs) ctx.getScheduler().getContext().get("gwJobs");
        } catch (SchedulerException e) {
            throw new IllegalStateException(e);
        }
    }

    /** 화면에 보여 줄 최근 이력 */
    public List<Map<String, Object>> recent(int limit) {
        return jdbc.queryForList("""
                select job_nm, started_at, ms, result_cd, coalesce(detail, '') as detail
                  from gw_job_log order by log_id desc limit ?
                """, limit);
    }
}
