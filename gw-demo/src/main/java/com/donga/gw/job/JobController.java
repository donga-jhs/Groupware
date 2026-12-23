package com.donga.gw.job;

import org.quartz.JobKey;
import org.quartz.Scheduler;
import org.quartz.Trigger;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 정기 작업 화면. 무엇이 언제 돌고, 지난번에 어땠는지.
 *
 * 「알림이 왜 안 왔지」를 소스를 열어 보지 않고 여기서 확인한다.
 */
@RestController
@RequestMapping("/api/admin/job")
public class JobController {

    private final Scheduler scheduler;
    private final GwJobs jobs;

    public JobController(Scheduler scheduler, GwJobs jobs) {
        this.scheduler = scheduler;
        this.jobs = jobs;
    }

    @GetMapping("/list")
    public List<Map<String, Object>> list() throws Exception {
        List<Map<String, Object>> out = new ArrayList<>();
        for (JobKey key : scheduler.getJobKeys(org.quartz.impl.matchers.GroupMatcher.anyJobGroup())) {
            var detail = scheduler.getJobDetail(key);
            for (Trigger t : scheduler.getTriggersOfJob(key)) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("job_nm", key.getName());
                m.put("job_desc", detail.getDescription());
                m.put("when", t.getDescription());
                m.put("cron", t instanceof org.quartz.CronTrigger c ? c.getCronExpression() : "");
                m.put("prev", t.getPreviousFireTime());
                m.put("next", t.getNextFireTime());
                m.put("state", scheduler.getTriggerState(t.getKey()).name());
                out.add(m);
            }
        }
        out.sort((a, b) -> String.valueOf(a.get("job_nm")).compareTo(String.valueOf(b.get("job_nm"))));
        return out;
    }

    @GetMapping("/log")
    public List<Map<String, Object>> log(@RequestParam(defaultValue = "50") int limit) {
        return jobs.recent(limit);
    }

    /** 기다리지 않고 지금 한 번 돌린다 */
    @PostMapping("/{name}/run")
    public Map<String, Object> runNow(@PathVariable String name) throws Exception {
        JobKey key = new JobKey(name);
        if (!scheduler.checkExists(key)) {
            throw new NoSuchJob(name + " 작업이 없습니다.");
        }
        scheduler.triggerJob(key);
        return Map.of("result", "ok", "message", name + " 을(를) 지금 돌렸습니다.");
    }

    /** 잠시 멈춤 / 다시 돌림 */
    @PostMapping("/{name}/{action}")
    public Map<String, Object> toggle(@PathVariable String name,
                                      @PathVariable String action) throws Exception {
        JobKey key = new JobKey(name);
        if (!scheduler.checkExists(key)) {
            throw new NoSuchJob(name + " 작업이 없습니다.");
        }
        if ("pause".equals(action)) {
            scheduler.pauseJob(key);
            return Map.of("result", "ok", "message", name + " 을(를) 멈췄습니다.");
        }
        if ("resume".equals(action)) {
            scheduler.resumeJob(key);
            return Map.of("result", "ok", "message", name + " 을(를) 다시 돌립니다.");
        }
        throw new NoSuchJob("모르는 동작입니다: " + action);
    }

    public static class NoSuchJob extends RuntimeException {
        public NoSuchJob(String message) {
            super(message);
        }
    }

    @ExceptionHandler(NoSuchJob.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public Map<String, String> noSuchJob(NoSuchJob e) {
        return Map.of("message", e.getMessage());
    }
}
