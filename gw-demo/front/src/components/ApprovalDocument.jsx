import { useEffect, useRef, useState } from "react";
import ApprovalSummary from "./ApprovalSummary";
import { useAuth } from "../App";
import ApprovalAttachment, { canPreviewApprovalFile } from "./ApprovalAttachment";

const frameHead = "<!doctype html><meta charset='utf-8'><meta http-equiv='Content-Security-Policy' content=\"default-src 'none'; style-src 'unsafe-inline'\"><style>body{font:14px system-ui;color:#1c2637;margin:14px}table{border-collapse:collapse}td,th{border:1px solid #ccd4df;padding:6px}</style>";

const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" });

export function ApprovalColumns() {
  return <thead><tr>
    {["문서번호", "기안양식", "기안제목", "상태", "기안자", "기안일"].map((label) => <th key={label} scope="col">{label}</th>)}
  </tr></thead>;
}

export function ApprovalCells({ metadata, onOpen }) {
  const { users } = useAuth();
  const { number, formName, title, drafterId, draftedAt, status } = metadata;
  return <>
    <td>{number || "—"}</td>
    <td>{formName || "—"}</td>
    <td><ApprovalTitle title={title} onOpen={onOpen} /></td>
    <td>{{ pending: "진행 중", approved: "완료", rejected: "반려", withdrawn: "임시저장" }[status] || "—"}</td>
    <td>{users.find((user) => user.loginId === drafterId)?.empNm || drafterId || "—"}</td>
    <td>{draftedAt ? dateFormat.format(new Date(draftedAt)) : "—"}</td>
  </>;
}

function ApprovalTitle({ title, onOpen }) {
  return <button type="button" className="approval-document-link" onClick={onOpen}>
    {title || "제목 없음"}
  </button>;
}

export default function ApprovalDocument({ document, onClose, children, taskId }) {
  const { users } = useAuth();
  const dialog = useRef(null);
  const [attachment, setAttachment] = useState(null);
  const { flow } = document;
  const metadata = document.metadata ?? {};
  useEffect(() => { dialog.current.showModal(); }, []);
  const person = (id) => users.find((user) => user.loginId === id);
  const name = (id) => person(id)?.empNm ?? id;
  const names = (ids) => ids.map((id) => [name(id), person(id)?.titleNm].filter(Boolean).join(" ")).join(" · ");
  return (
    <dialog ref={dialog} className="approval-document-dialog" aria-label="전자결재 문서 상세" onClose={onClose}>
      <div className="btns approval-document-actions">
        {children}
        <button type="button" className="b" onClick={() => dialog.current.close()}>닫기</button>
      </div>
      <header className="my-head">
        <h2>{document.title || "제목 없음"}</h2>
      </header>
      {taskId && <ApprovalSummary taskId={taskId} />}
      <dl className="approval-draft-meta">
        <dt>기안양식</dt><dd>{metadata.formName || "—"}</dd>
        <dt>문서번호</dt><dd>{metadata.number || "—"}</dd>
        <dt>기안자</dt><dd>{name(metadata.drafterId) || "—"}</dd>
        <dt>기안일</dt><dd>{metadata.draftedAt ? dateFormat.format(new Date(metadata.draftedAt)) : "—"}</dd>
      </dl>
      <section className="approval-draft-section">
        <h3>결재선</h3>
        <table className="approval-line-summary" aria-label="결재선"><tbody>
          {["결재", "합의"].map((role) => <tr key={role}><th scope="row">{role}</th>
            <td>{names((document.steps ?? []).filter((step) => step.role === role).map((step) => step.userId)) || "미지정"}</td></tr>)}
          <tr><th scope="row">수신참조</th><td>{names(document.references ?? []) || "미지정"}</td></tr>
        </tbody></table>
      </section>
      <section className="approval-draft-section">
        <h3>기안내용</h3>
        <dl className="approval-draft-meta approval-document-fields">
          <dt>기안제목</dt><dd>{document.title || "제목 없음"}</dd>
          <dt>파일첨부</dt><dd>{document.files?.length ? document.files.map((file) => (
            canPreviewApprovalFile(file.name)
              ? <button type="button" className="b sm" key={file.id} onClick={() => setAttachment({ file })}>{file.name} 열기</button>
              : <a key={file.id} href={"/api/approval/attachments/" + file.id} download>{file.name}</a>
          )) : "—"}</dd>
        </dl>
        <iframe title="전자결재 문서 본문" className="approval-reference-body" sandbox="" srcDoc={frameHead + document.html} />
      </section>
      {!!document.relatedTitles?.length && <section><h3>참조문서</h3><ul>{document.relatedTitles.map((title, index) => (
        <li key={index}>{title || "제목 없음"}</li>
      ))}</ul></section>}
      <details className="approval-document-history">
      <summary>결재 진행 이력</summary>
      <p>{flow.finished ? "처리 종료" : "진행 중"}
        {flow.current.map(({ assignee, step }) => " · " + name(assignee) + " (" + step + ")")}
      </p>
      <table className="t">
        <thead><tr><th>단계</th><th>처리자</th><th>처리 시각</th></tr></thead>
        <tbody>{flow.history.map((entry, index) => {
          const [step, assignee, time] = entry.split(" / ");
          return <tr key={index}><td>{step}</td><td>{name(assignee)}</td><td>{time}</td></tr>;
        })}</tbody>
      </table>
      </details>
      {attachment && <ApprovalAttachment {...attachment} onClose={() => setAttachment(null)} />}
    </dialog>
  );
}
