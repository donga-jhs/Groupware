package com.donga.gw.admin;

import com.donga.gw.approval.ApprovalService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 관리자가 「무슨 일이 있었나」 를 들여다보는 자리.
 *
 * 전자결재·AI 질문·접속, 셋 다 평소에는 당사자만 보는 것들이다.
 * 그래서 통합검색에는 안 나오고 여기에만 모인다 — 전체를 보는 길은 하나여야
 * 누가 언제 들여다봤는지도 따질 수 있다.
 *
 * 관리자인지는 MenuAuthInterceptor 가 gw_menu.api_pattern 으로 거른다.
 * ADMIN 에게만 권한을 준 메뉴라 여기까지 오는 사람은 이미 관리자다.
 */
@RestController
@RequestMapping("/api/admin/audit")
public class AdminAuditController {

    private final ApprovalService approval;
    private final JdbcTemplate jdbc;

    public AdminAuditController(ApprovalService approval, JdbcTemplate jdbc) {
        this.approval = approval;
        this.jdbc = jdbc;
    }

    // ───────────────────────────────── 전자결재

    /** 결재선에 없어도 전부 본다. 회수된 문서도 뺀 것 없이 */
    @GetMapping("/approval/list")
    public List<ApprovalService.DraftView> approvals(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String drafter,
            @RequestParam(defaultValue = "50") int limit) {
        return approval.allDocuments(q, drafter, Math.min(limit, 200));
    }

    @GetMapping("/approval/{pid}")
    public ApprovalService.ReferenceDocument approvalDocument(@PathVariable String pid) {
        return approval.anyDocument(pid);
    }

    // ───────────────────────────────── AI 질문·답변

    /**
     * AI 가 사내 문서를 읽고 답한 기록.
     *
     * 답 전문까지 꺼내면 화면이 못 읽을 만큼 길어진다. 목록은 앞머리만 주고,
     * 전문은 한 줄을 펼칠 때 따로 가져간다.
     */
    @GetMapping("/ai/list")
    public List<Map<String, Object>> aiLog(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "50") int limit) {
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase() + "%";
        return jdbc.queryForList("""
                select l.ask_id, l.login_id, coalesce(e.emp_nm, '') as emp_nm,
                       l.question, left(coalesce(l.answer, ''), 200) as answer_head,
                       l.fail_msg, l.sources, l.model, l.took_ms, l.created_at,
                       (l.answer is not null and length(l.answer) > 200) as more
                  from gw_ai_ask_log l
                  left join gw_emp e on e.emp_no = l.emp_no
                 where (cast(? as varchar) is null
                        or lower(l.question) like cast(? as varchar)
                        or lower(coalesce(l.answer, '')) like cast(? as varchar))
                 order by l.ask_id desc
                 limit ?
                """, like, like, like, Math.min(limit, 200));
    }

    @GetMapping("/ai/{askId}")
    public Map<String, Object> aiAnswer(@PathVariable long askId) {
        return jdbc.queryForMap(
                "select ask_id, question, answer, fail_msg, sources from gw_ai_ask_log where ask_id = ?", askId);
    }

    // ───────────────────────────────── 접속

    /** 로그인 시도. 실패가 몰리면 여기서 먼저 보인다 */
    @GetMapping("/login/list")
    public List<Map<String, Object>> loginHistory(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "100") int limit) {
        String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase() + "%";
        return jdbc.queryForList("""
                select h.hist_id, h.login_id, coalesce(e.emp_nm, '') as emp_nm,
                       h.result_cd, h.ip, h.logged_at
                  from gw_login_hist h
                  left join gw_emp e on lower(e.login_id) = lower(h.login_id)
                 where (cast(? as varchar) is null or lower(h.login_id) like cast(? as varchar))
                 order by h.hist_id desc
                 limit ?
                """, like, like, Math.min(limit, 500));
    }

    /** 최근 하루 실패가 몇 번이나 났는지. 머리에 띄워 둘 숫자 */
    @GetMapping("/login/summary")
    public Map<String, Object> loginSummary() {
        return jdbc.queryForMap("""
                select count(*) filter (where result_cd = 'FAIL') as fails,
                       count(*) filter (where result_cd = 'OK')   as oks,
                       count(distinct login_id) filter (where result_cd = 'FAIL') as fail_ids
                  from gw_login_hist
                 where logged_at > now() - interval '1 day'
                """);
    }
}
