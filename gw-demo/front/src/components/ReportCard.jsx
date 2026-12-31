import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../api";
import Draft from "../pages/Draft";

// 대화 안에 뜨는 기안 문서 카드.
// 문서 한 편은 몇 분이 걸려 서버가 뒤에서 만든다. 창을 닫아도 서버에 남아 다시 열면 그대로다.
// 카드를 누르면 전자결재 기안 화면을 그대로 띄운다 — 거기서 고치고 결재선을 잡아 바로 상신한다.

const POLL_MS = 5000;

/** 화면에 쓸 짧은 모델 이름 */
export function modelName(name) {
  const cut = (name || "").split("/").pop().split(":")[0];
  return cut.replace(/[-_]gguf$/i, "");
}

/** 모델이 붙이는 마크다운 기호를 뗀다 */
export function cleanTitle(text) {
  return (text || "").replace(/^\s*#+\s*/, "").replace(/\*/g, "").trim();
}

const escape = (text) => text.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]);

/**
 * AI 가 쓴 글을 기안 본문으로 바꾼다.
 *
 * <p>모델은 마크다운으로 쓴다. 편집기는 그걸 글자로 보여 줘서 ## 과 ** 가 그대로 남는다.
 * 제목은 제목으로, 굵게는 굵게, 목록은 목록으로 바꿔 넘긴다.
 */
export function toHtml(text) {
  const inline = (line) => escape(line)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "$1");

  const out = [];
  let list = null;
  for (const raw of (text || "").split("\n")) {
    const line = raw.trim();
    if (!line) { if (list) { out.push("<" + list.tag + ">" + list.items.join("") + "</" + list.tag + ">"); list = null; } continue; }

    // 표는 서버가 붙여넣기 원본에서 그대로 떼어 둔 것이다. 글자로 바꾸면 태그가 그대로 보인다.
    if (line.startsWith("<table")) {
      if (list) { out.push("<" + list.tag + ">" + list.items.join("") + "</" + list.tag + ">"); list = null; }
      out.push(line);
      continue;
    }

    const heading = line.match(/^(#{1,6})\s*(.+)$/);
    const bullet = line.match(/^[-*·]\s+(.+)$/);
    const numbered = line.match(/^\d+[.)]\s+(.+)$/);

    if (list && !bullet && !numbered) {
      out.push("<" + list.tag + ">" + list.items.join("") + "</" + list.tag + ">");
      list = null;
    }
    if (heading) {
      out.push("<h3>" + inline(heading[2]) + "</h3>");
    } else if (bullet || numbered) {
      const tag = bullet ? "ul" : "ol";
      if (!list || list.tag !== tag) {
        if (list) out.push("<" + list.tag + ">" + list.items.join("") + "</" + list.tag + ">");
        list = { tag, items: [] };
      }
      list.items.push("<li>" + inline((bullet || numbered)[1]) + "</li>");
    } else {
      out.push("<p>" + inline(line) + "</p>");
    }
  }
  if (list) out.push("<" + list.tag + ">" + list.items.join("") + "</" + list.tag + ">");
  return out.join("");
}

export default function ReportCard({ id, onRemoved }) {
  const [report, setReport] = useState(null);
  const [opened, setOpened] = useState(false);
  const [gone, setGone] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    let alive = true;
    async function read() {
      try {
        const row = await api.get(`/api/ai/report/${id}`);
        if (!alive) return;
        setReport(row);
        if (row.status === "WORKING") timer.current = setTimeout(read, POLL_MS);
      } catch (ex) {
        // 지운 문서는 404 로 돌아온다. 오류가 아니라 없어진 것이니 조용히 표시한다.
        if (alive) setReport({ status: ex?.status === 404 ? "GONE" : "FAIL", fail_msg: "상태를 읽지 못했습니다." });
      }
    }
    read();
    return () => { alive = false; clearTimeout(timer.current); };
  }, [id]);

  async function remove(event) {
    event.stopPropagation();
    try {
      await api.del(`/api/ai/report/${id}`);
      setGone(true);
      if (onRemoved) onRemoved(id);
    } catch { /* 지우지 못해도 화면은 그대로 둔다 */ }
  }

  if (gone) return null;
  if (!report) return <div className="doc-chip doc-chip-wait"><i className="doc-spin" />문서를 준비하는 중</div>;
  if (report.status === "GONE") return <div className="doc-chip doc-chip-gone">지워진 문서입니다</div>;

  if (report.status === "WORKING") {
    return (
      <div className="doc-chip doc-chip-wait">
        <i className="doc-spin" aria-hidden="true" />
        기안 문서 생성 중
      </div>
    );
  }

  if (report.status === "FAIL") {
    return (
      <div className="doc-chip doc-chip-fail">
        {report.fail_msg || "만들지 못했습니다."}
        <button type="button" className="doc-del" onClick={remove} aria-label="지우기">✕</button>
      </div>
    );
  }

  return (
    <>
      <div className="doc-card" role="button" tabIndex={0}
        onClick={() => setOpened(true)}
        onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") setOpened(true); }}>
        <span className="doc-card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6" /><path d="M8 13h8M8 17h5" /></svg>
        </span>
        <span className="doc-card-text">
          <strong>{cleanTitle(report.title)}</strong>
          <small>{report.form_name}{report.model ? " · " + modelName(report.model) : ""} · 상신 전</small>
        </span>
        <button type="button" className="doc-del" onClick={remove} aria-label="지우기">✕</button>
      </div>
      {opened && createPortal(
        <DraftDialog report={report} onDialogClose={() => setOpened(false)} />, document.body)}
    </>
  );
}

/** 전자결재 기안 화면을 그대로 띄운다. 고치고 결재선을 잡아 여기서 상신한다. */
function DraftDialog({ report, onDialogClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);

  return (
    <dialog ref={dialog} className="gw-draft-dialog" aria-label="기안 작성" onClose={onDialogClose}>
      <div className="gw-draft-top">
        <b>{cleanTitle(report.title)}</b>
        <button type="button" className="gw-close" aria-label="닫기"
          onClick={() => dialog.current.close()}>×</button>
      </div>
      <div className="gw-draft-body">
        <Draft
          form={{ id: report.form_id, name: report.form_name }}
          resume={{
            id: "ai-" + report.id, formId: report.form_id, formName: report.form_name,
            values: { title: cleanTitle(report.title), html: toHtml(report.content) },
          }}
          onDone={() => dialog.current.close()} />
      </div>
    </dialog>
  );
}
