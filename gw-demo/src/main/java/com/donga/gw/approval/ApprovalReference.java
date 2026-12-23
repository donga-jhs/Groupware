package com.donga.gw.approval;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 참조자. Flowable 과 아무 상관이 없다.
 * 참조자는 "할 일"이 없으므로 엔진의 태스크로 만들면 안 된다.
 * 태스크로 만들면 참조자가 열어보기 전까지 결재가 끝나지 않는다.
 */
@Entity
@Table(name = "gw_approval_reference")
public class ApprovalReference {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** 결재 문서(프로세스 인스턴스) 식별자 */
    private String processInstanceId;

    private String userId;

    private boolean read;

    private LocalDateTime readAt;

    protected ApprovalReference() {
    }

    public ApprovalReference(String processInstanceId, String userId) {
        this.processInstanceId = processInstanceId;
        this.userId = userId;
    }

    public void markRead() {
        if (!this.read) {
            this.read = true;
            this.readAt = LocalDateTime.now();
        }
    }

    public Long getId() { return id; }
    public String getProcessInstanceId() { return processInstanceId; }
    public String getUserId() { return userId; }
    public boolean isRead() { return read; }
    public LocalDateTime getReadAt() { return readAt; }
}
