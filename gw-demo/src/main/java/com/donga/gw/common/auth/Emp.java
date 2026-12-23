package com.donga.gw.common.auth;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/** 사원 = 로그인 사용자 */
@Entity
@Table(name = "gw_emp")
public class Emp {

    @Id
    @Column(name = "emp_no", length = 20)
    private String empNo;

    @Column(name = "login_id", nullable = false, length = 50, unique = true)
    private String loginId;

    @Column(name = "emp_nm", nullable = false, length = 50)
    private String empNm;

    @Column(name = "dept_cd", length = 20)
    private String deptCd;

    @Column(name = "title_nm", length = 30)
    private String titleNm;

    @Column(length = 120)
    private String email;

    @Column(length = 30)
    private String mobile;

    /** BCrypt 해시. 평문을 넣지 않는다 */
    @Column(nullable = false, length = 100)
    private String password;

    @Column(name = "role_cd", nullable = false, length = 20)
    private String roleCd;

    @Column(name = "retire_yn", nullable = false, length = 1)
    private String retireYn;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    protected Emp() {
    }

    public void changePassword(String hashed) {
        this.password = hashed;
        this.updatedAt = LocalDateTime.now();
    }

    public boolean isRetired() {
        return "Y".equals(retireYn);
    }

    public boolean isAdmin() {
        return "ADMIN".equals(roleCd);
    }

    public String getEmpNo() { return empNo; }
    public String getLoginId() { return loginId; }
    public String getEmpNm() { return empNm; }
    public String getDeptCd() { return deptCd; }
    public String getTitleNm() { return titleNm; }
    public String getEmail() { return email; }
    public String getMobile() { return mobile; }
    public String getPassword() { return password; }
    public String getRoleCd() { return roleCd; }
}
