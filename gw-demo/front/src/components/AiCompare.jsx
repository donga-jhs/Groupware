import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import ReportCard, { cleanTitle } from "./ReportCard";

const MAX_ATTACHMENTS = 8;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const SAMPLES = [
  "아직 열리지 않은 팀 회의의 기록 양식을 작성해 주세요. 안건은 연말정산 일정과 신규 입사자 자리 배치입니다. 안건별 논의 질문을 적고 결정 사항·담당자·기한은 비워 주세요.",
  "사무실 복합기 교체 구매 요청서를 써 주세요. 기존 장비가 5년 됐고 고장이 잦습니다.",
  "12월 사내 보안 점검 안내 공지를 써 주세요. 전 직원 비밀번호 변경이 필요합니다.",
];

function Attachment({ file, remove }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!/\.(png|jpe?g)$/i.test(file.name)) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return <div className="gw-chip" title={file.name}>
    {url && <img src={url} alt="" />}
    <span>{file.name}</span>
    <button aria-label={file.name + " 제거"} onClick={remove}>×</button>
  </div>;
}

/**
 * 붙여넣은 내용에서 표를 떼어낸다.
 *
 * 한글이나 엑셀의 표를 평문으로 받으면 칸 구조가 통째로 사라진다. 실제로 받아 보면
 * 한 줄에 한 칸씩 쪼개져 들어와 어디까지가 한 행인지 알 수 없다. 그 상태로 AI 에 넘기면
 * 열을 헷갈려 판매가 자리에 합계를 적는다.
 *
 * 클립보드에는 평문과 함께 HTML 도 들어 있고, 거기엔 표가 표인 채로 남아 있다.
 * 그쪽을 읽어 칸 구조를 지키고, 글에는 [[표1]] 자리만 남긴다.
 */
function splitTables(html, already) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const found = [];
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    const grid = Array.from(table.rows)
      .map(row => Array.from(row.cells).flatMap(cell => {
        const text = (cell.textContent || "").replace(/\s+/g, " ").trim();
        // 가로로 합쳐진 칸은 그 수만큼 빈 칸을 채워야 아래 행과 열이 맞는다.
        return [text, ...Array(Math.max(0, (cell.colSpan || 1) - 1)).fill("")];
      }))
      .filter(row => row.some(cell => cell));
    if (grid.length < 2) continue;
    found.push(grid);
    table.replaceWith(doc.createTextNode("\n[[표" + (already + found.length) + "]]\n"));
  }
  const text = (doc.body.textContent || "").replace(/\r/g, "").replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n").trim();
  return { text, tables: found };
}

function combineSources(parts) {
  const labels = parts.map((_, i) => parts.length === 1 ? "" : "[파일 " + (i + 1) + "]\n");
  let remaining = 6000 - labels.join("\n\n").length;
  const texts = [];
  // 짧은 자료부터 배정해 남는 분량을 긴 자료에 나눈다.
  const order = parts.map((_, i) => i).sort((a,b) => parts[a].text.length - parts[b].text.length);
  order.forEach((i, index) => {
    texts[i] = parts[i].text.slice(0, Math.floor(remaining / (order.length - index))).replace(/[\uD800-\uDBFF]$/, "");
    remaining -= texts[i].length;
  });
  return {
    sourceText: texts.map((text, i) => labels[i] + text).join("\n\n"),
    shortened: parts.some((p, i) => p.truncated || texts[i] !== p.text),
  };
}
/**
 * 문서를 만들어 달라는 말인지 가린다.
 *
 * 짧은 질문은 그 자리에서 답하는 게 빠르고, 기안문·보고서는 몇 분이 걸려 뒤에서 만들어야 한다.
 * 사용자가 고르게 하지 않고 적은 말로 가른다.
 */
const DOCUMENT_WORDS = /(기안|품의|보고서|공문|계획서|제안서|보고자료|초안|작성해|만들어|써\s?줘|써줘|정리해\s?줘)/;
const LONG_INPUT = 1200;

export function looksLikeDocument(text, sourceText) {
  const whole = (text || "") + (sourceText || "");
  if (whole.length >= LONG_INPUT) return true;
  return DOCUMENT_WORDS.test(text || "");
}

