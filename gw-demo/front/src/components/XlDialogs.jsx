import { useEffect, useMemo, useRef, useState } from "react";
import { SUBSETS, SPECIALS, SYM_FONTS, nameOf } from "./symbols";

/* ───────── 창 껍데기 — 엑셀 대화 상자 모양(제목줄 + ─ ☐ ✕) ─────────
   크기는 모두 vw/vh 로 묶어 모니터 크기를 따라간다. */
export function XDlg({ title, w = 520, onClose, children, foot, tabs, tab, onTab, cls = "" }) {
  const box = useRef(null);
  useEffect(() => {
    const on = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);
  /* 제목줄을 끌어 옮긴다 */
  const [off, setOff] = useState(null);
  const drag = (e) => {
    const b = box.current.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY, ox = off ? off.x : 0, oy = off ? off.y : 0;
    const move = (m) => setOff({ x: ox + m.clientX - sx, y: oy + m.clientY - sy });
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
    void b;
  };
  return (
    <div className="oe-modal xl-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={"xl-dlg " + cls} ref={box}
        style={{ width: `min(${w}px, 94vw)`, transform: off ? `translate(${off.x}px, ${off.y}px)` : undefined }}>
        <div className="xl-bar" onMouseDown={drag}>
          <span className="xl-t">{title}</span>
          <span className="xl-btns">
            <button type="button" title="최소화" tabIndex={-1}>─</button>
            <button type="button" title="최대화" tabIndex={-1}>☐</button>
            <button type="button" title="닫기" className="x" onClick={onClose}>✕</button>
          </span>
        </div>
        {tabs && (
          <div className="xl-tabs">
            {tabs.map((t) => (
              <button key={t.k} type="button" className={tab === t.k ? "on" : ""} onClick={() => onTab(t.k)}>
                {t.t}
              </button>
            ))}
          </div>
        )}
        <div className="xl-body">{children}</div>
        {foot && <div className="xl-foot">{foot}</div>}
      </div>
    </div>
  );
}

/* ───────── 서식 찾기 — 엑셀 「서식 찾기」 대화 상자 ─────────
   고르지 않은 칸은 「지정 안 함」으로 두면 찾을 때 안 따진다. */
export const FMT_NUM = [["", "일반"], ["#,##0", "숫자 1,234"], ["#,##0.00", "숫자 1,234.00"],
  ["₩#,##0", "통화 ₩1,234"], ["0.00%", "백분율 12.34%"],
  ["yyyy-mm-dd", "날짜 2026-12-03"], ["h:mm", "시각 13:05"], ["@", "글자"]];
export const FMT_BORDER = [["none", "없음"], ["all", "모두 적용"], ["outside", "윤곽선"],
  ["thickOutside", "굵은 윤곽선"], ["bottom", "아래쪽"], ["top", "위쪽"],
  ["left", "왼쪽"], ["right", "오른쪽"], ["topBottom", "위/아래"],
  ["doubleBottom", "아래쪽 이중"], ["thickBottom", "아래쪽 굵은 선"]];
const FMT_FONTS = ["맑은 고딕", "굴림", "돋움", "바탕", "궁서", "Arial", "Calibri", "Times New Roman"];
const FMT_SIZES = ["8", "9", "10", "11", "12", "14", "16", "18", "20", "24", "28", "36"];
const SWATCH = ["#000000", "#FFFFFF", "#C00000", "#FF0000", "#FFC000", "#FFFF00",
  "#92D050", "#00B050", "#00B0F0", "#0070C0", "#002060", "#7030A0",
  "#FFF2CC", "#DDEBF7", "#E2EFDA", "#FCE4D6", "#F2DCDB", "#EDEDED"];

/** 「지정 안 함」이 있는 색 고르개 */
function FmtColor({ label, value, onPick }) {
  return (
    <div className="xl-row">
      <label>{label}</label>
      <div className="xl-fmtsw">
        <button type="button" className={"sw none" + (value == null ? " on" : "")}
          title="지정 안 함" onClick={() => onPick(null)}>자동</button>
        {SWATCH.map((c) => (
          <button key={c} type="button" className={"sw" + (value === c ? " on" : "")}
            style={{ background: c }} title={c} onClick={() => onPick(c)} />
        ))}
      </div>
    </div>
  );
}

/** 찾을·바꿀 서식 한 벌을 고른다 */
export function FormatDlg({ title, value, onOk, onClose }) {
  const [tab, setTab] = useState("num");
  const [v, setV] = useState(value || {});
  const set = (k, x) => setV((o) => { const n = { ...o }; if (x === null || x === "") delete n[k]; else n[k] = x; return n; });
  const sel = (k, opts, label) => (
    <div className="xl-row">
      <label>{label}</label>
      <select className="xl-sel wide" value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)}>
        <option value="">지정 안 함</option>
        {opts.map(([a, t]) => <option key={a} value={a}>{t}</option>)}
      </select>
    </div>
  );
  return (
    <XDlg title={title} w={560} onClose={onClose} cls="xl-fmtdlg"
      tabs={[{ k: "num", t: "표시 형식" }, { k: "al", t: "맞춤" }, { k: "fo", t: "글꼴" },
             { k: "bd", t: "테두리" }, { k: "fi", t: "채우기" }]}
      tab={tab} onTab={setTab}
      foot={<>
        <button className="b" onClick={() => { setV({}); }}>지우기</button>
        <button className="b p" onClick={() => onOk(v)}>확인</button>
        <button className="b" onClick={onClose}>취소</button>
      </>}>
      {tab === "num" && sel("numFmt", FMT_NUM, "범주(C):")}
      {tab === "al" && (<>
        {sel("align", [["left", "왼쪽"], ["center", "가운데"], ["right", "오른쪽"]], "가로(H):")}
        {sel("valign", [["top", "위쪽"], ["middle", "가운데"], ["bottom", "아래쪽"]], "세로(V):")}
        <label className="xl-ck"><input type="checkbox" checked={!!v.wrap}
          onChange={(e) => set("wrap", e.target.checked || null)} />텍스트 줄 바꿈(W)</label>
      </>)}
      {tab === "fo" && (<>
        {sel("font", FMT_FONTS.map((f) => [f, f]), "글꼴(F):")}
        {sel("size", FMT_SIZES.map((f) => [f, f]), "크기(S):")}
        <div className="xl-row"><label>글꼴 스타일(O):</label>
          <label className="xl-ck"><input type="checkbox" checked={!!v.bold}
            onChange={(e) => set("bold", e.target.checked || null)} />굵게</label>
          <label className="xl-ck"><input type="checkbox" checked={!!v.italic}
            onChange={(e) => set("italic", e.target.checked || null)} />기울임꼴</label>
          <label className="xl-ck"><input type="checkbox" checked={!!v.underline}
            onChange={(e) => set("underline", e.target.checked || null)} />밑줄</label>
        </div>
        <FmtColor label="색(C):" value={v.color ?? null} onPick={(c) => set("color", c)} />
      </>)}
      {tab === "bd" && (<>
        {sel("border", FMT_BORDER, "선 모양(S):")}
        <FmtColor label="색(C):" value={v.bdColor ?? null} onPick={(c) => set("bdColor", c)} />
      </>)}
      {tab === "fi" && <FmtColor label="배경색(C):" value={v.fill ?? null} onPick={(c) => set("fill", c)} />}
      <div className="xl-row"><label>미리 보기:</label><FmtPreview fmt={v} /></div>
    </XDlg>
  );
}

