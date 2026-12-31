import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../App";
import ApprovalDocument, { ApprovalCells, ApprovalColumns } from "../components/ApprovalDocument";

export default function Inbox({ view, filter }) {
  const { me, bumpBadge } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [refs, setRefs] = useState([]);
  const [msg, setMsg] = useState("");
  const [reference, setReference] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [referenceError, setReferenceError] = useState("");
  const [params] = useSearchParams();
  const documentId = params.get("document");

  const openTask = useCallback(async (task) => {
    setReferenceError("");
    setReference(null);
    try {
      const document = await api.get("/api/approval/tasks/" + task.taskId + "/document");
      setSelectedTask(task);
      setReference(document);
    } catch {
      setReferenceError("전자결재 문서를 열지 못했습니다.");
    }
  }, []);

  const load = useCallback(async () => {
    try {
      if (view === "references") {
        setRefs(await api.get("/api/approval/references/" + me.loginId));
        return;
      }
      const list = await api.get("/api/approval/inbox");
      setTasks(list);
      const requested = list.find((task) => task.processInstanceId === documentId);
      if (requested) openTask(requested);
    } catch {
      setReferenceError("문서 목록을 불러오지 못했습니다.");
    }
  }, [me.loginId, openTask, view, documentId]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (taskId, how) => {
    const comment = window.prompt(how === "approve" ? "승인 의견 (없으면 비우세요)" : "반려 사유");
    if (how === "reject" && comment === null) return;
    await api.post(
      `/api/approval/tasks/${taskId}/${how}` +
        (comment ? "?comment=" + encodeURIComponent(comment) : "")
    );
    setMsg(how === "approve" ? "승인했습니다." : "반려했습니다. 기안자에게 돌아갑니다.");
    setReference(null);
    load();
    bumpBadge();
  };

  const readRef = async (r) => {
    setReferenceError("");
    try {
      const document = await api.post("/api/approval/references/" + r.id + "/read");
      setReference(document);
      setRefs((previous) => previous.map((row) => row.id === r.id ? { ...row, read: true } : row));
    } catch {
      setReferenceError("문서를 열지 못했습니다.");
    }
  };
  const unreadOnly = filter === "unread";
  const visibleRefs = refs.filter((row) => !unreadOnly || !row.read);
  const visibleTasks = tasks.filter((row) => filter === "all" || row.finished === (filter === "approved"));

  return (
    <>
      <h2 className="ttl">{view === "pending" ? "결재함 · " + ({ all: "전체", pending: "진행 중", approved: "완료" }[filter]) : "수신참조문서"}</h2>

      {view === "pending" && <div className="card approval-list-card">
          <table className="t approval-grid">
            <ApprovalColumns />
            <tbody>
              {visibleTasks.map((t) => (
                <tr key={t.taskId}>
                  <ApprovalCells metadata={t.metadata} onOpen={() => openTask(t)} />
                </tr>
              ))}
              {!visibleTasks.length && <tr><td colSpan={6} className="empty">해당 상태의 결재 문서가 없습니다.</td></tr>}
            </tbody>
          </table>
        {msg && <div className="btns"><span className="msg">{msg}</span></div>}
        {referenceError && <p role="alert">{referenceError}</p>}
      </div>}

      {view === "references" && <div className="card approval-list-card">
        {referenceError && <p role="alert">{referenceError}</p>}
          <table className="t approval-grid">
            <ApprovalColumns />
            <tbody>
              {visibleRefs.map((r) => (
                <tr key={r.id}>
                  <ApprovalCells metadata={r.metadata} onOpen={() => readRef(r)} />
                </tr>
              ))}
              {!visibleRefs.length && <tr><td colSpan={6} className="empty">{unreadOnly ? "미열람 문서가 없습니다." : "참조자로 지정된 문서가 없습니다."}</td></tr>}
            </tbody>
          </table>
      </div>}
      {reference && <ApprovalDocument document={reference} taskId={selectedTask?.taskId}
          onClose={() => setReference(null)}>
        {view === "pending" && selectedTask?.actionable && <div className="btns">
          <button type="button" className="b ok" onClick={() => act(selectedTask.taskId, "approve")}>승인</button>
          <button type="button" className="b no" onClick={() => act(selectedTask.taskId, "reject")}>반려</button>
        </div>}
      </ApprovalDocument>}
    </>
  );
}
