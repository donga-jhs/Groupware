package com.donga.gw.approval;

import org.flowable.engine.HistoryService;
import org.flowable.engine.RuntimeService;
import org.flowable.engine.TaskService;
import org.flowable.engine.history.HistoricActivityInstance;
import org.flowable.engine.history.HistoricProcessInstance;
import org.flowable.engine.runtime.ProcessInstance;
import org.flowable.task.api.Task;
import com.donga.gw.search.SearchService;
import com.donga.gw.common.Directory;
import com.donga.gw.notify.NotifyService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.io.IOException;

@Service
public class ApprovalService {
    private static final String WITHDRAWN = "상신 취소";

    private final RuntimeService runtimeService;
    private final TaskService taskService;
    private final HistoryService historyService;
    private final ApprovalReferenceRepository referenceRepository;
    private final SearchService search;
    private final NotifyService notify;
    private final Directory directory;
    private final ApprovalForms forms;
    private final JdbcTemplate jdbc;

    public ApprovalService(RuntimeService runtimeService,
                           TaskService taskService,
                           HistoryService historyService,
                           ApprovalReferenceRepository referenceRepository,
                           SearchService search,
                           NotifyService notify,
                           Directory directory,
                           ApprovalForms forms, JdbcTemplate jdbc) {
        this.runtimeService = runtimeService;
        this.taskService = taskService;
        this.historyService = historyService;
        this.referenceRepository = referenceRepository;
        this.search = search;
        this.notify = notify;
        this.directory = directory;
        this.forms = forms;
        this.jdbc = jdbc;
    }

