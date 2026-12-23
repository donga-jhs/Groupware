import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../App";
import { api } from "../api";
import Draft from "./Draft";
import Inbox from "./Inbox";
import { FormPicker, FormSettings } from "./ApprovalForms";
import ApprovalDocument, { ApprovalCells, ApprovalColumns } from "../components/ApprovalDocument";

const pending = "/inbox";
const submitted = "/inbox?view=submitted";
const references = "/inbox?view=references";
const states = { pending: "진행 중", approved: "완료", rejected: "반려", withdrawn: "임시저장" };
const draftFolders = Object.entries({ all: "전체", ...states });
const inboxFolders = Object.entries({ all: "전체", pending: "진행 중", approved: "완료" });

export default function Approval() {
  const { me, menus, badgeTick } = useAuth();
  const { pathname, key: navigationKey, state } = useLocation();
  // 보고서 만들기에서 넘어온 글. 양식과 제목·본문을 들고 온다.
  const fromReport = pathname === "/draft" && state?.reportId ? state : null;
  const [params] = useSearchParams();
  const writing = pathname === "/draft";
  const settings = !writing && params.get("view") === "settings";
  const canManage = me.roleCd === "ADMIN";
  const requested = params.get("view");
  const view = requested === "submitted" || requested === "references" ? requested : "pending";
  const folder = params.get("folder");
  const folders = view === "submitted" ? draftFolders : view === "pending" ? inboxFolders : [["unread", "미열람"]];
  const filter = folders.some(([key]) => key === folder) ? folder : "all";
  const hasInbox = menus.some((menu) => menu.url === pending);
  const canDraft = menus.some((menu) => menu.url === "/draft");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (writing || settings || !hasInbox || view !== "submitted") return;
    let active = true;
    setError("");
    api.get("/api/approval/mine").then((drafts) => {
      if (active) setData(drafts);
    }).catch(() => {
      if (active) setError("결재 현황을 불러오지 못했습니다.");
    });
    return () => { active = false; };
  }, [me.loginId, writing, settings, hasInbox, view, badgeTick]);

  const menu = (url, label, key, item = "all") => (
    <Link key={item} to={item === "all" ? url : url + (url.includes("?") ? "&" : "?") + "folder=" + item}
      aria-current={!writing && !settings && view === key && filter === item ? "page" : undefined}>{label}</Link>
  );

  return (
    <div className="approval-workspace">
      <aside className="approval-sidebar">
        <h1>전자결재</h1>
        {canDraft && <Link className="approval-compose" to="/draft" aria-current={writing ? "page" : undefined}>＋ 기안 작성</Link>}
        {hasInbox && <nav aria-label="전자결재 메뉴">
          <details open><summary>기안함</summary>
            {draftFolders.map(([item, label]) => menu(submitted, label, "submitted", item))}
          </details>
          <details open><summary>결재함</summary>
            {inboxFolders.map(([item, label]) => menu(pending, label, "pending", item))}
          </details>
          <details open><summary>수신참조문서</summary>
            {menu(references, "전체", "references")}
            {menu(references, "미열람", "references", "unread")}
          </details>
        </nav>}
        {canManage && <Link className="approval-settings" to="/inbox?view=settings" aria-current={settings ? "page" : undefined}>
          <span aria-hidden="true">⚙</span> 설정
        </Link>}
      </aside>
      <section className="approval-main" aria-label="전자결재 작업 영역">
        {settings ? canManage ? <FormSettings /> : <p role="alert">양식 관리 권한이 없습니다.</p>
          : writing ? fromReport
            ? <Draft key={"ai" + fromReport.reportId} form={{ id: fromReport.formId, name: fromReport.formName }}
                resume={{ id: "ai-" + fromReport.reportId, formId: fromReport.formId, formName: fromReport.formName,
                  values: { title: fromReport.title, html: fromReport.html } }} />
            : params.has("resume")
            ? <ResumeDraft key={navigationKey} id={params.get("resume")} />
            : <FormPicker key={navigationKey} renderDraft={(form) => <Draft key={form.id} form={form} />} />
          : view === "pending" || view === "references" ? (
          <Inbox key={view + filter} view={view} filter={filter} />
        ) : <>
          <header className="approval-page-head">
            <h2>기안함{filter !== "all" && " · " + states[filter]}</h2>
          </header>
          {error ? <p role="alert" className="card">{error}</p> : !data ? (
            <p role="status" className="card">기안 문서를 불러오는 중입니다.</p>
          ) : <DraftList key={filter} drafts={data} filter={filter} canDraft={canDraft} />}
        </>}
      </section>
    </div>
  );
}

function ResumeDraft({ id }) {
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.get("/api/approval/mine/" + encodeURIComponent(id) + "/resume").then(setSaved)
      .catch(() => setError("임시저장 문서를 열지 못했습니다."));
  }, [id]);
  if (error) return <p role="alert">{error}</p>;
  if (!saved) return <p role="status">문서를 불러오는 중입니다.</p>;
  return <Draft form={{ id: saved.formId, name: saved.formName }} resume={{ ...saved, id }} />;
}

function DraftList({ drafts, filter, canDraft }) {
  const navigate = useNavigate();
  const { bumpBadge } = useAuth();
  const [document, setDocument] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  async function openDraft(row) {
    setError("");
    try {
      const result = await api.get("/api/approval/mine/" + encodeURIComponent(row.id));
      setDocument({ ...result, id: row.id, status: row.status });
    } catch {
      setError("전자결재 문서를 열지 못했습니다.");
    }
  }
  async function withdraw() {
    if (!window.confirm(`“${document.title}”의 상신을 취소하고 임시저장으로 돌릴까요?`)) return;
    setSubmitting(true);
    setError("");
    try {
      await api.post("/api/approval/mine/" + encodeURIComponent(document.id) + "/withdraw");
      setDocument(null);
      bumpBadge();
    } catch (e) {
      setError(e.status === 409 ? "이미 결재 또는 합의가 처리되었습니다." : "상신을 취소하지 못했습니다.");
    } finally { setSubmitting(false); }
  }
  const visible = drafts.filter((draft) => filter === "all" || draft.status === filter);
  return (
    <section className="card approval-recent">
      {error && !document && <p role="alert">{error}</p>}
      <table className="t approval-grid">
        <ApprovalColumns />
        <tbody>
          {visible.map((draft) => (
            <tr key={draft.id}><ApprovalCells metadata={draft.metadata} onOpen={() => openDraft(draft)} /></tr>
          ))}
          {!visible.length && <tr><td colSpan={6} className="empty">해당 상태의 기안 문서가 없습니다.</td></tr>}
        </tbody>
      </table>
      {document && <ApprovalDocument document={document} onClose={() => setDocument(null)}>
        {error && <span role="alert">{error}</span>}
        <button type="button" className="b p" disabled={document.status !== "withdrawn" || !canDraft || submitting}
          onClick={() => navigate("/draft?resume=" + encodeURIComponent(document.id))}>상신</button>
        <button type="button" className="b no" disabled={!document.canWithdraw || submitting} onClick={withdraw}>상신취소</button>
      </ApprovalDocument>}
    </section>
  );
}
