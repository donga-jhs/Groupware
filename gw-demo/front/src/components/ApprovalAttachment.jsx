import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import PdfViewer from "./PdfViewer";

export function canPreviewApprovalFile(name) {
  return /\.(csv|pdf|docx?|xlsx?|pptx?|odt|ods|odp)$/i.test(name);
}

const csvRowLimit = 200;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < text.length && rows.length <= csvRowLimit; i++) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') {
      value += '"';
      i++;
    } else if (char === '"' && (quoted || !value)) {
      quoted = !quoted;
    } else if (!quoted && (char === "," || char === "\r" || char === "\n")) {
      row.push(value);
      value = "";
      if (char !== ",") {
        rows.push(row);
        row = [];
        if (char === "\r" && text[i + 1] === "\n") i++;
      }
    } else {
      value += char;
    }
  }
  if (row.length || value) rows.push([...row, value]);
  return rows;
}

function CsvPreview({ file }) {
  const [preview, setPreview] = useState(null);
  const [showSource, setShowSource] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const source = file.id == null ? file : await fetch("/api/approval/attachments/" + file.id, {
        signal: controller.signal,
      }).then((response) => {
        if (!response.ok) throw new Error();
        return response.blob();
      });
      const bytes = await source.arrayBuffer();
      let text;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        text = new TextDecoder("euc-kr").decode(bytes);
      }
      if (!controller.signal.aborted) setPreview({ text, rows: parseCsv(text) });
    }
    load().catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [file]);

  if (error) return <p role="alert">CSV 파일을 열지 못했습니다.</p>;
  if (!preview) return <p role="status">CSV 파일을 여는 중입니다.</p>;
  const { rows, text } = preview;
  if (!rows.length) return <p>내용이 없는 CSV 파일입니다.</p>;

  return <>
    <button type="button" className="b sm" onClick={() => setShowSource(!showSource)}>
      {showSource ? "표 보기" : "원문 보기"}
    </button>
    {showSource ? <pre className="approval-csv-preview approval-csv-source" tabIndex={0}>{text}</pre> : <>
    {rows.length > csvRowLimit && <p>처음 {csvRowLimit}개 행을 표시합니다.</p>}
    <div className="approval-csv-preview" tabIndex={0} aria-label="CSV 내용">
      <table className="t"><tbody>{rows.slice(0, csvRowLimit).map((row, index) => (
        <tr key={index}>{row.map((value, column) => <td key={column}>{value}</td>)}</tr>
      ))}</tbody></table>
    </div>
    </>}
  </>;
}

export default function ApprovalAttachment({ file, onClose, onReplace }) {
  const dialog = useRef(null);
  const pdf = /\.pdf$/i.test(file.name);
  const csv = /\.csv$/i.test(file.name);
  const [url, setUrl] = useState("");
  const [office, setOffice] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    dialog.current.showModal();
    if (!pdf) return;
    if (file.id != null) {
      setUrl("/api/approval/attachments/" + file.id);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file, pdf]);

  useEffect(() => {
    if (pdf || csv) return;
    let active = true;
    let ticketId;
    const payload = new FormData();
    if (file.id == null) payload.append("file", file);
    const request = file.id == null
      ? api.form("/api/approval/office/draft", payload)
      : api.post("/api/approval/attachments/" + file.id + "/office");
    request.then((result) => {
      if (!active) {
        api.del("/api/approval/office/" + result.id).catch(() => {});
        return;
      }
      ticketId = result.id;
      setOffice(result);
    })
      .catch(() => { if (active) setError("문서를 열지 못했습니다. 파일 형식, 크기 또는 편집 서버 연결을 확인하세요."); });
    return () => {
      active = false;
      if (ticketId) api.del("/api/approval/office/" + ticketId).catch(() => {});
    };
  }, [file, pdf, csv]);

  async function apply() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/approval/office/draft/" + office.id, { credentials: "same-origin" });
      if (!response.ok) throw new Error();
      onReplace(new File([await response.blob()], file.name, { type: file.type }));
      dialog.current.close();
    } catch {
      setError("편집본을 가져오지 못했습니다.");
      setLoading(false);
    }
  }

  const officeUrl = office && new URL(office.url);
  if (officeUrl) {
    officeUrl.searchParams.set("ui_defaults", "UIMode=tabbed;SavedUIState=false");
    officeUrl.searchParams.set("css_variables", "--gw-office-density=0.84;");
  }

  return <dialog ref={dialog} className="approval-file-screen" aria-label="첨부파일 전용 화면" onClose={(event) => {
    event.stopPropagation();
    onClose();
  }}>
    <header className="approval-file-toolbar">
      <button type="button" className="b" disabled={loading} onClick={() => dialog.current.close()}>← 결재 문서로 돌아가기</button>
      <h2 title={file.name}>{file.name}</h2>
      {office?.editable && onReplace && <button type="button" className="b p" disabled={loading} onClick={apply}>편집본 적용</button>}
    </header>
    {error && <p role="alert">{error}</p>}
    {pdf && url && <PdfViewer url={url} name={file.name} />}
    {csv && <CsvPreview file={file} />}
    {!pdf && !csv && !office && !error && <p role="status">문서를 여는 중입니다.</p>}
    {office && <iframe className="office" title={file.name} src={officeUrl.href} />}
  </dialog>;
}
