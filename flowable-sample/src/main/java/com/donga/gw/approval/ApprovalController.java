package com.donga.gw.approval;

import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/approval")
public class ApprovalController {

    private final ApprovalService approvalService;

    public ApprovalController(ApprovalService approvalService) {
        this.approvalService = approvalService;
    }

    /** 상신 */
    @PostMapping("/draft")
    public Map<String, String> draft(@RequestBody ApprovalService.DraftRequest request) {
        return Map.of("processInstanceId", approvalService.draft(request));
    }

    /** 개인 결재함 */
    @GetMapping("/tasks/{userId}")
    public List<ApprovalService.TaskView> tasks(@PathVariable String userId) {
        return approvalService.myTasks(userId);
    }

    /** 승인 */
    @PostMapping("/tasks/{taskId}/approve")
    public void approve(@PathVariable String taskId,
                        @RequestParam(required = false) String comment) {
        approvalService.approve(taskId, comment);
    }

    /** 반려 */
    @PostMapping("/tasks/{taskId}/reject")
    public void reject(@PathVariable String taskId,
                       @RequestParam(required = false) String comment) {
        approvalService.reject(taskId, comment);
    }

    /** 진행 현황 */
    @GetMapping("/status/{processInstanceId}")
    public ApprovalService.StatusView status(@PathVariable String processInstanceId) {
        return approvalService.status(processInstanceId);
    }

    /** 참조 문서함 */
    @GetMapping("/references/{userId}")
    public List<ApprovalReference> references(@PathVariable String userId) {
        return approvalService.myReferences(userId);
    }

    @PostMapping("/references/{referenceId}/read")
    public void readReference(@PathVariable Long referenceId) {
        approvalService.readReference(referenceId);
    }
}
