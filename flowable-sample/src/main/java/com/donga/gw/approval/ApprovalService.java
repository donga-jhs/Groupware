package com.donga.gw.approval;

import org.flowable.engine.HistoryService;
import org.flowable.engine.RuntimeService;
import org.flowable.engine.TaskService;
import org.flowable.engine.history.HistoricActivityInstance;
import org.flowable.engine.runtime.ProcessInstance;
import org.flowable.task.api.Task;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class ApprovalService {

    private final RuntimeService runtimeService;
    private final TaskService taskService;
    private final HistoryService historyService;
    private final ApprovalReferenceRepository referenceRepository;

    public ApprovalService(RuntimeService runtimeService,
                           TaskService taskService,
                           HistoryService historyService,
                           ApprovalReferenceRepository referenceRepository) {
        this.runtimeService = runtimeService;
        this.taskService = taskService;
        this.historyService = historyService;
        this.referenceRepository = referenceRepository;
    }

    /**
     * 상신. 결재선은 기안할 때 정해서 변수로 넘긴다.
     * BPMN 에 사람 이름을 박지 않기 때문에 결재선이 바뀌어도 모델을 고칠 일이 없다.
     */
    @Transactional
    public String draft(DraftRequest request) {
        Map<String, Object> vars = new HashMap<>();
        vars.put("title", request.title());
        vars.put("drafterId", request.drafterId());
        vars.put("teamLeaderId", request.teamLeaderId());
        vars.put("deptHeadId", request.deptHeadId());
        vars.put("agreeUserIds", request.agreeUserIds() == null ? List.of() : request.agreeUserIds());
        vars.put("agreeRejected", false);
        vars.put("approved", false);

        ProcessInstance instance = runtimeService.startProcessInstanceByKey("approval", vars);

        // 참조자는 엔진이 아니라 우리 테이블에 넣는다
        if (request.referenceUserIds() != null) {
            request.referenceUserIds().forEach(userId ->
                    referenceRepository.save(new ApprovalReference(instance.getId(), userId)));
        }
        return instance.getId();
    }

    /** 개인 결재함 — 내가 처리할 문서 */
    public List<TaskView> myTasks(String userId) {
        return taskService.createTaskQuery()
                .taskAssignee(userId)
                .orderByTaskCreateTime().desc()
                .list()
                .stream()
                .map(this::toView)
                .toList();
    }

    /** 승인 */
    @Transactional
    public void approve(String taskId, String comment) {
        Task task = requireTask(taskId);
        addComment(task, "승인", comment);
        taskService.complete(taskId, Map.of("approved", true));
    }

    /**
     * 반려.
     * 합의 단계는 여러 명이 동시에 보고 있으므로, 한 명이 반려하면
     * 프로세스 전체 변수에 표시해 나머지 합의 태스크를 끝낸다.
     */
    @Transactional
    public void reject(String taskId, String comment) {
        Task task = requireTask(taskId);
        addComment(task, "반려", comment);

        if ("agreeTask".equals(task.getTaskDefinitionKey())) {
            runtimeService.setVariable(task.getProcessInstanceId(), "agreeRejected", true);
            taskService.complete(taskId);
        } else {
            taskService.complete(taskId, Map.of("approved", false));
        }
    }

    /** 진행 현황 — 지금 누가 들고 있고, 지금까지 누가 뭘 했는지 */
    public StatusView status(String processInstanceId) {
        List<TaskView> current = taskService.createTaskQuery()
                .processInstanceId(processInstanceId)
                .list()
                .stream()
                .map(this::toView)
                .toList();

        List<String> history = new ArrayList<>();
        List<HistoricActivityInstance> activities = historyService.createHistoricActivityInstanceQuery()
                .processInstanceId(processInstanceId)
                .activityType("userTask")
                .orderByHistoricActivityInstanceStartTime().asc()
                .list();
        for (HistoricActivityInstance a : activities) {
            history.add("%s / %s / %s".formatted(
                    a.getActivityName(),
                    a.getAssignee(),
                    a.getEndTime() == null ? "진행중" : a.getEndTime().toString()));
        }

        boolean finished = runtimeService.createProcessInstanceQuery()
                .processInstanceId(processInstanceId)
                .count() == 0;

        return new StatusView(processInstanceId, finished, current, history);
    }

    /** 참조 문서함 */
    public List<ApprovalReference> myReferences(String userId) {
        return referenceRepository.findByUserIdOrderByIdDesc(userId);
    }

    @Transactional
    public void readReference(Long referenceId) {
        referenceRepository.findById(referenceId).ifPresent(ApprovalReference::markRead);
    }

    private Task requireTask(String taskId) {
        Task task = taskService.createTaskQuery().taskId(taskId).singleResult();
        if (task == null) {
            throw new IllegalArgumentException("처리할 결재가 없습니다: " + taskId);
        }
        return task;
    }

    private void addComment(Task task, String action, String comment) {
        taskService.addComment(task.getId(), task.getProcessInstanceId(),
                action + (comment == null || comment.isBlank() ? "" : " - " + comment));
    }

    private TaskView toView(Task task) {
        Object title = taskService.getVariable(task.getId(), "title");
        return new TaskView(task.getId(), task.getName(), task.getAssignee(),
                task.getProcessInstanceId(), title == null ? "" : title.toString());
    }

    public record DraftRequest(String title,
                               String drafterId,
                               String teamLeaderId,
                               List<String> agreeUserIds,
                               String deptHeadId,
                               List<String> referenceUserIds) {
    }

    public record TaskView(String taskId, String step, String assignee,
                           String processInstanceId, String title) {
    }

    public record StatusView(String processInstanceId, boolean finished,
                             List<TaskView> current, List<String> history) {
    }
}
