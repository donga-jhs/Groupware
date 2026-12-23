package com.donga.gw.approval;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/approval")
public class ApprovalController {

    private final ApprovalService approvalService;
    private final AuthService auth;

    public ApprovalController(ApprovalService approvalService, AuthService auth) {
        this.approvalService = approvalService;
        this.auth = auth;
    }

    @GetMapping("/mine")
    public List<ApprovalService.DraftView> mine(HttpServletRequest request) {
        return approvalService.recentDrafts(auth.require(request).loginId());
    }

    @GetMapping("/mine/{processId}")
    public ApprovalService.ReferenceDocument myDocument(@PathVariable String processId, HttpServletRequest request) {
        return approvalService.myDocument(processId, auth.require(request).loginId());
    }

    @PostMapping("/mine/{processId}/withdraw")
    public void withdraw(@PathVariable String processId, HttpServletRequest request) {
        approvalService.withdraw(processId, auth.require(request).loginId());
    }

    @GetMapping("/mine/{processId}/resume")
    public ApprovalService.WithdrawnDraft resume(@PathVariable String processId, HttpServletRequest request) {
        return approvalService.resume(processId, auth.require(request).loginId());
    }

    /** 상신 */
    @PostMapping("/draft")
    public Map<String, String> draft(@RequestBody ApprovalService.DraftRequest request, HttpServletRequest http) {
        return Map.of("processInstanceId", approvalService.draft(request, auth.require(http).loginId()));
    }

    @PostMapping(value = "/draft/with-files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, String> draftWithFiles(@RequestPart("draft") ApprovalService.DraftRequest request,
            @RequestPart("files") List<MultipartFile> files, HttpServletRequest http) {
        return Map.of("processInstanceId", approvalService.draftWithFiles(request, auth.require(http).loginId(), files));
    }

    @GetMapping("/attachments/{id}")
    public ResponseEntity<byte[]> attachment(@PathVariable long id, HttpServletRequest http) {
        var file = approvalService.attachment(id, auth.require(http).loginId());
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(file.name(), StandardCharsets.UTF_8).build().toString())
                .header("X-Content-Type-Options", "nosniff").body(file.content());
    }

    /** 개인 결재함 */
    @GetMapping("/tasks/{userId}")
    public List<ApprovalService.TaskView> tasks(@PathVariable String userId) {
        return approvalService.myTasks(userId);
    }

    @GetMapping("/tasks/{taskId}/document")
    public ApprovalService.ReferenceDocument taskDocument(@PathVariable String taskId, HttpServletRequest request) {
        return approvalService.taskDocument(taskId, auth.require(request).loginId());
    }

    @GetMapping("/inbox")
    public List<ApprovalService.InboxDocument> inbox(HttpServletRequest request) {
        return approvalService.inbox(auth.require(request).loginId());
    }

    /** 승인 */
    @PostMapping("/tasks/{taskId}/approve")
    public void approve(@PathVariable String taskId,
                        @RequestParam(required = false) String comment, HttpServletRequest request) {
        approvalService.approve(taskId, comment, auth.require(request).loginId());
    }

    /** 반려 */
    @PostMapping("/tasks/{taskId}/reject")
    public void reject(@PathVariable String taskId,
                       @RequestParam(required = false) String comment, HttpServletRequest request) {
        approvalService.reject(taskId, comment, auth.require(request).loginId());
    }

    /** 진행 현황 */
    @GetMapping("/status/{processInstanceId}")
    public ApprovalService.StatusView status(@PathVariable String processInstanceId) {
        return approvalService.status(processInstanceId);
    }

    /** 참조 문서함 */
    @GetMapping("/references/{userId}")
    public List<ApprovalService.ReferenceView> references(@PathVariable String userId, HttpServletRequest request) {
        if (!auth.require(request).loginId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        return approvalService.myReferences(userId);
    }

    @PostMapping("/references/{referenceId}/read")
    public ApprovalService.ReferenceDocument readReference(@PathVariable Long referenceId, HttpServletRequest request) {
        return approvalService.readReference(referenceId, auth.require(request).loginId());
    }
}