/** 고른 서식을 글자 한 줄로 보여 준다 */
export function FmtPreview({ fmt }) {
  const f = fmt || {};
  const on = Object.keys(f).length > 0;
  if (!on) return <span className="xl-fmt">설정된 서식 없음</span>;
  return (
    <span className="xl-fmt live" style={{
      background: f.fill || undefined, color: f.color || undefined,
      fontWeight: f.bold ? 700 : undefined, fontStyle: f.italic ? "italic" : undefined,
      textDecoration: f.underline ? "underline" : undefined,
      fontFamily: f.font || undefined, fontSize: f.size ? f.size + "px" : undefined,
      textAlign: f.align || undefined,
      border: f.border && f.border !== "none" ? "1px solid " + (f.bdColor || "#1f2430") : undefined,
    }}>가나다 AaBbCc</span>
  );
}

/* ───────── 찾기 및 바꾸기 (Ctrl+F · Ctrl+H) ───────── */
export function FindDlg({ q, setQ, tab, setTab, hits, sheets,
  onFind, onFindAll, onReplace, onReplaceAll, onFormat, onPickCell, onClose }) {
  const [fmtMenu, setFmtMenu] = useState(null);     /* 서식 단추의 펼침 메뉴 */
  const set = (k, v) => setQ((x) => ({ ...x, [k]: v }));
  const Line = ({ label, children }) => (
    <div className="xl-row"><label>{label}</label>{children}</div>
  );
  /** 「설정된 서식 없음」 칸 + 서식(M) 단추 한 벌 */
  const FmtPart = ({ which }) => (
    <>
      <FmtPreview fmt={q[which]} />
      <span className="xl-fmtwrap">
        <button className="b sm" onClick={() => setFmtMenu(fmtMenu === which ? null : which)}>
          서식(<u>M</u>)… ▾</button>
        {fmtMenu === which && (
          <span className="xl-fmtmenu" onMouseLeave={() => setFmtMenu(null)}>
            <button type="button" onClick={() => { setFmtMenu(null); onFormat(which); }}>서식(<u>F</u>)…</button>
            <button type="button" onClick={() => { setFmtMenu(null); onPickCell(which); }}>
              셀에서 서식 선택(<u>C</u>)…</button>
            <button type="button" onClick={() => { setFmtMenu(null); set(which, {}); }}>
              찾을 서식 지우기(<u>R</u>)</button>
          </span>
        )}
      </span>
    </>
  );
  return (
    <XDlg title="찾기 및 바꾸기" w={620} onClose={onClose} cls="xl-finddlg"
      tabs={[{ k: "find", t: <>찾기(<u>D</u>)</> }, { k: "rep", t: <>바꾸기(<u>P</u>)</> }]}
      tab={tab} onTab={setTab}
      foot={
        <>
          {tab === "rep" && <button className="b" onClick={() => onReplaceAll(q)}>모두 바꾸기(<u>A</u>)</button>}
          {tab === "rep" && <button className="b" onClick={() => onReplace(q)}>바꾸기(<u>R</u>)</button>}
          <button className="b" onClick={() => onFindAll(q)}>모두 찾기(<u>I</u>)</button>
          <button className="b p" onClick={() => onFind(q)}>다음 찾기(<u>F</u>)</button>
          <button className="b" onClick={onClose}>닫기</button>
        </>
      }>
      <Line label={<>찾을 내용(<u>N</u>):</>}>
        <input className="xl-in" autoFocus value={q.from} onChange={(e) => set("from", e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") onFind(q); }} />
        <FmtPart which="fmtFind" />
      </Line>
      {tab === "rep" && (
        <Line label={<>바꿀 내용(<u>E</u>):</>}>
          <input className="xl-in" value={q.to} onChange={(e) => set("to", e.target.value)} />
          <FmtPart which="fmtRep" />
        </Line>
      )}
      {q.opt && (
        <div className="xl-opt">
          <div className="xl-opt-l">
            <Line label={<>범위(<u>H</u>):</>}>
              <select className="xl-sel" value={q.scope} onChange={(e) => set("scope", e.target.value)}>
                <option value="sheet">시트</option><option value="book">통합 문서</option>
              </select>
            </Line>
            <Line label={<>검색(<u>S</u>):</>}>
              <select className="xl-sel" value={q.dir} onChange={(e) => set("dir", e.target.value)}>
                <option value="row">행</option><option value="col">열</option>
              </select>
            </Line>
            <Line label={<>찾는 위치(<u>L</u>):</>}>
              <select className="xl-sel" value={q.look} onChange={(e) => set("look", e.target.value)}>
                <option value="formula">수식</option><option value="value">값</option><option value="note">메모</option>
              </select>
            </Line>
          </div>
          <div className="xl-opt-r">
            <label><input type="checkbox" checked={q.cases} onChange={(e) => set("cases", e.target.checked)} />
              대/소문자 구분(<u>C</u>)</label>
            <label><input type="checkbox" checked={q.whole} onChange={(e) => set("whole", e.target.checked)} />
              전체 셀 내용 일치(<u>O</u>)</label>
            <label><input type="checkbox" checked={q.width} onChange={(e) => set("width", e.target.checked)} />
              전자/반자 구분(<u>B</u>)</label>
          </div>
          <button className="b sm xl-optb" onClick={() => set("opt", false)}>옵션(<u>T</u>) {"<<"}</button>
        </div>
      )}
      {!q.opt && <button className="b sm xl-optb one" onClick={() => set("opt", true)}>옵션(<u>T</u>) {">>"}</button>}
      {hits && (
        <div className="xl-hits">
          <div className="xl-hits-h"><span>셀</span><span>시트</span><span>값</span></div>
          <div className="xl-hits-b">
            {hits.list.length === 0 && <p className="sub" style={{ margin: 6 }}>찾는 내용이 없습니다.</p>}
            {hits.list.map((h, i) => (
              <button key={i} type="button" className="xl-hit" onClick={() => h.go && h.go()}>
                <span>{h.ref}</span><span>{h.sheet}</span><span>{h.text}</span>
              </button>
            ))}
          </div>
          <p className="sub xl-hits-f">{hits.list.length}개 셀을 찾았습니다{sheets ? ` · 시트 ${sheets.length}개` : ""}</p>
        </div>
      )}
    </XDlg>
  );
}

/* ───────── 기호 ───────── */
export function SymbolDlg({ recent, onInsert, onClose }) {
  const [tab, setTab] = useState("sym");
  const [font, setFont] = useState("(현재 글꼴)");
  const [sub, setSub] = useState(SUBSETS[9][0]);     /* 화살표 */
  const [cp, setCp] = useState(0x2192);
  const [spec, setSpec] = useState(0);
  const chars = useMemo(() => {
    const s = SUBSETS.find((x) => x[0] === sub) || SUBSETS[0];
    const out = [];
    for (let c = s[1]; c <= s[2] && out.length < 1200; c++) out.push(c);
    return out;
  }, [sub]);
  /* 고른 글자가 보이게 */
  const grid = useRef(null);
  useEffect(() => { grid.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" }); }, [cp, sub]);
  const put = (c) => onInsert(String.fromCodePoint(c), font === "(현재 글꼴)" ? null : font);
  return (
    <XDlg title="기호" w={620} onClose={onClose}
      tabs={[{ k: "sym", t: <>기호(<u>S</u>)</> }, { k: "spc", t: <>특수 문자(<u>P</u>)</> }]}
      tab={tab} onTab={setTab}
      foot={
        <>
          <button className="b p" onClick={() => (tab === "sym" ? put(cp) : onInsert(SPECIALS[spec][0], null))}>
            삽입(<u>I</u>)</button>
          <button className="b" onClick={onClose}>취소</button>
        </>
      }>
      {tab === "sym" ? (
        <>
          <div className="xl-row">
            <label>글꼴(<u>F</u>):</label>
            <select className="xl-sel wide" value={font} onChange={(e) => setFont(e.target.value)}>
              {SYM_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
            <label className="r">하위 집합(<u>U</u>):</label>
            <select className="xl-sel wide" value={sub} onChange={(e) => { setSub(e.target.value);
              const s = SUBSETS.find((x) => x[0] === e.target.value); if (s) setCp(s[1]); }}>
              {SUBSETS.map((s) => <option key={s[0]} value={s[0]}>{s[0]}</option>)}
            </select>
          </div>
          <div className="xl-symgrid" ref={grid}>
            {chars.map((c) => (
              <button key={c} type="button" className={"xl-sym" + (c === cp ? " on" : "")}
                style={font === "(현재 글꼴)" ? undefined : { fontFamily: font }}
                title={nameOf(c)} onClick={() => setCp(c)} onDoubleClick={() => put(c)}>
                {String.fromCodePoint(c)}
              </button>
            ))}
          </div>
          <div className="xl-row"><label>최근에 사용한 기호(<u>R</u>):</label></div>
          <div className="xl-symrecent">
            {(recent.length ? recent : ["★", "·", "→"]).slice(0, 16).map((s, i) => (
              <button key={s + i} type="button" className="xl-sym" onClick={() => setCp(s.codePointAt(0))}
                onDoubleClick={() => onInsert(s, null)}>{s}</button>
            ))}
          </div>
          <div className="xl-symfoot">
            <div>
              <span className="sub">유니코드 이름:</span>
              <div className="xl-uname">{nameOf(cp)}</div>
            </div>
            <div className="xl-code">
              <label>문자 코드(<u>C</u>):</label>
              <input className="xl-in short" value={cp.toString(16).toUpperCase()}
                onChange={(e) => { const v = parseInt(e.target.value, 16); if (Number.isFinite(v) && v > 0 && v <= 0x10ffff) setCp(v); }} />
              <label className="r">기준(<u>M</u>):</label>
              <select className="xl-sel" defaultValue="hex"><option value="hex">유니코드(16진수)</option></select>
            </div>
          </div>
        </>
      ) : (
        <div className="xl-spc">
          <div className="xl-spc-h"><span>문자(<u>C</u>):</span><span>바로 가기 키:</span></div>
          <div className="xl-spc-b">
            {SPECIALS.map(([ch, nm, key2], i) => (
              <button key={nm} type="button" className={"xl-spc-r" + (i === spec ? " on" : "")}
                onClick={() => setSpec(i)} onDoubleClick={() => onInsert(ch, null)}>
                <span className="c">{ch === " " || ch === "­" ? "" : ch}</span>
                <span className="n">{nm}</span><span className="k">{key2}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </XDlg>
  );
}

/* ───────── 하이퍼링크 삽입 ───────── */
const LINK_KINDS = [
  ["file", "기존 파일/웹 페이지", "🌐"],
  ["here", "현재 문서", "📄"],
  ["new", "새 문서", "✳"],
  ["mail", "전자 메일 주소", "✉"],
];
export function LinkDlg({ init, sheets, names, files, hasLink, onOk, onRemove, onClose }) {
  const [kind, setKind] = useState(init?.kind || "file");
  const [text, setText] = useState(init?.text || "");
  const [tip, setTip] = useState(init?.tip || "");
  const [addr, setAddr] = useState(init?.addr || "");
  const [where, setWhere] = useState("folder");       /* 찾는 위치 */
  const [sheet, setSheet] = useState(sheets?.[0] || "");
  const [cell, setCell] = useState("A1");
  const [spot, setSpot] = useState(null);             /* 현재 문서에서 고른 곳 */
  const [mail, setMail] = useState("");
  const [subj, setSubj] = useState("");
  const [newName, setNewName] = useState("새 문서.xlsx");
  const [tipAsk, setTipAsk] = useState(false);
  const [mark, setMark] = useState(false);            /* 책갈피 고르는 창 */
  const [bm, setBm] = useState("");                   /* 파일 주소에 붙일 책갈피 */
  const list = (files || []).filter((f) => where !== "recent" || true);
  const value = () => {
    if (kind === "file") return addr.trim() + (bm ? "#" + bm : "");
    if (kind === "here") return "#" + (spot ? spot : sheet + "!" + cell.trim().toUpperCase());
    if (kind === "new") return "#새문서:" + newName.trim();
    return "mailto:" + mail.trim() + (subj.trim() ? "?subject=" + encodeURIComponent(subj.trim()) : "");
  };
  /* 책갈피 — 문서 안의 시트와 정의된 이름 */
  const marks = [
    { head: "셀 참조", rows: (sheets || []).map((x) => ({ k: x + "!A1", t: x })) },
    { head: "정의된 이름", rows: (names || []).map((x) => ({ k: x, t: x })) },
  ];
  if (mark) {
    return (
      <XDlg title="문서에서 위치 선택" w={420} cls="xl-markdlg" onClose={() => setMark(false)}
        foot={<><button className="b p" onClick={() => { if (kind === "here") setSpot(spot); setMark(false); }}>확인</button>
          <button className="b" onClick={() => setMark(false)}>취소</button></>}>
        <div className="xl-row"><label>이 문서에서 위치 선택(<u>C</u>):</label></div>
        <div className="xl-tree">
          {marks.map((g) => (
            <div key={g.head}>
              <div className="xl-tree-h">{g.head}</div>
              {g.rows.length === 0 && <div className="xl-tree-e">없음</div>}
              {g.rows.map((r) => (
                <button key={g.head + r.k} type="button"
                  className={"xl-tree-r" + ((kind === "here" ? spot : bm) === r.k ? " on" : "")}
                  onClick={() => (kind === "here" ? setSpot(r.k) : setBm(r.k))}
                  onDoubleClick={() => { if (kind === "here") setSpot(r.k); else setBm(r.k); setMark(false); }}>
                  {r.t}</button>
              ))}
            </div>
          ))}
        </div>
      </XDlg>
    );
  }
  return (
    <XDlg title="하이퍼링크 삽입" w={760} onClose={onClose} cls="xl-linkdlg"
      foot={
        <>
          {hasLink && <button className="b" onClick={onRemove}>링크 제거(<u>R</u>)</button>}
          <button className="b p" onClick={() => onOk({ url: value(), text: text.trim(), tip: tip.trim(), kind })}>확인</button>
          <button className="b" onClick={onClose}>취소</button>
        </>
      }>
      <div className="xl-link">
        <div className="xl-link-l">
          <div className="sub">연결 대상:</div>
          {LINK_KINDS.map(([k, t, ic]) => (
            <button key={k} type="button" className={"xl-link-k" + (kind === k ? " on" : "")} onClick={() => setKind(k)}>
              <span className="ic">{ic}</span><span>{t}</span>
            </button>
          ))}
        </div>
        <div className="xl-link-r">
          <div className="xl-row">
            <label>표시할 텍스트(<u>T</u>):</label>
            <input className="xl-in" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="b sm" onClick={() => setTipAsk(true)}>설명(<u>P</u>)…</button>
          </div>
          {tipAsk && (
            <div className="xl-row">
              <label>화면 설명 텍스트(<u>S</u>):</label>
              <input className="xl-in" autoFocus value={tip} onChange={(e) => setTip(e.target.value)} />
            </div>
          )}
          {kind === "file" && (
            <>
              <div className="xl-row">
                <label>찾는 위치(<u>L</u>):</label>
                <select className="xl-sel wide" value={where} onChange={(e) => setWhere(e.target.value)}>
                  <option value="folder">현재 폴더 — 문서함</option>
                  <option value="recent">최근에 사용한 파일</option>
                </select>
                <button className="b sm" onClick={() => setMark(true)}>책갈피(<u>O</u>)…</button>
              </div>
              <div className="xl-files">
                {list.length === 0 && <div className="xl-tree-e">문서함이 비어 있습니다.</div>}
                {list.map((f) => (
                  <button key={f.id} type="button"
                    className={"xl-file" + (addr === fileUrl(f) ? " on" : "")}
                    onClick={() => { setAddr(fileUrl(f)); if (!text) setText(f.name); }}
                    onDoubleClick={() => onOk({ url: fileUrl(f), text: text.trim() || f.name, tip: tip.trim(), kind })}>
                    <span className="ic">{extIcon(f.name)}</span><span className="n">{f.name}</span>
                  </button>
                ))}
              </div>
              <div className="xl-row"><label>주소(<u>E</u>):</label>
                <input className="xl-in" value={addr + (bm ? "#" + bm : "")} placeholder="https://"
                  onChange={(e) => { setBm(""); setAddr(e.target.value); }} /></div>
              {bm && <p className="sub">책갈피: {bm} — 주소 뒤에 붙습니다.</p>}
            </>
          )}
          {kind === "here" && (
            <>
              <div className="xl-row"><label>셀 주소 입력(<u>A</u>):</label>
                <input className="xl-in short" value={cell}
                  onChange={(e) => { setSpot(null); setCell(e.target.value); }} /></div>
              <div className="xl-row"><label>이 문서에서 위치 선택(<u>C</u>):</label></div>
              <div className="xl-tree">
                {marks.map((g) => (
                  <div key={g.head}>
                    <div className="xl-tree-h">{g.head}</div>
                    {g.rows.length === 0 && <div className="xl-tree-e">없음</div>}
                    {g.rows.map((r) => (
                      <button key={g.head + r.k} type="button"
                        className={"xl-tree-r" + (spot === r.k ? " on" : "")}
                        onClick={() => { setSpot(r.k); if (r.k.includes("!")) setSheet(r.t); }}>
                        {r.t}</button>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
          {kind === "new" && (
            <>
              <div className="xl-row"><label>새 문서 이름(<u>N</u>):</label>
                <input className="xl-in" value={newName} onChange={(e) => setNewName(e.target.value)} /></div>
              <p className="sub">문서는 이 화면에서 만들지 않고, 누를 때 만들 이름만 적어 둡니다.</p>
            </>
          )}
          {kind === "mail" && (
            <>
              <div className="xl-row"><label>전자 메일 주소(<u>E</u>):</label>
                <input className="xl-in" autoFocus value={mail} onChange={(e) => setMail(e.target.value)} /></div>
              <div className="xl-row"><label>제목(<u>U</u>):</label>
                <input className="xl-in" value={subj} onChange={(e) => setSubj(e.target.value)} /></div>
            </>
          )}
        </div>
      </div>
    </XDlg>
  );
}
const fileUrl = (f) => "/api/doc/" + f.id + "/raw";
const extIcon = (n) => ({ xlsx: "▦", xls: "▦", docx: "📄", doc: "📄", pptx: "📊", ppt: "📊", pdf: "🅿" }
  [String(n).split(".").pop().toLowerCase()] || "📁");

/* ───────── 시트 삽입 ───────── */
export function SheetDlg({ onOk, onClose }) {
  const [pick, setPick] = useState("sheet");
  return (
    <XDlg title="삽입" w={420} onClose={onClose}
      tabs={[{ k: "g", t: <>일반</> }]} tab="g" onTab={() => {}}
      foot={<><button className="b p" onClick={() => onOk(pick)}>확인</button>
        <button className="b" onClick={onClose}>취소</button></>}>
      <div className="xl-sheetpick">
        {[["sheet", "워크시트", "▦"], ["chart", "차트", "📊"]].map(([k, t, ic]) => (
          <button key={k} type="button" className={"xl-sheet-k" + (pick === k ? " on" : "")}
            onClick={() => setPick(k)} onDoubleClick={() => onOk(k)}>
            <span className="ic">{ic}</span><span>{t}</span>
          </button>
        ))}
      </div>
    </XDlg>
  );
}

/* ───────── 두루 쓰는 작은 창 — 엑셀식 입력 상자 ─────────
   spec = { title, w, fields:[{k,label,type,value,options,hint}], ok } */
export function AskDlg({ spec, onOk, onClose }) {
  const [v, setV] = useState(() => Object.fromEntries(spec.fields.map((f) => [f.k, f.value ?? ""])));
  const set = (k, x) => setV((o) => ({ ...o, [k]: x }));
  const done = () => onOk(v);
  return (
    <XDlg title={spec.title} w={spec.w || 420} onClose={onClose}
      foot={<><button className="b p" onClick={done}>{spec.ok || "확인"}</button>
        <button className="b" onClick={onClose}>취소</button></>}>
      {spec.fields.map((f) => (
        <div key={f.k} className={"xl-row" + (f.type === "radio" || f.type === "area" ? " col" : "")}>
          {f.label && <label>{f.label}</label>}
          {f.type === "select" && (
            <select className="xl-sel wide" value={v[f.k]} onChange={(e) => set(f.k, e.target.value)}>
              {f.options.map(([k2, t]) => <option key={k2} value={k2}>{t}</option>)}
            </select>
          )}
          {f.type === "radio" && (
            <div className="xl-radio">
              {f.options.map(([k2, t]) => (
                <label key={k2}><input type="radio" name={f.k} checked={v[f.k] === k2}
                  onChange={() => set(f.k, k2)} />{t}</label>
              ))}
            </div>
          )}
          {f.type === "note" && <p className="xl-note">{f.text}</p>}
          {f.type === "check" && (
            <label className="xl-ck"><input type="checkbox" checked={!!v[f.k]}
              onChange={(e) => set(f.k, e.target.checked)} />{f.text}</label>
          )}
          {f.type === "area" && (
            <textarea className="xl-area" autoFocus value={v[f.k]} onChange={(e) => set(f.k, e.target.value)} />
          )}
          {(!f.type || f.type === "text" || f.type === "num") && (
            <input className={"xl-in" + (f.type === "num" ? " short" : "")} autoFocus={f === spec.fields[0]}
              value={v[f.k]} onChange={(e) => set(f.k, e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") done(); }} />
          )}
          {f.hint && <span className="sub xl-hint">{f.hint}</span>}
        </div>
      ))}
      {spec.note && <p className="sub">{spec.note}</p>}
    </XDlg>
  );
}