export default function AiCompare({ onClose }) {
  const dialog = useRef(null);
  const input = useRef(null);
  const picker = useRef(null);
  const log = useRef(null);
  const sending = useRef(false);
  const [ask, setAsk] = useState("");
  const [files, setFiles] = useState([]);
  const [turns, setTurns] = useState([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [chats, setChats] = useState([]);
  const [chatId, setChatId] = useState(null);
  const [models, setModels] = useState([]);
  const [model, setModel] = useState("");
  // 붙여넣은 표. 글에는 [[표1]] 자리만 남고 칸 값은 여기 있다가 전송할 때 같이 간다.
  const [tables, setTables] = useState([]);

  // 지난 대화 목록. 왼쪽에 제목으로 세운다.
  const loadChats = () => api.get("/api/ai/chats").then(setChats).catch(() => {});
  useEffect(() => { loadChats(); }, []);

  /** 대화 하나를 열어 주고받은 내용을 올린다 */
  async function openChat(id) {
    try {
      const rows = await api.get("/api/ai/chats/" + id);
      const list = [];
      for (const row of rows) {
        if (row.role === "user") list.push({ content: row.content, answer: "" });
        else if (list.length) {
          list[list.length - 1].answer = row.content;
          list[list.length - 1].reportId = row.report_id || undefined;
        }
      }
      setTurns(list);
      setChatId(id);
      setError("");
    } catch { setError("대화를 불러오지 못했습니다."); }
  }

  /** 대화를 지운다 */
  async function removeChat(id, event) {
    event.stopPropagation();
    try {
      await api.del("/api/ai/chats/" + id);
      if (chatId === id) { setChatId(null); setTurns([]); }
      await loadChats();
    } catch { setError("지우지 못했습니다."); }
  }

  /** 새 대화 */
  function newChat() {
    setChatId(null);
    setTurns([]);
    setError("");
  }

  /** 대화가 없으면 하나 열고, 주고받은 내용을 서버에 남긴다 */
  async function keep(question, answer, reportId) {
    try {
      let id = chatId;
      if (!id) {
        const made = await api.post("/api/ai/chats", { title: question });
        id = made.id;
        setChatId(id);
      }
      await api.post("/api/ai/chats/" + id + "/turns", { role: "user", content: question });
      await api.post("/api/ai/chats/" + id + "/turns", { role: "ai", content: answer || "", reportId });
      await loadChats();
    } catch { /* 남기지 못해도 대화는 그대로 쓴다 */ }
  }
  // 고를 수 있는 모델을 받아 온다. 못 받아도 창은 그대로 쓴다 — 빈 값이면 서버가 기본 모델로 답한다.
  useEffect(() => {
    api.get("/api/ai/models")
      .then(list => {
        if (!Array.isArray(list) || !list.length) return;
        setModels(list);
        setModel((list.find(m => m.current) || list[0]).name);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const el = dialog.current;
    const fit = () => {
      const r = el.getBoundingClientRect();
      el.style.left = Math.max(0, Math.min(r.left, innerWidth - r.width)) + "px";
      el.style.top = Math.max(0, Math.min(r.top, innerHeight - r.height)) + "px";
    };
    el.show();
    el.style.left = (innerWidth - el.offsetWidth) / 2 + "px";
    el.style.top = (innerHeight - el.offsetHeight) / 2 + "px";
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  function beginDrag(e, resize = false) {
    if (e.button !== 0 || e.target.closest("button")) return;
    const handle = e.currentTarget;
    const el = dialog.current;
    const r = el.getBoundingClientRect();
    const x = e.clientX, y = e.clientY;
    handle.setPointerCapture(e.pointerId);
    handle.onpointermove = ev => {
      const dx = ev.clientX - x, dy = ev.clientY - y;
      if (resize) {
        el.style.width = Math.max(0, Math.min(innerWidth - r.left, r.width + dx)) + "px";
        el.style.height = Math.max(0, Math.min(innerHeight - r.top, r.height + dy)) + "px";
      } else {
        el.style.left = Math.max(0, Math.min(innerWidth - r.width, r.left + dx)) + "px";
        el.style.top = Math.max(0, Math.min(innerHeight - r.height, r.top + dy)) + "px";
      }
    };
    handle.onlostpointercapture = () => { handle.onpointermove = null; };
  }
  useEffect(() => {
    log.current.scrollTop = log.current.scrollHeight;
    if (!status) input.current.focus();
  }, [turns, status]);
  useEffect(() => {
    input.current.style.height = "auto";
    input.current.style.height = input.current.scrollHeight + "px";
  }, [ask]);

  function attach(next) {
    if (sending.current) return;
    const invalid = next.find(file => !/\.(pdf|jpe?g|png)$/i.test(file.name)
      || !file.size || file.size > MAX_FILE_BYTES);
    if (invalid) {
      setError(invalid.name + " · PDF, JPG, PNG 파일만 첨부할 수 있습니다. 파일당 최대 10MB입니다.");
      return;
    }
    if (files.length + next.length > MAX_ATTACHMENTS) {
      setError("한 메시지에 파일을 최대 " + MAX_ATTACHMENTS + "개 첨부할 수 있습니다.");
      return;
    }
    setError("");
    setFiles(prev => [...prev, ...next]);
    input.current.focus();
  }

  async function send() {
    const content = ask.trim();
    if (sending.current || !content) return;
    sending.current = true;
    const turn = { content, name: files.map((f,i) => (files.length > 1 ? (i+1) + ". " : "") + f.name).join(" · ") };
    const history = turns.slice(-3).flatMap(t => [
      { role: "user", content: t.content },
      { role: "assistant", content: t.answer.slice(0, 6000) },
    ]);
    setTurns([...turns, turn]);
    setAsk("");
    setFiles([]);
    setError("");
    try {
      let sourceText = turns.slice(-3).findLast(t => t.sourceText)?.sourceText;
      if (files.length) {
        const parts = [];
        for (const file of files) {
          setStatus("파일 읽는 중… " + (parts.length + 1) + "/" + files.length);
          const form = new FormData();
          form.append("file", file);
          try {
            parts.push(await api.form("/api/ai/extract", form));
          } catch (e) {
            throw new Error(file.name + " · " + e.message);
          }
        }
        const combined = combineSources(parts);
        sourceText = combined.sourceText;
        if (combined.shortened) turn.note = " · 분량 제한으로 일부만 반영";
      }
      // 문서를 만들어 달라는 말이면 대화창에서 기다리지 않는다.
      // 몇 분이 걸려서 창을 닫으면 사라지기 때문이다. 서버가 뒤에서 만들고 카드로 남긴다.
      // 표를 붙여넣었으면 기안서다. 짧게 적었어도 대화창에서 기다리게 하지 않는다.
      if (tables.length || looksLikeDocument(content, sourceText)) {
        const { id } = await api.post("/api/ai/report", {
          prompt: sourceText ? content + "\n\n[첨부 내용]\n" + sourceText : content,
          model,
          tables,
        });
        setTables([]);
        setTurns([...turns, { ...turn, reportId: id, answer: "",
          sourceText: files.length ? sourceText : undefined }]);
        await keep(content, "", id);
        return;
      }
      setStatus("답변 작성 중…");
      const { draft } = await api.post("/api/ai/chat", { content, history, sourceText, model });
      const wrote = (models.find(m => m.name === model) || {}).label || "";
      setTurns([...turns, { ...turn, answer: draft, model: wrote,
        sourceText: files.length ? sourceText : undefined }]);
      await keep(content, draft, null);
    } catch (e) {
      setTurns(turns);
      setAsk(ask);
      setFiles(files);
      setError(e.message);
    } finally {
      sending.current = false;
      setStatus("");
    }
  }

  return (
    <dialog ref={dialog} className="cmp-dialog gw-chat" aria-label="AI 작성" onClose={onClose} onKeyDown={e => { if (e.key === "Escape") dialog.current.close(); }}>
      <header className="my-head" onPointerDown={e => beginDrag(e)}>
        <b>AI 작성</b>
        {models.length > 1 && <select className="gw-model" aria-label="모델 선택" title="답을 쓸 모델"
          value={model} disabled={!!status} onPointerDown={e => e.stopPropagation()}
          onChange={e => setModel(e.target.value)}>
          {models.map(m => <option key={m.name} value={m.name}>{m.label}</option>)}
        </select>}
        <button className="gw-close" title="닫기" aria-label="닫기" onClick={() => dialog.current.close()}>×</button>
      </header>
      <div className="gw-body">
        <aside className="gw-side" aria-label="지난 대화">
          <button type="button" className="gw-new" onClick={newChat}>＋ 새 대화</button>
          <ul>
            {chats.map(chat => (
              <li key={chat.id} className={chatId === chat.id ? "on" : ""}>
                <button type="button" className="gw-side-open" onClick={() => openChat(chat.id)}>
                  {chat.title}
                </button>
                <button type="button" className="gw-side-del" aria-label="대화 지우기"
                  onClick={(event) => removeChat(chat.id, event)}>✕</button>
              </li>
            ))}
            {!chats.length && <li className="gw-side-none">지난 대화가 없습니다</li>}
          </ul>
        </aside>
        <div className="gw-main">
      <div className="gw-thread" ref={log} role="log">
        {!turns.length && <div className="gw-start">
          <h2>무엇을 도와드릴까요?</h2>
          <div className="cmp-chips">{SAMPLES.map((s, i) =>
            <button key={i} className="b sm" onClick={() => { setAsk(s); input.current.focus(); }}>
              {["회의록", "구매 요청서", "사내 공지"][i]}
            </button>)}</div>
        </div>}
        {turns.map((t, i) => <div key={i}>
          <div className="gw-question">{t.name && <small>{t.name}{t.note}</small>}{t.content}</div>
          <div className="gw-answer"><small><span className="gw-santa" role="img" aria-label="산타할아버지">
  <i className="gw-santa-hat" />
  <i className="gw-santa-face" />
  <i className="gw-santa-beard" />
</span>{t.model && <em className="gw-by">{t.model}</em>}</small>{t.reportId ? <ReportCard id={t.reportId} onRemoved={(gone) => setTurns(list => list.filter(item => item.reportId !== gone))} /> : (t.answer || status)}</div>
        </div>)}
      </div>
      {error && <div role="alert">{error}</div>}
      <div className="gw-compose">
        {!!files.length && <div className="gw-files">
          {files.map((file,i) => <Attachment key={i} file={file} remove={() => {
            setFiles(prev => prev.filter((_,j) => i !== j));
            setError("");
          }} />)}
        </div>}
        <div className="gw-entry">
          <input hidden style={{display:"none"}} ref={picker} type="file" multiple accept=".pdf,.jpg,.jpeg,.png"
            onChange={e => { if (e.target.files.length) attach(Array.from(e.target.files)); e.target.value = ""; }} />
          <button disabled={!!status} aria-label="파일 첨부" title="파일 첨부 (PDF, JPG, PNG)"
            onClick={() => picker.current.click()}><svg viewBox="0 0 24 24"><path d="M21 11 12 20a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8-8"/></svg></button>
          <textarea ref={input} rows={1} value={ask} maxLength={12000} disabled={!!status}
            aria-label="메시지" placeholder="메시지를 입력하거나 이미지를 붙여넣으세요"
            onChange={e => setAsk(e.target.value)}
            onPaste={e => {
              const images = Array.from(e.clipboardData.files).filter(f => ["image/png", "image/jpeg"].includes(f.type));
              if (images.length) { e.preventDefault(); attach(images); return; }
              const html = e.clipboardData.getData("text/html");
              if (!html || !/<table/i.test(html)) return;
              const picked = splitTables(html, tables.length);
              if (!picked.tables.length) return;
              e.preventDefault();
              setTables([...tables, ...picked.tables]);
              const box = input.current;
              setAsk(ask.slice(0, box.selectionStart) + picked.text + ask.slice(box.selectionEnd));
            }}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                e.preventDefault();
                send();
              }
            }} />
          <button aria-label="전송" title="전송 (Enter)" disabled={!!status || !ask.trim()} onClick={send}><svg viewBox="0 0 24 24"><path d="M21 3 14 21 10 14 3 10Z M10 14 21 3"/></svg></button>
        </div>
      </div>
        </div>
      </div>
      <span className="gw-resizer" onPointerDown={e => beginDrag(e, true)} />
    </dialog>
  );
}