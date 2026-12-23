package com.donga.gw.approval;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ApprovalReferenceRepository extends JpaRepository<ApprovalReference, Long> {

    List<ApprovalReference> findByUserIdOrderByIdDesc(String userId);

    List<ApprovalReference> findByProcessInstanceId(String processInstanceId);
}
