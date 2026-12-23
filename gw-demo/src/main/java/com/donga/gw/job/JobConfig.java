package com.donga.gw.job;

import org.quartz.*;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.boot.autoconfigure.quartz.SchedulerFactoryBeanCustomizer;

import java.util.Map;

/**
 * 정기 작업 일정표. Quartz (Apache 2.0).
 *
 * 지금은 메모리에만 둔다(job-store: memory). 작업 정의가 소스에 있으므로
 * 서버를 다시 띄우면 그대로 다시 잡힌다.
 *
 * 나중에 <b>서버를 여러 대로 늘리면</b> DB 저장으로 바꿔야 한다 —
 * 안 그러면 같은 작업이 서버 수만큼 돈다. 그때는 Quartz 표를 Flyway 로 만들고
 * spring.quartz.job-store-type 을 jdbc 로 바꾸면 된다.
 */
@Configuration
public class JobConfig {

    /**
     * 작업 안에서 GwJobs 를 꺼내 쓸 수 있게 넣어 둔다.
     *
     * 스케줄러 빈을 직접 만들면 안 된다 — 스프링이 @Bean 으로 만든 JobDetail·Trigger 를
     * 모아 넣어 주는 일을 같이 잃는다. 손볼 곳만 고치는 customizer 를 쓴다.
     */
    @Bean
    SchedulerFactoryBeanCustomizer gwScheduler(GwJobs jobs) {
        return f -> {
            f.setSchedulerContextAsMap(Map.of("gwJobs", jobs));
            f.setOverwriteExistingJobs(true);
            f.setWaitForJobsToCompleteOnShutdown(true);
        };
    }

    private static JobDetail job(Class<? extends Job> type, String name, String desc) {
        return JobBuilder.newJob(type)
                .withIdentity(name)
                .withDescription(desc)
                .storeDurably()
                .build();
    }

    private static Trigger cron(JobDetail job, String name, String expr, String desc) {
        return TriggerBuilder.newTrigger()
                .forJob(job)
                .withIdentity(name)
                .withDescription(desc)
                .withSchedule(CronScheduleBuilder.cronSchedule(expr)
                        // 서버가 꺼져 있어 놓친 것은 그냥 넘긴다. 한꺼번에 몰아 돌리면 알림 폭탄이 된다
                        .withMisfireHandlingInstructionDoNothing())
                .build();
    }

    // ───────── 회의 10분 전 알림 — 1분마다
    @Bean
    JobDetail remindJob() {
        return job(GwJobs.Reminder.class, "회의 10분 전 알림", "곧 시작하는 예약·일정을 알린다");
    }

    @Bean
    Trigger remindTrigger(JobDetail remindJob) {
        return cron(remindJob, "매분", "0 * * * * ?", "1분마다");
    }

    // ───────── 미처리 결재 독촉 — 평일 아침 9시
    @Bean
    JobDetail nagJob() {
        return job(GwJobs.Nag.class, "미처리 결재 독촉", "사흘 넘게 안 처리된 결재를 들고 있는 사람에게");
    }

    @Bean
    Trigger nagTrigger(JobDetail nagJob) {
        return cron(nagJob, "평일 09:00", "0 0 9 ? * MON-FRI", "평일 아침 9시");
    }

    // ───────── 야간 색인 다시 만들기 — 새벽 3시
    @Bean
    JobDetail reindexJob() {
        return job(GwJobs.Reindex.class, "야간 색인 다시 만들기", "게시글을 검색 색인에 다시 넣는다");
    }

    @Bean
    Trigger reindexTrigger(JobDetail reindexJob) {
        return cron(reindexJob, "매일 03:00", "0 0 3 * * ?", "매일 새벽 3시");
    }
}
