import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../App";
import ApprovalLinePicker from "../components/ApprovalLinePicker";
import RichEditor from "../components/RichEditor";
import ApprovalAttachment, { canPreviewApprovalFile } from "../components/ApprovalAttachment";

export default function Draft({ form, resume, onDone }) {
  const { me, users, bumpBadge } = useAuth();
  const navigate = useNavigate();
  const [lineOpen, setLineOpen] = useState(false);
  const key = "gw-approval-draft:" + me.loginId + ":" + (resume ? "resume:" + resume.id : form.id);
  const keptFiles = resume?.files ?? [];
  const [people, setPeople] = useState(users);
  const [files, setFiles] = useState([]);
  const [preview, setPreview] = useState(null);
  const fileInput = useRef(null);
  const [draft, setDraft] = useState(() => {
    const values = resume?.values;
    const priorSteps = values?.approvalSteps ?? [
      { role: "결재", userId: values?.teamLeaderId },
      ...(values?.agreeUserIds ?? []).map((userId) => ({ role: "합의", userId })),
      { role: "결재", userId: values?.deptHeadId },
    ].filter(({ userId }) => userId);
    const initial = { title: values?.title ?? "", body: values?.html ?? form.body ?? "", steps: priorSteps,
      refs: [...new Set([...(values?.referenceUserIds ?? []), ...(values?.recipientUserIds ?? []), ...(values?.circulationUserIds ?? [])])],
      related: values?.related ?? [] };
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (!saved) return initial;
      const { recipients, circulation, ...editable } = saved;
      const refs = [...new Set([...(editable.refs ?? []), ...(recipients ?? []), ...(circulation ?? [])])];
      if (Array.isArray(saved.steps)) return { ...initial, ...editable, refs };
      const steps = [
        { role: "결재", userId: saved.leader },
        ...(saved.agree || []).map((userId) => ({ role: "합의", userId })),
        { role: "결재", userId: saved.head },
      ].filter(({ userId }) => userId);
      return { ...initial, ...editable, refs, steps };
    }
    catch { return initial; }
  });
  const [feedback, setFeedback] = useState(null);
  const [sending, setSending] = useState(false);
  const change = (name, value) => setDraft((previous) => ({ ...previous, [name]: value }));
  useEffect(() => { api.get("/api/org/emps").then(setPeople).catch(() => {}); }, []);

  function addFiles(event) {
    const next = [...files, ...event.target.files];
    if (next.length + keptFiles.length > 10 ||
        [...keptFiles, ...next].reduce((total, file) => total + file.size, 0) > 40 * 1024 * 1024) {
      setFeedback({ error: true, text: "첨부는 최대 10개, 합계 40MB까지 가능합니다." });
    } else {
      setFiles(next);
      setFeedback(null);
    }
    event.target.value = "";
  }

  function saveLocal() {
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      setFeedback({ text: "이 브라우저에 임시 저장했습니다. 첨부파일은 상신할 때 저장됩니다." });
    } catch { setFeedback({ error: true, text: "임시 저장하지 못했습니다." }); }
  }

  async function submit(event) {
    event.preventDefault();
    if (sending) return;
    if (!draft.title.trim() || !draft.steps.some(({ role }) => role === "결재")) {
      setFeedback({ error: true, text: "기안제목을 입력하고 결재자를 한 명 이상 지정하세요." });
      return;
    }
    setSending(true);
    setFeedback(null);
    try {
      const request = {
        formId: form.id, title: draft.title.trim(), html: draft.body, drafterId: me.loginId,
        steps: draft.steps, resumeId: resume?.id,
        referenceUserIds: draft.refs,
        relatedIds: draft.related.map(({ id }) => id),
      };
      if (files.length) {
        const payload = new FormData();
        payload.append("draft", new Blob([JSON.stringify(request)], { type: "application/json" }));
        files.forEach((file) => payload.append("files", file));
        await api.form("/api/approval/draft/with-files", payload);
      } else {
        await api.post("/api/approval/draft", request);
      }
    } catch (error) {
      setFeedback({ error: true, text: error.message });
      setSending(false);
      return;
    }
    try { localStorage.removeItem(key); } catch { /* 상신은 이미 완료됐다. */ }
    bumpBadge();
    if (onDone) { onDone(); return; }
    navigate("/inbox?view=submitted");
  }

  const member = (id) => people.find((user) => (user.login_id || user.loginId) === id);
  const name = (id) => {
    const person = member(id);
    return person?.emp_nm || person?.empNm || id;
  };
  const personText = (id) => {
    const person = member(id);
    const position = [person?.title_nm || person?.titleNm, person?.duty_nm || person?.dutyNm].filter(Boolean).join(" / ");
    return position ? name(id) + " " + position : name(id);
  };
  const sharedWith = draft.refs;

  return <form className="approval-draft" onSubmit={submit}>
    <h2 className="ttl">{form.name}</h2>
    <dl className="approval-draft-meta">
      <dt>기안양식</dt><dd>{form.name}</dd>
      <dt>기안자</dt><dd>{me.empNm}</dd>
      <dt>기안부서</dt><dd>{me.deptNm || "—"}</dd>
    </dl>
    <section className="approval-draft-section">
      <div className="approval-section-head"><h3>결재선</h3>
        <button type="button" className="b p" onClick={() => setLineOpen(true)}>결재선 설정</button>
      </div>
      <table className="approval-line-summary" aria-label="결재선">
        <tbody>
          {["결재", "합의"].map((role) => {
            const steps = draft.steps.filter((step) => step.role === role);
            return <tr key={role}><th scope="row">{role}</th><td>
              {steps.length ? <ul className="approval-line-people">
                {steps.map(({ userId }, index) => <li key={index}>{personText(userId)}</li>)}
              </ul> : <span className="approval-line-empty">미지정</span>}
            </td></tr>;
          })}
          <tr><th scope="row">수신참조</th><td>
            {sharedWith.length ? <ul className="approval-line-people">
              {sharedWith.map((id) => <li key={id}>{personText(id)}</li>)}
            </ul> : <span className="approval-line-empty">미지정</span>}
          </td></tr>
        </tbody>
      </table>
      {lineOpen && <ApprovalLinePicker draft={draft} people={people} drafter={me.empNm} deptCd={me.deptCd}
        onApply={(line) => setDraft((previous) => ({ ...previous, ...line }))}
        onClose={() => setLineOpen(false)} />}
    </section>
    <section className="approval-draft-section">
      <h3>기안내용</h3>
      <div className="approval-draft-fields">
        <label htmlFor="approval-draft-title">기안제목</label>
        <div className="approval-field-value">
          <input id="approval-draft-title" required maxLength={50} placeholder="제목 입력" value={draft.title} onChange={(event) => change("title", event.target.value)} />
          <small>{draft.title.length} / 50</small>
        </div>
        <label htmlFor="approval-draft-files">파일첨부</label>
        <div className="approval-field-value">
          <input ref={fileInput} type="file" id="approval-draft-files" multiple hidden onChange={addFiles} />
          <button type="button" className="b sm" onClick={() => fileInput.current.click()}>파일 선택</button>
          <small>{files.length + keptFiles.length} / 10</small>
          {keptFiles.map((file) => canPreviewApprovalFile(file.name)
            ? <button key={file.id} type="button" className="b sm" onClick={() => setPreview({ file })}>{file.name} 열기</button>
            : <a key={file.id} href={"/api/approval/attachments/" + file.id} download>{file.name}</a>)}
          {files.map((file, index) => <span className="approval-file-chip" key={index}>
            {canPreviewApprovalFile(file.name)
              ? <button type="button" className="b sm" onClick={() => setPreview({ file, index })}>{file.name} 열기</button>
              : file.name}
            <button type="button" className="b sm" aria-label={file.name + " 제거"}
              onClick={() => setFiles((previous) => previous.filter((_, i) => i !== index))}>×</button>
          </span>)}
        </div>
      </div>
      <RichEditor variant="document" value={draft.body} onChange={(value) => change("body", value)} minHeight={360} />
    </section>
    {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    <footer className="btns approval-draft-actions">
      <button type="button" className="b" disabled={sending} onClick={saveLocal}>임시 저장</button>
      <button type="submit" className="b p" disabled={sending}>{sending ? "상신 중…" : "상신"}</button>
      <button type="button" className="b" disabled={sending} onClick={() => (onDone ? onDone() : navigate("/inbox?view=submitted"))}>닫기</button>
    </footer>
    {preview && <ApprovalAttachment file={preview.file} onClose={() => setPreview(null)}
      onReplace={preview.index == null ? undefined : (file) => {
        setFiles((previous) => previous.map((item, index) => index === preview.index ? file : item));
      }} />}
  </form>;
}