    /**
     * 상신. 결재선은 기안할 때 정해서 변수로 넘긴다.
     * BPMN 에 사람 이름을 박지 않기 때문에 결재선이 바뀌어도 모델을 고칠 일이 없다.
     */
    @Transactional
    public String draft(DraftRequest request, String drafterId) {
        Map<String, Object> vars = new HashMap<>();
        vars.put("title", request.title());
        WithdrawnDraft previous = request.resumeId() == null ? null : resume(request.resumeId(), drafterId);
        vars.put("formName", previous == null ? forms.nameFor(request.formId()) : previous.formName());
        if (request.formId() != null) vars.put("formId", request.formId());
        vars.put("drafterId", drafterId);
        vars.put("teamLeaderId", request.teamLeaderId());
        vars.put("deptHeadId", request.deptHeadId());
        vars.put("agreeUserIds", request.agreeUserIds() == null ? List.of() : request.agreeUserIds());
        vars.put("agreeRejected", false);
        vars.put("approved", false);
        vars.put("ordered", request.steps() != null);
        if (request.steps() != null) {
            if (request.steps().stream().noneMatch(step -> step != null && "결재".equals(step.role()))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "결재자를 한 명 이상 지정하세요.");
            }
            List<Map<String, String>> steps = new ArrayList<>();
            for (var step : request.steps()) {
                if (step == null || (!"결재".equals(step.role()) && !"합의".equals(step.role()))
                        || step.userId() == null || step.userId().isBlank()) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "결재선 단계를 확인하세요.");
                }
                var item = new HashMap<String, String>();
                item.put("role", step.role());
                item.put("userId", step.userId());
                item.put("label", (steps.size() + 1) + ". " + step.role());
                steps.add(item);
            }
            vars.put("approvalSteps", steps);
        }
        vars.put("html", request.html() == null ? "" : request.html());
        var viewers = new LinkedHashSet<String>();
        if (request.referenceUserIds() != null) {
            viewers.addAll(request.referenceUserIds());
            vars.put("referenceUserIds", new ArrayList<>(request.referenceUserIds()));
        }
        if (request.recipientUserIds() != null) {
            viewers.addAll(request.recipientUserIds());
            vars.put("recipientUserIds", new ArrayList<>(request.recipientUserIds()));
        }
        if (request.circulationUserIds() != null) {
            viewers.addAll(request.circulationUserIds());
            vars.put("circulationUserIds", new ArrayList<>(request.circulationUserIds()));
        }
        if (request.relatedIds() != null) {
            var ids = request.relatedIds().stream().distinct().limit(10).toList();
            for (String id : ids) {
                if (!drafterId.equals(historyDrafter(id))) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "참조문서를 다시 선택하세요.");
            }
            vars.put("relatedIds", new ArrayList<>(ids));
        }

        ProcessInstance instance = runtimeService.startProcessInstanceByKey("approval", vars);
        if (previous != null) {
            if (jdbc.update("update gw_approval_withdrawal set replacement_id=? where process_id=? and replacement_id is null",
                    instance.getId(), request.resumeId()) != 1) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "이미 다시 상신된 문서입니다.");
            }
            jdbc.update("""
                    insert into gw_approval_attachment(process_id, file_name, content)
                    select ?, file_name, coalesce(edited_content, content) from gw_approval_attachment where process_id=?
                    """, instance.getId(), request.resumeId());
        }

        // 참조자는 엔진이 아니라 우리 테이블에 넣는다
        viewers.forEach(userId -> referenceRepository.save(new ApprovalReference(instance.getId(), userId)));
        // 검색에 넣는다. 열쇠는 「이 문서에 관여한 사람」 이다.
        //
        // 기안자·결재자·합의자·참조자, 그리고 관리자만 열린다.
        // 부서장이라고 부서 문서가 다 보이지는 않는다 — 보려면 참조자로 들어가야 한다.
        // 네이버웍스·다우오피스가 그렇게 하고, 「부서장이니까 보인다」 를 규칙으로
        // 둔 제품은 찾지 못했다.
        //
        // 열쇠는 상신할 때의 결재선으로 굳는다. 결재가 돌아도 볼 사람이 늘지 않는다.
        indexForSearch(instance.getId(), request, drafterId, viewers);

        // 받은 사람에게 바로 알린다
        notifyHolders(instance.getId(), request.title(),
                directory.label(drafterId) + " 님이 올렸습니다");
        if (!viewers.isEmpty()) {
            notify.send(List.copyOf(viewers), "문서 공유", request.title(),
                    directory.label(drafterId) + " 님이 문서를 공유했습니다", "/inbox?view=references");
        }

        return instance.getId();
    }

    @Transactional
    public String draftWithFiles(DraftRequest request, String userId, List<MultipartFile> files) {
        List<AttachmentView> kept = request.resumeId() == null ? List.of() : resume(request.resumeId(), userId).files();
        long existingBytes = kept.stream().mapToLong(AttachmentView::size).sum();
        if (files.size() + kept.size() > 10 || existingBytes + files.stream().mapToLong(MultipartFile::getSize).sum() > 40L * 1024 * 1024) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "첨부는 최대 10개, 합계 40MB까지 가능합니다.");
        }
        List<AttachmentContent> contents = new ArrayList<>();
        for (MultipartFile file : files) {
            String name = file.getOriginalFilename();
            if (name == null || name.isBlank() || name.length() > 255 || name.indexOf('\r') >= 0 || name.indexOf('\n') >= 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "파일 이름을 확인하세요.");
            }
            try { contents.add(new AttachmentContent(name, file.getBytes())); }
            catch (IOException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "파일을 읽지 못했습니다.", e); }
        }
        String pid = draft(request, userId);
        for (var file : contents) {
            jdbc.update("insert into gw_approval_attachment(process_id, file_name, content) values(?,?,?)", pid, file.name(), file.content());
        }
        return pid;
    }

    public AttachmentContent attachment(long id, String userId) {
        String pid = jdbc.query("select process_id from gw_approval_attachment where id=?", (row, index) -> row.getString(1), id)
                .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        boolean permitted = userId.equals(historyDrafter(pid))
                || (!isWithdrawn(pid) && (referenceRepository.findByProcessInstanceId(pid).stream().anyMatch(ref -> userId.equals(ref.getUserId()))
                || historyService.createHistoricTaskInstanceQuery().processInstanceId(pid).taskAssignee(userId).count() > 0));
        if (!permitted) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return jdbc.query("select file_name, content from gw_approval_attachment where id=?",
                (row, index) -> new AttachmentContent(row.getString(1), row.getBytes(2)), id)
                .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    /**
     * 지금 그 문서를 들고 있는 사람에게 알린다.
     * 들고 있는 사람이 없으면 끝난 것이므로 기안자에게 알린다.
     */
    private void notifyHolders(String pid, String title, String why) {
        List<Task> now = taskService.createTaskQuery().processInstanceId(pid).list();
        if (!now.isEmpty()) {
            now.forEach(t -> notify.send(t.getAssignee(), "결재",
                    title, why + " · " + t.getName(), "/inbox"));
            return;
        }
        String drafter = historyDrafter(pid);
        if (drafter != null) {
            notify.send(drafter, "결재", title, why, "/inbox");
        }
    }

    /** 끝난 문서는 런타임에 없으므로 이력에서 기안자를 찾는다 */
    private String historyDrafter(String pid) {
        var v = historyService.createHistoricVariableInstanceQuery()
                .processInstanceId(pid).variableName("drafterId").singleResult();
        return v == null ? null : String.valueOf(v.getValue());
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
    public void approve(String taskId, String comment, String userId) {
        Task task = lockTask(taskId, userId);
        addComment(task, "승인", comment);
        String pid = task.getProcessInstanceId();
        String title = titleOf(task);
        String by = directory.label(task.getAssignee());
        taskService.complete(taskId, Map.of("approved", true));
        notifyHolders(pid, title, by + " 님이 승인했습니다");
    }

    /**
     * 반려.
     * 합의 단계는 여러 명이 동시에 보고 있으므로, 한 명이 반려하면
     * 프로세스 전체 변수에 표시해 나머지 합의 태스크를 끝낸다.
     */
    @Transactional
    public void reject(String taskId, String comment, String userId) {
        Task task = lockTask(taskId, userId);
        addComment(task, "반려", comment);

        String pid = task.getProcessInstanceId();
        String title = titleOf(task);
        String by = directory.label(task.getAssignee());

        if ("agreeTask".equals(task.getTaskDefinitionKey())) {
            runtimeService.setVariable(pid, "agreeRejected", true);
            taskService.complete(taskId);
        } else {
            taskService.complete(taskId, Map.of("approved", false));
        }
        notifyHolders(pid, title, by + " 님이 반려했습니다"
                + (comment == null || comment.isBlank() ? "" : " — " + comment));
    }

    private String titleOf(Task task) {
        Object t = taskService.getVariable(task.getId(), "title");
        return t == null ? "문서" : t.toString();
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
        var taskNames = new HashMap<String, String>();
        historyService.createHistoricTaskInstanceQuery().processInstanceId(processInstanceId).list()
                .forEach(task -> taskNames.put(task.getId(), task.getName()));
        List<HistoricActivityInstance> activities = historyService.createHistoricActivityInstanceQuery()
                .processInstanceId(processInstanceId)
                .activityType("userTask")
                .orderByHistoricActivityInstanceStartTime().asc()
                .list();
        for (HistoricActivityInstance a : activities) {
            history.add("%s / %s / %s".formatted(
                    taskNames.getOrDefault(a.getTaskId(), "${lineStep.label}".equals(a.getActivityName()) ? "결재·합의" : a.getActivityName()),
                    a.getAssignee(),
                    a.getEndTime() == null ? "진행중" : a.getEndTime().toString()));
        }

        boolean finished = runtimeService.createProcessInstanceQuery()
                .processInstanceId(processInstanceId)
                .count() == 0;

        return new StatusView(processInstanceId, finished, current, history);
    }

    /** 참조 문서함 */
    public List<ReferenceView> myReferences(String userId) {
        return referenceRepository.findByUserIdOrderByIdDesc(userId).stream()
                .map(ref -> new ReferenceView(ref.getId(), ref.getProcessInstanceId(),
                        listMetadata(historicApproval(ref.getProcessInstanceId())), ref.isRead()))
                .toList();
    }

    @Transactional
    public ReferenceDocument readReference(Long referenceId, String userId) {
        var ref = referenceRepository.findById(referenceId)
                .filter(row -> userId.equals(row.getUserId()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        String pid = ref.getProcessInstanceId();
        var document = document(pid);
        ref.markRead();
        return document;
    }

    public ReferenceDocument taskDocument(String taskId, String userId) {
        Task task = taskService.createTaskQuery().taskId(taskId).taskAssignee(userId).singleResult();
        if (task != null) return document(task.getProcessInstanceId());
        var previous = historyService.createHistoricTaskInstanceQuery()
                .taskId(taskId).taskAssignee(userId).finished().singleResult();
        if (previous == null || isWithdrawn(previous.getProcessInstanceId())) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return document(previous.getProcessInstanceId());
    }

    public List<InboxDocument> inbox(String loginId) {
        var documents = new LinkedHashMap<String, InboxDocument>();
        for (var task : myTasks(loginId)) {
            documents.putIfAbsent(task.processInstanceId(), new InboxDocument(task.taskId(),
                    task.processInstanceId(), listMetadata(historicApproval(task.processInstanceId())), true, false));
        }
        for (var task : historyService.createHistoricTaskInstanceQuery().taskAssignee(loginId).finished()
                .orderByHistoricTaskInstanceEndTime().desc().list()) {
            String pid = task.getProcessInstanceId();
            if (pid == null || documents.containsKey(pid)) continue;
            var process = historicApproval(pid);
            if (process == null || WITHDRAWN.equals(process.getDeleteReason())) continue;
            documents.put(pid, new InboxDocument(task.getId(), pid, listMetadata(process),
                    false, process.getEndTime() != null));
        }
        return List.copyOf(documents.values());
    }

    private HistoricProcessInstance historicApproval(String pid) {
        return historyService.createHistoricProcessInstanceQuery().processInstanceId(pid)
                .processDefinitionKey("approval").includeProcessVariables().singleResult();
    }

    private DocumentMetadata listMetadata(HistoricProcessInstance process) {
        if (process == null) return new DocumentMetadata(null, "일반 기안", null, null, null, null);
        var vars = process.getProcessVariables();
        var date = process.getStartTime();
        String number = "G-" + date.toInstant().atZone(ZoneId.of("Asia/Seoul"))
                .format(DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss"));
        String formName = (String) vars.getOrDefault("formName", "일반 기안");
        String status = WITHDRAWN.equals(process.getDeleteReason()) ? "withdrawn" : process.getEndTime() == null ? "pending"
                : Boolean.TRUE.equals(vars.get("approved")) && !Boolean.TRUE.equals(vars.get("agreeRejected"))
                        ? "approved" : "rejected";
        return new DocumentMetadata(number, formName, (String) vars.get("title"),
                (String) vars.get("drafterId"), date, status);
    }

    public record DocumentMetadata(String number, String formName, String title, String drafterId, Date draftedAt, String status) {}

    public record InboxDocument(String taskId, String processInstanceId, DocumentMetadata metadata,
                                boolean actionable, boolean finished) {}

    public ReferenceDocument myDocument(String processId, String userId) {
        if (!userId.equals(historyDrafter(processId))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        var result = document(processId);
        return new ReferenceDocument(result.title(), result.html(), result.flow(), result.files(), result.relatedTitles(),
                canWithdraw(processId), result.metadata(), result.steps(), result.references());
    }

    private boolean canWithdraw(String pid) {
        return runtimeService.createProcessInstanceQuery().processInstanceId(pid).count() != 0
                && historyService.createHistoricTaskInstanceQuery().processInstanceId(pid).finished().count() == 0;
    }

    private boolean isWithdrawn(String pid) {
        var process = historyService.createHistoricProcessInstanceQuery().processInstanceId(pid).singleResult();
        return process != null && WITHDRAWN.equals(process.getDeleteReason());
    }

    /**
     * 결재 문서를 검색에 넣는다.
     *
     * 열쇠(acl)에 든 사람만 이 문서를 검색에서 볼 수 있다. 한 명이라도 빠뜨리면
     * 그 사람에게는 문서가 아예 없는 것이 되고, 한 명이라도 더 넣으면 남의 결재가 열린다.
     *
     * 결재선을 단계로 짠 문서는 그 단계의 사람만 넣는다. 팀장·부서장 칸은 단계를
     * 안 짰을 때만 쓰이므로, 둘을 같이 넣으면 결재선에 없는 사람에게까지 열린다.
     */
    private void indexForSearch(String pid, DraftRequest request, String drafterId,
                                java.util.Set<String> viewers) {
        var acl = new LinkedHashSet<String>();
        acl.add(SearchService.ADMIN);
        addKey(acl, drafterId);
        if (request.steps() != null) {
            request.steps().forEach(step -> addKey(acl, step.userId()));
        } else {
            addKey(acl, request.teamLeaderId());
            addKey(acl, request.deptHeadId());
        }
        if (request.agreeUserIds() != null) request.agreeUserIds().forEach(id -> addKey(acl, id));
        viewers.forEach(id -> addKey(acl, id));

        search.indexText("appr-" + pid, request.title(), plainText(request.html()),
                "전자결재", "/inbox?document=" + pid, List.copyOf(acl));
    }

    private static void addKey(java.util.Set<String> acl, String loginId) {
        if (loginId != null && !loginId.isBlank()) acl.add("user:" + loginId.trim());
    }

    /** 결재 본문은 편집기가 만든 HTML 이다. 태그를 걷어 글자만 남긴다 */
    private static String plainText(String html) {
        if (html == null) return "";
        return html.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
    }

    @Transactional
    public void withdraw(String pid, String loginId) {
        if (!loginId.equals(historyDrafter(pid))) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        lockProcess(pid);
        if (!canWithdraw(pid)) throw new ResponseStatusException(HttpStatus.CONFLICT, "이미 결재 또는 합의가 처리되었습니다.");
        jdbc.update("insert into gw_approval_withdrawal(process_id) values(?) on conflict do nothing", pid);
        runtimeService.deleteProcessInstance(pid, WITHDRAWN);
        referenceRepository.deleteAll(referenceRepository.findByProcessInstanceId(pid));
        search.remove("appr-" + pid);
    }

    public WithdrawnDraft resume(String pid, String loginId) {
        var process = historicApproval(pid);
        if (process == null || !WITHDRAWN.equals(process.getDeleteReason())
                || !loginId.equals(process.getProcessVariables().get("drafterId"))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        if (jdbc.queryForObject("select count(*) from gw_approval_withdrawal where process_id=? and replacement_id is null", Integer.class, pid) == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "이미 다시 상신된 문서입니다.");
        }
        var vars = process.getProcessVariables();
        var editable = new HashMap<>(vars);
        editable.keySet().retainAll(List.of("title", "html", "approvalSteps", "teamLeaderId", "agreeUserIds", "deptHeadId",
                "referenceUserIds", "recipientUserIds", "circulationUserIds", "relatedIds"));
        if (vars.get("relatedIds") instanceof List<?> ids) {
            editable.put("related", ids.stream().filter(String.class::isInstance)
                    .map(id -> Map.of("id", (String) id, "title", documentVariable((String) id, "title"))).toList());
        }
        return new WithdrawnDraft((Long) vars.get("formId"), (String) vars.getOrDefault("formName", "일반 기안"), editable, attachments(pid));
    }

    public record WithdrawnDraft(Long formId, String formName, Map<String, Object> values, List<AttachmentView> files) {}

    private List<AttachmentView> attachments(String pid) {
        return jdbc.query("select id, file_name, octet_length(content) from gw_approval_attachment where process_id=? order by id",
                (row, index) -> new AttachmentView(row.getLong(1), row.getString(2), row.getLong(3)), pid);
    }

    private ReferenceDocument document(String pid) {
        var files = attachments(pid);
        var related = historyService.createHistoricVariableInstanceQuery().processInstanceId(pid).variableName("relatedIds").singleResult();
        List<String> relatedTitles = related != null && related.getValue() instanceof List<?> ids
                ? ids.stream().filter(String.class::isInstance).map(id -> documentVariable((String) id, "title")).toList() : List.of();
        var process = historicApproval(pid);
        var vars = process == null ? Map.<String, Object>of() : process.getProcessVariables();
        List<ApprovalStep> steps = new ArrayList<>();
        if (vars.get("approvalSteps") instanceof List<?> ordered) {
            for (Object item : ordered) {
                if (item instanceof Map<?, ?> step && step.get("role") instanceof String role && step.get("userId") instanceof String id) {
                    steps.add(new ApprovalStep(role, id));
                }
            }
        } else {
            if (vars.get("teamLeaderId") instanceof String leader) steps.add(new ApprovalStep("결재", leader));
            if (vars.get("agreeUserIds") instanceof List<?> agree) {
                for (Object id : agree) if (id instanceof String user) steps.add(new ApprovalStep("합의", user));
            }
            if (vars.get("deptHeadId") instanceof String head) steps.add(new ApprovalStep("결재", head));
        }
        var references = new LinkedHashSet<String>();
        referenceRepository.findByProcessInstanceId(pid).forEach(row -> references.add(row.getUserId()));
        for (var key : List.of("referenceUserIds", "recipientUserIds", "circulationUserIds")) {
            if (vars.get(key) instanceof List<?> ids) {
                for (Object id : ids) if (id instanceof String user) references.add(user);
            }
        }
        return new ReferenceDocument(documentVariable(pid, "title"), documentVariable(pid, "html"), status(pid), files, relatedTitles,
                false, listMetadata(process), steps, List.copyOf(references));
    }

    private String documentVariable(String processId, String name) {
        var variable = historyService.createHistoricVariableInstanceQuery()
                .processInstanceId(processId).variableName(name).singleResult();
        return variable == null || variable.getValue() == null ? "" : variable.getValue().toString();
    }

    public record ReferenceView(Long id, String processInstanceId, DocumentMetadata metadata, boolean read) {}

    public record AttachmentView(long id, String name, long size) {}
    public record AttachmentContent(String name, byte[] content) {}

    public boolean canEditAttachment(long id, String userId) {
        String pid = jdbc.query("""
                select a.process_id from gw_approval_attachment a where a.id=? and not exists (
                  select 1 from gw_approval_withdrawal w where w.process_id=a.process_id and w.replacement_id is not null)
                """, (row, index) -> row.getString(1), id).stream().findFirst().orElse("");
        return !pid.isBlank() && userId.equals(historyDrafter(pid));
    }

    public byte[] officeAttachment(long id, String userId) {
        var original = attachment(id, userId);
        if (!canEditAttachment(id, userId)) return original.content();
        return jdbc.query("select coalesce(edited_content, content) from gw_approval_attachment where id=?",
                (row, index) -> row.getBytes(1), id).stream().findFirst().orElseThrow();
    }

    @Transactional
    public void saveAttachment(long id, String userId, byte[] bytes) {
        jdbc.queryForList("""
                select w.process_id from gw_approval_withdrawal w join gw_approval_attachment a
                  on a.process_id=w.process_id where a.id=? for update of w
                """, String.class, id);
        if (!canEditAttachment(id, userId)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (jdbc.update("""
                update gw_approval_attachment a set edited_content=? where a.id=? and not exists (
                  select 1 from gw_approval_withdrawal w where w.process_id=a.process_id and w.replacement_id is not null)
                """, bytes, id) == 0) throw new ResponseStatusException(HttpStatus.CONFLICT);
    }
    public record ReferenceDocument(String title, String html, StatusView flow,
                                    List<AttachmentView> files, List<String> relatedTitles, boolean canWithdraw,
                                    DocumentMetadata metadata, List<ApprovalStep> steps, List<String> references) {}

    private void lockProcess(String pid) {
        jdbc.queryForList("select id_ from act_ru_execution where id_=? for update", String.class, pid);
    }

    private Task lockTask(String taskId, String userId) {
        var task = taskService.createTaskQuery().taskId(taskId).taskAssignee(userId).singleResult();
        if (task == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        lockProcess(task.getProcessInstanceId());
        task = taskService.createTaskQuery().taskId(taskId).taskAssignee(userId).singleResult();
        if (task == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "이미 처리된 문서입니다.");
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
                               String html,
                               String drafterId,
                               String teamLeaderId,
                               List<String> agreeUserIds,
                               String deptHeadId,
                               List<String> referenceUserIds,
                               Long formId,
                               List<String> relatedIds,
                               List<String> recipientUserIds,
                               List<String> circulationUserIds,
                               List<ApprovalStep> steps,
                               String resumeId) {
    }

    public record ApprovalStep(String role, String userId) {}

    public List<DraftView> recentDrafts(String loginId) {
        return historyService.createHistoricProcessInstanceQuery()
                .processDefinitionKey("approval")
                .variableValueEquals("drafterId", loginId)
                .includeProcessVariables()
                .orderByProcessInstanceStartTime().desc().listPage(0, 30)
                .stream().filter(process -> !WITHDRAWN.equals(process.getDeleteReason())
                        || jdbc.queryForObject("select count(*) from gw_approval_withdrawal where process_id=? and replacement_id is null",
                                Integer.class, process.getId()) > 0)
                .map(process -> {
                    var metadata = listMetadata(process);
                    return new DraftView(process.getId(), metadata, metadata.status());
                })
                .toList();
    }

    public record DraftView(String id, DocumentMetadata metadata, String status) {
    }

    /**
     * 관리자 메뉴용 — 결재선과 무관하게 전부 본다.
     *
     * <b>부르는 쪽에서 관리자인지 먼저 확인할 것.</b> 이 메서드는 확인하지 않는다.
     * 통합검색이 아니라 관리자 메뉴에서만 쓰라고 따로 둔 자리다.
     *
     * 회수된 문서도 뺀 것 없이 보여 준다. 「누가 무엇을 올렸다가 거뒀나」 가
     * 관리자가 봐야 할 것 중 하나다.
     */
    public List<DraftView> allDocuments(String keyword, String drafter, int limit) {
        var query = historyService.createHistoricProcessInstanceQuery()
                .processDefinitionKey("approval")
                .includeProcessVariables()
                .orderByProcessInstanceStartTime().desc();
        if (drafter != null && !drafter.isBlank()) {
            query = query.variableValueEquals("drafterId", drafter.trim());
        }
        String needle = keyword == null ? "" : keyword.trim().toLowerCase();
        return query.listPage(0, Math.max(limit, 1) * 4).stream()
                .map(process -> new DraftView(process.getId(), listMetadata(process), null))
                .filter(view -> needle.isEmpty()
                        || (view.metadata().title() != null
                            && view.metadata().title().toLowerCase().contains(needle))
                        || (view.metadata().formName() != null
                            && view.metadata().formName().toLowerCase().contains(needle)))
                .limit(Math.max(limit, 1))
                .map(view -> new DraftView(view.id(), view.metadata(), view.metadata().status()))
                .toList();
    }

    /**
     * 관리자 메뉴용 본문. 마찬가지로 권한 확인은 부르는 쪽 몫이다.
     */
    public ReferenceDocument anyDocument(String processId) {
        var result = document(processId);
        return new ReferenceDocument(result.title(), result.html(), result.flow(), result.files(),
                result.relatedTitles(), false, result.metadata(), result.steps(), result.references());
    }


    public record TaskView(String taskId, String step, String assignee,
                           String processInstanceId, String title) {
    }

    public record StatusView(String processInstanceId, boolean finished,
                             List<TaskView> current, List<String> history) {
    }
}
