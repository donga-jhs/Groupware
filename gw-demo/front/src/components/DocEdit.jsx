import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { calcCell, refAt, FN_NAMES } from "./formula";
import { hanjaOf, SIZE as HANJA_SIZE } from "./hanja";
import { checkCells } from "./spell";
import { FindDlg, FormatDlg, SymbolDlg, LinkDlg, SheetDlg, AskDlg } from "./XlDialogs";
import { api } from "../api";
import { iconOf } from "./ribbonIcons";
import { Ribbon, Group, B, Pick, Colors, realColor, MenuList, PaletteBody } from "./Ribbon";
import { EXCEL_RIBBON, DOC_RIBBON, PPT_RIBBON, MENUS as BASE_MENUS, SHAPE_TAB, TABLE_TAB } from "./excelRibbon";
import { WORD_RIBBON, WORD_MENUS, WORD_TABLE_DESIGN, WORD_TABLE_LAYOUT } from "./wordRibbon";
import { runsToHtml, htmlToRuns, runsText, HL_TO_HEX } from "./wordRuns";

/* 펼침 메뉴는 한 자루에 모아 쓴다. 워드 메뉴는 워드 리본에만 걸려 있어 섞여도 안 보인다 */
const MENUS = { ...BASE_MENUS, ...WORD_MENUS };

/**
 * 오피스 편집기.
 *
 *   엑셀   격자 · 범위 선택 · 복사 붙여넣기 · 실행 취소 · 행열 추가 삭제 ·
 *          테두리 · 글자색 · 셀 병합 · 틀 고정 · 수식 입력줄
 *   워드   쪽 바탕에 문단을 그 자리에서
 *   PPT    슬라이드 바탕에 글상자를 제자리에
 *   텍스트  통째로
 *
 * 바뀐 것만 서버로 보낸다. 서버는 원본을 열어 그 자리만 고쳐 다시 저장한다.
 */
const colName = (n) => {
  let s = "";
  n += 1;
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
};

/* ── 테두리 ──
 * 엑셀 「테두리」 메뉴의 갈래를 화면에서도 그대로 그린다.
 * 서버(DocEditor.applyBorder)와 같은 이름을 쓴다.
 */
const BD_THIN = "1px solid #1f2430";
const BD_THICK = "2px solid #1f2430";
const BD_DOUBLE = "3px double #1f2430";
const borderCss = (kind, color) => {
  const s = {};
  const paint = (v) => (color ? String(v).replace(/#[0-9a-fA-F]{3,8}|rgb\([^)]*\)/, color) : v);
  switch (kind) {
    case "bottom": s.borderBottom = paint(BD_THIN); break;
    case "top": s.borderTop = paint(BD_THIN); break;
    case "left": s.borderLeft = paint(BD_THIN); break;
    case "right": s.borderRight = paint(BD_THIN); break;
    case "all": case "outside":
      s.borderTop = s.borderRight = s.borderBottom = s.borderLeft = paint(BD_THIN); break;
    case "thickOutside":
      s.borderTop = s.borderRight = s.borderBottom = s.borderLeft = paint(BD_THICK); break;
    case "doubleBottom": s.borderBottom = paint(BD_DOUBLE); break;
    case "thickBottom": s.borderBottom = paint(BD_THICK); break;
    case "topBottom": s.borderTop = paint(BD_THIN); s.borderBottom = paint(BD_THIN); break;
    case "topThickBottom": s.borderTop = paint(BD_THIN); s.borderBottom = paint(BD_THICK); break;
    case "topDoubleBottom": s.borderTop = paint(BD_THIN); s.borderBottom = paint(BD_DOUBLE); break;
    default: return null;                      /* none·모름 — 눈금선만 둔다 */
  }
  return s;
};

/* ── 표시 형식 ──
 * 리본에서 고른 형식을 화면에서도 바로 보여 준다(저장을 기다리지 않는다).
 * 엑셀 서식 문자열 전부가 아니라 리본에 있는 갈래만 다룬다.
 */
const NUM_RE = /^-?\d+(\.\d+)?$/;
const group = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const fixed = (n, d) => {
  const neg = n < 0;
  const t = Math.abs(n).toFixed(d);
  const [i, f] = t.split(".");
  return (neg ? "-" : "") + group(i) + (f ? "." + f : "");
};
/** 엑셀 날짜 일련번호(1900-01-00 기준)를 날짜로 */
const serialDate = (n) => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
const pad2 = (n) => String(n).padStart(2, "0");
const showAs = (text, numFmt) => {
  const t = String(text ?? "");
  if (!numFmt || numFmt === "none" || t === "") return t;
  if (numFmt === "@") return t;
  if (!NUM_RE.test(t.replace(/,/g, ""))) return t;   /* 숫자가 아니면 그대로 */
  const n = Number(t.replace(/,/g, ""));
  switch (numFmt) {
    case "#,##0": return fixed(n, 0);
    case "#,##0.00": return fixed(n, 2);
    case "₩#,##0": return (n < 0 ? "-₩" : "₩") + group(Math.abs(n).toFixed(0));
    case "0.00%": return (n * 100).toFixed(2) + "%";
    case "yyyy-mm-dd": {
      const d = serialDate(n);
      return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
    }
    case "h:mm": {
      const frac = n - Math.floor(n);
      const mins = Math.round(frac * 24 * 60);
      return Math.floor(mins / 60) + ":" + pad2(mins % 60);
    }
    default: return byPattern(n, numFmt, t);
  }
};
/** 리본에 없는 서식 문자열(자릿수를 늘린 #,##0.0 같은 것)도 읽어 낸다 */
const byPattern = (n, fmt, t) => {
  const body = String(fmt).split(";")[0];
  const pct = body.includes("%");
  const v = pct ? n * 100 : n;
  const money = (body.match(/[₩$€¥£]/) || [""])[0];
  const core = body.replace(/[^#0.,]/g, "");
  if (!/[#0]/.test(core)) return t;
  const dot = core.indexOf(".");
  const digits = dot < 0 ? 0 : (core.slice(dot + 1).match(/0+/) || [""])[0].length;
  const comma = core.slice(0, dot < 0 ? core.length : dot).includes(",");
  const neg = v < 0;
  const abs = Math.abs(v).toFixed(digits);
  const [i, fr] = abs.split(".");
  const head = comma ? group(i) : i;
  return (neg ? "-" : "") + money + head + (fr ? "." + fr : "") + (pct ? "%" : "");
};

/* ── 자동 채우기 — 엑셀 손잡이가 만들어 내는 값 ── */
const L_DAY_S = ["일", "월", "화", "수", "목", "금", "토"];
const L_DAY_L = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
const L_EDAY_S = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const L_EDAY_L = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const L_EMON_S = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const L_EMON_L = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];
const FILL_LISTS = [L_DAY_S, L_DAY_L, L_EDAY_S, L_EDAY_L, L_EMON_S, L_EMON_L];
const listOf = (v) => {
  const t = String(v ?? "").trim();
  for (const L of FILL_LISTS) {
    const i = L.findIndex((x) => x.toLowerCase() === t.toLowerCase());
    if (i >= 0) return [L, i];
  }
  return null;
};
const DATE_RE = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/;
const dateMs = (v) => {
  const m = DATE_RE.exec(String(v ?? "").trim());
  return m ? Date.UTC(Number(m[1]), Number(m[3]) - 1, Number(m[4])) : null;
};
const dateSep = (v) => (DATE_RE.exec(String(v ?? "").trim()) || [])[2] || "-";
const msText = (ms, sep) => {
  const d = new Date(ms);
  return d.getUTCFullYear() + sep + String(d.getUTCMonth() + 1).padStart(2, "0")
    + sep + String(d.getUTCDate()).padStart(2, "0");
};
const addMonths = (ms, n) => {
  const d = new Date(ms);
  const day = d.getUTCDate();
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1);
  const last = new Date(Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + 1, 0)).getUTCDate();
  return Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth(), Math.min(day, last));
};
const TAIL_RE = /^(.*?)(\d+)(\D*)$/;
const tailOf = (v) => {
  const m = TAIL_RE.exec(String(v ?? ""));
  return m ? { head: m[1], num: Number(m[2]), pad: m[2].length, tail: m[3] } : null;
};
const isNumText = (v) => String(v ?? "").trim() !== "" && Number.isFinite(Number(String(v).replace(/,/g, "")));

/** 원본 값들이 어떤 갈래인지 — 끌었을 때 늘릴지 베낄지도 여기서 정한다 */
const fillKind = (src) => {
  const s = src.map((v) => String(v ?? ""));
  if (s.every((v) => v.startsWith("="))) return "formula";
  if (s.every((v) => v.trim() !== "" && isNumText(v))) return "num";
  if (s.every((v) => dateMs(v) !== null)) return "date";
  if (s.every((v) => listOf(v))) return "list";
  const t = s.map(tailOf);
  if (t.every((x) => x) && t.every((x) => x.head === t[0].head && x.tail === t[0].tail)) return "tail";
  return "text";
};
/** 끌기만 했을 때 엑셀이 고르는 기본 — 늘리기(series)냐 베끼기(copy)냐 */
const fillDefault = (src) => {
  const k = fillKind(src);
  if (k === "formula") return "copy";                 /* 수식은 어차피 주소가 따라간다 */
  if (k === "num") return src.length > 1 ? "series" : "copy";
  if (k === "text") return "copy";
  return "series";
};
/**
 * 채울 값을 만든다.
 * src 는 채우기 방향 차례로 늘어놓은 원본, n 은 만들 개수,
 * dr·dc 는 한 칸 갈 때 움직이는 행·열(아래면 1·0).
 */
const fillValues = (src, n, mode, dr, dc, opt) => {
  const s = src.map((v) => String(v ?? ""));
  const L = s.length;
  const out = [];
  const kind = fillKind(s);
  const step1 = opt && Number.isFinite(opt.step) ? opt.step : null;
  for (let i = 0; i < n; i++) {
    const p = L + i;                 /* 원본 첫 칸을 0 으로 본 자리 */
    const si = p % L;
    const dist = p - si;
    const base = s[si];
    if (kind === "formula") { out.push(offsetRefs(base, dr * dist, dc * dist)); continue; }
    if (mode === "copy") { out.push(base); continue; }
    if (kind === "num") {
      const a0 = Number(s[0].replace(/,/g, ""));
      const aN = Number(s[L - 1].replace(/,/g, ""));
      const st = step1 != null ? step1 : (L > 1 ? (aN - a0) / (L - 1) : 1);
      const v = opt && opt.type === "geo" ? a0 * Math.pow(st || 1, p) : a0 + st * p;
      if (opt && Number.isFinite(opt.stop) && ((st >= 0 && v > opt.stop) || (st < 0 && v < opt.stop))) break;
      out.push(String(Math.round(v * 1e10) / 1e10));
      continue;
    }
    if (kind === "date") {
      const m0 = dateMs(s[0]), mN = dateMs(s[L - 1]);
      const sep = dateSep(s[0]);
      const unit = (opt && opt.unit) || "day";
      const dayStep = step1 != null ? step1 : (L > 1 ? Math.round((mN - m0) / 86400000 / (L - 1)) || 1 : 1);
      let ms;
      if (unit === "month") ms = addMonths(m0, (step1 != null ? step1 : 1) * p);
      else if (unit === "year") ms = addMonths(m0, 12 * (step1 != null ? step1 : 1) * p);
      else if (unit === "weekday") {
        ms = m0; let left = (step1 != null ? step1 : 1) * p;
        while (left > 0) { ms += 86400000; const w = new Date(ms).getUTCDay(); if (w !== 0 && w !== 6) left--; }
      } else ms = m0 + dayStep * 86400000 * p;
      if (opt && opt.stopMs != null && ms > opt.stopMs) break;
      out.push(msText(ms, sep));
      continue;
    }
    if (kind === "list") {
      const [L0, i0] = listOf(s[0]);
      const iN = listOf(s[L - 1])[1];
      const st = step1 != null ? step1 : (L > 1 ? (iN - i0 + L0.length) % L0.length || 1 : 1);
      out.push(L0[(((i0 + st * p) % L0.length) + L0.length) % L0.length]);
      continue;
    }
    if (kind === "tail") {
      const t0 = tailOf(s[0]), tN = tailOf(s[L - 1]);
      const st = step1 != null ? step1 : (L > 1 ? (tN.num - t0.num) / (L - 1) : 1);
      const v = Math.round(t0.num + st * p);
      if (opt && Number.isFinite(opt.stop) && v > opt.stop) break;
      out.push(t0.head + String(v).padStart(t0.pad, "0") + t0.tail);
      continue;
    }
    out.push(base);
  }
  return out;
};

const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40];
const FONTS = ["맑은 고딕", "돋움", "굴림", "바탕", "나눔고딕", "Arial", "Calibri", "Times New Roman"];
const NUMFMT = [
  ["", "일반"], ["#,##0", "숫자 1,234"], ["#,##0.00", "숫자 1,234.00"],
  ["₩#,##0", "통화 ₩1,234"], ["0.00%", "백분율 12.34%"],
  ["yyyy-mm-dd", "날짜 2026-12-03"], ["h:mm", "시각 13:05"], ["@", "글자"],
];
const EXCEL_TABS = ["홈", "삽입", "페이지 레이아웃", "수식", "데이터", "검토", "보기"];
const WORD_TABS = ["홈", "삽입", "페이지 레이아웃", "검토", "보기"];
const SLIDE_TABS = ["홈", "삽입", "디자인", "보기"];
const FILLS = ["", "#FFF2CC", "#DDEBF7", "#E2EFDA", "#FCE4D6", "#F2DCDB", "#EDEDED"];
const INKS = ["", "#C00000", "#1B4EA8", "#12663A", "#9A6400", "#7030A0"];
/**
 * 형광펜. 워드(docx)가 받는 색은 이름이 정해져 있어 아무 색이나 칠할 수 없다.
 * 화면에는 색으로 보이고 저장할 때 이름으로 돌려 보낸다.
 */
/**
 * 워드 문단 한 줄의 생김새.
 *
 * 서버가 docx 에 실제로 쓰는 칸만 본다. 화면에만 보이고 저장이 안 되는 꾸밈을 두면,
 * 고치고 저장한 뒤 다시 열었을 때 사라져 있어 사람이 제일 당황한다.
 *
 * 스타일(제목 1 …)은 docx 에서 글꼴·크기·굵기를 한꺼번에 바꾸는 것이라
 * 화면에서도 그만큼 흉내 낸다 — 글자 크기만 키우면 제목처럼 안 보인다.
 */
/**
 * 워드 문단 한 줄.
 *
 * 고쳐 쓸 수 있는 <div> 다. 처음 한 번만 글자를 채우고 그 뒤로는 건드리지 않는다 —
 * 글을 치는 중에 React 가 내용을 다시 그리면 커서가 맨 앞으로 튀기 때문이다.
 * 그래서 「지금 적힌 글」 의 원본은 이 DOM 이고, 저장할 때 여기서 읽어 간다.
 */
function WordLine({ at, html, on, style, refs, onPick, onTyped, onEnter, onBackMerge, onKeys }) {
  const box = useRef(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    refs.current[at] = el;
    // 사람이 고치는 중이면 덮어쓰지 않는다
    if (document.activeElement !== el) el.innerHTML = html;
    return () => { delete refs.current[at]; };
  }, [at, html, refs]);

  return (
    <div ref={box} contentEditable suppressContentEditableWarning
      className={"oe-line" + (on ? " on" : "")}
      style={style}
      onFocus={onPick}
      onInput={onTyped}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onEnter(); return; }
        /* 빈 문단에서 백스페이스를 치면 윗줄과 합친다 — 워드와 같다 */
        if (e.key === "Backspace" && !box.current.textContent) { e.preventDefault(); onBackMerge(); return; }
        onKeys(e);
      }}
      /* 붙여넣기는 글자만. 남의 서식이 통째로 끌려 오면 문서가 엉망이 된다 */
      onPaste={(e) => {
        e.preventDefault();
        const t = (e.clipboardData || window.clipboardData).getData("text/plain");
        document.execCommand("insertText", false, t);
      }} />
  );
}

const WORD_STYLE_LOOK = {
  Title: { size: 26, bold: true, color: "#1f2430" },
  Subtitle: { size: 14, color: "#5a6372" },
  Heading1: { size: 20, bold: true, color: "#1B4EA8" },
  Heading2: { size: 16, bold: true, color: "#1B4EA8" },
  Heading3: { size: 13, bold: true, color: "#1f2430" },
  SubtleEmphasis: { italic: true, color: "#5a6372" },
  Emphasis: { italic: true },
  IntenseEmphasis: { italic: true, bold: true, color: "#1B4EA8" },
  Strong: { bold: true },
  Quote: { italic: true, color: "#49525f" },
};

/**
 * 홈 › 스타일 갤러리. 워드 화면에 보이는 차례 그대로다.
 * 오른쪽은 docx 가 쓰는 이름 — 이 이름으로 저장해야 워드에서 열었을 때 같은 스타일이 된다.
 */
const WORD_STYLE_GALLERY = [
  ["표준", "none"], ["간격 없음", "NoSpacing"], ["제목 1", "Heading1"], ["제목 2", "Heading2"],
  ["제목", "Title"], ["부제", "Subtitle"], ["약한 강조", "SubtleEmphasis"], ["강조", "Emphasis"],
  ["강한 강조", "IntenseEmphasis"], ["굵은 텍스트", "Strong"], ["인용", "Quote"],
];

/**
 * 목록 문단 앞에 찍을 글자.
 *
 * docx 는 「어떤 모양으로 셀지」(numFmt)와 「어떻게 찍을지」(lvlText)를 따로 둔다.
 * lvlText 의 %1 자리에 번호가 들어간다 — "%1." 이면 「1.」, "%1)" 이면 「1)」.
 */
const ROMAN = ["", "Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ", "Ⅵ", "Ⅶ", "Ⅷ", "Ⅸ", "Ⅹ"];
const GANADA = ["", "가", "나", "다", "라", "마", "바", "사", "아", "자", "차", "카", "타", "파", "하"];

function listMark(st, no) {
  const fmt = st.listFmt;
  if (!fmt || fmt === "none") return null;
  if (fmt === "bullet") return st.listText || "•";
  const num = fmt === "upperRoman" ? (ROMAN[no] || String(no))
    : fmt === "lowerRoman" ? (ROMAN[no] || String(no)).toLowerCase()
    : fmt === "ganada" ? (GANADA[no] || String(no))
    : fmt === "lowerLetter" ? String.fromCharCode(96 + ((no - 1) % 26) + 1)
    : fmt === "upperLetter" ? String.fromCharCode(64 + ((no - 1) % 26) + 1)
    : String(no);
  return (st.listText || "%1.").replace("%1", num);
}

function wordLineStyle(st, inList) {
  const look = WORD_STYLE_LOOK[st.styleName] || {};
  const line = [st.underline && "underline", st.strike && "line-through"].filter(Boolean).join(" ");
  return {
    fontWeight: st.bold ?? look.bold ? 700 : undefined,
    fontStyle: st.italic ?? look.italic ? "italic" : undefined,
    textDecoration: line || undefined,
    fontSize: (st.size || look.size) ? (st.size || look.size) + "pt" : undefined,
    fontFamily: st.font ? st.font + ", 맑은 고딕, sans-serif" : undefined,
    color: st.color && st.color !== "none" ? st.color : look.color,
    /* 문단 음영이 있으면 그것을, 없으면 형광펜 색을 깐다 */
    background: st.shade && st.shade !== "none" ? st.shade
      : (st.highlight && st.highlight !== "none" ? HL_HEX[st.highlight] : undefined),
    borderTop: (st.paraBorder || "").includes("t") ? "1px solid #1f2430" : undefined,
    borderBottom: (st.paraBorder || "").includes("b") ? "1px solid #1f2430" : undefined,
    borderLeft: (st.paraBorder || "").includes("l") ? "1px solid #1f2430" : undefined,
    borderRight: (st.paraBorder || "").includes("r") ? "1px solid #1f2430" : undefined,
    /* 균등 분할은 CSS 에 없는 말이라 양쪽 맞춤으로 흉내 낸다 */
    textAlign: st.align === "distribute" ? "justify" : st.align || undefined,
    // 첨자는 글자 일부에만 거는 것이 맞지만, 우리 화면은 문단을 한 줄로 다룬다
    verticalAlign: st.vertAlign === "sup" ? "super" : st.vertAlign === "sub" ? "sub" : undefined,
    letterSpacing: st.spacing ? st.spacing + "pt" : undefined,
    lineHeight: st.lineSpacing || undefined,
    marginLeft: inList ? undefined : st.indent ? st.indent * 2 + "em" : undefined,
    marginTop: st.spaceBefore ? st.spaceBefore + "pt" : undefined,
    marginBottom: st.spaceAfter ? st.spaceAfter + "pt" : undefined,
  };
}

const HL_NAME = { "": "none", "#FFFF00": "yellow", "#00FF00": "green", "#00FFFF": "cyan",
  "#FF00FF": "magenta", "#C0C0C0": "lightGray" };
const HL_HEX = Object.fromEntries(Object.entries(HL_NAME).map(([hex, name]) => [name, hex]));
const HILITES = Object.keys(HL_NAME);
const rc = (a) => a.split(":").map(Number);
const colNo = (s) => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
const colLetters = (n) => { let s2 = ""; n += 1; while (n > 0) { const m = (n - 1) % 26; s2 = String.fromCharCode(65 + m) + s2; n = Math.floor((n - 1) / 26); } return s2; };
/** F4 — A1 → $A$1 → A$1 → $A1 → A1 */
const toggleAbs = (text, pos) => {
  const re = /(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})/g;
  let m, hit = null;
  while ((m = re.exec(text))) {
    const st = m.index, en = st + m[0].length;
    if (text[en] === "(") continue;
    if (pos >= st && pos <= en) { hit = m; break; }
    if (en <= pos) hit = m;
  }
  if (!hit) return null;
  const [all, d1, L, d2, R] = hit;
  const step = d1 && d2 ? ["", "$", "$", ""] : null;
  const next = d1 && d2 ? L + "$" + R           /* $A$1 → A$1 */
    : !d1 && d2 ? "$" + L + R                   /* A$1 → $A1 */
    : d1 && !d2 ? L + R                         /* $A1 → A1 */
    : "$" + L + "$" + R;                        /* A1 → $A$1 */
  return { text: text.slice(0, hit.index) + next + text.slice(hit.index + all.length),
           pos: hit.index + next.length };
};

/** 수식을 끌어 내릴 때 — $ 가 없는 주소만 그만큼 움직인다 */
const offsetRefs = (text, dr, dc) => {
  const t = String(text ?? "");
  if (!t.startsWith("=")) return t;
  return t.replace(/(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})/g, (all, d1, L, d2, R, off, str) => {
    if (str[off + all.length] === "(") return all;
    let c = colNo(L), r = Number(R) - 1;
    if (!d1) c += dc;
    if (!d2) r += dr;
    if (r < 0 || c < 0) return "#REF!";
    return d1 + colLetters(c) + d2 + (r + 1);
  });
};
/** "=SUM(E31:E32)" 를 행·열이 밀린 만큼 고쳐 쓴다 */
const shiftRefs = (text, op, idx, n) => {
  let t = String(text ?? "");
  if (!t.startsWith("=")) return t;
  /*
   * 범위(F22:F25)는 낱칸처럼 고치면 안 된다.
   * 엑셀은 범위 안쪽 줄을 지우면 범위를 줄이지 #REF! 로 깨뜨리지 않는다 —
   * 범위를 먼저 통째로 손보고 그 자리를 임시 표로 막은 뒤 낱칸을 고친다.
   */
  const kept = [];
  const span = (lo, hi) => {
    const a2 = lo >= idx + n ? lo - n : (lo >= idx ? idx : lo);
    const b2 = hi >= idx + n ? hi - n : (hi >= idx ? idx - 1 : hi);
    return b2 < a2 ? null : [a2, b2];
  };
  t = t.replace(/(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7}):(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})/g,
    (all, e1, L1, e2, R1, e3, L2, e4, R2) => {
      let r1 = Number(R1) - 1, r2 = Number(R2) - 1, c1 = colNo(L1), c2 = colNo(L2);
      if (op === "insertRow") { if (r1 >= idx) r1 += n; if (r2 >= idx) r2 += n; }
      else if (op === "deleteRow") { const v = span(r1, r2); if (!v) return "#REF!"; r1 = v[0]; r2 = v[1]; }
      else if (op === "insertCol") { if (c1 >= idx) c1 += n; if (c2 >= idx) c2 += n; }
      else if (op === "deleteCol") { const v = span(c1, c2); if (!v) return "#REF!"; c1 = v[0]; c2 = v[1]; }
      kept.push(e1 + colLetters(c1) + e2 + (r1 + 1) + ":" + e3 + colLetters(c2) + e4 + (r2 + 1));
      return "\u0001" + (kept.length - 1) + "\u0001";
    });
  t = t.replace(/(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})/g, (all, d1, L, d2, R, off, str) => {
    if (str[off + all.length] === "(") return all;        /* LOG10( 처럼 함수 이름이면 그대로 */
    let r = Number(R) - 1, c = colNo(L);
    if (op === "insertRow") { if (r >= idx) r += n; }
    else if (op === "deleteRow") { if (r >= idx && r < idx + n) return "#REF!"; if (r >= idx + n) r -= n; }
    else if (op === "insertCol") { if (c >= idx) c += n; }
    else if (op === "deleteCol") { if (c >= idx && c < idx + n) return "#REF!"; if (c >= idx + n) c -= n; }
    return d1 + colLetters(c) + d2 + (r + 1);
  });
  return t.replace(/\u0001(\d+)\u0001/g, (all, i) => kept[Number(i)]);
};

/** 그리기 탭에서 쓰는 그림판. 화면 위에 투명하게 덮여 끌면 선이 남는다 */
function InkLayer({ ink, setInk }) {
  const box = useRef(null);
  const [now, setNow] = useState(null);
  const drawing = ink.mode === "pen" || ink.mode === "erase";
  const at = (e) => {
    const r = box.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100];
  };
  const down = (e) => {
    if (!drawing) return;
    e.preventDefault();
    if (ink.mode === "erase") {
      const [x, y] = at(e);
      setInk((k) => ({ ...k, strokes: k.strokes.filter((s) =>
        !s.pts.some((p) => Math.abs(p[0] - x) < 2 && Math.abs(p[1] - y) < 2)) }));
      return;
    }
    setNow({ color: ink.color, width: ink.width, alpha: ink.alpha, pts: [at(e)] });
  };
  const move = (e) => { if (now) setNow((n) => ({ ...n, pts: [...n.pts, at(e)] })); };
  const up = () => {
    if (!now) return;
    const pts = ink.snap && now.pts.length > 1 ? [now.pts[0], now.pts[now.pts.length - 1]] : now.pts;
    setInk((k) => ({ ...k, strokes: [...k.strokes, { ...now, pts }] }));
    setNow(null);
  };
  const all = now ? [...ink.strokes, now] : ink.strokes;
  const line = (s) => s.pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(2) + " " + p[1].toFixed(2)).join(" ");
  return (
    <svg ref={box} viewBox="0 0 100 100" preserveAspectRatio="none"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 5,
        pointerEvents: drawing ? "auto" : "none", cursor: drawing ? "crosshair" : "default" }}
      onMouseDown={down} onMouseMove={move} onMouseUp={up} onMouseLeave={up}>
      {all.map((s, i) => (
        <path key={i} d={line(s)} fill="none" stroke={s.color} strokeOpacity={s.alpha}
          strokeWidth={s.width / 6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

/* ── 도형 ──
 * 칸에 글자를 넣는 흉내가 아니라 진짜 개체다. 끌어 옮기고, 모서리로 크기를 바꾸고,
 * 골라서 앞뒤 순서·맞춤·그룹·회전을 걸 수 있고, 저장하면 엑셀 도형으로 들어간다.
 * 자리·크기는 % 로 들고 있어 창 크기가 달라져도 같은 자리에 보인다.
 */
/** 파일에 적힌 POI 이름을 화면 도형 이름으로 되돌린다 */
const kindOfPoi = (poi) => {
  const k = Object.keys(SHAPES).find((x) => SHAPES[x].poi === poi);
  return k || "rect";
};

/* 도형 스타일 갤러리 — 엑셀의 Abc 조각 (바탕, 선·글자색) */
/* 표 스타일 — 이름, 머리글, 줄무늬, 테두리, 머리글 글자색 */
const TABLE_STYLES = [
  ["밝은 파랑", "#D9E2F3", "#FFFFFF", "#B4C6E7", "#1F2430"],
  ["밝은 주황", "#FBE5D5", "#FFFFFF", "#F8CBAD", "#1F2430"],
  ["밝은 녹색", "#E2EFD9", "#FFFFFF", "#C5E0B3", "#1F2430"],
  ["중간 파랑", "#4472C4", "#D9E2F3", "#B4C6E7", "#FFFFFF"],
  ["중간 주황", "#ED7D31", "#FBE5D5", "#F8CBAD", "#FFFFFF"],
  ["중간 녹색", "#70AD47", "#E2EFD9", "#C5E0B3", "#FFFFFF"],
  ["중간 하늘", "#5B9BD5", "#DEEBF7", "#BDD7EE", "#FFFFFF"],
  ["어두운 회색", "#1F2430", "#D9D9D9", "#A6A6A6", "#FFFFFF"],
  ["어두운 파랑", "#2F5496", "#B4C6E7", "#8FAADC", "#FFFFFF"],
];
/* 도형 기본 색 — 엑셀과 같은 파랑. 한 군데서만 정해 두고 어디서나 이것을 쓴다 */
const SHAPE_FILL = "#4472C4";
const SHAPE_EDGE = "#2F5496";
const SHAPE_STYLES = [
  ["#1f2430", "#ffffff"], ["#dbe7f7", "#1b4ea8"], ["#fbe3d2", "#c55a11"], ["#e2efd9", "#538135"],
  ["#deebf7", "#2e75b6"], ["#ead1dc", "#7030a0"], ["#fff2cc", "#bf8f00"],
];
/* WordArt 스타일 — (글자색, 글자 윤곽선) */
const WORD_STYLES = [["#1f2430", "#1f2430"], ["#2e75b6", "#1b4ea8"], ["#ed7d31", "#c55a11"]];
/* 화면에 바로 비치는 일들 — 이것까지 「저장하면 반영」이라고 하면 틀린 말이 된다 */
const LIVE_OPS = new Set(["insertRow", "deleteRow", "insertCol", "deleteCol",
  "merge", "mergeAcross", "unmerge", "rowHeight", "colWidth"]);
/** 상태줄의 보기 전환 그림 — 엑셀 오른쪽 아래 셋 */
const statusIcon = (v) => {
  const box = (kids) => (
    <svg width="15" height="13" viewBox="0 0 15 13" aria-hidden="true" focusable="false">{kids}</svg>
  );
  if (v === "기본") return box(<>
    <rect x=".5" y=".5" width="14" height="12" rx="1" fill="#fff" stroke="currentColor" />
    <path d="M.5 3.5h14M5 .5v12M10 .5v12M.5 7.5h14M.5 10.5h14" stroke="currentColor" strokeWidth=".7" opacity=".55" />
  </>);
  if (v === "페이지 레이아웃") return box(<>
    <rect x="1.5" y=".5" width="5" height="12" rx=".6" fill="#fff" stroke="currentColor" />
    <rect x="8.5" y=".5" width="5" height="12" rx=".6" fill="#fff" stroke="currentColor" />
    <path d="M2.6 3h2.8M2.6 5h2.8M9.6 3h2.8M9.6 5h2.8" stroke="currentColor" strokeWidth=".7" opacity=".6" />
  </>);
  return box(<>
    <rect x=".5" y=".5" width="14" height="12" rx="1" fill="#fff" stroke="currentColor" />
    <path d="M7.5.5v12" stroke="currentColor" strokeDasharray="1.6 1.2" />
    <text x="3.6" y="8.6" fontSize="5" fill="currentColor" textAnchor="middle">1</text>
    <text x="11.4" y="8.6" fontSize="5" fill="currentColor" textAnchor="middle">2</text>
  </>);
};
const SHAPES = {
  rect: { t: "직사각형", poi: "RECT" },
  round: { t: "사각형: 둥근 모서리", poi: "ROUND_RECT" },
  oval: { t: "타원", poi: "ELLIPSE" },
  tri: { t: "이등변 삼각형", poi: "TRIANGLE" },
  diamond: { t: "다이아몬드", poi: "DIAMOND" },
  hex: { t: "육각형", poi: "HEXAGON" },
  arrow: { t: "화살표: 오른쪽", poi: "RIGHT_ARROW" },
  arrowDown: { t: "화살표: 아래쪽", poi: "DOWN_ARROW" },
  plus: { t: "더하기 기호", poi: "MATH_PLUS" },
  flowProc: { t: "순서도: 처리", poi: "FLOW_CHART_PROCESS" },
  flowDec: { t: "순서도: 판단", poi: "FLOW_CHART_DECISION" },
  star5: { t: "별: 꼭짓점 5개", poi: "STAR_5" },
  callout: { t: "말풍선: 사각형", poi: "WEDGE_RECT_CALLOUT" },
  line: { t: "선", poi: "LINE" },
  lineArrow: { t: "화살표: 선", poi: "STRAIGHT_CONNECTOR_1" },
};
const star5Pts = () => {
  const p = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 20 : 48;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    p.push((50 + r * Math.cos(a)).toFixed(1) + "," + (50 + r * Math.sin(a)).toFixed(1));
  }
  return p.join(" ");
};
function ShapeArt({ kind, fill, edge, src, text, tcolor, tedge, tshadow }) {
  /* 텍스트 상자 — 네모 안에 글자 */
  if (kind === "textBox") return (
    <div style={{ width: "100%", height: "100%", background: fill || "#fff",
      border: "1px solid " + (edge || "#1b4ea8"), display: "flex", alignItems: "center",
      justifyContent: "center", fontSize: "12.5px", padding: "2px 4px", boxSizing: "border-box",
      overflow: "hidden", textAlign: "center", color: tcolor || undefined,
      textShadow: tshadow ? "2px 2px 2px #00000055" : undefined,
      WebkitTextStroke: tedge && tedge !== "none" ? "0.6px " + tedge : undefined }}>{text}</div>
  );
  /* 넣은 그림도 도형처럼 떠 있게 그린다 — 옮기기·크기 바꾸기가 그대로 된다 */
  if (kind === "pic") return <img src={src} alt="" style={{ width: "100%", height: "100%", display: "block", objectFit: "fill" }} />;
  /* 도형 안 글자 — 엑셀도 도형에 바로 글을 쓴다 */
  const label = text ? (
    <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center",
      justifyContent: "center", fontSize: "12.5px", padding: "2px 4px", textAlign: "center",
      pointerEvents: "none", color: tcolor || "#1f2430", overflow: "hidden",
      textShadow: tshadow ? "2px 2px 2px #00000055" : undefined,
      WebkitTextStroke: tedge && tedge !== "none" ? "0.6px " + tedge : undefined }}>{text}</div>
  ) : null;
  const ink = edge || "#1b4ea8";
  /* preserveAspectRatio="none" 로 늘리면 선까지 같이 늘어나 한쪽만 굵어진다 */
  const line = { stroke: ink, strokeWidth: 2, fill: "none", vectorEffect: "non-scaling-stroke" };
  const solid = { fill, stroke: ink, strokeWidth: 1, vectorEffect: "non-scaling-stroke" };
  const poly = (pts) => <polygon points={pts} {...solid} />;
  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%", display: "block" }}>
      {kind === "rect" || kind === "flowProc" ? <rect x="2" y="2" width="96" height="96" {...solid} /> : null}
      {kind === "round" ? <rect x="2" y="2" width="96" height="96" rx="14" {...solid} /> : null}
      {kind === "oval" ? <ellipse cx="50" cy="50" rx="48" ry="48" {...solid} /> : null}
      {kind === "tri" ? poly("50,3 98,97 2,97") : null}
      {kind === "diamond" || kind === "flowDec" ? poly("50,3 97,50 50,97 3,50") : null}
      {kind === "hex" ? poly("26,3 74,3 97,50 74,97 26,97 3,50") : null}
      {kind === "arrow" ? poly("2,32 58,32 58,8 98,50 58,92 58,68 2,68") : null}
      {kind === "arrowDown" ? poly("32,2 68,2 68,58 92,58 50,98 8,58 32,58") : null}
      {kind === "plus" ? poly("36,3 64,3 64,36 97,36 97,64 64,64 64,97 36,97 36,64 3,64 3,36 36,36") : null}
      {kind === "star5" ? poly(star5Pts()) : null}
      {kind === "callout" ? <>
        <rect x="2" y="2" width="96" height="74" {...solid} />
        <polygon points="22,76 46,76 26,98" {...solid} />
      </> : null}
      {kind === "line" ? <line x1="3" y1="97" x2="97" y2="3" {...line} /> : null}
      {kind === "lineArrow" ? <>
        <line x1="3" y1="97" x2="90" y2="10" {...line} />
        <polygon points="97,3 72,10 90,28" fill={ink} />
      </> : null}
    </svg>
    {label}
    </div>
  );
}
/** 도형들이 떠 있는 판 — 끌어 옮기기·크기 바꾸기·고르기를 맡는다 */
function ShapeLayer({ shapes, setShapes, sel, setSel, pending, onDraw, editing, setEditing, onMenu, onSnap }) {
  const box = useRef(null);
  const job = useRef(null);
  /* 끄는 동안에는 판 전체가 손짓을 받아야 한다 — 도형 밖으로 나가도 계속 따라오게 */
  const [busy, setBusy] = useState(false);
  const pct = (e) => {
    const r = box.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100];
  };
  const start = (e, s, how) => {
    e.preventDefault(); e.stopPropagation();
    const many = e.shiftKey;
    const next = many
      ? (sel.includes(s.id) ? sel.filter((x) => x !== s.id) : [...sel, s.id])
      : (sel.includes(s.id) ? sel : [s.id]);
    setSel(next);
    const [x, y] = pct(e);
    job.current = { how, x, y, base: shapes.map((q) => ({ ...q })), id: s.id, ids: next, many, moved: false };
    setBusy(true);
  };
  const move = (e) => {
    const j = job.current; if (!j) return;
    j.moved = true;
    const [x, y] = pct(e);
    const dx = x - j.x, dy = y - j.y;
    const ids = j.ids.includes(j.id) ? j.ids : [j.id];
    setShapes(j.base.map((q) => {
      if (!ids.includes(q.id)) return q;
      if (j.how === "move") return { ...q, x: Math.max(0, Math.min(97, q.x + dx)), y: Math.max(0, Math.min(97, q.y + dy)) };
      return { ...q, w: Math.max(3, q.w + dx), h: Math.max(3, q.h + dy) };
    }));
  };
  const stop = () => {
    const j = job.current;
    /* 여럿 고른 채로 그냥 한 번 누르면 그것만 남긴다 — 끌었을 때는 그대로 둔다 */
    if (j && !j.many && !j.moved && sel.length > 1) setSel([j.id]);
    /* 칸에 넣은 그림은 놓은 자리의 칸에 딱 맞춰 앉힌다 */
    if (j && j.moved) onSnap?.(j.id);
    job.current = null; setBusy(false);
  };
  /* 엑셀처럼 — 도형을 고르면 바로 안 생기고, 판 위에 끌어서 크기를 정한다 */
  const [band, setBand] = useState(null);
  const drawStart = (e) => {
    if (!pending) return;
    e.preventDefault();
    const [x, y] = pct(e);
    setBand({ x0: x, y0: y, x1: x, y1: y });
  };
  const drawMove = (e) => { if (band) { const [x, y] = pct(e); setBand((b) => ({ ...b, x1: x, y1: y })); } };
  const drawEnd = () => {
    if (!band) return;
    const w = Math.abs(band.x1 - band.x0), h = Math.abs(band.y1 - band.y0);
    const r = { x: Math.min(band.x0, band.x1), y: Math.min(band.y0, band.y1),
      w: Math.max(4, w), h: Math.max(3, h) };
    setBand(null);
    onDraw?.(r);
  };
  const sorted = [...shapes].sort((a, b) => a.z - b.z);
  return (
    <div ref={box} style={{ position: "absolute", inset: 0, zIndex: 4,
      pointerEvents: busy || pending ? "auto" : "none", cursor: pending ? "crosshair" : "default" }}
      onMouseDown={drawStart} onMouseMove={(e) => { drawMove(e); move(e); }}
      onMouseUp={(e) => { drawEnd(e); stop(e); }} onMouseLeave={stop}>
      {band && (
        <div style={{ position: "absolute", left: Math.min(band.x0, band.x1) + "%", top: Math.min(band.y0, band.y1) + "%",
          width: Math.abs(band.x1 - band.x0) + "%", height: Math.abs(band.y1 - band.y0) + "%",
          border: "1px dashed #1b4ea8", background: "#1b4ea812", pointerEvents: "none" }} />
      )}
      {sorted.map((s) => {
        const on = sel.includes(s.id);
        return (
          <div key={s.id} data-shape={s.id} title={SHAPES[s.kind]?.t || "도형"}
            style={{ position: "absolute", left: s.x + "%", top: s.y + "%", width: s.w + "%", height: s.h + "%",
              transform: `rotate(${s.rot}deg) scale(${s.fx ? -1 : 1}, ${s.fy ? -1 : 1})`,
              pointerEvents: pending ? "none" : "auto", cursor: s.inCell ? "default" : "move",
              filter: s.shadow ? "drop-shadow(3px 3px 3px #00000055)" : undefined,
              outline: on ? "1px solid #1b4ea8" : "none", outlineOffset: "1px" }}
            onMouseDown={(e) => start(e, s, "move")}
            onDoubleClick={(e) => { e.stopPropagation(); if (s.kind !== "pic") setEditing?.(s.id); }}
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setSel([s.id]); onMenu?.(e, s); }}>
            {/* 글자를 고치는 동안에는 도형에 적힌 글자를 숨긴다 — 안 그러면 두 벌이 겹쳐 보인다 */}
            <ShapeArt kind={s.kind} fill={s.fill} edge={s.edge} src={s.src}
              text={editing === s.id ? "" : s.text}
              tcolor={s.tcolor} tedge={s.tedge} tshadow={s.tshadow} />
            {editing === s.id && (
              /* 엑셀처럼 도형 안에서 바로 쓴다 */
              <textarea autoFocus defaultValue={s.text || ""}
                style={{ position: "absolute", inset: "2px", border: "none", outline: "none",
                  background: "transparent", resize: "none", textAlign: "center", font: "inherit",
                  fontSize: "12.5px", color: s.tcolor || "#1f2430" }}
                onMouseDown={(e) => e.stopPropagation()}
                onBlur={(e) => { const t = e.target.value;
                  setShapes((old) => old.map((q) => (q.id === s.id ? { ...q, text: t } : q)));
                  setEditing?.(null); }}
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") setEditing?.(null); }} />
            )}
            {on && !s.inCell && (
              <span data-grip={s.id}
                style={{ position: "absolute", right: "-6px", bottom: "-6px", width: "12px", height: "12px",
                  background: "#fff", border: "1.5px solid #1b4ea8", borderRadius: "1px", cursor: "nwse-resize" }}
                onMouseDown={(e) => start(e, s, "size")} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function DocEdit({ id, name, onClose, minH = 0, files = [] }) {
  const [doc, setDoc] = useState(null);
  const [part, setPart] = useState(0);
  const [edits, setEdits] = useState({});
  const [styles, setStyles] = useState({});
  const [ops, setOps] = useState([]);            // 행·열 넣고 빼기, 병합
  const [at, setAt] = useState(null);            // 기준 칸
  const shiftPick = useRef(false);               // Shift+누르기 직후인가
  const [shapes, setShapes] = useState([]);      // 떠 있는 도형들
  const [selShape, setSelShape] = useState([]);  // 고른 도형 id
  const [to, setTo] = useState(null);            // 범위 끝
  const [dragging, setDragging] = useState(false);
  const [freeze, setFreeze] = useState(false);
  const [editAt, setEditAt] = useState(null);   // 지금 글을 고치고 있는 칸
  const [hidRow, setHidRow] = useState({});   // 숨긴 행 — 시트:행
  const [hidCol, setHidCol] = useState({});   // 숨긴 열 — 시트:열
  const [tab, setTab] = useState("홈");
  const [zoom, setZoom] = useState(100);
  const [showGrid, setShowGrid] = useState(true);
  const [showHead, setShowHead] = useState(true);
  const [showBar, setShowBar] = useState(true);
  const [showFx, setShowFx] = useState(false);     // 값 대신 수식 보기
  const [locked, setLocked] = useState(false);     // 시트 보호
  const [filter, setFilter] = useState(null);      // {col, keep:Set}
  const [notes, setNotes] = useState({});          // 메모
  const [showNotes, setShowNotes] = useState(false);
  const [view, setView] = useState("기본");         // 기본 · 페이지 나누기 미리 보기 · 페이지 레이아웃
  const [ruler, setRuler] = useState(false);
  const [marks, setMarks] = useState(false);     // 워드 「편집 기호 표시」 — 문단 끝에 ¶ 를 보여 준다
  /*
   * 워드 문단은 글자 단위로 고친다.
   *
   * 입력칸(<input>) 하나로 다루면 문단이 통째로 한 덩어리가 되어
   * 「기안부서: 전산팀 기안자: 홍길동」 에서 「전산팀」만 굵게 할 수가 없다.
   * 그래서 고쳐 쓸 수 있는 <div> 로 그리고, 그 안의 글자 조각을 그대로 읽어 저장한다.
   *
   * 화면이 다시 그려질 때 React 가 내용을 건드리면 커서가 튀므로,
   * 처음 한 번만 채우고 그 뒤로는 DOM 이 원본이다. 저장할 때 여기서 읽어 간다.
   */
  const paraRefs = useRef({});
  const [wordDirty, setWordDirty] = useState(0);
  /*
   * 손댄 문단만 기억해 둔다.
   *
   * 저장할 때 모든 문단을 다시 쓰면, 우리가 읽지 않는 꾸밈
   * (글자 간격·언어 설정·특수 서식 같은 것)이 소리 없이 날아간다.
   * 고치지도 않은 문단이 그렇게 되는 것은 문서를 망가뜨리는 일이다.
   */
  const touchedParas = useRef(new Set());
  /* 표 스타일 옵션(머리글 행·줄무늬 …)이 켜져 있는지 — 누를 때마다 뒤집는다 */
  const [tblLook, setTblLook] = useState({ headerRow: true, bandRow: true });
  /* 다음에 넣을 도형의 자리와 글 감싸기 — 넣기 전에 골라 둔다 */
  const [shapePlace, setShapePlace] = useState({ where: "inline", wrap: "square" });
  const touchPara = (a) => { if (a) touchedParas.current.add(a); };
  const [split, setSplit] = useState(false);        // 창 나누기
  const [side, setSide] = useState(false);          // 나란히 보기
  const [watch, setWatch] = useState([]);           // 조사식
  const [trace, setTrace] = useState([]);           // 참조 추적으로 표시된 칸
  const [manual, setManual] = useState(false);      // 계산 옵션
  const [calcTick, setCalcTick] = useState(0);      // F9 로 다시 셀 때 화면을 새로 그리는 값
  const [macro, setMacro] = useState(null);         // 매크로 기록
  const [names, setNames] = useState([]);           // 정의된 이름
  const [nameRef, setNameRef] = useState({});       // 이름 → 가리키는 범위
  const [conns, setConns] = useState([]);           // 데이터 연결
  const [panel, setPanel] = useState(false);   /* 속성 창은 눌러야 열린다 */
  const [ink, setInk] = useState({ mode: "select", color: "#D00000", width: 2, alpha: 1, strokes: [], snap: false, play: 0 });
  const [merge, setMerge] = useState({ on: false, rows: [] });
  const [track, setTrack] = useState({ on: false, show: true, list: [] });
  const [show, setShow] = useState({ on: false, seq: [], hidden: [], trMs: 700, animMs: 500, delayMs: 0, auto: 0, presenter: false });
  const [sourceList, setSourceList] = useState([]);
  const [copiedAnim] = useState(null);
  const [bdPen, setBdPen] = useState({ color: "#1f2430", style: "1" });
  const [bdMode, setBdMode] = useState(false);     // 테두리 그리기(연필) 켜짐
  const [tables, setTables] = useState([]);        // 만든 표들
  const [scenes, setScenes] = useState([]);
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const past = useRef([]);                       // 실행 취소
  const future = useRef([]);
  const grid = useRef(null);
  const card = useRef(null);                     // 편집기 칸 전체
  const [holdH, setHoldH] = useState(0);         // 다른 파일로 바꾸는 동안 지킬 높이
  const say = (t, isBad) => { setMsg(t); setBad(!!isBad); };

  const load = useCallback(() => {
    api.get(`/api/doc/${id}/edit`).then((d) => { setDoc(d); setTheme(d.theme || null); })
      .catch((e) => say(e.message, true));
  }, [id]);
  useEffect(() => {
    /* 다른 파일을 고르면 잠깐 「여는 중」 한 줄로 줄어든다. 그만큼 쪽이 짧아져
       보던 자리가 사라지고 화면이 맨 위로 올라가므로, 열릴 때까지 높이를 지킨다 */
    setHoldH(card.current ? card.current.offsetHeight : minH);
    setDoc(null); setEdits({}); setStyles({}); setOps([]); setPart(0); setAt(null); setTo(null);
    past.current = []; future.current = []; say(""); load();
  }, [id, load]);

  const p = doc?.parts?.[part];
  useEffect(() => {
    if (doc?.parts?.[part]?.visibility === "HIDDEN" || doc?.parts?.[part]?.visibility === "VERY_HIDDEN") {
      const visible = doc.parts.findIndex((sheet) => !sheet.visibility || sheet.visibility === "VISIBLE");
      if (visible >= 0) setPart(visible);
    }
  }, [doc, part]);
  // 엑셀은 자료가 없는 자리에도 격자선이 보인다. 그만큼 넉넉히 그린다
  const showCols = Math.max(p?.cols || 0, 26);
  const showRows = Math.min(Math.max(p?.rows || 0, 40), 300);

  /* 파일에 든 시트 탭 색을 되살린다 — 탭마다 다르니 시트 전부를 훑는다 */
  useEffect(() => {
    const n = {};
    (doc?.parts || []).forEach((x, i) => { if (x?.pane?.tabColor) n[i] = x.pane.tabColor; });
    setTabColors((m) => (JSON.stringify(n) === JSON.stringify(m) ? m : n));
  }, [doc]);

  /* 파일에 든 숨긴 행·열, 틀 고정, 시트 보호를 화면에 되살린다 */
  useEffect(() => {
    const pane = p && p.pane;
    if (!pane) return;
    const only = (m, list) => {
      const n = {};
      for (const k of Object.keys(m)) if (!k.startsWith(part + ":")) n[k] = m[k];
      for (const i of list || []) n[part + ":" + i] = true;
      return JSON.stringify(n) === JSON.stringify(m) ? m : n;
    };
    setHidRow((m) => only(m, pane.hiddenRows));
    setHidCol((m) => only(m, pane.hiddenCols));
    setValids((m) => {
      const n = {};
      for (const k of Object.keys(m)) if (!k.startsWith(part + ":")) n[k] = m[k];
      for (const v of pane.valids || [])
        for (let r = v.r1; r <= v.r2; r++) for (let c = v.c1; c <= v.c2; c++)
          n[part + ":" + r + ":" + c] = { kind: v.kind, text: v.text };
      return JSON.stringify(n) === JSON.stringify(m) ? m : n;
    });
    setFreeze(!!(pane.freezeRow || pane.freezeCol));
    setLocked(!!pane.locked);
  }, [p, part]);   /* eslint-disable-line react-hooks/exhaustive-deps */

  /* 파일에 든 메모를 화면에 되살린다 — 시트를 옮겨도 그 시트 것만 보인다 */
  useEffect(() => {
    if (!p) return;
    const got = {};
    for (const c of p.cells || []) if (c.note) got[c.at] = c.note;
    setNotes((m) => {
      /* 아직 저장 안 한 메모는 그대로 두고, 파일에서 읽은 것만 채운다 */
      const n = { ...got, ...m };
      return JSON.stringify(n) === JSON.stringify(m) ? m : n;
    });
  }, [p]);   /* eslint-disable-line react-hooks/exhaustive-deps */

  /* 파일에 든 조건부 서식(막대·색조·아이콘)과 표를 화면에 되살린다 */
  useEffect(() => {
    if (!p) return;
    const conds = p.conds || [];
    if (conds.length) {
      setStyles((m) => {
        const n = { ...m };
        for (const c of conds) {
          const vals = [];
          for (let r = c.row; r < c.row + c.rows; r++)
            for (let k2 = c.col; k2 < c.col + c.cols; k2++)
              vals.push(Number(String(textOf(r + ":" + k2) ?? "").replace(/,/g, "")) || 0);
          const max = Math.max(1, ...vals), min = Math.min(0, ...vals);
          let i2 = 0;
          for (let r = c.row; r < c.row + c.rows; r++) {
            for (let k2 = c.col; k2 < c.col + c.cols; k2++) {
              const a2 = r + ":" + k2;
              const pct = Math.max(0, Math.min(100, Math.round(((vals[i2++] - min) / Math.max(1, max - min)) * 100)));
              const was = n[key(a2)] || {};
              if (c.kind === "bar") n[key(a2)] = { ...was, bar: { color: "#" + (c.color || "638EC6"), pct } };
              else if (c.kind === "icon") n[key(a2)] = { ...was, icon: pct > 66 ? "▲" : pct > 33 ? "▶" : "▼" };
              else n[key(a2)] = { ...was, fill: pct > 66 ? "#63BE7B" : pct > 33 ? "#FFEB84" : "#F8696B" };
            }
          }
        }
        return n;
      });
    }
    const tbs = p.tables || [];
    setTables(tbs.map((t, i2) => ({
      id: "t" + i2 + "_" + part, sheet: part, name: t.name || ("표" + (i2 + 1)),
      r1: t.row, r2: t.row + t.rows - 1, c1: t.col, c2: t.col + t.cols - 1,
      style: ["#4472C4", "#D9E2F3", "#B4C6E7", "#FFFFFF"],
      opts: { head: true, band: true, filter: true, total: false, firstCol: false, lastCol: false },
    })));
  }, [doc, part]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* 파일에 들어 있던 그림·도형·차트·스파크라인을 화면에 되살린다 —
     저장은 되는데 다시 열면 안 보이던 문제 */
  useEffect(() => {
    if (!p) return;
    const pos = (o) => ({
      x: (o.col / showCols) * 100, y: (o.row / showRows) * 100,
      w: Math.max(3, (o.cols / showCols) * 100), h: Math.max(3, (o.rows / showRows) * 100),
    });
    let seq = 0;
    const got = [];
    let ch = null;
    for (const o of p.objs || []) {
      if (o.kind === "chart") { ch = { kind: o.text || "bar", labels: o.labels || [], values: o.values || [] }; continue; }
      const id = "f" + (seq += 1);
      if (o.kind === "pic") got.push({ id, kind: "pic", src: o.src, ...pos(o), rot: 0, z: seq });
      else if (o.kind === "TEXT_BOX")
        got.push({ id, kind: "textBox", text: o.text || "", fill: o.fill || "#ffffff", edge: o.edge || "#1b4ea8", ...pos(o), rot: 0, z: seq });
      else
        got.push({ id, kind: kindOfPoi(o.kind), fill: o.fill || "#9bc0ef", edge: o.edge || "#1b4ea8", text: o.text || "", ...pos(o), rot: 0, z: seq });
    }
    setShapes(got);
    setSelShape([]);
    setChart(ch);
    const sp = {};
    for (const q of p.sparks || []) sp[q.row + ":" + q.col] = { kind: q.kind, vals: q.vals };
    setSparks(sp);
  }, [doc, part]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ── 행·열 크기 ──
   * 끌어서 바꾼 값은 여기 먼저 담아 화면에 바로 반영하고, 저장할 때 ops 로 함께 보낸다.
   * 열쇠는 "시트:번호" — 시트를 옮겨도 섞이지 않는다.
   */
  const [picks, setPicks] = useState(null);   // 이동 옵션으로 고른 흩어진 칸들
  const [bookLocked, setBookLocked] = useState(false);
  const [condRules, setCondRules] = useState([]);   // 조건부 서식 규칙 — 그릴 때마다 지금 값으로 다시 잰다
  const [tabColors, setTabColors] = useState({});
  const [colW, setColW] = useState({});
  const [rowH, setRowH] = useState({});
  const colWOf = (c) => colW[part + ":" + c] ?? (p?.colWidths?.[c] || 88);
  const rowHOf = (r) => rowH[part + ":" + r] ?? (p?.rowHeights?.[r] || 0);
  const drag = useRef(null);          /* 지금 끌고 있는 머리 */
  const startResize = (e, kind, idx) => {
    e.preventDefault(); e.stopPropagation();
    drag.current = { kind, idx, x: e.clientX, y: e.clientY,
      w: colWOf(idx), h: rowHOf(idx) || 21 };
  };
  useEffect(() => {
    const move = (e) => {
      const d = drag.current;
      if (!d) return;
      if (d.kind === "col") {
        const w = Math.max(24, Math.round(d.w + (e.clientX - d.x)));
        setColW((m) => ({ ...m, [part + ":" + d.idx]: w }));
      } else {
        const h = Math.max(14, Math.round(d.h + (e.clientY - d.y)));
        setRowH((m) => ({ ...m, [part + ":" + d.idx]: h }));
      }
    };
    const up = () => {
      const d = drag.current;
      drag.current = null;
      if (!d) return;
      /* 끌기를 놓을 때 한 번만 지시를 쌓는다 */
      if (d.kind === "col") {
        const w = colW[part + ":" + d.idx];
        if (w != null) pushSizeOp("colWidth", d.idx, w / 8);      /* 엑셀 너비는 글자 수 */
      } else {
        const h = rowH[part + ":" + d.idx];
        if (h != null) pushSizeOp("rowHeight", d.idx, h * 0.75);  /* px → 포인트 */
      }
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
  });
  /** 같은 행·열을 또 끌면 앞의 지시는 버리고 마지막 것만 남긴다 */
  const pushSizeOp = (op, idx, num) => {
    const body = { sheet: part, op,
      row: op === "rowHeight" ? idx : 0, col: op === "colWidth" ? idx : 0,
      rows: 1, cols: 1, text: null, num, flag: null };
    setOps((o) => [...o.filter((x) => !(x.op === op && x.sheet === part
      && (op === "colWidth" ? x.col === idx : x.row === idx))), body]);
  };
  const isExcel = doc?.type === "excel";
  const key = useCallback((a) => (isExcel ? `${part}:${a}` : a), [isExcel, part]);

  /* ── 화면에 보이는 칸 ──
   * 저장하지 않은 행·열 넣기/빼기와 병합을 여기서 먼저 반영한다.
   * 서버도 ops 를 글자·꾸밈보다 먼저 적용하므로 좌표 기준이 서로 같다.
   */
  const cellMap = useMemo(() => {
    let list = (p?.cells || []).map((c) => ({ ...c }));
    const move = (fn, op, idx, cnt) => { list = list.map((c) => {
      const [r, k] = rc(c.at); const n = fn(r, k);
      if (!n) return null;
      if (op && typeof c.formula === "string" && c.formula.startsWith("=")) {
        const f2 = shiftRefs(c.formula, op, idx, cnt);
        /* 옮긴 수식은 다시 계산해 보여야 한다 — 글자도 수식으로 바꿔 둔다 */
        return { ...c, at: n, formula: f2, text: f2 };
      }
      return { ...c, at: n };
    }).filter(Boolean); };
    for (const o of ops) {
      if (o.sheet !== part) continue;
      const n = Math.max(1, o.op.endsWith("Row") ? o.rows : o.cols);
      switch (o.op) {
        case "insertRow": move((r, k) => (r >= o.row ? (r + n) + ":" + k : r + ":" + k), "insertRow", o.row, n); break;
        case "deleteRow": move((r, k) => (r >= o.row && r < o.row + n ? null : (r >= o.row + n ? (r - n) : r) + ":" + k), "deleteRow", o.row, n); break;
        case "insertCol": move((r, k) => (k >= o.col ? r + ":" + (k + n) : r + ":" + k), "insertCol", o.col, n); break;
        case "deleteCol": move((r, k) => (k >= o.col && k < o.col + n ? null : r + ":" + (k >= o.col + n ? k - n : k)), "deleteCol", o.col, n); break;
        case "merge": case "mergeAcross": {
          const head = o.row + ":" + o.col;
          list = list.filter((c) => {
            const [r, k] = rc(c.at);
            const inside = r >= o.row && r < o.row + Math.max(1, o.rows) && k >= o.col && k < o.col + Math.max(1, o.cols);
            return !inside || c.at === head;
          });
          const h = list.find((c) => c.at === head);
          if (h) { h.rowSpan = Math.max(1, o.rows); h.colSpan = Math.max(1, o.cols); }
          else list.push({ at: head, text: "", rowSpan: Math.max(1, o.rows), colSpan: Math.max(1, o.cols) });
          break;
        }
        case "unmerge": list = list.map((c) => {
          const [r, k] = rc(c.at);
          const inside = r >= o.row && r < o.row + Math.max(1, o.rows) && k >= o.col && k < o.col + Math.max(1, o.cols);
          return inside ? { ...c, rowSpan: 1, colSpan: 1 } : c;
        }); break;
        default: break;
      }
    }
    const m = {};
    for (const c of list) m[c.at] = c;
    return m;
  }, [p, ops, part]);

  /** 칸에 보이는 글자 — 엑셀처럼 수식이 아니라 계산 결과 */
  const textOf = (a) => {
    /*
     * 워드는 지금 적힌 글자가 화면(DOM)에 있다.
     * 문단을 글자 단위로 고치게 바꾸면서 글자의 원본이 그쪽으로 옮겨 갔다.
     * 여기서 같이 봐 주지 않으면 찾기·맞춤법·한자 변환·단어 개수가
     * 모두 「고치기 전 글자」를 보고 엉뚱한 소리를 한다.
     */
    if (doc?.type === "word") {
      const el = paraRefs.current[a];
      if (el) return el.textContent;
    }
    const k = key(a);
    if (k in edits) return edits[k];
    const c = cellMap[a];
    return c ? (c.text ?? "") : "";
  };
  /** 수식 입력줄에 보일 것 — 수식이 있으면 수식 */
  const fxOf = (a) => {
    const k = key(a);
    if (k in edits) return edits[k];
    const c = cellMap[a];
    return c ? (c.formula ?? c.text ?? "") : "";
  };
  /** 칸에 보일 값 — 수식이면 화면에서 바로 계산한다 */
  /* 다른 시트 칸 읽기 — =요약!A1 처럼 쓴다 */
  const rawOnSheet = useCallback((who) => {
    /* 아직 저장 안 한 이름 바꾸기도 알아본다 — 안 그러면 이름 바꾸자마자 #REF! 가 된다 */
    const renamed = (i) => {
      const last = ops.findLast((o) => o.sheet === i && o.op === "renameSheet");
      return last ? last.text : null;
    };
    let idx = (doc?.parts || []).findIndex((x, i) => (renamed(i) ?? x.name) === who);
    if (idx < 0) idx = (doc?.parts || []).findIndex((x) => x.name === who);
    if (idx < 0) return null;
    const cells = {};
    for (const c of doc.parts[idx].cells || []) cells[c.at] = c.text ?? "";
    return (a2) => {
      const k = idx + ":" + a2;
      if (k in edits) return edits[k];
      return cells[a2] ?? "";
    };
  }, [doc, edits, ops]);
  const fxCtx = (a) => ({ names: nameRef, sheet: rawOnSheet, at: a });
  const frozen = useRef({});          // 수동 계산일 때 붙잡아 둔 값
  const valueOf = (a) => {
    const t = textOf(a);
    if (!String(t).startsWith("=")) return t;
    if (!manual) return calcCell(t, textOf, fxCtx(a));
    /* 수동 계산 — 수식 자체를 고치지 않는 한 F9 전까지 값을 붙잡아 둔다 */
    const k = key(a);
    const had = frozen.current[k];
    if (had && had.fx === t) return had.v;
    const v = calcCell(t, textOf, fxCtx(a));
    frozen.current[k] = { fx: t, v };
    return v;
  };
  const recalcAll = () => { frozen.current = {}; setCalcTick((n) => n + 1); say("다시 계산했습니다."); };
  /** 조건부 서식을 지금 값으로 다시 잰다 — 엑셀은 정렬하거나 값을 고치면 막대도 따라 움직인다 */
  const condLive = useMemo(() => {
    const out = {};
    for (const r of condRules) {
      if (r.sheet !== part) continue;
      const nums = r.cells.map((a2) => Number(String(textOf(a2)).replace(/,/g, "")) || 0);
      const max = Math.max(1, ...nums), min = Math.min(0, ...nums);
      r.cells.forEach((a2, i) => {
        const pct = Math.max(0, Math.min(100, Math.round(((nums[i] - min) / Math.max(1, max - min)) * 100)));
        if (r.kind === "bar") out[a2] = { bar: { color: "#" + r.color, pct }, fill: "none" };
        else if (r.kind === "scale") {
          const sc = r.color === "ryg" ? (pct > 66 ? "#F8696B" : pct > 33 ? "#FFEB84" : "#63BE7B")
            : r.color === "bw" ? (pct > 66 ? "#5A8AC6" : pct > 33 ? "#9DC3E6" : "#FFFFFF")
            : (pct > 66 ? "#63BE7B" : pct > 33 ? "#FFEB84" : "#F8696B");
          out[a2] = { bar: null, fill: sc };
        } else {
          const set = { arrow: ["▲", "▶", "▼"], light: ["🟢", "🟡", "🔴"], mark: ["✔", "❗", "✖"],
                        star: ["★", "☆", "✩"] }[r.color] || ["▲", "▶", "▼"];
          out[a2] = { bar: null, icon: pct > 66 ? set[0] : pct > 33 ? set[1] : set[2] };
        }
      });
    }
    return out;
  }, [condRules, part, edits, cellMap, calcTick]);   // eslint-disable-line react-hooks/exhaustive-deps
  const styleOf = (a) => {
    const base = { ...(cellMap[a]?.style || {}), ...(styles[key(a)] || {}) };
    return condLive[a] ? { ...base, ...condLive[a] } : base;
  };

  /* ── 되돌리기 밑천 ── */
  const snap = () => {
    past.current.push({ edits: { ...edits }, styles: { ...styles }, ops: [...ops] });
    if (past.current.length > 60) past.current.shift();
    future.current = [];
  };
  const undo = () => {
    typing.current = null;
    const prev = past.current.pop();
    if (!prev) { say("되돌릴 것이 없습니다."); return; }
    future.current.push({ edits, styles, ops });
    setEdits(prev.edits); setStyles(prev.styles); setOps(prev.ops);
    say("되돌렸습니다.");
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) { say("다시 할 것이 없습니다."); return; }
    past.current.push({ edits, styles, ops });
    setEdits(next.edits); setStyles(next.styles); setOps(next.ops);
    say("다시 했습니다.");
  };

  /** 한 칸을 치는 동안은 한 번만 기록해 둔다 — 글자마다 쌓으면 Ctrl+Z 가 한 글자씩 지워진다 */
  const typing = useRef(null);
  const setText = (a, v, keep) => {
    setTrack((t) => (t.on && !t.list.includes(a) ? { ...t, list: [...t.list, a] } : t));
    if (!keep) snap();
    else if (typing.current !== key(a)) { snap(); typing.current = key(a); }
    setEdits((e) => ({ ...e, [key(a)]: v }));
    /*
     * 워드는 화면도 같이 바꿔야 보인다 — 기호 넣기·한자 변환·맞춤법 고치기가
     * 여기를 지난다. 글자를 통째로 갈아 끼우는 일이라 그 문단의 글자 꾸밈은 풀린다.
     */
    if (doc?.type === "word") {
      const el = paraRefs.current[a];
      if (el && el.textContent !== v) {
        el.textContent = v;
        touchPara(a);
        setWordDirty((x) => x + 1);
      }
    }
  };

  /* ── 고른 범위 ── */
  const range = useMemo(() => {
    if (picks && picks.length) return picks;
    if (!at) return [];
    /*
     * 엑셀만 칸을 사각형으로 묶는다. 자리 이름이 "3:5" 처럼 숫자 둘이라 범위를 셀 수 있다.
     *
     * 워드·PPT·글자 문서의 자리는 "p:0"·"t:0:1:2"·"s:1:2" 라 숫자로 읽으면 NaN 이 되고,
     * 그러면 아래 for 문이 한 번도 안 돌아 고른 것이 없는 셈이 된다.
     * 그 상태로 「굵게」를 눌러도 아무 일이 안 일어난다 — 고른 자리 하나를 그대로 쓴다.
     */
    if (!isExcel) return [at];
    const [r1, c1] = rc(at);
    const [r2, c2] = to ? rc(to) : [r1, c1];
    const out = [];
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++)
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) out.push(r + ":" + c);
    return out;
  }, [at, to, picks, isExcel]);
  const inRange = (a) => range.includes(a);

  const setStyle = (patch) => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    /* 글자 꾸밈을 고른 부분에만 — 문단 꾸밈(정렬·줄 간격 …)은 아래로 내려간다 */
    if (doc.type === "word" && picked()) {
      const css = cssForPatch(patch);
      if (css && wrapPicked(css)) return;
    }
    /* 사람이 칠한 색임을 남겨 둔다 — 표 스타일이 나중에 덮지 않게 */
    if (patch && Object.prototype.hasOwnProperty.call(patch, "fill")) patch = { ...patch, tblFill: false };
    if (macro) setMacro((m) => [...m, patch]);
    lastStyle.current = patch;        // F4 로 다시 걸 수 있게
    snap();
    setStyles((s) => {
      const n = { ...s };
      for (const a of range) n[key(a)] = { ...(n[key(a)] || {}), ...patch };
      return n;
    });
  };
  const toggle = (what) => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    /* 워드에서 글자를 골라 뒀으면 그 부분만 꾸민다 — 문단 전체가 바뀌면 안 된다 */
    if (doc.type === "word" && picked()) {
      const css = { bold: "font-weight:700", italic: "font-style:italic",
        underline: "text-decoration:underline", strike: "text-decoration:line-through" }[what];
      if (css) { wrapPicked(css); return; }
    }
    setStyle({ [what]: !styleOf(at)[what] });
  };

  /**
   * 고른 글자를 <span> 으로 감싼다.
   *
   * 브라우저의 서식 명령(execCommand)은 어떤 태그를 쓸지 제 맘대로 정해
   * 어떤 때는 <b>, 어떤 때는 <font> 가 나온다. 우리가 직접 감싸면
   * 저장할 때 읽어 가는 규칙과 어긋날 일이 없다.
   */
  const wrapPicked = (css) => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return false;
    const r = sel.getRangeAt(0);
    const span = document.createElement("span");
    span.setAttribute("style", css);
    try {
      span.appendChild(r.extractContents());
      r.insertNode(span);
    } catch {
      return false;        // 여러 문단에 걸쳐 고른 경우 — 그냥 둔다
    }
    sel.removeAllRanges();
    const after = document.createRange();
    after.selectNodeContents(span);
    sel.addRange(after);
    touchPara(at);
    setWordDirty((v) => v + 1);
    return true;
  };

  /** 글자 꾸밈을 CSS 로 — 고른 글자에만 걸 때 쓴다 */
  const cssForPatch = (patch) => {
    const css = [];
    if (patch.size) css.push("font-size:" + patch.size + "pt");
    if (patch.font) css.push("font-family:" + patch.font);
    if (patch.color) css.push("color:" + (patch.color === "none" ? "inherit" : patch.color));
    if (patch.highlight) {
      css.push("background-color:" + (patch.highlight === "none" ? "transparent"
        : (HL_TO_HEX[patch.highlight] || patch.highlight)));
    }
    if (patch.spacing !== undefined) css.push("letter-spacing:" + patch.spacing + "pt");
    if (patch.vertAlign === "sup") css.push("vertical-align:super;font-size:smaller");
    else if (patch.vertAlign === "sub") css.push("vertical-align:sub;font-size:smaller");
    if (patch.strike !== undefined) css.push("text-decoration:" + (patch.strike ? "line-through" : "none"));
    return css.join(";");
  };

  /* ── 복사 · 붙여넣기 ── */
  /**
   * 고른 칸 가운데 화면에 보이는 것만.
   * 엑셀은 필터로 걸러 놓거나 숨긴 줄은 복사·지우기에서 건너뛴다 —
   * 안 그러면 걸러 놓고 복사했는데 숨은 줄까지 따라오는 사고가 난다.
   */
  const visRange = () => range.filter((a2) => {
    const [r, c] = rc(a2);
    return !rowHidden(r) && !colHidden(c);
  });
  const copyText = () => {
    const vis = visRange();
    return vis.reduce((acc, a, i) => {
      const [r] = rc(a);
      if (i && r !== rc(vis[i - 1])[0]) acc += "\n"; else if (i) acc += "\t";
      return acc + textOf(a);
    }, "");
  };

  const onCopy = async (cut) => {
    if (!at) return;
    const t = copyText();
    try { await navigator.clipboard.writeText(t); } catch { /* 권한이 없으면 아래 상태만 쓴다 */ }
    clip.current = t;
    /* 엑셀의 「선택하여 붙여넣기」를 하려면 글자만으로는 모자라다 */
    const vis = visRange();
    if (!vis.length) { say("보이는 칸이 없습니다.", true); return; }
    const rowsIdx = [...new Set(vis.map((a2) => rc(a2)[0]))].sort((x, y) => x - y);
    const colsIdx = [...new Set(vis.map((a2) => rc(a2)[1]))].sort((x, y) => x - y);
    const [rr0, cc0] = [rowsIdx[0], colsIdx[0]];
    const grid = [];
    for (const a of vis) {
      const [r, c] = rc(a);
      (grid[rowsIdx.indexOf(r)] ||= [])[colsIdx.indexOf(c)] = {
        text: String(textOf(a)),
        value: String(valueOf(a)),        /* 「값만 붙여넣기」는 수식이 아니라 이것을 쓴다 */
        formula: cellMap[a]?.formula || (key(a) in edits ? String(edits[key(a)]) : null),
        style: styleOf(a),
      };
    }
    clipRich.current = grid;
    /* 「원본 열 너비 유지」에 쓸 너비 — 복사한 열들의 지금 너비를 그대로 들고 간다 */
    clipWidths.current = (grid[0] || []).map((_, ci) => colWOf(cc0 + ci));
    clipFrom.current = [rr0, cc0];    /* 어디서 복사했는지 — 「연결하여 붙여넣기」에 쓴다 */
    if (cut) { snap(); setEdits((e) => { const n = { ...e }; for (const a of vis) n[key(a)] = ""; return n; }); }
    say(cut ? `${vis.length}칸 잘랐습니다.` : `${vis.length}칸 복사했습니다.`);
  };
  const clip = useRef("");
  const clipRich = useRef(null);      // 복사한 범위의 글자·수식·서식
  const clipWidths = useRef(null);    // 복사한 열들의 너비
  const clipFrom = useRef(null);      // 복사한 범위의 첫 칸 자리
  const onPaste = async (text) => {
    if (!at) return;
    let t = text;
    if (t == null) { try { t = await navigator.clipboard.readText(); } catch { t = clip.current; } }
    if (!t) { say("붙여넣을 것이 없습니다.", true); return; }
    snap();
    const [r0, c0] = rc(at);
    const rows = t.replace(/\r/g, "").split("\n");
    setEdits((e) => {
      const n = { ...e };
      rows.forEach((line, ri) => line.split("\t").forEach((v, ci) => {
        n[key((r0 + ri) + ":" + (c0 + ci))] = v;
      }));
      return n;
    });
    say(`${rows.length}줄 붙여넣었습니다.`);
  };

  /**
   * 선택하여 붙여넣기 — 엑셀 메뉴의 갈래 그대로.
   * all 전부 · values 값만 · valuesNum 값과 숫자 서식 · valuesSrc 값과 원본 서식
   * formulas 수식 · formats 서식만 · transpose 행열 바꿈 · noBorder 테두리 없음 · widths 원본 열 너비 유지
   */
  const pasteAs = (how) => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    let g = clipRich.current;
    if (!g) { onPaste(); return; }
    if (how === "transpose") {
      const t = [];
      g.forEach((row, ri) => row.forEach((cell, ci) => { (t[ci] ||= [])[ri] = cell; }));
      g = t;
    }
    snap();
    const [r0, c0] = rc(at);
    /* 엑셀처럼 — 수식 속 상대 참조는 옮겨 간 칸 수만큼 따라 움직인다 */
    const [sr0, sc0] = clipFrom.current || [r0, c0];
    const dr = r0 - sr0, dc = c0 - sc0;
    const wantValue = how === "values" || how === "valuesNum" || how === "valuesSrc";
    if (how !== "formats") {
      setEdits((e) => {
        const n = { ...e };
        g.forEach((row, ri) => row.forEach((cell, ci) => {
          if (!cell) return;
          const fxSrc = cell.formula || (String(cell.text).startsWith("=") ? cell.text : null);
          n[key((r0 + ri) + ":" + (c0 + ci))] = wantValue
            ? (cell.value ?? cell.text)
            : (fxSrc ? offsetRefs(fxSrc, dr, dc) : cell.text);
        }));
        return n;
      });
    }
    const wantStyle = { all: 1, valuesSrc: 1, formats: 1, noBorder: 1, transpose: 1 }[how];
    if (wantStyle || how === "valuesNum") {
      setStyles((st) => {
        const n = { ...st };
        g.forEach((row, ri) => row.forEach((cell, ci) => {
          if (!cell) return;
          const k = key((r0 + ri) + ":" + (c0 + ci));
          const src = how === "valuesNum" ? { numFmt: cell.style?.numFmt } : { ...cell.style };
          if (how === "noBorder") src.border = "none";
          n[k] = { ...(n[k] || {}), ...src };
        }));
        return n;
      });
    }
    if (how === "widths") {
      const ws = clipWidths.current || [];
      setColW((m) => {
        const n = { ...m };
        ws.forEach((w, ci) => { if (w) n[part + ":" + (c0 + ci)] = w; });
        return n;
      });
      /* 화면 너비는 픽셀, 파일은 글자 수 */
      ws.forEach((w, ci) => { if (w) pushSizeOp("colWidth", c0 + ci, w / 8); });
    }
    say(({ all: "모두", values: "값만", valuesNum: "값과 숫자 서식", valuesSrc: "값과 원본 서식",
           formulas: "수식", formats: "서식만", transpose: "행과 열을 바꿔",
           noBorder: "테두리 없이", widths: "원본 열 너비로" }[how] || "")
        + " 붙여넣었습니다.");
  };

  /* ── 행·열, 병합 ── */
  /** 고른 칸이 아니라 짚어 준 자리에 지시를 건다 (스파크라인 · 차트처럼 자리가 따로인 것) */
  const addOpAt = (spot, op, extra = {}) => {
    snap();
    const [r, c] = rc(spot);
    setOps((o) => [...o, { sheet: part, op, row: r, col: c,
      rows: extra.rows ?? 1, cols: extra.cols ?? 1,
      text: extra.text ?? null, num: extra.num ?? null, flag: extra.flag ?? null }]);
  };

  /* ── 개요(행 묶음) ── 파일에서 온 단계에 이번에 바꾼 것을 얹는다 */
  const [outlineAdd, setOutlineAdd] = useState({});
  const [collapsed, setCollapsed] = useState({});
  const outlineOf = (r) => Math.max(0, (p?.outline?.[r] ?? 0) + (outlineAdd[part + ":" + r] || 0));
  const bumpOutline = (d) => {
    if (!at) return;
    const [r1] = rc(at), [r2] = to ? rc(to) : [r1];
    const lo = Math.min(r1, r2), hi = Math.max(r1, r2);
    setOutlineAdd((o) => { const n = { ...o };
      for (let r = lo; r <= hi; r++) n[part + ":" + r] = (n[part + ":" + r] || 0) + d;
      return n; });
    say(d > 0 ? "행을 묶었습니다 — 왼쪽 막대로 접었다 펼 수 있습니다." : "묶음을 풀었습니다.");
  };
  /** 접은 묶음에 든 행인가 */
  const inCollapsed = (r) => Object.keys(collapsed).some((k) => {
    if (!collapsed[k] || !k.startsWith(part + ":")) return false;
    const head = Number(k.slice((part + ":").length));
    if (r <= head) return false;
    for (let x = head + 1; x <= r; x++) if (outlineOf(x) === 0) return false;
    return outlineOf(r) > 0;
  });

  /** 행·열이 들고 날 때 아직 저장 안 한 것들의 자리도 함께 옮긴다 */
  const shiftPending = (o) => {
    const n = Math.max(1, o.op.endsWith("Row") ? o.rows : o.cols);
    const map = {
      insertRow: (r, c) => (r >= o.row ? (r + n) + ":" + c : null),
      deleteRow: (r, c) => (r >= o.row && r < o.row + n ? "" : r >= o.row + n ? (r - n) + ":" + c : null),
      insertCol: (r, c) => (c >= o.col ? r + ":" + (c + n) : null),
      deleteCol: (r, c) => (c >= o.col && c < o.col + n ? "" : c >= o.col + n ? r + ":" + (c - n) : null),
    }[o.op];
    if (!map) return;
    const redo = (obj) => {
      const out = {};
      for (const [k, v] of Object.entries(obj)) {
        const [sh, r, c] = k.split(":");
        if (Number(sh) !== o.sheet) { out[k] = v; continue; }
        const moved = map(Number(r), Number(c));
        if (moved === "") continue;                 /* 지워진 자리 */
        const val = typeof v === "string" && v.startsWith("=")
          ? shiftRefs(v, o.op, o.op.endsWith("Row") ? o.row : o.col, n) : v;
        out[moved == null ? k : o.sheet + ":" + moved] = val;
      }
      return out;
    };
    setEdits(redo); setStyles(redo);
    setNotes((m) => {
      const out = {};
      for (const [a, v] of Object.entries(m)) {
        const [r, c] = rc(a);
        const moved = map(Number(r), Number(c));
        if (moved === "") continue;
        out[moved == null ? a : moved] = v;
      }
      return out;
    });
  };

  /* 고른 줄·칸을 숨김으로 표시한다 — 저장 전에도 화면에서 바로 사라지게 */
  const markRows = (on) => {
    if (!at) return;
    const [r1] = rc(at); const [r2] = to ? rc(to) : [r1];
    setHidRow((m) => { const n = { ...m };
      for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
        if (on) n[part + ":" + r] = true; else delete n[part + ":" + r]; }
      return n; });
  };
  const markCols = (on) => {
    if (!at) return;
    const [, c1] = rc(at); const [, c2] = to ? rc(to) : [c1];
    setHidCol((m) => { const n = { ...m };
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
        if (on) n[part + ":" + c] = true; else delete n[part + ":" + c]; }
      return n; });
  };

  const addOp = (op, extra = {}) => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    snap();
    const [r, c] = rc(at);
    const [r2, c2] = to ? rc(to) : [r, c];
    /* 행·열을 따로 준 것이 있으면 그것을 쓴다 — 「첫 행 고정」처럼 고른 칸과 무관한 명령이 있다 */
    const body = { sheet: part, op,
      row: extra.row ?? Math.min(r, r2), col: extra.col ?? Math.min(c, c2),
      rows: extra.rows ?? Math.abs(r2 - r) + 1, cols: extra.cols ?? Math.abs(c2 - c) + 1,
      text: extra.text ?? null, num: extra.num ?? null, flag: extra.flag ?? null };
    setOps((o) => [...o, body]);
    /* 아직 저장 안 한 글자·꾸밈·메모도 같이 옮겨 준다 — 서버는 ops 를 먼저 적용한다 */
    shiftPending(body);
    say(({
      insertRow: "행을 넣습니다", deleteRow: "행을 지웁니다",
      insertCol: "열을 넣습니다", deleteCol: "열을 지웁니다",
      merge: "칸을 합칩니다", unmerge: "합친 것을 풉니다",
      colWidth: "열 너비를 바꿉니다", rowHeight: "행 높이를 바꿉니다", autoFit: "열 너비를 글자에 맞춥니다",
      mergeAcross: "줄마다 따로 합칩니다", autoFitRow: "행 높이를 글자에 맞춥니다",
      printAreaOff: "인쇄 영역을 풉니다", unlink: "하이퍼링크를 지웁니다",
      autoOutline: "합계 수식을 찾아 묶습니다", clearOutline: "개요를 지웁니다",
      condFormat: "조건부 서식 규칙을 넣습니다", showRow: "숨긴 행을 보입니다",
      link: "하이퍼링크를 넣습니다", shapeObj: "도형을 넣습니다",
      hideRow: "행을 숨깁니다", hideCol: "열을 숨깁니다", showCol: "숨긴 열을 보입니다",
      rowBreak: "쪽 나눔을 넣습니다", clearBreaks: "쪽 나눔을 지웁니다",
      paper: "용지 크기를 바꿉니다", margin: "여백을 바꿉니다", landscape: "용지 방향을 바꿉니다",
      autoFilter: "자동 필터를 겁니다", freeze: "틀을 고정합니다", unfreeze: "틀 고정을 풉니다",
      comment: "메모를 답니다", defineName: "이름을 정합니다",
      addSheet: "시트를 넣습니다", renameSheet: "시트 이름을 바꿉니다", deleteSheet: "시트를 지웁니다",
      protect: "시트를 보호합니다", printArea: "인쇄 영역을 잡습니다",
      zoom: "배율을 바꿉니다", gridPrint: "눈금선 인쇄를 바꿉니다", repeatRows: "인쇄 제목을 잡습니다",
      header: "머리글을 넣습니다", footer: "바닥글을 넣습니다",
    }[op] || op) + (LIVE_OPS.has(op) ? " — 저장하면 파일에도 들어갑니다." : " — 저장하면 반영됩니다."));
  };

  const soon = (what) => say(what + " 는 아직 안 만들었습니다.", true);

  /** 병합하고 가운데 맞춤 */
  /** 엑셀처럼 — 이미 합쳐진 칸에서 다시 누르면 풀린다 */
  const isMerged = () => {
    const c = at && cellMap[at];
    return !!(c && ((c.colSpan || 1) > 1 || (c.rowSpan || 1) > 1));
  };
  const mergeCenter = () => {
    if (isMerged()) { addOp("unmerge"); return; }
    addOp("merge"); setStyle({ align: "center", valign: "middle" });
  };

  /** 쉼표 · 통화 · 백분율 */
  const quickFmt = (f) => setStyle({ numFmt: f });

  /** 소수점 자릿수 늘리고 줄이기 */
  const decimals = (d) => {
    const now = cur.numFmt || "#,##0";
    const dot = now.indexOf(".");
    let digits = dot < 0 ? 0 : (now.slice(dot + 1).match(/0+/) || [""])[0].length;
    digits = Math.max(0, Math.min(6, digits + d));
    const base = now.split(".")[0] || "#,##0";
    setStyle({ numFmt: digits ? base + "." + "0".repeat(digits) : base });
  };

  /** 서식 복사 — 한 번 담아 두었다가 다음에 고른 칸에 바른다 */
  const brush = useRef(null);
  const copyStyle = () => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    brush.current = { ...cur };
    say("서식을 담았습니다. 바를 칸을 누르세요.");
  };
  const pasteStyle = () => {
    if (!brush.current) { copyStyle(); return; }
    setStyle({ ...brush.current });
    say("서식을 발랐습니다.");
    brush.current = null;
  };
  /* 붓을 든 채 칸을 누르면 바로 발린다 — 엑셀과 같다 */
  const brushRef = brush;
  const brushDrop = (a) => {
    if (!brush.current) return false;
    const want = { ...brush.current };
    brush.current = null;
    setStyles((m) => ({ ...m, [part + ":" + a]: { ...(m[part + ":" + a] || {}), ...want } }));
    say("서식을 발랐습니다.");
    return true;
  };

  /**
   * 조건부 서식 — 엑셀 메뉴의 갈래마다 묻는 것이 다르다.
   * 값을 받아야 하는 것만 묻고, 화면은 바로 칠하고 파일에는 진짜 규칙으로 넣는다.
   */
  const CF_ASK = {
    gt: ["보다 큼 — 이 값보다 크면", "100"], lt: ["보다 작음 — 이 값보다 작으면", "50"],
    between: ["사이에 있음 — 두 값을 쉼표로", "10,100"], eq: ["같음 — 이 값과 같으면", "완료"],
    contains: ["텍스트 포함 — 이 글자가 들어 있으면", "완료"],
    top: ["상위 몇 개", "10"], bottom: ["하위 몇 개", "10"],
    topPct: ["상위 몇 %", "10"], bottomPct: ["하위 몇 %", "10"],
  };
  const CF_NAME = {
    gt: "보다 큼", lt: "보다 작음", between: "사이에 있음", eq: "같음", contains: "텍스트 포함",
    today: "발생 날짜", dup: "중복 값", top: "상위 항목", bottom: "하위 항목",
    topPct: "상위 %", bottomPct: "하위 %", aboveAvg: "평균 초과", belowAvg: "평균 미만",
  };
  const condRule = (kind) => {
    if (!at || !range.length) { say("범위를 고르세요.", true); return; }
    let arg = "";
    if (CF_ASK[kind]) {
      const [q, def] = CF_ASK[kind];
      askText("새 서식 규칙", q, def, (v) => condRuleGo(kind, String(v).trim()));
      return;
    }
    condRuleGo(kind, "");
  };
  const condRuleGo = (kind, arg) => {
    snap();
    /* 화면에도 바로 보이게 칠한다 */
    const nums = range.map((a) => Number(String(textOf(a)).replace(/,/g, ""))).filter(Number.isFinite);
    const avg = nums.length ? nums.reduce((x, y) => x + y, 0) / nums.length : 0;
    const sorted = [...nums].sort((x, y) => y - x);
    const hit = (a) => {
      const raw = String(textOf(a));
      const v = Number(raw.replace(/,/g, ""));
      const n = Number(arg), [lo, hi] = arg.split(",").map((x) => Number(x));
      switch (kind) {
        case "gt": return v > n; case "lt": return v < n;
        case "between": return v >= lo && v <= hi;
        case "eq": return raw === arg || v === n;
        case "contains": return raw.includes(arg);
        case "dup": return range.filter((b) => String(textOf(b)) === raw).length > 1;
        case "top": return sorted.indexOf(v) > -1 && sorted.indexOf(v) < (Number(arg) || 10);
        case "bottom": return sorted.indexOf(v) >= sorted.length - (Number(arg) || 10);
        case "topPct": return v >= (sorted[Math.floor(sorted.length * (Number(arg) || 10) / 100)] ?? Infinity);
        case "bottomPct": return v <= (sorted[sorted.length - 1 - Math.floor(sorted.length * (Number(arg) || 10) / 100)] ?? -Infinity);
        case "aboveAvg": return v > avg; case "belowAvg": return v < avg;
        default: return false;
      }
    };
    setStyles((st) => {
      const n = { ...st };
      for (const a of range) if (hit(a)) n[key(a)] = { ...(n[key(a)] || {}), fill: "#F2DCDB", color: "#C00000", bold: true };
      return n;
    });
    addOp("condFormat", { text: kind + "|" + arg + "|F2DCDB" });
    say((CF_NAME[kind] || "규칙") + " 규칙을 넣었습니다.");
  };
  /** 데이터 막대 · 색조 · 아이콘 집합 */
  const condPreset = (kind, color) => {
    if (!at || !range.length) { say("범위를 고르세요.", true); return; }
    snap();
    const nums = range.map((a) => Number(String(textOf(a)).replace(/,/g, "")) || 0);
    const max = Math.max(1, ...nums);
    const min = Math.min(0, ...nums);
    setStyles((st) => {
      const n = { ...st };
      range.forEach((a, i) => {
        const pct = Math.max(0, Math.min(100, Math.round(((nums[i] - min) / Math.max(1, max - min)) * 100)));
        const was = n[key(a)] || {};
        if (kind === "bar") {
          /* 엑셀처럼 칸 안에 비율만큼 막대가 찬다 — 칸 전체를 칠하지 않는다 */
          n[key(a)] = { ...was, bar: { color: "#" + color, pct }, fill: "none" };
        } else if (kind === "scale") {
          const sc = color === "ryg" ? (pct > 66 ? "#F8696B" : pct > 33 ? "#FFEB84" : "#63BE7B")
            : color === "bw" ? (pct > 66 ? "#5A8AC6" : pct > 33 ? "#9DC3E6" : "#FFFFFF")
            : (pct > 66 ? "#63BE7B" : pct > 33 ? "#FFEB84" : "#F8696B");
          n[key(a)] = { ...was, bar: null, fill: sc };
        } else {
          /* 아이콘 집합 — 값 크기에 따라 칸 앞에 표시가 붙는다 */
          const set = { arrow: ["▲", "▶", "▼"], light: ["🟢", "🟡", "🔴"], mark: ["✔", "❗", "✖"],
                        star: ["★", "☆", "✩"] }[color] || ["▲", "▶", "▼"];
          n[key(a)] = { ...was, bar: null, icon: pct > 66 ? set[0] : pct > 33 ? set[1] : set[2] };
        }
      });
      return n;
    });
    /* 값이 바뀌거나 자리가 바뀌면 다시 재야 한다 — 범위를 규칙으로 들고 있는다 */
    setCondRules((r) => [...r.filter((x) => !(x.sheet === part && x.cells.join() === range.join())),
      { sheet: part, cells: [...range], kind, color }]);
    addOp("condFormat", { text: kind + "||" + color });
    say(({ bar: "데이터 막대", scale: "색조", icon: "아이콘 집합" }[kind]) + " 를 넣었습니다.");
  };

  /** 찾기 · 바꾸기 */
  const findReplace = () => setFindAsk("rep");
  const findReplaceOld = () => {
    const from = "";
    const to = "";
    if (!from) return;
    snap();
    let n = 0;
    setEdits((e) => {
      const next = { ...e };
      for (const c of p?.cells || []) {
        const v = String(textOf(c.at));
        if (v.includes(from)) { next[key(c.at)] = v.split(from).join(to); n++; }
      }
      return next;
    });
    setTimeout(() => say(n ? n + "군데 바꿨습니다." : "찾지 못했습니다.", !n), 0);
  };

  /** 고른 범위를 첫 열 기준으로 정렬 */
  const putFn = (fn) => { if (!at) { say("칸을 고르세요.", true); return; }
    const [r, c] = rc(at);
    setText(at, "=" + fn + "(" + colName(c) + "1:" + colName(c) + Math.max(1, r) + ")", false); };

  /** 고른 자리에서 값이 있는 줄만 추린다 — 빈 줄까지 섞으면 자료가 맨 아래로 밀린다 */
  const dataBounds = (r1, r2, c1, c2) => {
    let top = null, bot = null;
    for (let r = r1; r <= r2; r++) {
      let has = false;
      for (let c = c1; c <= c2; c++) if (String(textOf(r + ":" + c) ?? "").trim()) { has = true; break; }
      if (has) { if (top === null) top = r; bot = r; }
    }
    return top === null ? null : [top, bot];
  };
  /** 고른 열 옆에 자료가 더 있는가 — 엑셀의 「정렬 경고」가 뜨는 조건 */
  const sortNeighbours = (r1, r2, c1, c2) => {
    const colHas = (c) => { for (let q = r1; q <= r2; q++) if (String(textOf(q + ":" + c) ?? "").trim()) return true; return false; };
    let l = c1, r = c2;
    while (l - 1 >= 0 && colHas(l - 1)) l--;
    while (r + 1 < showCols && colHas(r + 1)) r++;
    return [l, r];
  };
  const sortDo = (desc, r1, r2, c1, c2, byCol, second) => {
    const rows = [];
    for (let r = r1; r <= r2; r++) {
      const line = [];
      for (let c = c1; c <= c2; c++) line.push(textOf(r + ":" + c));
      line.from = r;                 /* 원래 몇 번째 줄이었는지 — 수식 참조를 옮길 때 쓴다 */
      rows.push(line);
    }
    const kcol = Math.max(0, (byCol ?? c1) - c1);
    const num = (v) => { const x = Number(String(v).replace(/,/g, "")); return Number.isFinite(x) ? x : null; };
    /** 한 열을 기준으로 두 줄을 견준다 — 빈 칸은 엑셀처럼 늘 맨 뒤 */
    const cmp = (a2, b2, k, dn) => {
      const ea = !String(a2[k] ?? "").trim(), eb = !String(b2[k] ?? "").trim();
      if (ea !== eb) return ea ? 1 : -1;
      if (ea && eb) return 0;
      const x = num(a2[k]), y = num(b2[k]);
      const rr = x !== null && y !== null ? x - y
        : String(a2[k] ?? "").localeCompare(String(b2[k] ?? ""), "ko");
      return dn ? -rr : rr;
    };
    const k2 = second ? Math.max(0, second.col - c1) : null;
    rows.sort((a2, b2) => {
      const first = cmp(a2, b2, kcol, desc);
      if (first !== 0 || k2 === null) return first;
      return cmp(a2, b2, k2, !!second.desc);      /* 1차가 같으면 2차 기준 */
    });
    snap();
    setEdits((e) => {
      const n = { ...e };
      rows.forEach((line, i2) => {
        /* 엑셀처럼 — 줄이 움직인 만큼 수식 속 상대 참조도 따라 움직인다 */
        const dr = (r1 + i2) - line.from;
        line.forEach((v, j2) => {
          const t2 = String(v ?? "");
          n[key((r1 + i2) + ":" + (c1 + j2))] = t2.startsWith("=") ? offsetRefs(t2, dr, 0) : v;
        });
      });
      return n;
    });
    say((r2 - r1 + 1) + "줄을 " + (desc ? "내림차순" : "오름차순") + "으로 정렬했습니다.");
  };
  /** 엑셀의 「정렬」 창 — 기준 열과 차례를 고르고, 1차가 같을 때 쓸 2차 기준까지 */
  const sortCustom = () => {
    if (!at) { say("칸을 고르세요.", true); return; }
    let box;
    if (range.length > 1) {
      const b = rangeBox();
      box = { r1: b.r1, r2: b.r2, c1: b.c1, c2: b.c2 };
    } else {
      box = regionAt(at);
      if (!box) { say("정렬할 값이 없습니다.", true); return; }
    }
    const header = looksHeader(box);
    const cols = [];
    for (let c = box.c1; c <= box.c2; c++) {
      const nm = header ? String(textOf(box.r1 + ":" + c) ?? "").trim() : "";
      cols.push([String(c), (nm || colName(c) + " 열")]);
    }
    askBox("정렬", [
      { k: "head", type: "check", label: "", text: "내 데이터에 머리글 표시", value: header },
      { k: "c1", type: "select", label: "기준", value: cols[0][0], options: cols },
      { k: "d1", type: "select", label: "차례", value: "asc",
        options: [["asc", "오름차순"], ["desc", "내림차순"]] },
      { k: "c2", type: "select", label: "다음 기준", value: "",
        options: [["", "(없음)"], ...cols] },
      { k: "d2", type: "select", label: "다음 차례", value: "asc",
        options: [["asc", "오름차순"], ["desc", "내림차순"]] },
    ], (v) => {
      const r1 = v.head ? box.r1 + 1 : box.r1;
      if (r1 > box.r2) { say("정렬할 값이 없습니다.", true); return; }
      const second = v.c2 === "" ? null : { col: Number(v.c2), desc: v.d2 === "desc" };
      sortDo(v.d1 === "desc", r1, box.r2, box.c1, box.c2, Number(v.c1), second);
    }, { w: 420 });
  };

  /** 고른 칸 둘레로 값이 이어진 덩이를 잡는다 — 엑셀이 정렬·필터에서 쓰는 그 범위 */
  const regionAt = (a2) => {
    const has = (r, c) => String(textOf(r + ":" + c) ?? "").trim() !== "";
    const [r0, c0] = rc(a2);
    if (!has(r0, c0)) {
      let r1 = null, r2 = 0, c1 = null, c2 = 0;
      for (let rr = 0; rr < showRows; rr++)
        for (let cc = 0; cc < showCols; cc++)
          if (has(rr, cc)) {
            if (r1 === null || rr < r1) r1 = rr;
            if (rr > r2) r2 = rr;
            if (c1 === null || cc < c1) c1 = cc;
            if (cc > c2) c2 = cc;
          }
      return r1 === null ? null : { r1, r2, c1, c2 };
    }
    let r1 = r0, r2 = r0, c1 = c0, c2 = c0, grew = true;
    const rowHas = (rr) => { for (let cc = c1; cc <= c2; cc++) if (has(rr, cc)) return true; return false; };
    const colHas = (cc) => { for (let rr = r1; rr <= r2; rr++) if (has(rr, cc)) return true; return false; };
    while (grew) {
      grew = false;
      if (r1 - 1 >= 0 && rowHas(r1 - 1)) { r1--; grew = true; }
      if (r2 + 1 < showRows && rowHas(r2 + 1)) { r2++; grew = true; }
      if (c1 - 1 >= 0 && colHas(c1 - 1)) { c1--; grew = true; }
      if (c2 + 1 < showCols && colHas(c2 + 1)) { c2++; grew = true; }
    }
    return { r1, r2, c1, c2 };
  };
  /** 덩이의 첫 줄이 머리글인가 — 글자 줄 아래에 숫자가 있으면 머리글로 본다 */
  const looksHeader = (b2) => {
    let textTop = 0, numBelow = 0;
    for (let c = b2.c1; c <= b2.c2; c++) {
      const v = String(textOf(b2.r1 + ":" + c) ?? "").trim();
      if (v && !Number.isFinite(Number(v.replace(/,/g, "")))) textTop++;
      for (let r = b2.r1 + 1; r <= b2.r2; r++) {
        const w = String(textOf(r + ":" + c) ?? "").trim();
        if (w && Number.isFinite(Number(w.replace(/,/g, "")))) { numBelow++; break; }
      }
    }
    return textTop > 0 && numBelow > 0;
  };
  const sortRange = (desc) => {
    if (!at) { say("칸을 고르세요.", true); return; }
    let r1, r2, c1, c2, byCol = null;
    if (range.length > 1) {
      const rs = range.map(rc);
      r1 = Math.min(...rs.map((x) => x[0])); r2 = Math.max(...rs.map((x) => x[0]));
      c1 = Math.min(...rs.map((x) => x[1])); c2 = Math.max(...rs.map((x) => x[1]));
    } else {
      /* 엑셀처럼 — 한 칸만 골랐으면 자료가 이어진 덩이를 저절로 잡고, 그 칸의 열로 정렬한다 */
      const box = regionAt(at);
      if (!box) { say("정렬할 값이 없습니다.", true); return; }
      ({ r1, r2, c1, c2 } = box);
      byCol = rc(at)[1];
      if (looksHeader(box)) r1 = box.r1 + 1;         /* 머리글 줄은 두고 아래만 */
      if (r1 > r2) { say("정렬할 값이 없습니다.", true); return; }
      const b3 = dataBounds(r1, r2, c1, c2);
      if (!b3) { say("정렬할 값이 없습니다.", true); return; }
      sortDo(desc, b3[0], b3[1], c1, c2, byCol);
      return;
    }
    const b = dataBounds(r1, r2, c1, c2);
    if (!b) { say("정렬할 값이 없습니다.", true); return; }
    const [t, bo] = b;
    const [l, r] = sortNeighbours(t, bo, c1, c2);
    if (l < c1 || r > c2) { setSortAsk({ desc, t, bo, c1, c2, l, r }); return; }
    sortDo(desc, t, bo, c1, c2, c1);
  };

  const clearRange = () => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    const vis = visRange();
    snap();
    setEdits((e) => { const n = { ...e }; for (const a of vis) n[key(a)] = ""; return n; });
    say(vis.length + "칸을 지웠습니다.");
  };

  /** 고른 범위 아래 칸에 합계 수식을 넣는다 */
  const autoSum = () => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    /* 엑셀 기본 — 빈 칸 하나를 고르고 누르면 바로 위 숫자 줄을 알아서 잡는다 */
    if (range.length === 1 && String(textOf(at)).trim() === "") {
      const [r0, c0] = rc(at);
      let r = r0 - 1;
      while (r >= 0 && String(textOf(r + ":" + c0)).trim() !== ""
        && NUM_RE.test(String(textOf(r + ":" + c0)).replace(/,/g, ""))) r--;
      if (r < r0 - 1) {
        snap();
        const fx = "=SUM(" + colName(c0) + (r + 2) + ":" + colName(c0) + r0 + ")";
        setEdits((e) => ({ ...e, [key(at)]: fx }));
        say("위쪽 숫자를 더했습니다 — " + fx);
        return;
      }
    }
    const rs = range.map(rc);
    const r1 = Math.min(...rs.map((x) => x[0])), r2 = Math.max(...rs.map((x) => x[0]));
    const c1 = Math.min(...rs.map((x) => x[1])), c2 = Math.max(...rs.map((x) => x[1]));
    snap();
    setEdits((e) => {
      const n = { ...e };
      for (let c = c1; c <= c2; c++) {
        n[key((r2 + 1) + ":" + c)] = `=SUM(${colName(c)}${r1 + 1}:${colName(c)}${r2 + 1})`;
      }
      return n;
    });
    say("합계 수식을 넣었습니다. 저장하면 계산됩니다.");
  };

  /** 아래 상태줄 — 고른 숫자들의 합계·평균·개수 */
  const stat = useMemo(() => {
    const nums = range.map((a) => Number(String(textOf(a)).replace(/,/g, "")))
      .filter((v) => Number.isFinite(v) && String(v) !== "");
    if (!nums.length) return null;
    const sum = nums.reduce((x, y) => x + y, 0);
    return { n: nums.length, sum, avg: sum / nums.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, edits, cellMap]);

  /* ── 채우기 ── */
  /** 숫자·글자 필터 — 엑셀 필터 메뉴의 「숫자 필터 ▸ / 텍스트 필터 ▸」 */
  const filterKinds = (vals) => {
    const real = vals.filter((v) => v !== "(필드 값 없음)" && String(v).trim() !== "");
    const isNum = real.length > 0 && real.every((v) => Number.isFinite(Number(String(v).replace(/,/g, ""))));
    return isNum ? "num" : "text";
  };
  const FILTER_TEXT = [
    ["eq", "같음…"], ["ne", "같지 않음…"], ["sw", "시작 문자…"], ["ew", "끝 문자…"],
    ["has", "포함…"], ["nhas", "포함하지 않음…"],
  ];
  const FILTER_NUM = [
    ["eq", "같음…"], ["ne", "같지 않음…"], ["gt", "보다 큼…"], ["ge", "크거나 같음…"],
    ["lt", "보다 작음…"], ["le", "작거나 같음…"], ["between", "해당 범위…"],
    ["top10", "상위 10…"], ["aboveAvg", "평균 초과"], ["belowAvg", "평균 미만"],
  ];
  const applyValueFilter = (q, kind, arg, arg2) => {
    const n = (v) => Number(String(v).replace(/,/g, ""));
    const real = q.vals.filter((v) => String(v).trim() !== "" && v !== "(필드 값 없음)");
    const avg = real.length ? real.reduce((s, v) => s + n(v), 0) / real.length : 0;
    let keep;
    if (kind === "top10") {
      const k = Math.max(1, Number(arg) || 10);
      keep = new Set([...real].sort((a, b) => n(b) - n(a)).slice(0, k));
    } else {
      const test = {
        eq: (v) => String(v) === String(arg) || n(v) === n(arg),
        ne: (v) => String(v) !== String(arg) && n(v) !== n(arg),
        sw: (v) => String(v).startsWith(String(arg)),
        ew: (v) => String(v).endsWith(String(arg)),
        has: (v) => String(v).includes(String(arg)),
        nhas: (v) => !String(v).includes(String(arg)),
        gt: (v) => n(v) > n(arg), ge: (v) => n(v) >= n(arg),
        lt: (v) => n(v) < n(arg), le: (v) => n(v) <= n(arg),
        between: (v) => n(v) >= n(arg) && n(v) <= n(arg2),
        aboveAvg: (v) => n(v) > avg, belowAvg: (v) => n(v) < avg,
      }[kind] || (() => true);
      keep = new Set(q.vals.filter(test));
    }
    setFilter({ col: q.col, keep, head: q.head, r1: q.r1, r2: q.r2 });
    setFilterAsk(null);
    say(q.name + " 에 조건 필터를 걸었습니다 — " + keep.size + "가지만 보입니다.");
  };
  const askFilterValue = (q, kind, label) => {
    setFilterAsk(null);
    if (kind === "aboveAvg" || kind === "belowAvg") { applyValueFilter(q, kind); return; }
    if (kind === "between") {
      askBox("사용자 지정 자동 필터", [
        { k: "a", label: "이상(>=):", value: "", type: "num" },
        { k: "b", label: "이하(<=):", value: "", type: "num" },
      ], (v) => applyValueFilter(q, kind, v.a, v.b), { w: 420 });
      return;
    }
    askText("사용자 지정 자동 필터", label.replace("…", "") + ":", "",
      (v) => { if (v !== null && v !== "") applyValueFilter(q, kind, v); },
      kind === "top10" ? { type: "num", value: "10" } : undefined);
  };

  /* ── 수식 치는 중에 칸을 눌러 주소 넣기 (엑셀의 「가리키기」) ── */
  const refPick = useRef(null);         // { at, from, to } 넣고 있는 주소 자리
  const typingFx = () => editAt && String(textOf(editAt) ?? "").startsWith("=");
  const a1 = (a) => { const [r, c] = rc(a); return colName(c) + (r + 1); };
  /** 지금 커서 자리에 주소를 끼워 넣는다. 이미 넣던 중이면 그 자리를 갈아 끼운다 */
  const putRef = (target, end) => {
    const who = editAt;
    if (!who) return;
    const el = grid.current?.querySelector('[data-at="' + who + '"] input');
    const text = String(textOf(who) ?? "");
    const ref = end && end !== target ? a1(target) + ":" + a1(end) : a1(target);
    let from, to;
    if (refPick.current && refPick.current.at === who) { from = refPick.current.from; to = refPick.current.to; }
    else { from = el ? (el.selectionStart ?? text.length) : text.length; to = from; }
    const next = text.slice(0, from) + ref + text.slice(to);
    refPick.current = { at: who, from, to: from + ref.length, start: target };
    setText(who, next, true);
    requestAnimationFrame(() => {
      const el2 = grid.current?.querySelector('[data-at="' + who + '"] input');
      if (el2) { el2.focus(); try { el2.setSelectionRange(from + ref.length, from + ref.length); } catch { /* 자리만 못 잡는다 */ } }
    });
  };

  /* ── 함수 이름 도움말 — =SU 까지 치면 후보를 보여 준다 ── */
  const fxHint = useMemo(() => {
    if (!editAt) return null;
    const t = String(textOf(editAt) ?? "");
    if (!t.startsWith("=")) return null;
    const m = /([A-Za-z][A-Za-z0-9.]*)$/.exec(t);
    if (!m || m[1].length < 1) return null;
    const want = m[1].toUpperCase();
    const hit = FN_NAMES.filter((n) => n.startsWith(want)).slice(0, 8);
    return hit.length ? { at: editAt, word: m[1], list: hit } : null;
  }, [editAt, edits, cellMap]);   /* eslint-disable-line react-hooks/exhaustive-deps */
  const takeFxHint = (name) => {
    const t = String(textOf(editAt) ?? "");
    const next = t.slice(0, t.length - fxHint.word.length) + name + "(";
    setText(editAt, next, true);
    requestAnimationFrame(() => {
      const el = grid.current?.querySelector('[data-at="' + editAt + '"] input');
      if (el) { el.focus(); const n = next.length; try { el.setSelectionRange(n, n); } catch { /* 자리만 못 잡는다 */ } }
    });
  };

  /* ── 데이터 유효성 검사 — 엑셀처럼 목록 단추와 막기 ── */
  const [valids, setValids] = useState({});        // 시트:행:열 → { kind, text }
  const [listPick, setListPick] = useState(null);  // 목록 단추를 누른 칸
  const validOf = (a) => valids[part + ":" + a] || null;
  useEffect(() => {
    if (!listPick) return;
    const away = () => setListPick(null);
    window.addEventListener("mousedown", away);
    return () => window.removeEventListener("mousedown", away);
  }, [listPick]);
  const validItems = (v) => (v && v.kind === "list" ? String(v.text).split(",").map((x) => x.trim()).filter(Boolean) : []);
  /** 값이 규칙에 맞는가 — 맞으면 null, 틀리면 까닭 */
  const validFail = (v, text) => {
    const t = String(text ?? "").trim();
    if (!v || t === "") return null;
    if (v.kind === "list") {
      const items = validItems(v);
      return items.includes(t) ? null : "목록에 있는 값만 넣을 수 있습니다 — " + items.join(", ");
    }
    const [lo, hi] = String(v.text).split("~");
    if (v.kind === "int" || v.kind === "dec") {
      const n = Number(t.replace(/,/g, ""));
      if (!Number.isFinite(n)) return "숫자를 넣어야 합니다.";
      if (v.kind === "int" && !Number.isInteger(n)) return "정수를 넣어야 합니다.";
      if (lo !== undefined && lo !== "" && n < Number(lo)) return lo + " 이상이어야 합니다.";
      if (hi !== undefined && hi !== "" && n > Number(hi)) return hi + " 이하여야 합니다.";
      return null;
    }
    if (v.kind === "len") {
      const n = Number(hi || lo || 255);
      return t.length > n ? "글자는 " + n + "자까지입니다." : null;
    }
    return null;
  };
  /** 칸을 떠날 때 규칙을 어겼으면 되돌린다 — 엑셀의 「중지」 경고와 같다 */
  const lastGood = useRef({});
  const checkValid = (a) => {
    const v = validOf(a);
    if (!v) return;
    const why = validFail(v, textOf(a));
    if (!why) return;
    const back = lastGood.current[a] ?? (cellMap[a]?.text ?? "");
    setEdits((e) => ({ ...e, [key(a)]: back }));
    setAsk({ spec: { title: "입력한 값이 잘못되었습니다", ok: "확인",
      fields: [{ k: "v", label: "", type: "note", text: why }] }, done: () => {} });
  };

  /* ── 채우기 손잡이 — 엑셀처럼 끌어서 늘리거나 베낀다 ── */
  const [fillBox, setFillBox] = useState(null);     // 끌고 있는 중: 원본 네모
  const [fillTo, setFillToState] = useState(null);  // 끌어간 끝 칸
  const fillToRef = useRef(null);
  const setFillTo = (a) => { fillToRef.current = a; setFillToState(a); };
  const [fillOpt, setFillOpt] = useState(null);     // 놓은 뒤 「자동 채우기 옵션」 단추
  const lastFill = useRef(null);
  const rangeBox = () => {
    const rs = range.map(rc);
    return { r1: Math.min(...rs.map((x) => x[0])), r2: Math.max(...rs.map((x) => x[0])),
             c1: Math.min(...rs.map((x) => x[1])), c2: Math.max(...rs.map((x) => x[1])) };
  };
  /** 손잡이를 붙일 칸 — 고른 네모의 오른쪽 아래 */
  const handleAt = useMemo(() => {
    if (!at || !isExcel) return null;
    const rs = range.map(rc);
    return Math.max(...rs.map((x) => x[0])) + ":" + Math.max(...rs.map((x) => x[1]));
  }, [at, to, range, isExcel]);
  /** 끌고 있는 동안 미리 보여 줄 칸인가 */
  const inFillPrev = (a) => {
    if (!fillBox || !fillTo) return false;
    const [r, c] = rc(a), [tr, tc] = rc(fillTo);
    const b = fillBox;
    if (Math.abs(tr - (tr > b.r2 ? b.r2 : b.r1)) >= Math.abs(tc - (tc > b.c2 ? b.c2 : b.c1))) {
      if (c < b.c1 || c > b.c2) return false;
      return tr > b.r2 ? (r > b.r2 && r <= tr) : (r < b.r1 && r >= tr);
    }
    if (r < b.r1 || r > b.r2) return false;
    return tc > b.c2 ? (c > b.c2 && c <= tc) : (c < b.c1 && c >= tc);
  };
  /** 실제로 채운다 */
  const runFill = (box, target, mode, opt) => {
    const [tr, tc] = rc(target);
    const downUp = Math.abs(tr - (tr > box.r2 ? box.r2 : box.r1)) >= Math.abs(tc - (tc > box.c2 ? box.c2 : box.c1));
    const spots = [];       /* [원본 줄, 채울 칸들] 묶음 */
    const jobs = [];
    if (downUp) {
      if (tr > box.r2) {
        for (let c = box.c1; c <= box.c2; c++) {
          const src = []; for (let r = box.r1; r <= box.r2; r++) src.push(textOf(r + ":" + c));
          const outs = []; for (let r = box.r2 + 1; r <= tr; r++) outs.push(r + ":" + c);
          jobs.push({ src, outs, dr: 1, dc: 0 });
        }
      } else if (tr < box.r1) {
        for (let c = box.c1; c <= box.c2; c++) {
          const src = []; for (let r = box.r2; r >= box.r1; r--) src.push(textOf(r + ":" + c));
          const outs = []; for (let r = box.r1 - 1; r >= tr; r--) outs.push(r + ":" + c);
          jobs.push({ src, outs, dr: -1, dc: 0 });
        }
      }
    } else if (tc > box.c2) {
      for (let r = box.r1; r <= box.r2; r++) {
        const src = []; for (let c = box.c1; c <= box.c2; c++) src.push(textOf(r + ":" + c));
        const outs = []; for (let c = box.c2 + 1; c <= tc; c++) outs.push(r + ":" + c);
        jobs.push({ src, outs, dr: 0, dc: 1 });
      }
    } else if (tc < box.c1) {
      for (let r = box.r1; r <= box.r2; r++) {
        const src = []; for (let c = box.c2; c >= box.c1; c--) src.push(textOf(r + ":" + c));
        const outs = []; for (let c = box.c1 - 1; c >= tc; c--) outs.push(r + ":" + c);
        jobs.push({ src, outs, dr: 0, dc: -1 });
      }
    }
    if (!jobs.length || !jobs[0].outs.length) return 0;
    snap();
    let n = 0;
    const styleJobs = [];
    const put = [];
    if (mode !== "formats") {
      for (const j of jobs) {
        const vals = fillValues(j.src, j.outs.length, mode === "copy" ? "copy" : "series", j.dr, j.dc, opt);
        j.outs.forEach((a, i) => { if (i < vals.length) { put.push([a, vals[i]]); n++; } });
      }
      setEdits((e) => { const next = { ...e }; for (const [a, v] of put) next[key(a)] = v; return next; });
    }
    /* 서식도 함께 — 엑셀은 끌면 꾸밈까지 따라온다 */
    if (mode !== "noFormat") {
      for (const j of jobs) {
        const srcAts = [];
        if (j.dr === 1) for (let r = box.r1; r <= box.r2; r++) srcAts.push(r + ":" + rc(j.outs[0])[1]);
        else if (j.dr === -1) for (let r = box.r2; r >= box.r1; r--) srcAts.push(r + ":" + rc(j.outs[0])[1]);
        else if (j.dc === 1) for (let c = box.c1; c <= box.c2; c++) srcAts.push(rc(j.outs[0])[0] + ":" + c);
        else for (let c = box.c2; c >= box.c1; c--) srcAts.push(rc(j.outs[0])[0] + ":" + c);
        j.outs.forEach((a, i) => styleJobs.push([a, styleOf(srcAts[(srcAts.length + i) % srcAts.length])]));
      }
      setStyles((m) => {
        const next = { ...m };
        for (const [a, st] of styleJobs) next[part + ":" + a] = { ...(next[part + ":" + a] || {}), ...st };
        return next;
      });
    }
    lastFill.current = { box, target, opt };
    setFillOpt(jobs[jobs.length - 1].outs[jobs[jobs.length - 1].outs.length - 1]);
    return n;
  };
  const startFillDrag = (e) => {
    e.preventDefault(); e.stopPropagation();
    const box = rangeBox();
    setFillBox(box); setFillTo(null); setFillOpt(null);
    const move = (ev) => {
      /* 화면 끝으로 끌면 따라 내려간다 — 엑셀과 같다 */
      const pad = 48;
      if (ev.clientY > window.innerHeight - pad) window.scrollBy(0, 26);
      else if (ev.clientY < pad + 60) window.scrollBy(0, -26);
      if (ev.clientX > window.innerWidth - pad) window.scrollBy(26, 0);
      else if (ev.clientX < pad) window.scrollBy(-26, 0);
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const td = el && el.closest && el.closest("td[data-at]");
      if (td) setFillTo(td.getAttribute("data-at"));
    };
    const up = (ev) => {
      window.removeEventListener("mouseup", up);
      window.removeEventListener("mousemove", move);
      const tgt = fillToRef.current;
      setFillBox(null); setFillTo(null);
      if (!tgt) return;
      const src = [];
      for (let r = box.r1; r <= box.r2; r++) for (let c = box.c1; c <= box.c2; c++) src.push(textOf(r + ":" + c));
      let mode = fillDefault(src);
      if (ev.ctrlKey || ev.metaKey) mode = mode === "series" ? "copy" : "series";
      const n = runFill(box, tgt, mode);
      if (n) say((mode === "series" ? "연속 데이터로 " : "같은 값으로 ") + n + "칸 채웠습니다.");
    };
    window.addEventListener("mouseup", up);
    window.addEventListener("mousemove", move);
  };
  /** 손잡이 두 번 누르기 — 옆 열 길이만큼 아래로 채운다 */
  const autoFillDown = (e) => {
    e.preventDefault(); e.stopPropagation();
    const box = rangeBox();
    const probe = box.c1 > 0 ? box.c1 - 1 : box.c2 + 1;
    let end = box.r2;
    while (end + 1 < showRows && String(textOf((end + 1) + ":" + probe) ?? "").trim() !== "") end++;
    if (end <= box.r2) { say("옆 줄에 이어지는 값이 없어 채울 데가 없습니다.", true); return; }
    const src = [];
    for (let r = box.r1; r <= box.r2; r++) src.push(textOf(r + ":" + box.c1));
    const n = runFill(box, end + ":" + box.c2, fillDefault(src));
    say(n + "칸을 옆 줄 길이에 맞춰 채웠습니다.");
  };
  /** 자동 채우기 옵션 — 놓은 뒤 다시 고르기 */
  const redoFill = (mode) => {
    const f = lastFill.current;
    if (!f) return;
    undo();
    setTimeout(() => { runFill(f.box, f.target, mode); setFillOpt(null);
      say({ copy: "같은 값으로 채웠습니다.", series: "연속 데이터로 채웠습니다.",
            formats: "서식만 채웠습니다.", noFormat: "서식 없이 채웠습니다." }[mode]); }, 0);
  };
  /** 채우기 › 계열… — 엑셀 창 그대로 */
  const seriesDlg = () => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    askBox("연속 데이터", [
      { k: "dir", label: "방향", type: "radio", value: "col", options: [["col", "열(C)"], ["row", "행(R)"]] },
      { k: "type", label: "유형", type: "radio", value: "lin",
        options: [["lin", "선형(L)"], ["geo", "급수(G)"], ["date", "날짜(D)"], ["auto", "자동 채우기(F)"]] },
      { k: "unit", label: "날짜 단위", type: "radio", value: "day",
        options: [["day", "일(A)"], ["weekday", "평일(W)"], ["month", "월(M)"], ["year", "년(Y)"]] },
      { k: "step", label: "단계 값(S):", value: "1", type: "num" },
      { k: "stop", label: "종료 값(O):", value: "", type: "num" },
    ], (v) => {
      const box = rangeBox();
      const down = v.dir === "col";
      const target = down ? (showRows - 1) + ":" + box.c2 : box.r2 + ":" + (showCols - 1);
      const opt = { step: Number(v.step) || 1, type: v.type === "geo" ? "geo" : "lin",
        unit: v.unit, stop: v.stop === "" ? NaN : Number(v.stop) };
      if (!Number.isFinite(opt.stop)) {
        say("종료 값을 적어야 어디까지 늘릴지 알 수 있습니다.", true); return;
      }
      const n = runFill(box, target, v.type === "auto" ? "series" : "series", opt);
      say(n + "칸에 연속 데이터를 넣었습니다.");
    }, { w: 460 });
  };

  /** 빠른 채우기 — 첫 줄에 보기를 하나 적어 두면 나머지를 같은 규칙으로 채운다 */
  const flashFill = () => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    const box = rangeBox();
    const col = box.c1;
    const rows = [];
    for (let r = box.r1; r <= box.r2; r++) rows.push(r);
    const have = rows.filter((r) => String(textOf(r + ":" + col) ?? "").trim() !== "");
    const want = rows.filter((r) => String(textOf(r + ":" + col) ?? "").trim() === "");
    if (!have.length || !want.length) { say("보기가 든 줄과 채울 줄이 함께 있어야 합니다.", true); return; }
    const SEPS = [" ", "-", "/", ".", ",", "@", "_", "("];
    const srcCols = [];
    for (let c = 0; c < showCols; c++) if (c !== col) srcCols.push(c);
    const rules = [];
    const r0 = have[0];
    const ex = String(textOf(r0 + ":" + col));
    for (const c of srcCols) {
      const t = String(textOf(r0 + ":" + c) ?? "");
      if (!t) continue;
      for (const sep of SEPS) {
        const parts = t.split(sep);
        const i = parts.indexOf(ex);
        if (parts.length > 1 && i >= 0) rules.push({ kind: "token", c, sep, i });
      }
      const i0 = t.indexOf(ex);
      if (ex && i0 >= 0) rules.push({ kind: "slice", c, i: i0, j: i0 + ex.length });
    }
    for (const a of srcCols) for (const b of srcCols) {
      if (a === b) continue;
      const ta = String(textOf(r0 + ":" + a) ?? ""), tb = String(textOf(r0 + ":" + b) ?? "");
      if (!ta || !tb) continue;
      for (const sep of ["", " ", "-", "/", ",", ", "]) if (ta + sep + tb === ex) rules.push({ kind: "join", a, b, sep });
    }
    const apply = (rule, r) => {
      if (rule.kind === "token") {
        const parts = String(textOf(r + ":" + rule.c) ?? "").split(rule.sep);
        return parts[rule.i] ?? "";
      }
      if (rule.kind === "slice") return String(textOf(r + ":" + rule.c) ?? "").slice(rule.i, rule.j);
      return String(textOf(r + ":" + rule.a) ?? "") + rule.sep + String(textOf(r + ":" + rule.b) ?? "");
    };
    const good = rules.find((rule) => have.every((r) => apply(rule, r) === String(textOf(r + ":" + col))));
    if (!good) { say("보기에서 규칙을 못 찾았습니다. 보기를 한 줄 더 적어 주세요.", true); return; }
    snap();
    setEdits((e) => {
      const n = { ...e };
      for (const r of want) n[key(r + ":" + col)] = apply(good, r);
      return n;
    });
    say(want.length + "칸을 보기와 같은 규칙으로 채웠습니다.");
  };

  const fillFrom = (dir) => {
    if (!at || range.length < 2) { say("채울 범위를 고르세요.", true); return; }
    const rs = range.map(rc);
    const r1 = Math.min(...rs.map((x) => x[0])), r2 = Math.max(...rs.map((x) => x[0]));
    const c1 = Math.min(...rs.map((x) => x[1])), c2 = Math.max(...rs.map((x) => x[1]));
    snap();
    setEdits((e) => {
      const n = { ...e };
      if (dir === "down") for (let c = c1; c <= c2; c++) {
        const v = textOf(r1 + ":" + c);
        for (let r = r1 + 1; r <= r2; r++) n[key(r + ":" + c)] = v;
      } else for (let r = r1; r <= r2; r++) {
        const v = textOf(r + ":" + c1);
        for (let c = c1 + 1; c <= c2; c++) n[key(r + ":" + c)] = v;
      }
      return n;
    });
    say(dir === "down" ? "아래로 채웠습니다." : "오른쪽으로 채웠습니다.");
  };

  /* ── 텍스트 나누기 ── */
  const splitText = () => {
    if (!at) { say("나눌 칸을 고르세요.", true); return; }
    askText("텍스트 나누기", "구분 기호(D):", ",", (sep) => splitTextGo(sep));
  };
  const splitTextGo = (sep) => {
    snap();
    let n = 0;
    setEdits((e) => {
      const next = { ...e };
      for (const a of range) {
        const [r, c] = rc(a);
        const parts = String(textOf(a)).split(sep);
        if (parts.length < 2) continue;
        parts.forEach((v, i) => { next[key(r + ":" + (c + i))] = v.trim(); });
        n++;
      }
      return next;
    });
    setTimeout(() => say(n ? n + "칸을 나눴습니다." : "나눌 것이 없습니다.", !n), 0);
  };

  /* ── 중복된 항목 제거 ── */
  const dedupe = () => {
    if (!at || range.length < 2) { say("범위를 고르세요.", true); return; }
    const rs = range.map(rc);
    const r1 = Math.min(...rs.map((x) => x[0])), r2 = Math.max(...rs.map((x) => x[0]));
    const c1 = Math.min(...rs.map((x) => x[1])), c2 = Math.max(...rs.map((x) => x[1]));
    const seen = new Set(); const keep = [];
    for (let r = r1; r <= r2; r++) {
      const line = []; for (let c = c1; c <= c2; c++) line.push(textOf(r + ":" + c));
      const k = line.join("\u0001");
      if (seen.has(k)) continue;
      seen.add(k); keep.push(line);
    }
    const gone = (r2 - r1 + 1) - keep.length;
    if (!gone) { say("중복이 없습니다."); return; }
    snap();
    setEdits((e) => {
      const n = { ...e };
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
        const line = keep[r - r1];
        n[key(r + ":" + c)] = line ? line[c - c1] : "";
      }
      return n;
    });
    say(gone + "줄을 지웠습니다.");
  };

  /* ── 자동 필터 ── */
  const toggleFilterNew = () => {
    /* 표 안에 있으면 그 표의 필터 단추를 켜고 끈다 — 엑셀과 같다 */
    if (curTable) {
      const on = !curTable.opts.filter;
      changeTable({ opts: { filter: on } });
      if (!on) setFilter(null);
      say(on ? "표 머리글에 필터 단추를 달았습니다." : "표의 필터를 지웠습니다.");
      return;
    }
    if (autoFilter) { setAutoFilter(null); setFilter(null); say("필터를 지웠습니다."); return; }
    if (!at) { say("칸을 고르세요.", true); return; }
    const box = regionAt(at);
    if (!box) { say("필터를 걸 자료가 없습니다.", true); return; }
    setAutoFilter(box);
    addOp("autoFilter", { row: box.r1, col: box.c1, rows: box.r2 - box.r1 + 1, cols: box.c2 - box.c1 + 1 });
    say("머리글에 필터 단추를 달았습니다 — 다시 누르면 지워집니다.");
  };
  /** 머리글의 필터 단추 — 엑셀처럼 값 목록을 띄운다 */
  const openFilter = (r, c, el) => {
    const t = tables.find((q) => q.sheet === part && q.r1 === r && c >= q.c1 && c <= q.c2);
    const af = !t && autoFilter && autoFilter.r1 === r ? autoFilter : null;
    const r1 = (t ? t.r1 : af ? af.r1 : r) + 1;
    const r2 = t ? t.r2 : af ? af.r2 : showRows - 1;
    const seen = [];
    for (let rr = r1; rr <= r2; rr++) {
      const v = String(textOf(rr + ":" + c) ?? "").trim();
      const key2 = v || "(필드 값 없음)";
      if (!seen.includes(key2)) seen.push(key2);
    }
    const box = el.getBoundingClientRect();
    const now = filter && filter.col === c ? filter.keep : null;
    setFilterAsk({ col: c, r1, r2, head: r, name: String(textOf(r + ":" + c) ?? ""),
      vals: seen, q: "", checked: new Set(now ? [...now] : seen),
      x: box.left, y: box.bottom + 2 });
  };
  const applyFilter = (q) => {
    const all = q.checked.size === q.vals.length;
    setFilter(all ? null : { col: q.col, keep: new Set(q.checked), head: q.head, r1: q.r1, r2: q.r2 });
    setFilterAsk(null);
    say(all ? "필터를 풀었습니다." : `${q.name} 에 필터를 걸었습니다 — ${q.checked.size}가지만 보입니다.`);
  };
  const colHidden = (c) => !!hidCol[part + ":" + c];
  const rowHidden = (r) => {
    if (hidRow[part + ":" + r]) return true;
    if (!filter) return false;
    if (r === (filter.head ?? 0)) return false;          /* 머리글 줄은 늘 보인다 */
    if (filter.head != null && r < filter.head) return false;
    /* 걸린 표(또는 자동 필터) 바깥 줄은 건드리지 않는다 — 엑셀과 같다 */
    if (filter.r1 != null && (r < filter.r1 || r > filter.r2)) return false;
    const v = String(textOf(r + ":" + filter.col) ?? "").trim();
    return !filter.keep.has(v || "(필드 값 없음)");
  };

  /* ── 함수 넣기 ── */
  const FUNCS = {
    "재무": ["PMT", "FV", "PV", "RATE", "NPER", "IRR", "NPV"],
    "논리": ["IF", "AND", "OR", "NOT", "IFERROR", "IFS"],
    "텍스트": ["LEFT", "RIGHT", "MID", "LEN", "TRIM", "CONCAT", "SUBSTITUTE", "TEXT"],
    "날짜 및 시간": ["TODAY", "NOW", "YEAR", "MONTH", "DAY", "DATE", "DATEDIF"],
    "찾기/참조 영역": ["VLOOKUP", "HLOOKUP", "INDEX", "MATCH", "XLOOKUP", "OFFSET"],
    "수학/삼각": ["SUM", "SUMIF", "SUMIFS", "ROUND", "ABS", "INT", "MOD", "POWER"],
    "최근 사용 항목": ["SUM", "AVERAGE", "COUNT", "MAX", "MIN", "IF"],
    "함수 더 보기": ["AVERAGE", "COUNTA", "COUNTIF", "RANK", "STDEV", "MEDIAN"],
    "통계": ["AVERAGE", "AVERAGEIF", "COUNT", "COUNTA", "COUNTIF", "MAX", "MIN", "MEDIAN", "STDEV.S", "VAR.S", "RANK.EQ"],
    "공학": ["CONVERT", "DEC2BIN", "BIN2DEC", "DEC2HEX", "HEX2DEC", "DELTA", "GESTEP"],
    "정육면체": ["CUBEVALUE", "CUBEMEMBER", "CUBESET", "CUBESETCOUNT"],
    "정보": ["ISBLANK", "ISNUMBER", "ISTEXT", "ISERROR", "ISNA", "TYPE", "NA"],
    "호환성": ["STDEV", "VAR", "RANK", "MODE", "PERCENTILE", "QUARTILE"],
    "웹": ["ENCODEURL", "WEBSERVICE", "FILTERXML"],
  };
  const putFunc = (group) => {
    if (!at) { say("넣을 칸을 고르세요.", true); return; }
    const list = FUNCS[group] || FUNCS["수학/삼각"];
    askBox("함수 마법사 — " + group,
      [{ k: "v", label: "함수 선택(N):", type: "select", value: list[0], options: list.map((x) => [x, x]) }],
      (v) => putFuncGo(v.v));
  };
  const putFuncGo = (f) => {
    if (!f) return;
    snap();
    setText(at, "=" + f.trim().toUpperCase() + "()", true);
    say("=" + f.trim().toUpperCase() + "() 를 넣었습니다. 괄호 안을 채우세요.");
  };

  /* ── 조건부 서식 · 표 서식 ── */
  const condFormat = () => {
    if (!at || !range.length) { say("범위를 고르세요.", true); return; }
    askText("조건부 서식 규칙", "규칙(R):", ">100", (op) => condFormatGo(op),
      { hint: "보다 큼은 >100 · 보다 작음은 <50 · 같음은 =완료" });
  };
  const condFormatGo = (op) => {
    if (!op) return;
    const m = op.trim().match(/^([<>=])\s*(.+)$/);
    if (!m) { say("규칙을 알아보지 못했습니다.", true); return; }
    snap();
    setStyles((st) => {
      const n = { ...st };
      for (const a of range) {
        const raw = String(textOf(a));
        const v = Number(raw.replace(/,/g, ""));
        const ok = m[1] === "=" ? raw === m[2]
          : Number.isFinite(v) && (m[1] === ">" ? v > Number(m[2]) : v < Number(m[2]));
        if (ok) n[key(a)] = { ...(n[key(a)] || {}), fill: "#F2DCDB", color: "#C00000", bold: true };
      }
      return n;
    });
    /* 화면만 칠하면 파일에선 그냥 색이 된다 — 엑셀에 진짜 규칙으로도 넣는다 */
    addOp("condFormat", { text: m[1] + "|" + m[2].trim() + "|F2DCDB" });
    say("규칙을 넣었습니다 — 저장하면 엑셀의 조건부 서식으로 들어갑니다.");
  };
  /** 표 하나를 그 스타일대로 칠한다 */
  const paintTable = (t, st) => {
    const n = { ...st };
    const [hd, band, line, hdText] = t.style;
    for (let r = t.r1; r <= t.r2; r++) {
      for (let c = t.c1; c <= t.c2; c++) {
        const a2 = r + ":" + c;
        const head = t.opts.head && r === t.r1;
        const total = t.opts.total && r === t.r2 && t.r2 > t.r1;
        const striped = t.opts.band && (r - t.r1) % 2 === 1;
        const firstCol = t.opts.firstCol && c === t.c1;
        const lastCol = t.opts.lastCol && c === t.c2;
        const was = n[key(a2)] || {};
        /* 손으로 칠한 색은 표 스타일이 덮지 않는다 — 노랑을 칠해 뒀는데 띠 색으로 바뀌면 안 된다 */
        const byHand = was.fill && was.fill !== "none" && !was.tblFill;
        n[key(a2)] = { ...was, border: "all", bdColor: line,
          fill: byHand ? was.fill : (head ? hd : total ? band : striped ? band : "none"),
          tblFill: byHand ? was.tblFill : true,
          color: head ? hdText : "none",
          bold: head || total || firstCol || lastCol };
      }
    }
    return n;
  };
  /** 삽입 › 표 — 엑셀처럼 「표 만들기」를 먼저 묻는다 */
  /** 「$A$1:$D$5」 같은 글을 자리로 바꾼다. 한 칸만 적어도 된다 */
  const parseRef = (txt) => {
    const t = String(txt || "").replace(/\s/g, "").toUpperCase();
    const [a1, b1] = t.split(":");
    const p1 = refAt(a1 || ""), p2 = refAt(b1 || a1 || "");
    if (!p1 || !p2) return null;
    const [r1, c1] = rc(p1), [r2, c2] = rc(p2);
    return { r1: Math.min(r1, r2), r2: Math.max(r1, r2), c1: Math.min(c1, c2), c2: Math.max(c1, c2) };
  };
  /** 고른 칸을 「$A$1:$D$5」 꼴로 적는다 */
  const refText = (q) => "$" + colName(q.c1) + "$" + (q.r1 + 1) + ":$" + colName(q.c2) + "$" + (q.r2 + 1);
  const tableIns = (style) => {
    const colors = style || ["#4472C4", "#D9E2F3", "#B4C6E7", "#FFFFFF"];
    if (!at) { say("칸을 고르세요.", true); return; }
    /* 고른 칸 그대로 — 한 칸만 골랐으면 그 한 칸이 들어간다 */
    const rs = range.map(rc);
    setTableAsk({
      r1: Math.min(...rs.map((x) => x[0])), r2: Math.max(...rs.map((x) => x[0])),
      c1: Math.min(...rs.map((x) => x[1])), c2: Math.max(...rs.map((x) => x[1])), style: colors,
    });
  };
  /** 「표 만들기」에서 확인을 눌렀을 때 */
  const tableMake = (q, hasHead) => {
    snap();
    let { r1, r2, c1, c2 } = q;
    if (!hasHead) {
      /* 머리글이 없으면 엑셀처럼 열1 · 열2 … 줄을 한 줄 끼워 넣는다 */
      addOp("insertRow", { row: r1, rows: 1 });
      setEdits((e) => {
        const n = { ...e };
        for (let c = c1; c <= c2; c++) n[key(r1 + ":" + c)] = "열" + (c - c1 + 1);
        return n;
      });
      r2 += 1;
    }
    const t = { id: "t" + Date.now(), sheet: part, r1, r2, c1, c2,
      name: "표" + (tables.length + 1), style: q.style,
      opts: { head: true, band: true, filter: true, total: false, firstCol: false, lastCol: false } };
    setTables((old) => [...old, t]);
    setStyles((m) => paintTable(t, m));
    setAt(r1 + ":" + c1); setTo(r2 + ":" + c2);
    setTableAsk(null);
    say(t.name + " 를 만들었습니다 — 위쪽에 「테이블 디자인」 탭이 생깁니다.");
  };
  /** 지금 커서가 든 표 */
  const curTable = tables.find((t) => t.sheet === part && at
    && rc(at)[0] >= t.r1 && rc(at)[0] <= t.r2 && rc(at)[1] >= t.c1 && rc(at)[1] <= t.c2);
  const changeTable = (patch) => {
    if (!curTable) { say("표 안에서 고르세요.", true); return; }
    const next = { ...curTable, ...patch, opts: { ...curTable.opts, ...(patch.opts || {}) } };
    setTables((old) => old.map((t) => (t.id === next.id ? next : t)));
    const appearanceOptions = ["head", "band", "total", "firstCol", "lastCol"];
    if (next.style !== curTable.style || appearanceOptions.some((opt) => next.opts[opt] !== curTable.opts[opt])) {
      setStyles((m) => paintTable(next, m));
    }
  };

  const tableFormat = () => {
    if (!at || range.length < 2) { say("범위를 고르세요.", true); return; }
    const rs = range.map(rc);
    const r1 = Math.min(...rs.map((x) => x[0])), r2 = Math.max(...rs.map((x) => x[0]));
    snap();
    setStyles((st) => {
      const n = { ...st };
      for (const a of range) {
        const r = rc(a)[0];
        n[key(a)] = { ...(n[key(a)] || {}), border: "all",
          ...(r === r1 ? { fill: "#DDEBF7", bold: true, align: "center" }
                        : { fill: (r - r1) % 2 ? "#F7FAFD" : "none" }) };
      }
      return n;
    });
    say("표 서식을 입혔습니다.");
  };

  /* ── 메모 ── */
  const addNote = () => {
    if (!at) { say("메모를 달 칸을 고르세요.", true); return; }
    askBox("메모", [{ k: "v", label: "", type: "area", value: notes[at] || "" }], (v) => {
      setNotes((n) => ({ ...n, [at]: v.v }));
      addOp("comment", { text: v.v });
      say("메모를 달았습니다.");
    }, { w: 380 });
  };

  /* ── 열 너비 · 행 높이 · 시트 ── */
  /* 옛 askNum 자리 — 이제 엑셀식 창으로 묻는다 */
  const askNum2 = (title, label, def, done) => askNumBox(title, label, def, done);

  /* ── 워드 · PPT 용 거드는 손 ── */
  /** 이 쪽(시트·본문·슬라이드)의 칸 자리를 차례대로 */
  const spots = () => (p?.cells || []).map((c) => c.at);
  /** 고른 자리부터 아래로 줄을 적는다. 엑셀은 칸을 내려가고, 워드는 있는 문단을 덮어쓴다 */
  const insertLines = (lines) => {
    /*
     * 워드는 문단을 새로 만들어 넣는다.
     *
     * 예전에는 있는 문단을 덮어썼고, 모자라면 「빈 줄을 먼저 늘려 주세요」 라고 거절했다.
     * 목차·참고 문헌·캡션이 다 이 길을 지나므로 그때마다 아무것도 못 했다.
     */
    if (doc?.type === "word") {
      const paras = (p?.cells || []).filter((c) => c.at.startsWith("p:"));
      const here = at && at.startsWith("p:") ? Number(at.split(":")[1])
        : (paras.length ? Number(paras[paras.length - 1].at.split(":")[1]) : 0);
      snap();
      lines.forEach((t, i) => addOpFree2("insertPara", here + i, t));
      setWordDirty((v) => v + lines.length);
      say(lines.length + "줄을 넣었습니다 — 저장하면 문서에 들어갑니다.");
      return;
    }
    const list = spots();
    const from = at && list.includes(at) ? list.indexOf(at) : 0;
    if (!isExcel && from + lines.length > list.length) {
      say("아래에 빈 줄이 " + lines.length + "개 필요합니다. 문단을 먼저 늘려 주세요.", true);
      return;
    }
    snap();
    lines.forEach((t, i) => {
      if (isExcel) {
        const [r, c] = rc(at || "0:0");
        setText((r + i) + ":" + c, t, false);
      } else if (list[from + i]) {
        setText(list[from + i], t, false);
      }
    });
    say(lines.length + "줄을 적었습니다.");
  };
  /** 굵거나 큰 줄을 제목으로 본다 */
  const headings = () => (p?.cells || [])
    .filter((c) => c.style && (c.style.bold || (c.style.size || 0) >= 14) && String(c.text).trim())
    .map((c) => String(c.text).trim());
  /** 본문에서 무늬에 맞는 줄을 찾는다 */
  const findLines = (re) => (p?.cells || []).map((c) => String(c.text)).filter((t) => re.test(t));
  /** 고른 자리 뒤에 글자를 덧붙인다 */
  const appendHere = (t) => {
    if (!at) { say("먼저 자리를 고르세요.", true); return; }
    snap(); setText(at, textOf(at) + t, false); say("넣었습니다.");
  };
  const markNote = (what) => {
    if (!at) { say("먼저 자리를 고르세요.", true); return; }
    const n = findLines(/\[(각주|미주)/).length + 1;
    askText(what, what + " 내용(T):", "", (t) => {
      snap(); setText(at, textOf(at) + " [" + what + n + ": " + t + "]", false);
      say(what + "를 달았습니다.");
    });
  };
  const jumpTo = (re) => {
    /* c.text 는 파일에서 읽은 그대로라 화면에서 고친 글자를 모른다 */
    const list = (p?.cells || []).filter((c) => re.test(String(textOf(c.at)))).map((c) => c.at);
    if (!list.length) { say("찾는 것이 없습니다."); return; }
    const i = list.indexOf(at);
    setAt(list[(i + 1) % list.length]);
    say(list.length + "개 가운데 " + (((i + 1) % list.length) + 1) + "번째로 갑니다.");
  };
  const addSource = (t) => setSourceList((x) => (x.includes(t) ? x : [...x, t]));
  const hopTrack = (d) => {
    if (!track.list.length) { say("고친 곳이 없습니다."); return; }
    const i = Math.max(0, track.list.indexOf(at));
    const n = track.list[(i + d + track.list.length) % track.list.length];
    setAt(n); say("고친 곳으로 갑니다.");
  };
  const setMove = (what, how) => {
    setShow((x) => ({ ...x, [what]: how, [what + "At"]: part }));
    say(how ? (what === "tr" ? "전환" : "움직임") + "을 걸었습니다." : "없앴습니다.");
  };
  const hopSeq = (d) => {
    const seq = show.seq || [];
    const i = seq.indexOf(at);
    if (i < 0) { say("먼저 차례에 든 것을 고르세요.", true); return; }
    const j = Math.min(seq.length - 1, Math.max(0, i + d));
    const n = [...seq]; [n[i], n[j]] = [n[j], n[i]];
    setShow((x) => ({ ...x, seq: n }));
    say("차례를 바꿨습니다 — 지금 " + (j + 1) + "번입니다.");
  };
  /** 표 한 벌 — 창 나누기를 켜면 같은 표를 위·아래 두 번 그린다 */
  const gridTable = (sfx) => (
            <table style={{ width: gridW + "px" }}>
              <thead>
                <tr>
                  {hasOutline && <th className="oe-ol-h" />}
                  <th className="rn" />
                  {Array.from({ length: showCols }, (_, c) => colHidden(c) ? null : (
                    <th key={c} style={{ width: colWOf(c) + "px" }}
                      title={colName(c) + " 열 전체 고르기"}
                      onMouseDown={(e) => { if (e.target.classList.contains("oe-grip-c")) return;
                        setSelShape([]); setAt("0:" + c); setTo((showRows - 1) + ":" + c); }}
                      onContextMenu={(e) => { setAt("0:" + c); setTo((showRows - 1) + ":" + c);
                        headPick.current = { kind: "col", i: c }; openCtx(e, COL_MENU); }}
                      className={(at && rc(at)[1] === c ? "hot" : "")
                        + (at && to && rc(at)[1] <= c && c <= rc(to)[1] && rc(at)[0] === 0 && rc(to)[0] === showRows - 1 ? " picked" : "")}>{colName(c)}
                      {/* 오른쪽 끝을 끌면 열 너비가 바뀐다 */}
                      <span className="oe-grip-c" title="끌어서 너비 바꾸기"
                        onMouseDown={(e) => startResize(e, "col", c)}
                        onDoubleClick={() => { autoFitCols([c]); addOp("autoFit", { col: c, cols: 1 }); }} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: showRows }, (_, r) => (
                  <tr key={r} hidden={rowHidden(r) || inCollapsed(r)}>
                    {hasOutline && (
                      <th className="oe-ol">
                        {outlineOf(r) === 0 && outlineOf(r + 1) > 0 ? (
                          <button type="button" className="oe-ol-b"
                            title={collapsed[part + ":" + r] ? "펼치기" : "접기"}
                            onClick={() => setCollapsed((c) => ({ ...c, [part + ":" + r]: !c[part + ":" + r] }))}>
                            {collapsed[part + ":" + r] ? "＋" : "−"}
                          </button>
                        ) : outlineOf(r) > 0 ? <span className="oe-ol-l" /> : null}
                      </th>
                    )}
                    <th className={"rn" + (at && rc(at)[0] === r ? " hot" : "")
                        + (at && to && rc(at)[0] <= r && r <= rc(to)[0] && rc(at)[1] === 0 && rc(to)[1] === showCols - 1 ? " picked" : "")}
                      title={(r + 1) + " 행 전체 고르기"}
                      onMouseDown={(e) => { if (e.target.classList.contains("oe-grip-r")) return;
                        setSelShape([]); setAt(r + ":0"); setTo(r + ":" + (showCols - 1)); }}
                      onContextMenu={(e) => { setAt(r + ":0"); setTo(r + ":" + (showCols - 1));
                        headPick.current = { kind: "row", i: r }; openCtx(e, ROW_MENU); }}
                      style={rowHOf(r) ? { height: rowHOf(r) + "px" } : undefined}>{r + 1}
                      {/* 아래 끝을 끌면 행 높이가 바뀐다 */}
                      <span className="oe-grip-r" title="끌어서 높이 바꾸기"
                        onMouseDown={(e) => startResize(e, "row", r)}
                        onDoubleClick={() => { autoFitRows([r]); addOp("autoFitRow", { row: r, rows: 1 }); }} />
                    </th>
                    {Array.from({ length: showCols }, (_, c) => {
                      if (colHidden(c)) return null;
                      const a = r + ":" + c;
                      const cell = cellMap[a];
                      const st = styleOf(a);
                      const touched = key(a) in edits || key(a) in styles;
                      const bd = borderCss(st.border, st.bdColor);
                      /* 글자가 칸보다 길면 오른쪽 빈 칸으로 넘쳐 보이게 — 엑셀과 같게 */
                      const raw = showFx ? fxOf(a) : showAs(valueOf(a), st.numFmt);
                      let spill = 0;
                      if (!showFx && at !== a && raw.length * 7 > colWOf(c) - 12 && !st.wrap) {
                        for (let k = c + 1; k < showCols && spill < 600; k++) {
                          if (textOf(r + ":" + k) !== "") break;
                          spill += colWOf(k);
                        }
                      }
                      return (
                        <td key={c} {...(sfx ? { "data-at2": a } : { "data-at": a })}
                          rowSpan={cell?.rowSpan > 1 ? cell.rowSpan : undefined}
                          colSpan={cell?.colSpan > 1 ? cell.colSpan : undefined}
                          className={(at === a ? "on " : "") + (inRange(a) ? "sel " : "") + (touched ? "touched " : "")
                            + (trace.includes(a) ? "trace " : "") + (notes[a] ? "note " : "")
                            + (linkOf(a) ? "link " : "") + (inFillPrev(a) ? "fillprev " : "") + (fillOpt === a ? "hasfillopt " : "")}
                          style={{
                            background: st.bar
                              ? `linear-gradient(90deg, ${st.bar.color} 0 ${st.bar.pct}%, transparent ${st.bar.pct}% 100%)`
                              : st.fill && st.fill !== "none" ? realColor(st.fill, theme) : undefined,
                            textAlign: st.align || undefined,
                            verticalAlign: st.valign || undefined,
                            ...(bd || {}),
                            height: rowHOf(r) ? rowHOf(r) + "px" : undefined,
                            overflow: spill ? "visible" : undefined,
                          }}
                          onMouseDown={(e) => {
                            /* 「셀에서 서식 선택」 중이면 그 칸의 꾸밈만 가져온다 */
                            if (fmtPick) { e.preventDefault(); takeFmtFrom(a); return; }
                            /* 수식을 치는 중이면 고르지 말고 주소를 끼워 넣는다 — 엑셀과 같다 */
                            if (typingFx() && editAt !== a) {
                              e.preventDefault(); e.stopPropagation();
                              setDragging(true);
                              putRef(a);
                              return;
                            }
                            /* 서식 복사 붓을 든 채면 이 칸에 바른다 */
                            if (brushRef.current && brushDrop(a)) { e.preventDefault(); return; }
                            /* 링크가 걸린 칸 — 엑셀과 같게 짧게 누르면 따라가고 눌러 두면 고른다 */
                            const url = linkOf(a);
                            if (url && e.button === 0) {
                              const t0 = Date.now();
                              const up = () => { window.removeEventListener("mouseup", up);
                                if (Date.now() - t0 < 350) followLink(url); };
                              window.addEventListener("mouseup", up);
                            }
                            /* 테두리 그리기(연필) — 지나간 칸에 테두리를 두른다 */
                            if (bdMode) { e.preventDefault(); setDragging(true); paintBorder(a); return; }
                            /* 엑셀처럼 Shift+누르기로 고른 칸부터 여기까지 */
                            if (e.shiftKey && at) { shiftPick.current = true; setTo(a); return; }
                            typing.current = null;
                            setAt(a); setTo(null); setDragging(true);
                            /* 칸을 누르면 도형 고르기는 푼다 — 엑셀과 같다 */
                            setSelShape([]);
                          }}
                          onContextMenu={(e) => { setAt(a); setSelShape([]); openCtx(e, CELL_MENU); }}
                          onMouseEnter={() => { if (fillBox) { setFillTo(a); return; }
                            if (!dragging) return;
                            if (typingFx() && refPick.current) { putRef(refPick.current.start, a); return; }
                            if (bdMode) paintBorder(a); else setTo(a); }}>
                          {st.icon && <span className="oe-cf-icon">{st.icon}</span>}
                          {(tables.some((t) => t.sheet === part && t.opts.filter && t.opts.head
                            && r === t.r1 && c >= t.c1 && c <= t.c2)
                            || (autoFilter && r === autoFilter.r1 && c >= autoFilter.c1 && c <= autoFilter.c2)) && (
                            <button type="button" className="oe-tbl-f" title={textOf(a) + " 필터"}
                              onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                              onClick={(e) => { e.stopPropagation(); openFilter(r, c, e.currentTarget); }}>▾</button>
                          )}
                          <input value={at === a ? (showFx ? fxOf(a) : (editAt === a ? textOf(a) : raw)) : raw}
                            onMouseDown={(e) => {
                              /* 글자가 든 칸은 브라우저가 글자 고르기를 먼저 해 버려 범위가 안 잡힌다 */
                              if (e.shiftKey && at) { e.preventDefault(); shiftPick.current = true; setTo(a); }
                            }}
                            title={notes[a] || undefined}
                            readOnly={locked}
                            onFocus={() => {
                              /* Shift+누르기로 범위를 늘린 참이면 칸 안 글상자가 focus 되며
                                 방금 잡은 범위를 지우지 않도록 한 번 건너뛴다 */
                              if (shiftPick.current) { shiftPick.current = false; return; }
                              if (at && at !== a) checkValid(at);
                              lastGood.current[a] = String(textOf(a) ?? "");
                              setAt(a); setTo(null); setEditAt(null);
                            }} onKeyDown={onKey}
                            onChange={(e) => { setEditAt(a); setText(a, e.target.value, true); }}
                            onDoubleClick={() => setEditAt(a)}
                            style={{
                              fontWeight: st.bold ? 700 : undefined,
                              fontStyle: st.italic ? "italic" : undefined,
                              textDecoration: [st.underline ? "underline" : "", st.strike ? "line-through" : ""]
                                .filter(Boolean).join(" ") || undefined,
                              fontSize: st.size ? st.size + "px" : undefined,
                              color: st.color && st.color !== "none" ? realColor(st.color, theme) : undefined,
                              textAlign: st.align || undefined,
                              /* 글자 방향 — 255 는 엑셀에서 세로 쓰기를 뜻한다 */
                              paddingTop: (st.ruby ?? cellMap[a]?.ruby) ? 10 : undefined,
                              writingMode: st.rotate === 255 ? "vertical-rl" : undefined,
                              transform: st.rotate && st.rotate !== 255 ? "rotate(" + -st.rotate + "deg)" : undefined,
                              /* 글자가 길면 오른쪽 빈 칸까지 넘쳐 보인다 */
                              width: spill ? "calc(100% + " + spill + "px)" : undefined,
                              position: spill ? "relative" : undefined,
                              zIndex: spill ? 2 : undefined,
                              fontFamily: st.font || undefined,
                              /* 들여쓰기 — 엑셀은 한 단계에 글자 한 칸쯤 민다 */
                              paddingLeft: st.indent ? (4 + st.indent * 12) + "px" : undefined,
                            }} />
                          {(st.ruby ?? cellMap[a]?.ruby) && <span className="oe-ruby">{st.ruby ?? cellMap[a]?.ruby}</span>}
                          {at === a && validOf(a) && validItems(validOf(a)).length > 0 && (
                            <button type="button" className="oe-vlist" title="목록에서 고르기"
                              onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); setListPick(a); }}>▾</button>
                          )}
                          {listPick === a && (
                            <div className="oe-vmenu" onMouseDown={(e) => e.stopPropagation()}>
                              {validItems(validOf(a)).map((it) => (
                                <button key={it} type="button" onClick={() => {
                                  setText(a, it, false); setListPick(null); say("「" + it + "」 을(를) 넣었습니다.");
                                }}>{it}</button>
                              ))}
                            </div>
                          )}
                          {fxHint && fxHint.at === a && (
                            <div className="oe-fxhint" onMouseDown={(e) => e.preventDefault()}>
                              {fxHint.list.map((n) => (
                                <button key={n} type="button" onMouseDown={(e) => { e.preventDefault(); takeFxHint(n); }}>{n}</button>
                              ))}
                            </div>
                          )}
                          {handleAt === a && !locked && (
                            <span className="oe-fh" title="끌어서 채우기 (Ctrl 을 누르면 반대로)"
                              onMouseDown={startFillDrag} onDoubleClick={autoFillDown} />
                          )}
                          {fillOpt === a && (
                            <span className="oe-fillopt">
                              <button type="button" title="자동 채우기 옵션"
                                onClick={(e) => { e.stopPropagation(); openCtx(e, FILLOPT_MENU); }}>⌄</button>
                            </span>
                          )}
                          {showNotes && notes[a] && <i className="oe-note">{notes[a]}</i>}
                          {sparks[a] && (
                            <svg className="oe-spark" viewBox="0 0 60 16" preserveAspectRatio="none">
                              {sparks[a].kind === "line" ? (
                                <polyline fill="none" stroke="#1b4ea8" strokeWidth="1.4"
                                  points={sparks[a].vals.map((v, i, arr) => {
                                    const mx = Math.max(1, ...arr.map(Math.abs));
                                    return (i * (60 / Math.max(1, arr.length - 1))) + "," + (16 - (Math.abs(v) / mx) * 15);
                                  }).join(" ")} />
                              ) : sparks[a].vals.map((v, i, arr) => {
                                const mx = Math.max(1, ...arr.map(Math.abs));
                                const w = 60 / arr.length;
                                return <rect key={i} x={i * w + 1} width={Math.max(1, w - 2)}
                                  y={16 - (Math.abs(v) / mx) * 15} height={(Math.abs(v) / mx) * 15}
                                  fill={sparks[a].kind === "win" ? (v >= 0 ? "#12663a" : "#b1342c") : "#1b4ea8"} />;
                              })}
                            </svg>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
  );

  /* ── 시트 그룹 채우기 — 고른 범위를 다른 시트 같은 자리에 그대로 ── */
  const fillSheets = () => {
    if (!at) { say("먼저 채울 범위를 고르세요.", true); return; }
    const others = (doc?.parts || []).map((x, i) => [String(i), x.name]).filter(([i]) => Number(i) !== part);
    if (!others.length) { say("채울 다른 시트가 없습니다.", true); return; }
    askBox("시트 그룹 채우기", [
      { k: "to", type: "select", label: "채울 시트", value: others[0][0], options: others },
      { k: "what", type: "select", label: "채울 것", value: "all",
        options: [["all", "내용과 꾸밈"], ["text", "내용만"], ["style", "꾸밈만"]] },
    ], (v) => {
      const to2 = Number(v.to);
      snap();
      const nextE = {}, nextS = {};
      for (const a2 of range) {
        if (v.what !== "style") nextE[to2 + ":" + a2] = textOf(a2);
        if (v.what !== "text") nextS[to2 + ":" + a2] = { ...styleOf(a2) };
      }
      if (v.what !== "style") setEdits((e) => ({ ...e, ...nextE }));
      if (v.what !== "text") setStyles((x) => ({ ...x, ...nextS }));
      const who = others.find(([i]) => Number(i) === to2);
      say(range.length + "칸을 " + (who ? who[1] : "") + " 시트에 채웠습니다.");
    });
  };

  /* ── 이동 옵션 — 빈 칸·수식·상수·메모만 골라 준다 ── */
  /** 글자가 든 칸이 있는 네모 — 아무것도 안 골랐을 때 훑을 범위 */
  const usedBox = () => {
    let r2 = 0, c2 = 0;
    for (let r = 0; r < showRows; r++) for (let c = 0; c < showCols; c++)
      if (String(textOf(r + ":" + c) ?? "") !== "") { if (r > r2) r2 = r; if (c > c2) c2 = c; }
    return { r1: 0, c1: 0, r2, c2 };
  };
  const goToSpecial = () => askBox("이동 옵션", [
    { k: "kind", type: "select", label: "종류", value: "blank", options: [
      ["blank", "빈 칸"], ["fx", "수식"], ["const", "상수"], ["note", "메모"], ["visible", "보이는 칸만"]] },
  ], (v) => {
    const b = range.length > 1 ? rangeBox() : usedBox();
    const got = [];
    for (let r = b.r1; r <= b.r2; r++) {
      for (let c = b.c1; c <= b.c2; c++) {
        const a = r + ":" + c;
        const txt = String(textOf(a) ?? "");
        const hid = rowHidden(r) || colHidden(c);
        const hit = v.kind === "blank" ? txt === ""
          : v.kind === "fx" ? txt.startsWith("=")
          : v.kind === "const" ? (txt !== "" && !txt.startsWith("="))
          : v.kind === "note" ? !!notes[a]
          : !hid && txt !== "";
        if (hit) got.push(a);
      }
    }
    if (!got.length) { say("해당하는 칸이 없습니다.", true); return; }
    setPicks(got); setAt(got[0]); setTo(null);
    say(got.length + "칸을 골랐습니다.");
  });
  /* 다른 칸을 누르면 이동 옵션으로 고른 묶음은 풀린다 */
  useEffect(() => { setPicks((q) => (q && at && q.includes(at) ? q : null)); }, [at]);

  /* ── 자동 맞춤 — 글자 너비를 재서 화면에 바로 반영한다 ── */
  const fitCv = useRef(null);
  const textW = (txt, el) => {
    if (!txt) return 0;
    if (!fitCv.current) fitCv.current = document.createElement("canvas");
    const cx = fitCv.current.getContext("2d");
    cx.font = el ? getComputedStyle(el).font : "12px 맑은 고딕, sans-serif";
    return Math.max(...String(txt).split("\n").map((ln) => cx.measureText(ln).width));
  };
  const cellEl = (a) => document.querySelector('td[data-at="' + a + '"] input');
  const shownAt = (a) => String(showAs(valueOf(a), styleOf(a).numFmt) ?? "");
  const autoFitCols = (cols) => {
    setColW((m) => {
      const n = { ...m };
      for (const c of cols) {
        let w = 0;
        for (let r = 0; r < showRows; r++) {
          if (rowHidden(r)) continue;
          const s = shownAt(r + ":" + c);
          if (s) w = Math.max(w, textW(s, cellEl(r + ":" + c)));
        }
        n[part + ":" + c] = Math.min(420, Math.max(40, Math.ceil(w) + 18));
      }
      return n;
    });
  };
  const autoFitRows = (rows) => {
    setRowH((m) => {
      const n = { ...m };
      for (const r of rows) {
        let lines = 1;
        for (let c = 0; c < showCols; c++) {
          if (colHidden(c)) continue;
          const a = r + ":" + c;
          const s = shownAt(a);
          if (!s) continue;
          let ln = s.split("\n").length;
          if (styleOf(a).wrap) ln = Math.max(ln, Math.ceil(textW(s, cellEl(a)) / Math.max(20, colWOf(c) - 10)));
          lines = Math.max(lines, ln);
        }
        n[part + ":" + r] = Math.min(409, Math.max(21, lines * 19 + 9));
      }
      return n;
    });
  };
  /** 고른 범위의 열·행 번호 */
  const pickedCols = () => { const b = rangeBox(); const o = []; for (let c = b.c1; c <= b.c2; c++) o.push(c); return o; };
  const pickedRows = () => { const b = rangeBox(); const o = []; for (let r = b.r1; r <= b.r2; r++) o.push(r); return o; };
  /** 열 너비 — 지시를 쌓는 동시에 화면도 바로 바꾼다 */
  const colWidth = () => askNumBox("열 너비", "열 너비(C):", "12", (v) => colWidthGo(v));
  const colWidthGo = (v) => {
    if (!v || !at) return;
    const [, c0] = rc(at);
    const cols = to ? Math.abs(rc(to)[1] - c0) + 1 : 1;
    const c1 = Math.min(c0, to ? rc(to)[1] : c0);
    setColW((m) => { const n = { ...m }; for (let i = 0; i < cols; i++) n[part + ":" + (c1 + i)] = Math.round(v * 8); return n; });
    addOp("colWidth", { num: v });
  };
  /** 행 높이 — 위와 같게 */
  const rowHeight = () => askNumBox("행 높이", "행 높이(R):", "18", (v) => rowHeightGo(v));
  const rowHeightGo = (v) => {
    if (!v || !at) return;
    const [r0] = rc(at);
    const rows = to ? Math.abs(rc(to)[0] - r0) + 1 : 1;
    const r1 = Math.min(r0, to ? rc(to)[0] : r0);
    setRowH((m) => { const n = { ...m }; for (let i = 0; i < rows; i++) n[part + ":" + (r1 + i)] = Math.round(v / 0.75); return n; });
    addOp("rowHeight", { num: v });
  };
  const addSheet = () => setSheetAsk(true);
  const addSheetGo = (kind) => {
    setSheetAsk(false);
    if (kind !== "sheet") { say("차트 시트는 아직 없습니다 — 삽입 › 차트를 쓰세요.", true); return; }
    const usedNames = new Set(doc.parts.map((sheet) => sheet.name.toLowerCase()));
    for (const op of ops) if ((op.op === "addSheet" || op.op === "renameSheet") && op.text) usedNames.add(op.text.toLowerCase());
    let next = doc.parts.length + 1;
    while (usedNames.has(("Sheet" + next).toLowerCase())) next++;
    queueSheet(part, "addSheet", { text: "Sheet" + next });
    say("워크시트를 넣습니다 — 이름은 탭을 두 번 눌러 고칩니다.");
  };
  /* 시트 이름은 엑셀처럼 탭 위에서 바로 고친다 */
  const renameSheet = () => setRenaming({ i: part, v: p?.name || "" });
  const renameGo = () => {
    if (!renaming) return;
    const { i, v } = renaming;
    const name = v.trim();
    setRenaming(null);
    if (name === (sheetTabs[i]?.name ?? doc.parts[i]?.name)) return;
    if (!name || name.length > 31 || [...name].some((ch) => "[]:*?/\\".includes(ch)) ||
        name.startsWith("'") || name.endsWith("'")) {
      say("시트 이름은 1~31자이며 [] : * ? / \\ 또는 양끝 작은따옴표를 사용할 수 없습니다.", true);
      return;
    }
    if (doc.parts.some((sheet, index) => index !== i && sheet.name.toLowerCase() === name.toLowerCase()) ||
        ops.some((op) => (op.op === "addSheet" || (op.op === "renameSheet" && op.sheet !== i)) &&
          op.text?.toLowerCase() === name.toLowerCase())) {
      say("이미 사용 중인 시트 이름입니다.", true);
      return;
    }
    queueSheet(i, "renameSheet", { text: name });
    /* 그 시트를 가리키던 수식도 함께 고친다 — 엑셀은 이름을 바꿔도 수식이 따라간다 */
    const old = sheetTabs[i]?.name ?? doc.parts[i]?.name;
    const moved = renameInFormulas(old, name);
    say(moved ? "저장하면 시트 이름을 바꿉니다 — 가리키던 수식 " + moved + "개도 함께 고쳤습니다."
              : "저장하면 시트 이름을 바꿉니다.");
  };
  /** 시트 이름이 바뀌면 그 시트를 가리키던 수식의 이름도 바꾼다 */
  const renameInFormulas = (oldName, newName) => {
    if (!oldName || oldName === newName) return 0;
    const esc = oldName.replace(/[.*+?^${}()|[\]\\]/g, "\\  const selectSheet = (i) => { setPart(i); setAt(null); setTo(null); };");
    const re = new RegExp("(^|[^A-Za-z0-9_])(?:'" + esc + "'|" + esc + ")(?=!)", "g");
    const quoted = /[\s'!]/.test(newName) ? "'" + newName.replace(/'/g, "''") + "'" : newName;
    let n = 0;
    const fix = (txt) => {
      const t2 = String(txt ?? "");
      if (!t2.startsWith("=") || !t2.includes("!")) return null;
      const out = t2.replace(re, (all, pre) => pre + quoted);
      return out === t2 ? null : out;
    };
    const add = {};
    for (let si = 0; si < (doc?.parts || []).length; si++) {
      for (const c of doc.parts[si].cells || []) {
        const k = si + ":" + c.at;
        const now = k in edits ? edits[k] : (c.formula ?? c.text ?? "");
        const out = fix(now);
        if (out != null) { add[k] = out; n++; }
      }
    }
    for (const k of Object.keys(edits)) {
      if (k in add) continue;
      const out = fix(edits[k]);
      if (out != null) { add[k] = out; n++; }
    }
    if (n) setEdits((e) => ({ ...e, ...add }));
    return n;
  };
  const selectSheet = (i) => { setPart(i); setAt(null); setTo(null); };
  /** 이동(F5 · Ctrl+G) — 엑셀처럼 주소를 적으면 그 칸으로 간다 */
  const goToAsk = () => askText("이동", "참조(R):", at ? (colName(rc(at)[1]) + (rc(at)[0] + 1)) : "A1", (v) => {
    const t2 = String(v || "").trim();
    const two = t2.split(":");
    const a2 = refAt(two[0]);
    if (!a2) { say("A1 처럼 적어 주세요.", true); return; }
    setAt(a2);
    setTo(two[1] ? refAt(two[1]) : null);
    focusCell(a2);
    say(t2.toUpperCase() + " 로 갔습니다.");
  });
  /** 탭에 보일 시트 — 저장 전 지시(추가·이름·삭제)까지 얹는다 */
  const sheetTabs = useMemo(() => {
    const list = (doc?.parts || []).map((x, i) => ({ name: x.name, i, gone: false }));
    for (const o of ops) {
      if (o.op === "renameSheet" && list[o.sheet]) list[o.sheet].name = o.text || list[o.sheet].name;
      else if (o.op === "deleteSheet" && list[o.sheet]) list[o.sheet].gone = true;
      else if (o.op === "addSheet") list.push({ name: o.text || ("시트" + (list.length + 1)), i: list.length, gone: false, fresh: true });
    }
    return list;
  }, [doc, ops]);
  const queueSheet = (sheet, op, fields = {}) => {
    snap();
    setOps((previous) => [...previous, { sheet, op, row: -1, ...fields }]);
  };
  const sheetVisibility = (i) => {
    const pending = ops.findLast((o) => o.sheet === i && (o.op === "hideSheet" || o.op === "unhideSheet"));
    if (pending) return pending.op === "hideSheet" ? "HIDDEN" : "VISIBLE";
    return doc.parts[i]?.visibility || "VISIBLE";
  };
  const hideSheet = () => {
    const next = doc.parts.findIndex((_, i) => i !== part && sheetVisibility(i) === "VISIBLE");
    if (next < 0) { say("표시된 시트가 하나뿐이라 숨길 수 없습니다.", true); return; }
    queueSheet(part, "hideSheet");
    selectSheet(next);
    say("시트를 숨겼습니다. 저장하면 파일에 반영됩니다.");
  };
  const unhideSheet = () => {
    const options = doc.parts.flatMap((sheet, i) => sheetVisibility(i) === "HIDDEN" ? [[String(i), sheet.name]] : []);
    if (!options.length) { say("숨긴 시트가 없습니다."); return; }
    askBox("시트 숨기기 취소", [{ k: "sheet", type: "select", label: "시트", value: options[0][0], options }],
      (v) => { queueSheet(Number(v.sheet), "unhideSheet"); selectSheet(Number(v.sheet)); say("시트를 표시했습니다. 저장하면 파일에 반영됩니다."); });
  };
  const moveSheet = () => {
    const options = doc.parts.flatMap((sheet, i) => i === part ? [] : [[String(i), sheet.name + " 앞"]]);
    options.push(["-1", "맨 끝"]);
    askBox("시트 이동 또는 복사", [
      { k: "position", type: "select", label: "위치", value: "-1", options },
      { k: "copy", type: "check", label: "", text: "복사본 만들기", value: false },
    ], (v) => {
      queueSheet(part, "moveSheet", { row: Number(v.position), flag: v.copy });
      say("저장하면 시트 " + (v.copy ? "복사본이 만들어집니다." : "순서가 바뀝니다."));
    });
  };
  const deleteSheet = () => askBox("시트 삭제",
    [{ k: "v", label: "", type: "check", text: p?.name + " 시트를 지웁니다.", value: false }],
    (v) => { if (v.v) {
      /* 시트 지우기는 고른 칸과 상관없다 — addOp 를 쓰면 칸을 안 골랐을 때 막힌다 */
      queueSheet(part, "deleteSheet");
      say("시트를 지웁니다 — 저장하면 반영됩니다."); } },
    { w: 380, ok: "삭제" });
  const defineName = () => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    const b = rangeBox();
    const ref = "$" + colName(b.c1) + "$" + (b.r1 + 1)
      + (b.r1 === b.r2 && b.c1 === b.c2 ? "" : ":$" + colName(b.c2) + "$" + (b.r2 + 1));
    askText("새 이름", "이름(N):", "", (t) => {
      const nm = t.trim();
      if (!nm) return;
      addOp("defineName", { text: nm });
      setNames((x) => (x.includes(nm) ? x : [...x, nm]));
      setNameRef((m) => ({ ...m, [nm]: ref }));
      say("이름 「" + nm + "」 을(를) " + ref + " 에 붙였습니다.");
    });
  };
  const headerText = (foot) => askText(foot ? "바닥글" : "머리글",
    (foot ? "바닥글" : "머리글") + "(T):", "", (t) => {
      addOp(foot ? "footer" : "header", { text: t }); say((foot ? "바닥글" : "머리글") + "을 넣습니다."); });

  /* ── 수식 다루기 ── */
  const refsOf = (f) => {
    const out = [];
    for (const m of String(f || "").matchAll(/([A-Z]{1,2})(\d+)/g)) {
      let c = 0; for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
      out.push((Number(m[2]) - 1) + ":" + (c - 1));
    }
    return out;
  };
  const tracePrec = () => {
    if (!at) { say("칸을 고르세요.", true); return; }
    const f = cellMap[at]?.formula || textOf(at);
    const list = String(f).startsWith("=") ? refsOf(f) : [];
    setTrace(list);
    say(list.length ? list.length + "칸을 참조합니다." : "참조하는 칸이 없습니다.");
  };
  const traceDep = () => {
    if (!at) { say("칸을 고르세요.", true); return; }
    const me = colName(rc(at)[1]) + (rc(at)[0] + 1);
    const list = (p?.cells || []).filter((c) => String(c.formula || "").includes(me)).map((c) => c.at);
    setTrace(list);
    say(list.length ? list.length + "칸이 이 칸을 씁니다." : "이 칸을 쓰는 칸이 없습니다.");
  };
  const errCheck = () => {
    const bad = (p?.cells || []).filter((c) => /#(REF|DIV\/0|VALUE|NAME|N\/A|NUM|NULL)!?/.test(String(c.text)));
    setTrace(bad.map((c) => c.at));
    say(bad.length ? bad.length + "칸에 오류가 있습니다." : "오류가 없습니다.");
  };
  const evalFx = () => {
    if (!at) { say("칸을 고르세요.", true); return; }
    const f = cellMap[at]?.formula;
    say(f ? f + " → 저장하면 서버가 계산합니다." : "수식이 아닙니다.");
  };
  const addWatch = () => { if (at && !watch.includes(at)) { setWatch([...watch, at]); setPanel(true); say("조사식에 넣었습니다."); } };

  /* ── 데이터 가져오기 ── */
  const importText = () => {
    askBox("텍스트 가져오기", [{ k: "v", label: "", type: "area", value: "" }],
      (v) => importTextGo(v.v), { w: 520, note: "탭 또는 쉼표로 칸을 나눕니다." });
  };
  const importTextGo = (t) => {
    if (!t) return;
    const sep = t.includes("\t") ? "\t" : ",";
    if (!at) { say("넣을 자리를 먼저 고르세요.", true); return; }
    snap();
    const [r0, c0] = rc(at);
    setEdits((e) => {
      const n = { ...e };
      t.replace(/\r/g, "").split("\n").forEach((line, ri) =>
        line.split(sep).forEach((v, ci) => { n[key((r0 + ri) + ":" + (c0 + ci))] = v.trim(); }));
      return n;
    });
    setConns((c) => [...c, { name: "붙여넣은 자료", when: new Date().toLocaleString("ko-KR") }]);
    say("가져왔습니다.");
  };
  const importUrl = async () => {
    askText("웹에서 가져오기", "주소(U):", "/", (u) => importUrlGo(u));
  };
  const importUrlGo = async (u) => {
    if (!u || !at) return;
    try {
      const r = await fetch(u);
      const t = await r.text();
      snap();
      const [r0, c0] = rc(at);
      setEdits((e) => {
        const n = { ...e };
        t.split("\n").slice(0, 200).forEach((line, ri) =>
          line.split(",").forEach((v, ci) => { n[key((r0 + ri) + ":" + (c0 + ci))] = v.trim(); }));
        return n;
      });
      setConns((c) => [...c, { name: u, when: new Date().toLocaleString("ko-KR") }]);
      say("가져왔습니다.");
    } catch (e) { say("가져오지 못했습니다: " + e.message, true); }
  };

  /* ── 통합 · 가상 분석 · 예측 ── */
  /** 부분합 — 엑셀 데이터 › 개요 › 부분합. 고른 범위(첫 줄 머리글)를 묶어 소계 줄을 끼운다 */
  const subtotal = () => {
    if (range.length < 2) { say("머리글을 넣어 범위를 고르세요.", true); return; }
    const b = rangeBox();
    const heads = [];
    for (let c = b.c1; c <= b.c2; c++) heads.push([String(c), String(textOf(b.r1 + ":" + c) || colName(c))]);
    askBox("부분합", [
      { k: "by", label: "그룹화할 항목(A):", type: "select", value: heads[0][0], options: heads },
      { k: "fn", label: "사용할 함수(U):", type: "select", value: "9",
        options: [["9", "합계"], ["2", "숫자 개수"], ["3", "개수"], ["1", "평균"], ["4", "최대값"], ["5", "최소값"], ["6", "곱"]] },
      { k: "on", label: "부분합 계산 항목(D):", type: "select",
        value: heads[heads.length - 1][0], options: heads },
      { k: "under", label: "", type: "check", text: "데이터 아래에 요약 표시(S)", value: true },
    ], (v) => subtotalGo(b, Number(v.by), Number(v.on), v.fn, v.under), { w: 460 });
  };
  const subtotalGo = (b, byCol, onCol, fn, under) => {
    const label = { 9: "요약", 2: "숫자 개수", 3: "개수", 1: "평균", 4: "최대값", 5: "최소값", 6: "곱" }[fn] || "요약";
    /* 값이 바뀌는 자리마다 소계 줄 하나 — 아래에서 위로 넣어야 줄 번호가 안 흔들린다 */
    const cuts = [];
    let start = b.r1 + 1;
    for (let r = b.r1 + 1; r <= b.r2; r++) {
      const here = String(textOf(r + ":" + byCol) ?? "");
      const next = r === b.r2 ? null : String(textOf((r + 1) + ":" + byCol) ?? "");
      if (next === null || next !== here) { cuts.push({ from: start, to: r, key: here }); start = r + 1; }
    }
    if (!cuts.length) { say("묶을 것이 없습니다.", true); return; }
    snap();
    const made = cuts.length;
    for (let i = made - 1; i >= 0; i--) {
      const cut = cuts[i];
      addOp("insertRow", { row: under ? cut.to + 1 : cut.from, rows: 1, cols: 1 });
    }
    cuts.forEach((cut, i) => {
      const at = (under ? cut.to + 1 : cut.from) + i;
      const offset = i + (under ? 1 : 2);
      const txt = cut.key + " " + label;
      const fx = "=SUBTOTAL(" + fn + "," + colName(onCol) + (cut.from + offset) + ":" + colName(onCol) + (cut.to + offset) + ")";
      setEdits((e) => ({ ...e, [part + ":" + at + ":" + byCol]: txt, [part + ":" + at + ":" + onCol]: fx }));
      setStyles((m) => ({ ...m,
        [part + ":" + at + ":" + byCol]: { ...(m[part + ":" + at + ":" + byCol] || {}), bold: true },
        [part + ":" + at + ":" + onCol]: { ...(m[part + ":" + at + ":" + onCol] || {}), bold: true } }));
    });
    /* 총합계 줄 */
    const last = b.r2 + made + 1;
    addOp("insertRow", { row: last, rows: 1, cols: 1 });
    setEdits((e) => ({ ...e,
      [part + ":" + last + ":" + byCol]: "총합계",
      [part + ":" + last + ":" + onCol]: "=SUBTOTAL(" + fn + "," + colName(onCol) + (b.r1 + 2) + ":" + colName(onCol) + last + ")" }));
    setStyles((m) => ({ ...m,
      [part + ":" + last + ":" + byCol]: { ...(m[part + ":" + last + ":" + byCol] || {}), bold: true },
      [part + ":" + last + ":" + onCol]: { ...(m[part + ":" + last + ":" + onCol] || {}), bold: true } }));
    say(made + "개 묶음에 소계 줄을 넣고 총합계를 붙였습니다.");
  };

  const consolidate = () => {
    if (range.length < 2) { say("범위를 고르세요.", true); return; }
    const rs = range.map(rc);
    const r2 = Math.max(...rs.map((x) => x[0]));
    const c1 = Math.min(...rs.map((x) => x[1])), c2 = Math.max(...rs.map((x) => x[1]));
    const r1 = Math.min(...rs.map((x) => x[0]));
    snap();
    setEdits((e) => {
      const n = { ...e };
      for (let c = c1; c <= c2; c++)
        n[key((r2 + 1) + ":" + c)] = `=SUM(${colName(c)}${r1 + 1}:${colName(c)}${r2 + 1})`;
      return n;
    });
    say("합계 줄을 만들었습니다.");
  };
  const goalSeek = () => {
    if (!at) { say("바꿀 칸을 고르세요.", true); return; }
    askNumBox("목표값 찾기", "찾는 값(V):", textOf(at), (want) => {
      snap(); setText(at, String(want), false);
      say("값을 맞췄습니다. 이 칸을 쓰는 수식은 저장할 때 다시 계산됩니다.");
    });
  };
  const forecast = () => {
    if (range.length < 3) { say("세 칸 이상 고르세요.", true); return; }
    const vals = range.map((a) => Number(String(textOf(a)).replace(/,/g, ""))).filter(Number.isFinite);
    if (vals.length < 2) { say("숫자가 모자랍니다.", true); return; }
    const n = vals.length;
    const sx = (n - 1) * n / 2, sy = vals.reduce((a, b) => a + b, 0);
    const sxy = vals.reduce((a, v, i) => a + i * v, 0);
    const sxx = vals.reduce((a, _, i) => a + i * i, 0);
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    const a0 = (sy - b * sx) / n;
    const next = Math.round((a0 + b * n) * 100) / 100;
    const last = rc(range[range.length - 1]);
    snap(); setText((last[0] + 1) + ":" + last[1], String(next), false);
    say("다음 값을 " + next + " 로 내다봤습니다.");
  };

  /* ── 검토 ── */
  /**
   * 맞춤법 검사 — 엑셀과 같게.
   * 두 칸 이상 골랐으면 그 안만, 아니면 시트 전체를 본다.
   * 서버가 따로 깔린 hunspell 을 불러 쓴다.
   */
  const docCheck = async () => {
    let list;
    if (range.length > 1) {
      list = range.map((a2) => [a2, String(textOf(a2) ?? "")]).filter(([, v]) => v.trim());
    } else {
      const seen2 = new Set((p?.cells || []).map((c) => c.at));
      for (const k2 of Object.keys(edits)) {
        const pre = isExcel ? part + ":" : "";
        if (!isExcel || k2.startsWith(pre)) seen2.add(k2.slice(pre.length));
      }
      list = [...seen2].map((a2) => [a2, String(textOf(a2) ?? "")]).filter(([, v]) => v.trim());
    }
    if (!list.length) { say("검사할 글자가 없습니다."); return; }
    say("맞춤법을 보는 중입니다…");
    try {
      const res = await checkCells(list);
      if (!res.ok) { say(res.message, true); return; }
      const bad2 = res.bad.filter((b2) => !spellSkip.current.has(b2.word));
      if (!bad2.length) {
        say(`맞춤법 검사를 마쳤습니다 — ${range.length > 1 ? "고른 자리에" : "시트에"} 고칠 곳이 없습니다.`);
        return;
      }
      setSpellAsk({ list: bad2, i: 0, pick: 0, where: range.length > 1 ? "고른 자리" : "시트 전체" });
      say("고칠 곳 " + bad2.length + "군데를 찾았습니다.");
    } catch (e) {
      say("맞춤법 검사에 실패했습니다 — " + e.message, true);
    }
  };
  /** 검사에서 넘어갈 낱말(모두 건너뛰기·사전에 추가로 쌓인다) */
  const spellSkip = useRef(new Set());
  /** 지금 보고 있는 낱말을 바꾼다 */
  const spellReplace = (b2, to, all) => {
    const targets = all ? spellAsk.list.filter((x) => x.word === b2.word) : [b2];
    setEdits((e) => {
      const n = { ...e };
      for (const t of targets) {
        const old = String(textOf(t.at) ?? "");
        n[key(t.at)] = old.split(t.word).join(to);
      }
      return n;
    });
    spellNext(all ? (x) => x.word !== b2.word : (x) => x !== b2);
  };
  /** 다음 낱말로 — keep 이 참인 것만 남긴다 */
  const spellNext = (keep) => {
    setSpellAsk((q) => {
      if (!q) return q;
      const left = q.list.filter(keep);
      if (!left.length) { say("맞춤법 검사를 마쳤습니다."); return null; }
      const i2 = Math.min(q.i, left.length - 1);
      return { ...q, list: left, i: i2, pick: 0 };
    });
  };
  const accessCheck = () => {
    const merged = (p?.cells || []).filter((c) => c.rowSpan > 1 || c.colSpan > 1).length;
    const head = (p?.cells || []).some((c) => rc(c.at)[0] === 0);
    const noAlt = shapes.filter((q) => !q.alt).length;
    const bad2 = [];
    if (noAlt) bad2.push(`대체 텍스트 없는 개체 ${noAlt}개`);
    if (merged) bad2.push(`합친 칸 ${merged}개 — 읽기 어려움`);
    if (!head) bad2.push("머리글 행이 없음");
    if (!bad2.length) { say("접근성 검사 — 고칠 곳이 없습니다."); return; }
    say("접근성 검사 — " + bad2.join(" · "), true);
  };
  const noteMove = (d) => {
    const list = Object.keys(notes).sort();
    if (!list.length) { say("메모가 없습니다."); return; }
    const i = Math.max(0, list.indexOf(at));
    const n = list[(i + d + list.length) % list.length];
    setAt(n); setShowNotes(true);
    say("메모: " + notes[n]);
  };

  /* ── 매크로 ── */
  const macroToggle = () => {
    if (macro) { setMacro(null); say(`매크로 ${macro.length}단계를 담았습니다. 다시 누르면 실행합니다.`); return; }
    setMacro([]); say("매크로 기록을 켰습니다. 서식 단추를 누르면 담깁니다.");
  };

  /* ── 차트 ── */
  const [chart, setChart] = useState(null);
  /** 차트 하위 종류 이름 — 위쪽 메뉴에 적힌 그대로 */
  const CHART_NAME = {
    bar: "묶은 세로 막대형", barStack: "누적 세로 막대형", barPct: "100% 기준 누적 세로 막대형",
    bar3d: "3차원 묶은 세로 막대형", barH: "묶은 가로 막대형", barHStack: "누적 가로 막대형",
    line: "꺾은선형", lineStack: "누적 꺾은선형", lineMark: "표식이 있는 꺾은선형",
    area: "영역형", areaStack: "누적 영역형",
    pie: "원형", pie3d: "3차원 원형", doughnut: "도넛형",
    ofPie: "원형 대 원형", barOfPie: "원형 대 가로 막대",
  };
  const makeChart = (kind) => {
    if (range.length < 2) { say("자료 범위를 고르세요.", true); return; }
    const rs = range.map(rc);
    const r1 = Math.min(...rs.map((x) => x[0])), r2 = Math.max(...rs.map((x) => x[0]));
    const c1 = Math.min(...rs.map((x) => x[1])), c2 = Math.max(...rs.map((x) => x[1]));
    const labels = [], values = [];
    for (let r = r1; r <= r2; r++) {
      labels.push(String(textOf(r + ":" + c1)));
      const v = Number(String(textOf(r + ":" + Math.min(c1 + 1, c2))).replace(/,/g, ""));
      values.push(Number.isFinite(v) ? v : 0);
    }
    setChart({ kind, labels, values });
    addOp("chart", { text: kind });
    say((CHART_NAME[kind] || "") + " 차트를 그렸습니다 — 저장하면 파일에도 들어갑니다.");
  };

  /* ── 스파크라인 — 칸 안의 작은 막대 ── */
  const [sparks, setSparks] = useState({});
  const sparkline = (kind) => {
    if (range.length < 2) { say("자료 범위를 고르세요.", true); return; }
    const vals = range.map((a) => Number(String(textOf(a)).replace(/,/g, "")) || 0);
    const last = rc(range[range.length - 1]);
    const spot = (last[0] + 1) + ":" + last[1];
    setSparks((s) => ({ ...s, [spot]: { kind, vals } }));
    addOpAt(spot, "sparkline", { text: kind, cols: range.length });
    say("스파크라인을 넣었습니다 — 저장하면 파일에도 들어갑니다.");
  };

  /* ── 그림 ── */
  const fileRef = useRef(null);
  /** 그림을 화면에 바로 띄운다. 도형과 같은 층이라 끌어 옮기고 크기도 바꾼다 */
  const dropPicture = (dataUrl) => {
    const id = "p" + Date.now() + Math.floor(Math.random() * 1000);
    /* 셀에 배치 — 고른 칸 한 칸을 꽉 채운다 */
    if (inCell.current) {
      inCell.current = false;
      if (!at) { say("칸을 먼저 고르세요.", true); return; }
      const [r, c] = rc(at);
      /* 칸마다 너비·높이가 달라서 평균으로 재면 안 맞는다 — 실제 칸 자리를 그대로 쓴다 */
      let box = { x: (c / showCols) * 100, y: (r / showRows) * 100, w: 100 / showCols, h: 100 / showRows };
      const td = grid.current?.querySelector(`[data-at="${at}"]`);
      const stage = grid.current?.closest(".oe-stage");
      if (td && stage) {
        const t = td.getBoundingClientRect(), g = stage.getBoundingClientRect();
        if (g.width > 0 && g.height > 0)
          box = { x: ((t.left - g.left) / g.width) * 100, y: ((t.top - g.top) / g.height) * 100,
            w: (t.width / g.width) * 100, h: (t.height / g.height) * 100 };
      }
      setShapes((old) => [...old, { id, kind: "pic", src: dataUrl, inCell: true, ...box,
        fill: "transparent", rot: 0, z: nextZ() }]);
      setSelShape([id]);
      say("고른 칸 안에 넣었습니다.");
      return;
    }
    const img = new Image();
    img.onload = () => {
      const ratio = img.height / Math.max(1, img.width);
      setShapes((old) => [...old, { id, kind: "pic", src: dataUrl,
        x: 30, y: 18, w: 22, h: Math.max(8, Math.min(60, 22 * ratio * 1.6)), fill: "transparent", rot: 0, z: nextZ() }]);
      setSelShape([id]);
    };
    img.onerror = () => {
      setShapes((old) => [...old, { id, kind: "pic", src: dataUrl,
        x: 30, y: 18, w: 22, h: 16, fill: "transparent", rot: 0, z: nextZ() }]);
      setSelShape([id]);
    };
    img.src = dataUrl;
    say("그림을 넣었습니다 — 끌어 옮기고 모서리로 크기를 바꿉니다.");
  };

  /* 「셀에 배치」면 그림을 고른 칸 크기에 맞춰 그 자리에 놓는다 */
  const inCell = useRef(false);
  const pickFile = (cell) => { inCell.current = !!cell; fileRef.current?.click(); };
  const onPick = (e) => {
    const f = e.target.files?.[0];
    if (!f || !at) return;
    const rd = new FileReader();
    rd.onload = () => { dropPicture(String(rd.result)); };
    rd.readAsDataURL(f);
    e.target.value = "";
  };

  /* ── 워드 문단 다루기 ── */

  /** 지금 화면에 적힌 문단 글자 (DOM 이 원본이다) */
  const wordTextOf = (a) => {
    const el = paraRefs.current[a];
    return el ? el.textContent : textOf(a);
  };

  /** 글자를 고를 수 있게 잡혀 있는가 — 잡혀 있으면 그 부분만 꾸민다 */
  const picked = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
    const el = paraRefs.current[at];
    return !!el && el.contains(sel.anchorNode) && el.contains(sel.focusNode);
  };

  /**
   * 엔터 — 커서 자리에서 문단을 둘로 가른다.
   *
   * 서버에 새 문단을 끼우라고 알리고, 뒤쪽 글자를 그 문단으로 옮긴다.
   * 자리(p:3)가 하나씩 밀리므로 저장한 뒤 문서를 다시 읽어 맞춘다.
   */
  const splitPara = (a) => {
    const el = paraRefs.current[a];
    if (!el) return;
    /*
     * 표 칸에서는 문단을 가르지 않는다.
     *
     * 자리가 「t:0:1:2」 라 두 번째 토막이 문단 번호가 아니다 — 그대로 쓰면
     * 표와 상관없는 문단 0 에 끼어들고 칸의 뒷글자까지 잘려 나간다.
     * 워드는 칸 안에 문단을 더 만들지만, 우리 화면은 한 칸을 한 문단으로 다룬다.
     */
    if (!a.startsWith("p:")) {
      say("표 칸 안에서는 줄을 더 만들 수 없습니다. 줄을 바꾸려면 Shift+Enter 를 쓰세요.");
      return;
    }
    const sel = window.getSelection();
    let tail = "";
    if (sel && sel.rangeCount && el.contains(sel.focusNode)) {
      const r = sel.getRangeAt(0).cloneRange();
      r.setEnd(el, el.childNodes.length);
      tail = r.toString();
      const cut = sel.getRangeAt(0).cloneRange();
      cut.setEnd(el, el.childNodes.length);
      cut.deleteContents();
    }
    const idx = Number(a.split(":")[1]);
    addOpFree2("insertPara", idx, tail);
    setWordDirty((v) => v + 1);
    say("새 문단을 넣었습니다 — 저장하면 문서에 들어갑니다.");
  };

  /** 빈 문단에서 백스페이스 — 그 문단을 지운다 */
  const mergePara = (a) => {
    if (!a.startsWith("p:")) return;
    const idx = Number(a.split(":")[1]);
    addOpFree2("deletePara", idx, null);
    setWordDirty((v) => v + 1);
    say("문단을 지웠습니다 — 저장하면 문서에 들어갑니다.");
  };

  /** 자리 번호가 있는 지시를 ops 에 넣는다 */
  const addOpFree2 = (op, row, text) => {
    setOps((list) => [...list, { sheet: 0, op, row, col: 0, rows: 0, cols: 0, text, num: null, flag: null }]);
  };

  /** 저장할 때 화면에서 읽어 가는 글자 조각 — 손댄 문단만 */
  const collectRuns = () => {
    const out = {};
    for (const a of touchedParas.current) {
      const el = paraRefs.current[a];
      if (el) out[a] = htmlToRuns(el);
    }
    return out;
  };

  const changed = Object.keys(edits).length + Object.keys(styles).length + ops.length + shapes.length
    + wordDirty;

  /* ── 테마 ──
   * 통합 문서에 심긴 색 12칸·글꼴 두 벌. 화면 색 판과 기본 글꼴이 여기서 나오고,
   * 바꾸면 저장할 때 테마 부품을 통째로 갈아 끼운다.
   * 색·글꼴 값은 이 PC 엑셀의 테마 파일에서 그대로 읽어 온 것이다.
   */
  const THEME_SETS = {
    "Office": "0E2841,E8E8E8,156082,E97132,196B24,0F9ED5,A02B93,4EA72E,467886,96607D",
    "Office 2013 - 2022": "44546A,E7E6E6,4472C4,ED7D31,A5A5A5,FFC000,5B9BD5,70AD47,0563C1,954F72",
    "Office 2007 - 2010": "1F497D,EEECE1,4F81BD,C0504D,9BBB59,8064A2,4BACC6,F79646,0000FF,800080",
    "회색조": "000000,F8F8F8,DDDDDD,B2B2B2,969696,808080,5F5F5F,4D4D4D,5F5F5F,919191",
    "파랑": "17406D,DBEFF9,0F6FC6,009DD9,0BD0D9,10CF9B,7CCA62,A5C249,F49100,85DFD0",
    "녹색": "455F51,E3DED1,549E39,8AB833,C0CF3A,029676,4AB5C4,0989B1,6B9F25,BA6906",
    "노랑": "39302A,E5DEDB,FFCA08,F8931D,CE8D3E,EC7016,E64823,9C6A6A,2998E3,7F723D",
    "주황": "637052,CCDDEA,E48312,BD582C,865640,9B8357,C2BC80,94A088,2998E3,8C8C8C",
    "빨강": "323232,E5C243,A5300F,D55816,E19825,B19C7D,7F5F52,B27D49,6B9F25,B26B02",
    "보라": "373545,DCD8DC,AD84C6,8784C7,5D739A,6997AF,84ACB6,6F8183,69A020,8C8C8C",
    "패싯": "2C3C43,EBEBEB,90C226,54A021,E6B91E,E76618,C42F1A,918655,99CA3C,B9D181",
    "이온": "1E5155,EBEBEB,B01513,EA6312,E6B729,6AAC90,54849A,9E5E9B,58C1BA,9DFFCB",
    "슬라이스": "146194,76DBF4,052F61,A50E82,14967C,6A9E1F,E87D37,C62324,0D2E46,356A95",
  };
  const THEME_FONTS = {
    "Office": ["맑은 고딕", "맑은 고딕"],
    "Office 2013 - 2022": ["Calibri Light", "Calibri"],
    "Office 2007 - 2010": ["Cambria", "Calibri"],
    "맑은 고딕": ["맑은 고딕", "맑은 고딕"],
    "돋움": ["돋움", "돋움"],
    "Cambria": ["Cambria", "Cambria"],
    "Garamond": ["Garamond", "Garamond"],
    "패싯": ["Trebuchet MS", "Trebuchet MS"],
    "이온": ["Century Gothic", "Century Gothic"],
    "슬라이스": ["Century Gothic", "Century Gothic"],
  };
  const SLOT_ORDER = ["dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];

  const [theme, setTheme] = useState(null);
  const [customColors, setCustomColors] = useState(null);   /* 색 사용자 지정 창 */
  const [customFont, setCustomFont] = useState(null);       /* 글꼴 사용자 지정 창 */
  const themeFileRef = useRef(null);                        /* .thmx 올리기 */

  /** 올린 .thmx 에서 테마를 꺼내 지금 문서에 얹는다 */
  const onThemeFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const form = new FormData();
      form.append("file", f);
      const r = await fetch("/api/doc/" + id + "/theme", { method: "POST", body: form, credentials: "include" });
      if (!r.ok) throw new Error("테마를 읽지 못했습니다.");
      const got = await r.json();
      setTheme({ colors: got.colors, major: got.fonts.major, minor: got.fonts.minor });
      addOpFree("themeXml", got.xml);
      say(got.name + " 테마를 가져왔습니다.");
    } catch (err) { say(err.message, true); }
  };

  /** 색 10개(dk1·lt1 은 그대로 두고) 를 지금 테마에 얹는다 */
  const putColors = (name, csv) => {
    const list = csv.split(",");
    const next = { ...(theme?.colors || {}), dk1: "000000", lt1: "FFFFFF" };
    SLOT_ORDER.forEach((s, i) => { if (list[i]) next[s] = list[i]; });
    setTheme((t) => ({ ...(t || {}), colors: next }));
    const twelve = ["000000", "FFFFFF", ...SLOT_ORDER.map((s) => next[s])];
    addOpFree("themeColors", name + "|" + twelve.join(","));
    say(name + " 색으로 바꿨습니다.");
  };
  const putFonts = (name) => {
    const [major, minor] = THEME_FONTS[name] || THEME_FONTS["Office"];
    setTheme((t) => ({ ...(t || {}), major, minor }));
    addOpFree("themeFonts", name + "|" + major + "|" + minor);
    say(name + " 글꼴로 바꿨습니다 — 제목 " + major + ", 본문 " + minor + ".");
  };
  const putTheme = (name) => {
    if (THEME_SETS[name]) putColors(name, THEME_SETS[name]);
    if (THEME_FONTS[name]) putFonts(name);
    say(name + " 테마로 바꿨습니다 — 색과 글꼴이 함께 바뀝니다.");
  };
  const putEffect = (name) => {
    setTheme((t) => ({ ...(t || {}), effect: name }));
    addOpFree("themeEffect", name);
    say(name + " 효과로 바꿨습니다 — 도형에 걸립니다.");
  };
  /** 고른 칸과 상관없는 명령 — 칸을 안 골랐어도 보내야 한다 */
  const addOpFree = (op, text) => {
    snap();
    setOps((o) => [...o.filter((x) => !(x.op === op && x.sheet === part)),
      { sheet: part, op, row: 0, col: 0, rows: 1, cols: 1, text, num: null, flag: null }]);
  };

  /* ── 도형 다루기 ── */
  const nextZ = () => shapes.reduce((m, s2) => Math.max(m, s2.z), 0) + 1;
  /* 엑셀과 같게 — 고르면 바로 안 생기고, 시트 위에 끌어서 크기를 정해 그린다 */
  const [pending, setPending] = useState(null);
  const [editing, setEditing] = useState(null);          // 도형 안 글자 쓰는 중
  const [ctx, setCtx] = useState(null);                  // 오른쪽 단추 메뉴 {x,y,items}
  const [askColor, setAskColor] = useState(null);        // 색 고르는 판 {x,y,title,value,done}
  const [sizeAsk, setSizeAsk] = useState(null);          // 행 높이·열 너비 묻는 창
  const [cellAsk, setCellAsk] = useState(null);          // 「삽입」·「삭제」 묻는 창
  const [sortAsk, setSortAsk] = useState(null);          // 엑셀의 「정렬 경고」 창
  const [tableAsk, setTableAsk] = useState(null);        // 「표 만들기」 창
  const [filterAsk, setFilterAsk] = useState(null);      // 필터 단추를 눌렀을 때 뜨는 목록
  const [autoFilter, setAutoFilter] = useState(null);    // 홈 › 필터로 켠 자리 {r1,r2,c1,c2}
  const [hanjaAsk, setHanjaAsk] = useState(null);        // 한글/한자 변환 창
  const [spellAsk, setSpellAsk] = useState(null);        // 맞춤법 검사 결과 창
  const [listAsk, setListAsk] = useState(null);          // 드롭다운 목록에서 고르기
  const [findAsk, setFindAsk] = useState(null);          // 찾기 및 바꾸기 창 ("find" | "rep")
  const [findQ, setFindQ] = useState({ from: "", to: "", scope: "sheet", dir: "row", look: "formula",
    cases: false, whole: false, width: false, opt: true, fmtFind: {}, fmtRep: {} });
  const [findHits2, setFindHits] = useState(null);       // 「모두 찾기」 결과
  const [fmtAsk, setFmtAsk] = useState(null);            // 서식 찾기 창 ("fmtFind" | "fmtRep")
  const [cellFmtAsk, setCellFmtAsk] = useState(false);   // Ctrl+1 셀 서식 창
  const [fmtPick, setFmtPick] = useState(null);          // 셀에서 서식 고르는 중
  const [symAsk, setSymAsk] = useState(false);           // 기호 창
  const [symRecent, setSymRecent] = useState([]);        // 최근에 쓴 기호
  const [linkAsk, setLinkAsk] = useState(null);          // 하이퍼링크 삽입 창
  const [sheetAsk, setSheetAsk] = useState(false);       // 시트 삽입 창
  const [renaming, setRenaming] = useState(null);        // 시트 이름 고치는 중 {i, v}
  const [ask, setAsk] = useState(null);                  // 두루 쓰는 엑셀식 입력 창 {spec, done}

  /* ───────── 찾기 및 바꾸기 — 엑셀과 같은 규칙 ─────────
     범위(시트·통합 문서) · 검색(행·열) · 찾는 위치(수식·값·메모)
     대/소문자 구분 · 전체 셀 내용 일치 · 전자/반자 구분 */
  const halfWide = (t) => String(t ?? "")
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, " ");
  /** 그 시트에서 글자가 있는 칸 자리를 차례대로 */
  const spotsOf = (pi) => {
    const own = (doc?.parts?.[pi]?.cells || []).map((c) => c.at);
    const pre = pi + ":";
    const typed = Object.keys(edits).filter((k) => k.startsWith(pre)).map((k) => k.slice(pre.length));
    return [...new Set([...own, ...typed])];
  };
  /** 찾는 위치에 따라 그 칸에서 볼 글자 */
  const lookAt = (pi, a, look) => {
    if (look === "note") return pi === part ? (notes[a] ?? "") : "";
    const k = pi + ":" + a;
    const c = (doc?.parts?.[pi]?.cells || []).find((x) => x.at === a);
    if (look === "value") return k in edits ? edits[k] : (c ? (c.text ?? "") : "");
    return k in edits ? edits[k] : (c ? (c.formula ?? c.text ?? "") : "");
  };
  const sameText = (a, b, q) => {
    let x = String(a ?? ""), y = String(b ?? "");
    if (!q.width) { x = halfWide(x); y = halfWide(y); }
    if (!q.cases) { x = x.toLowerCase(); y = y.toLowerCase(); }
    return q.whole ? x === y : x.includes(y);
  };
  /** 훑을 차례 — 행 우선이면 줄부터, 열 우선이면 칸부터 */
  const findOrder = (q) => {
    const parts = q.scope === "book" ? doc.parts.map((_, i) => i) : [part];
    const out = [];
    for (const pi of parts) {
      const list = spotsOf(pi).map((a) => ({ pi, a, r: rc(a)[0], c: rc(a)[1] }));
      // 워드 자리는 행·열 숫자가 없다 — 문서에 놓인 차례가 곧 찾을 차례다
      if (isExcel) list.sort((x, y) => (q.dir === "col" ? (x.c - y.c) || (x.r - y.r) : (x.r - y.r) || (x.c - y.c)));
      out.push(...list);
    }
    return out;
  };
  /* 찾은 자리를 사람 말로. 워드 자리는 "p:0"·"t:0:1:2" 라 숫자가 아니다 —
     엑셀 방식으로 세면 「$A$NaN」 같은 글자가 그대로 사람에게 보인다. */
  const cellRef = (a) => {
    if (!isExcel) {
      const k = String(a).split(":");
      if (k[0] === "p") return Number(k[1]) + 1 + "번째 줄";
      if (k[0] === "t") return "표 " + (Number(k[1]) + 1) + " — "
        + (Number(k[2]) + 1) + "행 " + (Number(k[3]) + 1) + "칸";
      return String(a);
    }
    return "$" + colName(rc(a)[1]) + "$" + (rc(a)[0] + 1);
  };
  const goHit = (h) => { if (h.pi !== part) { setPart(h.pi); } setAt(h.a); setTo(null); };
  /** 그 칸에 실제로 걸린 꾸밈 — 다른 시트도 본다 */
  const styleAt = (pi, a) => ({ ...((doc?.parts?.[pi]?.cells || []).find((x) => x.at === a)?.style || {}),
    ...(styles[pi + ":" + a] || {}) });
  /** 색을 견줄 때는 테마 색을 풀어서 */
  const sameColor = (x, y) => {
    if (!x || !y) return false;
    const n = (v) => String(realColor(v, theme) || v).trim().toLowerCase();
    return n(x) === n(y);
  };
  /** 고른 서식이 그 칸의 꾸밈과 맞는가 — 지정 안 한 칸은 안 따진다 */
  const fmtHit = (fmt, st) => {
    for (const [k, v] of Object.entries(fmt || {})) {
      if (k === "color" || k === "fill" || k === "bdColor") { if (!sameColor(st[k], v)) return false; }
      else if (k === "size") { if (String(st.size ?? "") !== String(v)) return false; }
      else if (k === "bold" || k === "italic" || k === "underline" || k === "wrap") { if (!st[k]) return false; }
      else if (String(st[k] ?? "") !== String(v)) return false;
    }
    return true;
  };
  const hasFmt = (f) => f && Object.keys(f).length > 0;
  const findHits = (q) => findOrder(q).filter((h) => {
    const okText = q.from ? sameText(lookAt(h.pi, h.a, q.look), q.from, q) : hasFmt(q.fmtFind);
    return okText && (!hasFmt(q.fmtFind) || fmtHit(q.fmtFind, styleAt(h.pi, h.a)));
  });
  const doFindNext = (q) => {
    if (!q.from && !hasFmt(q.fmtFind)) { say("찾을 내용이나 서식을 정하세요.", true); return; }
    const hits = findHits(q);
    if (!hits.length) { say(`찾는 내용이 없습니다 — 「${q.from}」`, true); return; }
    const i = hits.findIndex((h) => h.pi === part && h.a === at);
    const n = hits[(i + 1) % hits.length];
    goHit(n);
    // 워드는 시트가 없다 — 「본문!3번째 줄」 이라고 적으면 읽는 사람이 헷갈린다
    const where = isExcel ? `${doc.parts[n.pi].name}!${cellRef(n.a)}` : cellRef(n.a);
    say(`${where} — ${hits.length}개 중 ${((i + 1) % hits.length) + 1}번째`);
  };
  const doFindAll = (q) => {
    const hits = findHits(q);
    say(hits.length ? `${hits.length}개 셀을 찾았습니다.` : `찾는 내용이 없습니다 — 「${q.from}」`, !hits.length);
    return { list: hits.map((h) => ({ ref: cellRef(h.a), sheet: doc.parts[h.pi].name,
      text: String(lookAt(h.pi, h.a, q.look)), go: () => goHit(h) })) };
  };
  /** 한 칸 안에서 바꾸기 — 전체 일치면 통째로, 아니면 나온 자리마다 */
  const swapIn = (text, q) => {
    const src = String(text ?? "");
    if (q.whole) return q.to;
    if (q.cases && q.width) return src.split(q.from).join(q.to);
    let out = "", i = 0;
    const cmp = (x) => { let v = x; if (!q.width) v = halfWide(v); if (!q.cases) v = v.toLowerCase(); return v; };
    const need = cmp(q.from);
    while (i < src.length) {
      if (need && cmp(src.slice(i, i + q.from.length)) === need) { out += q.to; i += q.from.length; }
      else { out += src[i]; i++; }
    }
    return out;
  };
  const doReplace = (q) => {
    if (!q.from && !hasFmt(q.fmtFind) ) { say("찾을 내용이나 서식을 정하세요.", true); return; }
    const hits = findHits(q);
    const here = hits.find((h) => h.pi === part && h.a === at);
    if (!here) { doFindNext(q); return; }
    snap();
    if (q.from) {
      const v = swapIn(lookAt(here.pi, here.a, q.look), q);
      setEdits((e) => ({ ...e, [here.pi + ":" + here.a]: v }));
    }
    if (hasFmt(q.fmtRep)) applyFmt([here], q.fmtRep);
    say(`${cellRef(here.a)} 를 바꿨습니다.`);
    setTimeout(() => doFindNext(q), 0);
  };
  const doReplaceAll = (q) => {
    if (!q.from && !hasFmt(q.fmtFind)) { say("찾을 내용이나 서식을 정하세요.", true); return { list: [] }; }
    const hits = findHits(q);
    if (!hits.length) { say(`찾는 내용이 없습니다 — 「${q.from}」`, true); return { list: [] }; }
    snap();
    const done = [];
    if (q.from) {
      setEdits((e) => {
        const n = { ...e };
        for (const h of hits) n[h.pi + ":" + h.a] = swapIn(lookAt(h.pi, h.a, q.look), q);
        return n;
      });
    }
    if (hasFmt(q.fmtRep)) applyFmt(hits, q.fmtRep);
    for (const h of hits) done.push({ ref: cellRef(h.a), sheet: doc.parts[h.pi].name,
      text: q.from ? swapIn(lookAt(h.pi, h.a, q.look), q) : String(lookAt(h.pi, h.a, q.look)), go: () => goHit(h) });
    say(`${hits.length}개를 바꿨습니다${hasFmt(q.fmtRep) ? " — 서식도 입혔습니다." : "."}`);
    return { list: done };
  };

  /** 찾은 칸들에 서식을 입힌다 */
  const applyFmt = (list, fmt) => setStyles((st) => {
    const n = { ...st };
    for (const h of list) n[h.pi + ":" + h.a] = { ...(n[h.pi + ":" + h.a] || {}), ...fmt };
    return n;
  });
  /** 엑셀의 「셀에서 서식 선택」 — 창을 잠깐 감추고 다음에 누른 칸의 꾸밈을 가져온다 */
  const startFmtPick = (which) => { setFmtPick(which); say("서식을 가져올 칸을 누르세요."); };
  const takeFmtFrom = (a) => {
    const st = styleOf(a);
    const want = {};
    for (const k of ["numFmt", "align", "valign", "wrap", "font", "size", "bold", "italic", "underline", "color", "border", "bdColor", "fill"]) {
      if (st[k] !== undefined && st[k] !== "" && st[k] !== "none" && st[k] !== false) want[k] = st[k];
    }
    setFindQ((q) => ({ ...q, [fmtPick]: want }));
    setFmtPick(null);
    say(`${cellRef(a)} 의 서식을 가져왔습니다 — ${Object.keys(want).length}가지.`);
  };

  /* ───────── 두루 쓰는 엑셀식 입력 창 — window.prompt 를 대신한다 ───────── */
  const askBox = (title, fields, done, more) => setAsk({ spec: { title, fields, ...(more || {}) }, done });
  /** 한 줄짜리 — 옛 window.prompt 자리 */
  const askText = (title, label, value, done, more) =>
    askBox(title, [{ k: "v", label, value: value ?? "", ...(more || {}) }], (v) => done(v.v));
  const askNumBox = (title, label, def, done) =>
    askText(title, label, String(def ?? ""), (v) => { const n = Number(v); if (Number.isFinite(n)) done(n); }, { type: "num" });

  /* ───────── 기호 넣기 ───────── */
  const putSymbol = (ch, font) => {
    if (!at) { say("넣을 칸을 고르세요.", true); return; }
    snap();
    setText(at, String(textOf(at) ?? "") + ch, false);
    if (font) setStyle({ font });
    setSymRecent((r) => [ch, ...r.filter((x) => x !== ch)].slice(0, 16));
    say(`「${ch}」 를 넣었습니다.`);
  };

  /* ───────── 하이퍼링크 ───────── */
  useEffect(() => { findRef.current = (t) => setFindAsk(t); });
  /** 칸마다 걸린 주소 — 아직 저장 안 한 지시가 먼저다 */
  const linkMap = useMemo(() => {
    const m = {};
    for (const [at2, c] of Object.entries(cellMap)) if (c.link) m[at2] = c.link;
    for (const o of ops) {
      if (o.sheet !== part || (o.op !== "link" && o.op !== "unlink")) continue;
      for (let r = o.row; r < o.row + Math.max(1, o.rows); r++)
        for (let c = o.col; c < o.col + Math.max(1, o.cols); c++) {
          if (o.op === "unlink") delete m[r + ":" + c]; else m[r + ":" + c] = o.text;
        }
    }
    return m;
  }, [cellMap, ops, part]);
  const linkOf = (a) => (a ? linkMap[a] || null : null);
  /** 엑셀처럼 — 링크 칸을 짧게 누르면 따라가고, 눌러 두면 그냥 고른다 */
  const followLink = (url) => {
    if (!url) return;
    if (url.startsWith("#")) {
      const body = url.slice(1);
      const [sh, ref] = body.includes("!") ? body.split("!") : [null, body];
      const i = sh ? doc.parts.findIndex((x) => x.name === sh) : part;
      const m = String(ref || "A1").toUpperCase().match(/^\$?([A-Z]{1,2})\$?(\d+)$/);
      if (i >= 0) setPart(i);
      if (m) { let c = 0; for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
        setAt((Number(m[2]) - 1) + ":" + (c - 1)); setTo(null); }
      say((sh ? sh + "!" : "") + (ref || "A1") + " 로 갔습니다.");
      return;
    }
    window.open(url, "_blank", "noopener");
    say(url + " 를 새 창으로 열었습니다.");
  };
  const openLink = () => {
    if (!at) { say("칸을 먼저 고르세요.", true); return; }
    const cur = linkOf(at);
    const kind = !cur ? "file" : cur.startsWith("mailto:") ? "mail" : cur.startsWith("#새문서:") ? "new"
      : cur.startsWith("#") ? "here" : "file";
    setLinkAsk({ text: String(textOf(at) ?? ""), addr: kind === "file" ? cur || "" : "",
      kind, tip: notes[at] || "" });
  };
  useEffect(() => { linkRef.current = openLink; });
  const putLink = ({ url, text, tip }) => {
    if (!url) { say("주소를 적으세요.", true); return; }
    snap();
    setText(at, text || url, false);
    setStyle({ color: "#0563C1", underline: true });
    addOp("link", { text: url });
    if (tip) setNotes((n) => ({ ...n, [at]: tip }));
    setLinkAsk(null);
    say("하이퍼링크를 넣었습니다 — " + url);
  };
  const shapeClip = useRef([]);                          // 도형 오려두기 칸
  const saveRef = useRef(null), undoRef = useRef(null), redoRef = useRef(null), delShapeRef = useRef(null);
  const recalcRef = useRef(null);
  const findRef = useRef(null), linkRef = useRef(null);
  const [lastColor, setLastColor] = useState({ fill: SHAPE_FILL, edge: SHAPE_EDGE, tfill: "#C00000", tedge: SHAPE_EDGE });
  const addShape = (kind) => {
    if (!SHAPES[kind]) { say("모르는 도형입니다.", true); return; }
    setPending(kind);
    setSelShape([]);
    say(SHAPES[kind].t + " — 시트 위에서 끌어 크기를 정하세요.");
  };
  /* 끌기를 마치면 그 자리에 그 크기로 그린다 */
  const drawShape = (r) => {
    const kind = pending;
    setPending(null);
    if (!kind) return;
    const id = "s" + Date.now() + Math.floor(Math.random() * 1000);
    setShapes((old) => [...old, { id, kind, ...r,
      fill: kind === "textBox" ? "#ffffff" : SHAPE_FILL,
      edge: SHAPE_EDGE, rot: 0, z: nextZ() }]);
    setSelShape([id]);
    say(SHAPES[kind]?.t + " 을(를) 그렸습니다 — 두 번 누르면 글자를 넣습니다.");
  };
  /** 고른 도형에만 적용 */
  const onSel = (fn, msg) => {
    if (!selShape.length) { say("도형을 먼저 고르세요.", true); return; }
    setShapes((old) => old.map((s2) => (selShape.includes(s2.id) ? fn(s2, old) : s2)));
    if (msg) say(msg);
  };
  const zMove = (how) => {
    if (!selShape.length) { say("도형을 먼저 고르세요.", true); return; }
    const top = shapes.reduce((m, s2) => Math.max(m, s2.z), 0);
    const low = shapes.reduce((m, s2) => Math.min(m, s2.z), 0);
    setShapes((old) => old.map((s2) => {
      if (!selShape.includes(s2.id)) return s2;
      const z = how === "fwd" ? s2.z + 1.5 : how === "back" ? s2.z - 1.5
              : how === "front" ? top + 1 : low - 1;
      return { ...s2, z };
    }));
    say({ fwd: "앞으로 가져왔습니다.", back: "뒤로 보냈습니다.",
          front: "맨 앞으로 가져왔습니다.", bottom: "맨 뒤로 보냈습니다." }[how]);
  };
  const alignObj = (how) => {
    if (selShape.length < 1) { say("도형을 먼저 고르세요.", true); return; }
    const got = shapes.filter((s2) => selShape.includes(s2.id));
    const l = Math.min(...got.map((q) => q.x)), r = Math.max(...got.map((q) => q.x + q.w));
    const t = Math.min(...got.map((q) => q.y)), b = Math.max(...got.map((q) => q.y + q.h));
    onSel((q) => ({ ...q,
      x: how === "L" ? l : how === "R" ? r - q.w : how === "C" ? (l + r) / 2 - q.w / 2 : q.x,
      y: how === "T" ? t : how === "B" ? b - q.h : how === "M" ? (t + b) / 2 - q.h / 2 : q.y }),
      "맞췄습니다.");
  };
  const spreadObj = (axis) => {
    const got = shapes.filter((s2) => selShape.includes(s2.id))
      .sort((a2, b2) => (axis === "H" ? a2.x - b2.x : a2.y - b2.y));
    if (got.length < 3) { say("세 개 이상 골라야 간격을 고를 수 있습니다.", true); return; }
    const first = got[0], last = got[got.length - 1];
    const span = axis === "H" ? last.x - first.x : last.y - first.y;
    const step = span / (got.length - 1);
    const spot = {};
    got.forEach((q, i) => { spot[q.id] = (axis === "H" ? first.x : first.y) + step * i; });
    setShapes((old) => old.map((q) => (spot[q.id] === undefined ? q
      : axis === "H" ? { ...q, x: spot[q.id] } : { ...q, y: spot[q.id] })));
    say("간격을 같게 했습니다.");
  };
  const groupObj = (join) => {
    if (selShape.length < (join ? 2 : 1)) { say(join ? "두 개 이상 고르세요." : "그룹을 고르세요.", true); return; }
    const g = join ? "g" + Date.now() : null;
    onSel((q) => ({ ...q, g }), join ? "묶었습니다 — 하나처럼 움직입니다." : "묶음을 풀었습니다.");
  };
  /* 묶인 도형은 하나만 골라도 같은 묶음이 모두 딸려 온다 */
  const pickShapes = (ids) => {
    const gs = new Set(shapes.filter((q) => ids.includes(q.id) && q.g).map((q) => q.g));
    setSelShape(shapes.filter((q) => ids.includes(q.id) || (q.g && gs.has(q.g))).map((q) => q.id));
  };
  /* 도형을 고른 채 Delete 를 누르면 지운다 — 엑셀과 같다 */
  useEffect(() => {
    if (!selShape.length) return;
    const on = (e) => {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;   /* 칸을 지우는 중이면 건드리지 않는다 */
      e.preventDefault();
      setShapes((old) => old.filter((q) => !selShape.includes(q.id)));
      setSelShape([]);
      say("도형을 지웠습니다.");
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [selShape]);

  /** 도형 → 저장용 명령. 자리·크기(%)를 행·열로 바꿔 보낸다 */
  /** 연필로 지나간 칸에 테두리를 두른다 */
  const paintBorder = (a2) => {
    const kind = { "1": "all", "2": "thickOutside", "3": "doubleBottom" }[bdPen.style] || "all";
    setStyles((m) => ({ ...m, [key(a2)]: { ...(m[key(a2)] || {}), border: kind, bdColor: bdPen.color } }));
  };

  /** 칸에 넣은 그림을 놓인 자리의 칸에 맞춘다 — 끌어서 다른 칸으로 옮길 수 있다 */
  const snapToCell = (sid) => {
    const one = shapes.find((q) => q.id === sid);
    if (!one || !one.inCell) return;
    const stage = grid.current?.closest(".oe-stage");
    if (!stage) return;
    const g = stage.getBoundingClientRect();
    const cx = g.left + ((one.x + one.w / 2) / 100) * g.width;
    const cy = g.top + ((one.y + one.h / 2) / 100) * g.height;
    let hit = null;
    grid.current.querySelectorAll("td[data-at]").forEach((td) => {
      const t = td.getBoundingClientRect();
      if (cx >= t.left && cx < t.right && cy >= t.top && cy < t.bottom) hit = td;
    });
    if (!hit) return;
    const t = hit.getBoundingClientRect();
    const box = { x: ((t.left - g.left) / g.width) * 100, y: ((t.top - g.top) / g.height) * 100,
      w: (t.width / g.width) * 100, h: (t.height / g.height) * 100 };
    setShapes((old) => old.map((q) => (q.id === sid ? { ...q, ...box } : q)));
    say(hit.getAttribute("data-at") + " 칸으로 옮겼습니다.");
  };

  /* ── 오른쪽 단추 메뉴 — 엑셀처럼 칸과 도형에서 다르게 나온다 ── */
  const headPick = useRef(null);                        // 오른쪽 단추를 누른 머리글
  const HEAD_COMMON = [
    { i: "✂", t: "잘라내기", act: "cut" },
    { i: "⧉", t: "복사", act: "copy" },
    { i: "📋", t: "붙여넣기", act: "paste" },
    { i: "🖌", t: "선택하여 붙여넣기…", act: "pasteSpecial" },
    { sep: true },
  ];
  const FILLOPT_MENU = [
    { i: "⧉", t: "셀 복사", act: "fillOptCopy" },
    { i: "↕", t: "연속 데이터 채우기", act: "fillOptSeries" },
    { i: "🎨", t: "서식만 채우기", act: "fillOptFormats" },
    { i: "▢", t: "서식 없이 채우기", act: "fillOptNoFormat" },
  ];
  const COL_MENU = [...HEAD_COMMON,
    { i: "⊞", t: "삽입", act: "insertColHere" },
    { i: "⊟", t: "삭제", act: "deleteColHere" },
    { i: "⌫", t: "내용 지우기", act: "clearContents" },
    { sep: true },
    { i: "⚙", t: "셀 서식…", act: "cellFmt" },
    { i: "↔", t: "열 너비…", act: "colWidthHere" },
    { i: "👁", t: "숨기기", act: "hideColHere" },
    { i: "👁", t: "숨기기 취소", act: "unhideCol" },
  ];
  const ROW_MENU = [...HEAD_COMMON,
    { i: "⊞", t: "삽입", act: "insertRowHere" },
    { i: "⊟", t: "삭제", act: "deleteRowHere" },
    { i: "⌫", t: "내용 지우기", act: "clearContents" },
    { sep: true },
    { i: "⚙", t: "셀 서식…", act: "cellFmt" },
    { i: "↕", t: "행 높이…", act: "rowHeightHere" },
    { i: "👁", t: "숨기기", act: "hideRowHere" },
    { i: "👁", t: "숨기기 취소", act: "unhideRow" },
  ];
  /* 엑셀 2021 의 칸 오른쪽 단추 메뉴 차례 그대로 */
  const CELL_MENU = [
    { i: "✂", t: "잘라내기", act: "cut" },
    { i: "⧉", t: "복사", act: "copy" },
    { i: "📋", t: "붙여넣기 옵션:", act: "paste" },
    { i: "🖌", t: "선택하여 붙여넣기…", act: "pasteSpecial" },
    { sep: true },
    { i: "🔍", t: "스마트 조회", act: "lookup" },
    { sep: true },
    { i: "⊞", t: "삽입…", act: "insertAsk" },
    { i: "⊟", t: "삭제…", act: "deleteAsk" },
    { i: "⌫", t: "내용 지우기", act: "clearContents" },
    { sep: true },
    { i: "⚡", t: "빠른 분석", act: "cond" },
    { i: "▽", t: "필터", sub: [
      { i: "▽", t: "필터 적용/해제", act: "filter" },
      { i: "✖", t: "필터 지우기", act: "filterOff" },
    ] },
    { i: "⇅", t: "정렬", sub: [
      { i: "↓", t: "오름차순 정렬", act: "sortAsc" },
      { i: "↑", t: "내림차순 정렬", act: "sortDesc" },
    ] },
    { sep: true },
    { i: "▦", t: "표/범위에서 데이터 가져오기…", act: "tableIns" },
    { i: "✎", t: "메모 삽입", act: "note" },
    { sep: true },
    { i: "⚙", t: "셀 서식…", act: "cellFmt" },
    { i: "▾", t: "드롭다운 목록에서 선택…", act: "pickFromList" },
    { i: "내천", t: "윗주 필드 표시", act: "ruby" },
    { i: "🏷", t: "이름 정의…", act: "defineName" },
    { i: "⛓", t: "링크…", act: "link" },
  ];
  const SHAPE_MENU = [
    { i: "✂", t: "잘라내기", act: "shapeCut" },
    { i: "⧉", t: "복사", act: "shapeCopy" },
    { i: "📋", t: "붙여넣기", act: "shapePaste" },
    { sep: true },
    { i: "✎", t: "텍스트 편집", act: "shapeText" },
    { i: "◈", t: "도형 모양 변경", sub: MENUS.shapeEdit[0].sub },
    { sep: true },
    { i: "⬆", t: "맨 앞으로 가져오기", act: "objFront" },
    { i: "⬇", t: "맨 뒤로 보내기", act: "objBottom" },
    { i: "⧉", t: "그룹화", act: "objGroupDo" },
    { sep: true },
    { i: "🎨", t: "도형 채우기", act: "shapeFill" },
    { i: "✏", t: "도형 윤곽선", act: "shapeLine" },
    { i: "♿", t: "대체 텍스트 보기…", act: "altText" },
    { i: "✖", t: "삭제", act: "shapeDel" },
  ];
  const openCtx = (e, items) => {
    e.preventDefault();
    /* 화면 아래·오른쪽으로 넘치면 접어 올린다 — 안 그러면 끝 항목을 못 누른다 */
    /* 엑셀처럼 꾸밈 막대가 위에 붙으므로 그 높이도 센다 */
    const h = items.reduce((n, it) => n + (it.sep ? 9 : 30), isExcel ? 62 : 16);
    const w = 270;
    const x = Math.max(4, Math.min(e.clientX, window.innerWidth - w));
    const y = Math.max(4, Math.min(e.clientY, window.innerHeight - h - 8));
    setCtx({ x, y, items });
  };

  const shapeOps = () => shapes.map((q) => {
    const row = Math.max(0, Math.round((q.y / 100) * showRows));
    const col = Math.max(0, Math.round((q.x / 100) * showCols));
    const rows = Math.max(1, Math.round((q.h / 100) * showRows));
    const cols = Math.max(1, Math.round((q.w / 100) * showCols));
    /* 그림은 도형이 아니라 그림 지시로 보낸다 */
    if (q.kind === "pic") return { sheet: part, op: "picture", row, col, rows, cols,
      text: q.src, num: null, flag: null };
    /* 텍스트 상자는 글자가 든 네모로 저장한다 */
    if (q.kind === "textBox") return { sheet: part, op: "shapeObj", row, col, rows, cols,
      text: "TEXT_BOX|" + String(q.fill || "FFFFFF").replace("#", "")
        + "|" + String(q.edge || "1B4EA8").replace("#", "") + "|" + (q.text || ""),
      num: q.rot, flag: null };
    return { sheet: part, op: "shapeObj", row, col, rows, cols,
      /* 모양|채우기|윤곽선|글자 — 글자를 빼먹으면 저장 뒤 빈 도형이 된다 */
      text: (SHAPES[q.kind]?.poi || "RECT") + "|" + String(q.fill || "9BC0EF").replace("#", "")
        + "|" + String(q.edge || "1B4EA8").replace("#", "") + "|" + (q.text || ""),
      num: q.rot, flag: null };
  });

  /* 단축키가 부를 수 있게 늘 최신 것을 가리켜 둔다 */
  useEffect(() => { undoRef.current = undo; redoRef.current = redo; });
  useEffect(() => {
    delShapeRef.current = () => {
      if (!selShape.length) return false;
      setShapes((old) => old.filter((q) => !selShape.includes(q.id)));
      setSelShape([]); say("도형을 지웠습니다.");
      return true;
    };
  });
  const save = async () => {
    if (!changed) { say("바꾼 것이 없습니다."); return; }
    setBusy(true);
    try {
      /* 만든 표도 파일에 남겨야 한다 — 안 보내면 다시 열 때 필터 단추가 사라진다 */
      const savedTables = doc.parts[part]?.tables || [];
      const tableOps = tables.filter((t) => t.sheet === part && !savedTables.some((saved) =>
        saved.row === t.r1 && saved.col === t.c1 &&
        saved.rows === t.r2 - t.r1 + 1 && saved.cols === t.c2 - t.c1 + 1
      )).map((t) => ({
        sheet: t.sheet, op: "table", row: t.r1, col: t.c1,
        rows: t.r2 - t.r1 + 1, cols: t.c2 - t.c1 + 1,
        text: t.name, num: null, flag: null }));
      /* 워드는 문단 안의 글자 조각을 화면에서 읽어 보낸다 —
         「전산팀」만 굵게 한 것을 지키려면 글자만으로는 모자란다 */
      const wordRuns = doc.type === "word" ? collectRuns() : null;
      const r = await api.post(`/api/doc/${id}/edit`,
        { changes: edits, styles, ops: [...ops, ...shapeOps(), ...tableOps], runs: wordRuns });
      say(`${r.changed}군데 저장했습니다. 원본 형식 그대로입니다.`);
      setEdits({}); setStyles({}); setOps([]); setShapes([]); setSelShape([]); setTables([]);
      setWordDirty(0); paraRefs.current = {}; touchedParas.current = new Set();
      past.current = []; future.current = [];
      const fresh = await api.get(`/api/doc/${id}/edit`);
      const activeName = ops.findLast((op) => op.sheet === part && op.op === "renameSheet")?.text ?? doc.parts[part]?.name;
      const active = fresh.parts.findIndex((sheet) => sheet.name === activeName && sheet.visibility !== "HIDDEN" && sheet.visibility !== "VERY_HIDDEN");
      if (isExcel) setPart(active >= 0 ? active : Math.max(0, fresh.parts.findIndex((sheet) => !sheet.visibility || sheet.visibility === "VISIBLE")));
      setDoc(fresh); setTheme(fresh.theme || null);
    } catch (e) {
      /* 무슨 일인지 모르면 고칠 수가 없다 — 빈 말 대신 까닭을 적는다 */
      say("저장하지 못했습니다 — " + (e?.message || e?.name || String(e)), true);
      console.error("저장 실패", e);
    }
    setBusy(false);
  };
  useEffect(() => { saveRef.current = save; recalcRef.current = recalcAll; });

  /* ── 어디에 있든 듣는 단축키 — 엑셀과 같게 ── */
  useEffect(() => {
    const on = (e) => {
      /* 칸에서 이미 받은 키는 여기서 또 받지 않는다 — 안 그러면 Ctrl+Z 가 두 단계씩 되돌아간다 */
      if (e.defaultPrevented) return;
      const ctrl = e.ctrlKey || e.metaKey;
      /* 도형을 고른 채 Delete — 엑셀처럼 그 도형을 지운다 */
      if (!ctrl && (e.key === "Delete" || e.key === "Backspace")) {
        const tag = (e.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;
        if (delShapeRef.current?.()) e.preventDefault();
        return;
      }
      if (!ctrl) return;
      const k = e.key.toLowerCase();
      if (k === "s") { e.preventDefault(); saveRef.current?.(); return; }
      if (e.key === "F9") { e.preventDefault(); recalcRef.current?.(); return; }
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undoRef.current?.(); return; }
      if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redoRef.current?.(); return; }
      if (k === "f") { e.preventDefault(); findRef.current?.("find"); return; }
      if (k === "h") { e.preventDefault(); findRef.current?.("rep"); return; }
      if (k === "k") { e.preventDefault(); linkRef.current?.(); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  /* ── 키보드 ── */
  const focusCell = (a) => requestAnimationFrame(() => {
    const el = grid.current?.querySelector(`[data-at="${a}"] input`);
    if (el) { el.focus(); el.select(); }
  });
  const move = (dr, dc, grow) => {
    if (!at || !isExcel) return;
    const base = grow ? (to || at) : at;
    const [r, c] = rc(base);
    const nr = Math.max(0, Math.min(showRows - 1, r + dr));
    const nc = Math.max(0, Math.min(showCols - 1, c + dc));
    const a = nr + ":" + nc;
    if (grow) setTo(a);
    else { setAt(a); setTo(null); focusCell(a); }
  };
  /* 값이 이어지는 끝 칸으로 건너뛴다 — 엑셀 Ctrl+방향키 */
  const edgeOf = (r, c, dr, dc) => {
    const has = (rr, cc) => String(textOf(rr + ":" + cc) ?? "").trim() !== "";
    let r2 = r, c2 = c;
    const inSheet = (rr, cc) => rr >= 0 && rr < showRows && cc >= 0 && cc < showCols;
    if (!inSheet(r + dr, c + dc)) return [r, c];
    if (has(r + dr, c + dc)) {
      while (inSheet(r2 + dr, c2 + dc) && has(r2 + dr, c2 + dc)) { r2 += dr; c2 += dc; }
    } else {
      while (inSheet(r2 + dr, c2 + dc) && !has(r2 + dr, c2 + dc)) { r2 += dr; c2 += dc; }
    }
    return [r2, c2];
  };
  const lastUsed = () => {
    let r = 0, c = 0;
    for (const a of Object.keys(cellMap)) { const [rr, cc] = rc(a); if (rr > r) r = rr; if (cc > c) c = cc; }
    return [r, c];
  };
  const goTo = (r, c, grow) => {
    const a = Math.max(0, Math.min(showRows - 1, r)) + ":" + Math.max(0, Math.min(showCols - 1, c));
    if (grow) setTo(a); else { setAt(a); setTo(null); focusCell(a); }
  };
  /**
   * 워드 단축키.
   *
   * 워드를 오래 쓴 사람은 리본보다 손에 익은 키를 먼저 누른다.
   * Ctrl+B 조차 안 먹으면 리본이 아무리 맞아도 못 쓴다.
   *
   * 브라우저가 먼저 가져가는 키(Ctrl+K·F·S·D·P)는 가로채서 우리가 쓴다.
   */
  const wordKey = (e) => {
    const k = e.key, ctrl = e.ctrlKey || e.metaKey, shift = e.shiftKey, alt = e.altKey;
    const low = k.length === 1 ? k.toLowerCase() : k;
    const go = (fn) => { e.preventDefault(); e.stopPropagation(); fn(); };

    /* 표 안에서 Tab — 다음 칸으로. 워드에서 표를 채울 때 제일 많이 쓰는 키다 */
    if (k === "Tab" && at && at.startsWith("t:")) return go(() => hopCell(shift ? -1 : 1));
    /* Ctrl+Enter — 이 문단부터 새 쪽 */
    if (ctrl && k === "Enter") return go(() => { setStyle({ pageBreakBefore: true }); say("새 쪽에서 시작합니다."); });
    /* Alt+Shift+↑/↓ — 문단을 위아래로 옮긴다 */
    if (alt && shift && (k === "ArrowUp" || k === "ArrowDown")) return go(() => moveParaBy(k === "ArrowUp" ? -1 : 1));

    /* F4 — 마지막으로 건 꾸밈을 다시 */
    if (k === "F4" && !ctrl) {
      if (lastStyle.current) go(() => { setStyle(lastStyle.current); say("마지막 꾸밈을 다시 걸었습니다."); });
      return;
    }
    if (k === "F3" && shift) return go(() => ACT["case:toggle"]());

    if (!ctrl) return;

    /* 글자 꾸밈 */
    if (!shift && !alt && low === "b") return go(() => toggle("bold"));
    if (!shift && !alt && low === "i") return go(() => toggle("italic"));
    if (!shift && !alt && low === "u") return go(() => toggle("underline"));
    if (shift && low === "d") return go(() => toggle("underline"));
    if (shift && low === "w") return go(() => toggle("underline"));
    if (shift && low === "x") return go(() => toggle("strike"));
    if (shift && (k === "+" || k === "=")) return go(() => ACT.supText());
    if (!shift && k === "=") return go(() => ACT.subText());
    if (shift && (k === ">" || k === ".")) return go(() => ACT.grow());
    if (shift && (k === "<" || k === ",")) return go(() => ACT.shrink());
    if (k === "]") return go(() => ACT.grow());
    if (k === "[") return go(() => ACT.shrink());
    if (k === " " || k === "Spacebar") return go(() => ACT.clearFmt());

    /* 문단 꾸밈 */
    if (!shift && !alt && low === "e") return go(() => ACT.alignC());
    if (!shift && !alt && low === "l") return go(() => ACT.alignL());
    if (!shift && !alt && low === "r") return go(() => ACT.alignR());
    if (!shift && !alt && low === "j") return go(() => ACT.alignJ());
    /* 줄 간격. Alt 를 같이 누른 것은 제목 스타일이라 여기서 가로채면 안 된다 */
    if (!shift && !alt && k === "1") return go(() => ACT["ls:1"]());
    if (!shift && !alt && k === "2") return go(() => ACT["ls:2"]());
    if (!shift && !alt && k === "5") return go(() => ACT["ls:1.5"]());
    if (!shift && !alt && low === "m") return go(() => ACT.indentInc());
    if (shift && low === "m") return go(() => ACT.indentDec());
    if (!shift && !alt && low === "q") return go(() => setStyle({ align: "left", indent: 0, lineSpacing: 1 }));
    if (shift && k === "8") return go(() => ACT.showMarks());
    if (shift && low === "l") return go(() => ACT["bul:•"]());

    /* 스타일 */
    if (shift && low === "n") return go(() => ACT["sty:none"]());
    if (alt && k === "1") return go(() => ACT["sty:Heading1"]());
    if (alt && k === "2") return go(() => ACT["sty:Heading2"]());
    if (alt && k === "3") return go(() => ACT["sty:Heading3"]());

    /* 넣기·찾기·저장 */
    if (!shift && !alt && low === "k") return go(() => ACT.link());
    if (!shift && !alt && low === "f") return go(() => ACT.find());
    if (!shift && !alt && low === "h") return go(() => ACT.find());
    if (!shift && !alt && low === "s") return go(() => save());
    if (!shift && !alt && low === "p") return go(() => ACT.print());
    if (alt && low === "m") return go(() => ACT.note());
    if (alt && low === "f") return go(() => ACT.footnote());
    if (alt && low === "d") return go(() => ACT.endnote());
    if (shift && low === "e") return go(() => ACT.trackChanges());
    /* 서식 복사·붙여넣기 — 새 워드는 Ctrl+Alt+C/V, 옛 워드는 Ctrl+Shift+C/V 였다. 둘 다 받는다 */
    if ((alt || shift) && low === "c") return go(() => copyStyle());
    if ((alt || shift) && low === "v") return go(() => pasteStyle());
  };

  /** 표 안에서 옆 칸으로 — Tab 키 */
  const hopCell = (d2) => {
    if (!at || !at.startsWith("t:")) return;
    const list = (p?.cells || []).filter((c) => c.at.startsWith("t:" + at.split(":")[1] + ":"))
      .map((c) => c.at);
    const i = list.indexOf(at);
    if (i < 0) return;
    const next = list[(i + d2 + list.length) % list.length];
    setAt(next);
    const el = paraRefs.current[next];
    if (el) { el.focus(); window.getSelection()?.selectAllChildren(el); }
  };

  /** 문단을 위아래로 옮긴다 — 글자와 꾸밈을 함께 맞바꾼다 */
  const moveParaBy = (d2) => {
    if (!at || !at.startsWith("p:")) { say("문단을 고르세요.", true); return; }
    const list = (p?.cells || []).filter((c) => c.at.startsWith("p:")).map((c) => c.at);
    const i = list.indexOf(at);
    const j = i + d2;
    if (i < 0 || j < 0 || j >= list.length) { say("더 옮길 데가 없습니다."); return; }
    const a2 = at, b2 = list[j];
    const ta = textOf(a2), tb = textOf(b2);
    const sa = { ...styleOf(a2) }, sb = { ...styleOf(b2) };
    snap();
    setText(a2, tb, false); setText(b2, ta, false);
    setStyles((x) => ({ ...x, [key(a2)]: sb, [key(b2)]: sa }));
    touchPara(a2); touchPara(b2);
    setAt(b2);
    say("문단을 옮겼습니다.");
  };

  /* F4 로 다시 걸 수 있게 마지막 꾸밈을 기억해 둔다 */
  const lastStyle = useRef(null);

  const onKey = (e) => {
    if (!isExcel) return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    /* Ctrl+1 셀 서식 · Ctrl+A 전체 · Ctrl+Home/End · Ctrl+방향키 끝으로 */
    if (ctrl && !e.shiftKey && k === "1") { e.preventDefault(); setCellFmtAsk(true); return; }
    if (ctrl && (k === "a" || k === "A")) { e.preventDefault();
      setAt("0:0"); setTo((showRows - 1) + ":" + (showCols - 1)); say("시트 전체를 골랐습니다."); return; }
    if (ctrl && k === "Home") { e.preventDefault(); goTo(0, 0, e.shiftKey); return; }
    if (ctrl && k === "End") { e.preventDefault(); const [lr, lc] = lastUsed(); goTo(lr, lc, e.shiftKey); return; }
    if (ctrl && k.startsWith("Arrow") && at) {
      const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
      if (d) { e.preventDefault();
        const [r, c] = rc(e.shiftKey ? (to || at) : at);
        const [nr, nc] = edgeOf(r, c, d[0], d[1]);
        goTo(nr, nc, e.shiftKey); return; }
    }
    if (k === "Escape" && bdMode) { setBdMode(false); say("테두리 그리기를 껐습니다."); return; }
    /* 꾸밈 */
    if (ctrl && !e.shiftKey && (k === "b" || k === "B")) { e.preventDefault(); setStyle({ bold: !cur.bold }); return; }
    if (ctrl && !e.shiftKey && (k === "i" || k === "I")) { e.preventDefault(); setStyle({ italic: !cur.italic }); return; }
    if (ctrl && !e.shiftKey && (k === "u" || k === "U")) { e.preventDefault(); setStyle({ underline: !cur.underline }); return; }
    if (ctrl && k === "5") { e.preventDefault(); setStyle({ strike: !cur.strike }); return; }
    /* 표시 형식 — 엑셀의 Ctrl+Shift+1 · 4 · 5 */
    if (ctrl && e.shiftKey && (k === "!" || k === "1")) { e.preventDefault(); quickFmt("#,##0"); return; }
    if (ctrl && e.shiftKey && (k === "$" || k === "4")) { e.preventDefault(); quickFmt("₩#,##0"); return; }
    if (ctrl && e.shiftKey && (k === "%" || k === "5")) { e.preventDefault(); quickFmt("0%"); return; }
    /* 채우기 · 합계 · 오늘 */
    if (e.altKey && (k === "=" || k === "Equal")) { e.preventDefault(); autoSum(); return; }
    if (ctrl && !e.shiftKey && (k === "d" || k === "D")) { e.preventDefault(); fillFrom("down"); return; }
    if (ctrl && !e.shiftKey && (k === "r" || k === "R")) { e.preventDefault(); fillFrom("right"); return; }
    if (ctrl && (k === ";" || k === "Semicolon")) {
      e.preventDefault();
      const d = new Date();
      const now = e.shiftKey
        ? String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")
        : d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      if (at) { snap(); setText(at, now, false); say(now + " 을(를) 넣었습니다."); }
      return;
    }
    /* 줄·칸 통째로 고르기 */
    if (ctrl && !e.shiftKey && (k === " " || k === "Spacebar")) {
      e.preventDefault();
      if (at) { const b = rangeBox(); setAt("0:" + b.c1); setTo((showRows - 1) + ":" + b.c2); say("열 전체를 골랐습니다."); }
      return;
    }
    if (!ctrl && e.shiftKey && (k === " " || k === "Spacebar")) {
      e.preventDefault();
      if (at) { const b = rangeBox(); setAt(b.r1 + ":0"); setTo(b.r2 + ":" + (showCols - 1)); say("행 전체를 골랐습니다."); }
      return;
    }
    /* 시트 넘기기 */
    if (ctrl && (k === "PageDown" || k === "PageUp")) {
      e.preventDefault();
      const last = (doc?.parts || []).length - 1;
      const next = Math.max(0, Math.min(last, part + (k === "PageDown" ? 1 : -1)));
      if (next !== part) selectSheet(next);
      return;
    }
    /* 이동 */
    if (k === "F5" || (ctrl && (k === "g" || k === "G"))) { e.preventDefault(); goToAsk(); return; }
    if (ctrl && (k === "z" || k === "Z")) { e.preventDefault(); undo(); return; }
    if (ctrl && (k === "y" || k === "Y")) { e.preventDefault(); redo(); return; }
    if (ctrl && (k === "c" || k === "C")) { e.preventDefault(); onCopy(false); return; }
    if (ctrl && (k === "x" || k === "X")) { e.preventDefault(); onCopy(true); return; }
    if (ctrl && (k === "v" || k === "V")) { return; }      // onPaste 가 받는다
    if (k === "F4" && at) {
      const t0 = String(textOf(at) ?? "");
      if (t0.startsWith("=")) {
        e.preventDefault();
        const el = grid.current?.querySelector('[data-at="' + at + '"] input');
        const got = toggleAbs(t0, el ? (el.selectionStart ?? t0.length) : t0.length);
        if (got) {
          setEditAt(at); setText(at, got.text, false);
          requestAnimationFrame(() => { try { el.setSelectionRange(got.pos, got.pos); } catch { /* 커서 자리 못 잡아도 글은 바뀐다 */ } });
        }
        return;
      }
    }
    if (k === "F9") { e.preventDefault(); recalcAll(); return; }
    if (k === "F2") { setEditAt(at); return; }
    if (k === "Escape" && editAt) { setEditAt(null); return; }
    if (k === "Enter") { e.preventDefault(); refPick.current = null; setEditAt(null); if (at) checkValid(at); move(e.shiftKey ? -1 : 1, 0); }
    else if (k === "Tab") { e.preventDefault(); setEditAt(null); move(0, e.shiftKey ? -1 : 1); }
    else if (k.startsWith("Arrow") && (ctrl || e.shiftKey)) {
      e.preventDefault();
      const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
      if (d) move(d[0], d[1], e.shiftKey);
    } else if (k === "Delete" && range.length > 1) {
      e.preventDefault(); snap();
      setEdits((x) => { const n = { ...x }; for (const a of range) n[key(a)] = ""; return n; });
    }
  };

  if (!doc) {
    return (
      <div className="card doc-edit" ref={card} style={(holdH || minH) ? { minHeight: holdH || minH } : undefined}>
        <h3>{name}<button className="b sm" style={{ float: "right" }} onClick={onClose}>닫기</button></h3>
        <p className={"msg" + (bad ? " bad" : "")}>{msg || "여는 중…"}</p>
      </div>
    );
  }

  const cur = at ? styleOf(at) : {};
  /* 리본 — 도형을 고르고 있으면 엑셀처럼 「도형 서식」 탭이 하나 더 붙는다 */
  const base = isExcel ? EXCEL_RIBBON
    : doc.type === "word" ? WORD_RIBBON
    : doc.type === "slides" ? PPT_RIBBON
    : DOC_RIBBON;
  /* 도형을 고르면 「도형 서식」, 표 안에 있으면 표 탭이 붙는다.
     워드는 탭이 둘(테이블 디자인·표 레이아웃)이고 엑셀과 안이 전혀 다르다 */
  const inWordTable = doc.type === "word" && at && at.startsWith("t:");
  const spec = [...base,
    ...(selShape.length ? [SHAPE_TAB] : []),
    ...(inWordTable ? [WORD_TABLE_DESIGN, WORD_TABLE_LAYOUT] : []),
    ...(!inWordTable && curTable ? [TABLE_TAB] : [])];

  /* 단추 하나가 눌렸을 때 */
  /** 복사한 범위를 PNG 로 그려 그림으로 넣는다. 연결된 그림이면 원본 범위도 같이 적는다 */
  const pastePicture = (linked) => {
    if (!clipRich.current || !clipFrom.current || !at) { say("먼저 복사하세요.", true); return; }
    const grid = clipRich.current;
    const rows = grid.length, cols = Math.max(...grid.map((r) => (r || []).length));
    const CW = 150, CH = 28, S = 2;                 /* S = 또렷하게 두 배로 그린다 */
    const cv = document.createElement("canvas");
    cv.width = cols * CW * S; cv.height = rows * CH * S;
    const g = cv.getContext("2d");
    g.scale(S, S);
    g.fillStyle = "#fff"; g.fillRect(0, 0, cols * CW, rows * CH);
    for (let i = 0; i < rows; i++) {
      for (let k = 0; k < cols; k++) {
        const cell = (grid[i] || [])[k];
        const x = k * CW, y = i * CH;
        const st = cell?.style || {};
        if (st.fill && st.fill !== "none") { g.fillStyle = realColor(st.fill, theme); g.fillRect(x, y, CW, CH); }
        g.strokeStyle = "#d8dde3"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, CW, CH);
        if (!cell) continue;
        g.fillStyle = st.color && st.color !== "none" ? realColor(st.color, theme) : "#20262e";
        const weight = st.bold ? "bold " : "";
        const italic = st.italic ? "italic " : "";
        g.font = italic + weight + Math.round((st.size || 11) * 1.25) + "px " + (theme?.minor || "맑은 고딕") + ", sans-serif";
        g.textBaseline = "middle";
        const txt = String(cell.text ?? "");
        const w = g.measureText(txt).width;
        const ax = st.align === "center" ? x + (CW - w) / 2 : st.align === "right" ? x + CW - w - 6 : x + 6;
        g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip();
        g.fillText(txt, ax, y + CH / 2); g.restore();
      }
    }
    const [sr, sc] = clipFrom.current;
    const ref = (p?.name || "Sheet1") + "!$" + colName(sc) + "$" + (sr + 1)
      + ":$" + colName(sc + cols - 1) + "$" + (sr + rows);
    const url = cv.toDataURL("image/png");
    addOp("picture", { text: (linked ? ref + " " : "") + url, rows, cols });
    say(linked ? "원본을 가리키는 연결된 그림으로 붙여넣습니다." : "복사한 범위를 그림으로 붙여넣습니다.");
  };

  const ACT = {
    /* ── 삽입 탭에서 새로 살린 것들 ── */
    /** 엑셀의 텍스트 상자 — 칸과 상관없이 떠 있는 글상자 */
    textBox: () => {
      askText("텍스트 상자", "넣을 글(T):", "글상자", (t) => ACT.textBoxGo(t));
    },
    textBoxGo: (t) => {
      if (t == null) return;
      const id = "t" + Date.now();
      setShapes((old) => [...old, { id, kind: "textBox", text: t, x: 32, y: 20, w: 20, h: 8,
        fill: "#FFFFFF", edge: "#1B4EA8", rot: 0, z: nextZ() }]);
      setSelShape([id]);
      say("텍스트 상자를 넣었습니다 — 끌어 옮기고 모서리로 크기를 바꿉니다.");
    },
    /** 아이콘 — 도형 중에서 고르게 한다(스톡 아이콘 묶음은 이 데모에 없다) */
    iconPick: () => {
      askBox("아이콘", [{ k: "v", label: "", type: "radio", value: "star5",
        options: [["star5", "별"], ["arrow", "화살표"], ["plus", "더하기"], ["callout", "말풍선"]] }],
        (v) => addShape(v.v));
    },
    /** SmartArt — 고른 칸들을 순서도 도형으로 늘어놓는다 */
    smartArt: () => {
      if (range.length < 2) { say("글자가 든 칸을 두 개 이상 고르세요.", true); return; }
      const texts = range.map((a) => String(textOf(a))).filter(Boolean).slice(0, 6);
      if (!texts.length) { say("고른 칸에 글자가 없습니다.", true); return; }
      const made = texts.map((t, i) => ({ id: "a" + Date.now() + i, kind: "textBox", text: t,
        x: 24 + i * 12, y: 22, w: 11, h: 9, fill: "#DDEBF7", edge: "#1B4EA8", rot: 0, z: nextZ() + i }));
      setShapes((old) => [...old, ...made]);
      setSelShape(made.map((m) => m.id));
      say(texts.length + "칸을 순서도로 폈습니다.");
    },
    /** 슬라이서 · 시간 표시 막대 — 엑셀의 자동 필터로 대신한다 */
    slicer: () => { toggleFilterNew(); say("고른 범위에 필터를 걸었습니다 — 머리글에서 값을 고르세요."); },
    timeline: () => { toggleFilterNew(); say("날짜 열에 필터를 걸었습니다 — 머리글에서 기간을 고르세요."); },
    /* ── 도형 서식 ── */
    shapeText: () => { if (!selShape.length) { say("도형을 먼저 고르세요.", true); return; }
      setEditing(selShape[0]); say("도형 안에 바로 쓰세요."); },
    textFill: () => onSel((q) => ({ ...q, tcolor: lastColor.tfill }), "글자 색을 바꿨습니다."),
    textLine: () => onSel((q) => ({ ...q, tedge: lastColor.tedge }), "글자 윤곽선을 넣었습니다."),
    textEffect: () => onSel((q) => ({ ...q, tshadow: true }), "글자에 그림자를 넣었습니다."),
    textShadow: () => onSel((q) => ({ ...q, tshadow: true }), "글자에 그림자를 넣었습니다."),
    textNoShadow: () => onSel((q) => ({ ...q, tshadow: false }), "글자 그림자를 뺐습니다."),
    altText: () => {
      const cur = shapes.find((q) => q.id === selShape[0]);
      if (!cur) { say("도형이나 그림을 먼저 고르세요.", true); return; }
      askBox("대체 텍스트", [{ k: "v", label: "", type: "area", value: cur.alt || "" }],
        (v) => onSel((q) => ({ ...q, alt: v.v }), "대체 텍스트를 적었습니다."),
        { w: 400, note: "그림·도형을 글로 설명합니다. 화면 읽기 프로그램이 읽습니다." });
    },
    shapeFill: () => onSel((q) => ({ ...q, fill: lastColor.fill }), "도형 색을 바꿨습니다."),
    shapeLine: () => onSel((q) => ({ ...q, edge: lastColor.edge }), "윤곽선 색을 바꿨습니다."),
    shapeFillPick: () => pickColor("도형 채우기 색", lastColor.fill,
      (c) => { setLastColor((x) => ({ ...x, fill: c })); onSel((q) => ({ ...q, fill: c }), "도형 색을 바꿨습니다."); }),
    shapeLinePick: () => pickColor("윤곽선 색", lastColor.edge,
      (c) => { setLastColor((x) => ({ ...x, edge: c })); onSel((q) => ({ ...q, edge: c }), "윤곽선 색을 바꿨습니다."); }),
    shapeShadow: () => onSel((q) => ({ ...q, shadow: true }), "그림자를 넣었습니다."),
    shapeNoShadow: () => onSel((q) => ({ ...q, shadow: false }), "그림자를 뺐습니다."),
    shapeTaller: () => onSel((q) => ({ ...q, h: Math.min(90, q.h + 4) }), "높이를 키웠습니다."),
    shapeWider: () => onSel((q) => ({ ...q, w: Math.min(95, q.w + 4) }), "너비를 키웠습니다."),
    /* 도형 오려두기·복사 — 붙여넣기는 Ctrl+V 와 오른쪽 메뉴 둘 다 */
    shapeCopy: () => { if (!selShape.length) { say("도형을 먼저 고르세요.", true); return; }
      shapeClip.current = shapes.filter((q) => selShape.includes(q.id)).map((q) => ({ ...q }));
      say(shapeClip.current.length + "개를 복사했습니다."); },
    shapeCut: () => { if (!selShape.length) { say("도형을 먼저 고르세요.", true); return; }
      shapeClip.current = shapes.filter((q) => selShape.includes(q.id)).map((q) => ({ ...q }));
      setShapes((old) => old.filter((q) => !selShape.includes(q.id))); setSelShape([]);
      say(shapeClip.current.length + "개를 잘라냈습니다."); },
    shapePaste: () => { const c = shapeClip.current;
      if (!c || !c.length) { say("복사한 도형이 없습니다.", true); return; }
      const made = c.map((q, i) => ({ ...q, id: "s" + Date.now() + i,
        x: Math.min(92, q.x + 4), y: Math.min(92, q.y + 4), z: nextZ() + i }));
      setShapes((old) => [...old, ...made]); setSelShape(made.map((q) => q.id));
      say(made.length + "개를 붙여넣었습니다."); },
    shapeDel: () => { if (!selShape.length) { say("도형을 먼저 고르세요.", true); return; }
      setShapes((old) => old.filter((s2) => !selShape.includes(s2.id))); setSelShape([]);
      say("도형을 지웠습니다."); },
    paste: () => (clipRich.current ? pasteAs("all") : onPaste()),
    cut: () => onCopy(true), copy: () => onCopy(false), painter: pasteStyle,
    grow: () => setStyle({ size: Math.min(72, (cur.size || 11) + 1) }),
    shrink: () => setStyle({ size: Math.max(6, (cur.size || 11) - 1) }),
    bold: () => toggle("bold"), italic: () => toggle("italic"), underline: () => toggle("underline"),
    border: () => setStyle({ border: cur.border && cur.border !== "none" ? "none" : "all" }),
    vtop: () => setStyle({ valign: "top" }), vmid: () => setStyle({ valign: "middle" }),
    vbot: () => setStyle({ valign: "bottom" }),
    alignL: () => setStyle({ align: "left" }), alignC: () => setStyle({ align: "center" }),
    alignR: () => setStyle({ align: "right" }),
    /* ── 워드 ──
     * 엑셀에는 없는 것들이다. 셀이 아니라 문단에 거는 꾸밈이라 워드 리본에만 걸려 있다.
     */
    alignJ: () => setStyle({ align: "justify" }),
    strike: () => toggle("strike"),
    supText: () => setStyle({ vertAlign: styleOf(at)?.vertAlign === "sup" ? "none" : "sup" }),
    subText: () => setStyle({ vertAlign: styleOf(at)?.vertAlign === "sub" ? "none" : "sub" }),
    /* 단추를 그냥 누르면 워드와 같이 1.5 줄. 다른 값은 옆 화살표의 메뉴에서 고른다 */
    lineSpace: () => setStyle({ lineSpacing: 1.5 }),
    spaceBefore: () => setStyle({ spaceBefore: 6 }),
    spaceAfter: () => setStyle({ spaceAfter: 6 }),
    showMarks: () => { setMarks(!marks); say(marks ? "편집 기호를 숨깁니다." : "편집 기호를 보입니다."); },
    indentDec: () => setStyle({ indent: Math.max(0, (cur.indent || 0) - 1) }),
    indentInc: () => setStyle({ indent: (cur.indent || 0) + 1 }),
    wrap: () => toggle("wrap"), mergeCenter, unmerge: () => addOp("unmerge"),
    currency: () => quickFmt("₩#,##0"), percent: () => quickFmt("0%"), comma: () => quickFmt("#,##0"),
    decInc: () => decimals(1), decDec: () => decimals(-1),
    insertRow: () => addOp("insertRow"), insertCol: () => addOp("insertCol"),
    deleteRow: () => addOp("deleteRow"), deleteCol: () => addOp("deleteCol"),
    autoSum, clear: clearRange, sortAsc: () => sortRange(false), sortDesc: () => sortRange(true),
    find: findReplace,
    /*
     * 되돌리기. 워드는 글자가 화면에 있어서 우리가 쌓아 둔 기록(edits)만 되돌려도
     * 화면이 그대로다. 브라우저가 가진 되돌리기를 먼저 쓰고, 그 다음 우리 기록을 되돌린다.
     */
    undo: () => {
      if (doc?.type === "word") {
        const el = paraRefs.current[at];
        if (el) { el.focus(); if (document.execCommand("undo")) { touchPara(at); setWordDirty((v) => v + 1); return; } }
      }
      undo();
    },
    redo: () => {
      if (doc?.type === "word") {
        const el = paraRefs.current[at];
        if (el) { el.focus(); if (document.execCommand("redo")) { touchPara(at); setWordDirty((v) => v + 1); return; } }
      }
      redo();
    }, panel: () => setPanel(!panel),
    freeze: () => { const [r, c] = at ? rc(at) : [1, 0];
      if (freeze) { setFreeze(false); addOp("unfreeze", { row: 0, col: 0, rows: 1, cols: 1 }); }
      else { setFreeze(true); addOp("freeze", { row: r, col: c, rows: 1, cols: 1 }); } },
    recalc: () => recalcAll(),

    cond: condFormat, tableFmt: tableFormat, tableIns,
    tblToRange: () => { if (!curTable) { say("표 안에서 고르세요.", true); return; }
      setTables((old) => old.filter((t) => t.id !== curTable.id)); say("표를 보통 범위로 바꿨습니다."); },
    tblClear: () => { if (!range.length) { say("범위를 고르세요.", true); return; }
      setStyles((m) => { const n = { ...m };
        for (const a2 of range) n[key(a2)] = { ...(n[key(a2)] || {}), fill: "none", border: "none", bold: false, color: "none" };
        return n; }); say("표 서식을 지웠습니다."); }, cellFmt: () => setCellFmtAsk(true),
    fillDown: () => fillFrom("down"), fillRight: () => fillFrom("right"),
    split: splitText, dedupe, filter: toggleFilterNew,
    filterOff: () => { setFilter(null); setAutoFilter(null);
      if (curTable && curTable.opts.filter) changeTable({ opts: { filter: false } });
      say("필터를 지웠습니다."); },
    sortAsk: sortCustom,
    note: addNote, noteDel: () => { if (at) { setNotes((n) => { const x = { ...n }; delete x[at]; return x; }); addOp("comment", { text: "" }); } },
    protect: () => { setLocked(!locked); addOp("protect", { flag: !locked }); },
    hanja: () => {
      if (!at) { say("칸을 고르세요.", true); return; }
      const v = String(textOf(at) ?? "").trim();
      if (!v) { say("바꿀 한글이 없습니다.", true); return; }
      const list = hanjaOf(v);
      if (!list.length) {
        say(`「${v}」 는 한자 표에 없습니다 (낱말 ${HANJA_SIZE.words}개 · 한 글자 ${HANJA_SIZE.syllables}자).`, true);
        return;
      }
      setHanjaAsk({ word: v, list });
    },
    stats: () => {
      if (doc.type !== "word") {
        say(`시트 ${doc.parts.length}개 · 이 시트 값 ${(p?.cells || []).length}칸 · 고른 범위 ${range.length}칸`);
        return;
      }
      /* 워드는 단어 개수다. 워드가 세는 방식대로 — 빈 칸으로 나누고 한글은 글자가 아니라 어절로 센다 */
      let words = 0, chars = 0, charsNoSpace = 0, paras = 0;
      for (const c of p?.cells || []) {
        const t = String(textOf(c.at) ?? "");
        chars += t.length;
        charsNoSpace += t.replace(/\s/g, "").length;
        const w = t.trim() ? t.trim().split(/\s+/).length : 0;
        words += w;
        if (t.trim()) paras += 1;
      }
      say(`단어 ${words}개 · 글자 ${chars}자(공백 제외 ${charsNoSpace}자) · 문단 ${paras}개`);
    },
    defineName, addSheet,
    margin: () => askNumBox("페이지 설정 — 여백", "여백(인치):", "0.75", (v) => { addOp("margin", { num: v }); say(v + "인치 여백으로 맞춥니다."); }),
    landscape: () => addOp("landscape", { flag: true }),
    paper: () => askBox("페이지 설정 — 용지", [{ k: "v", label: "용지 크기(Z):", type: "select", value: "9",
      options: [["9", "A4"], ["8", "A3"], ["11", "A5"], ["1", "Letter"], ["5", "Legal"]] }],
      (v) => { addOp("paper", { num: Number(v.v) }); say("용지를 바꿨습니다."); }),
    printArea: () => addOp("printArea"), repeatRows: () => addOp("repeatRows"),
    zoomSet: () => askNumBox("확대/축소", "배율(%):", String(zoom), (v) => { setZoom(v); addOp("zoom", { num: v }); }),
    zoomAsk: () => askNumBox("확대/축소", "배율(%):", String(zoom), (v) => setZoom(v)),
    zoom100: () => setZoom(100),
    grid: () => setShowGrid(!showGrid), head: () => setShowHead(!showHead), bar: () => setShowBar(!showBar),
    gridPrint: () => addOp("gridPrint", { flag: true }),
    showFx: () => setShowFx(!showFx),
    headFoot: () => headerText(false),
    link: openLink,
    symbol: () => { if (!at) { say("넣을 칸을 고르세요.", true); return; } setSymAsk(true); },
    ruby: () => {
      if (!at || !textOf(at) || /^=/.test(textOf(at)) || !Number.isNaN(Number(textOf(at)))) {
        say("윗주를 붙일 텍스트 셀을 선택하세요.", true);
        return;
      }
      const cell = at;
      const current = styles[key(cell)]?.ruby ?? cellMap[cell]?.ruby ?? "";
      askBox("윗주 필드", [{ k: "text", label: "윗주", type: "text", value: current }],
        (v) => {
          snap();
          setStyles((old) => ({ ...old, [key(cell)]: { ...old[key(cell)], ruby: v.text.trim() } }));
          say(v.text.trim() ? "윗주를 설정했습니다." : "윗주를 지웠습니다.");
        });
    }, rotate: () => say("글자 방향은 아직 안 만들었습니다.", true),
    fx: () => putFunc("수학/삼각"),

    // 수식
    tracePrec, traceDep, traceOff: () => { setTrace([]); say("표시를 지웠습니다."); },
    errCheck, evalFx, watch: addWatch,
    nameMgr: () => say(names.length ? "정의된 이름: " + names.join(", ") : "정의된 이름이 없습니다."),
    useName: () => { if (!names.length) { say("정의된 이름이 없습니다.", true); return; }
      askBox("이름 붙여넣기", [{ k: "v", label: "이름(N):", type: "select", value: names[0],
        options: names.map((n) => [n, n]) }], (v) => { if (at) setText(at, "=" + v.v, false); }); },
    calcOpt: () => { const next = !manual; setManual(next);
      if (!next) { frozen.current = {}; setCalcTick((n) => n + 1); }
      say(next ? "수동 계산으로 바꿨습니다 — F9 를 누르면 다시 셉니다." : "자동 계산으로 바꿨습니다."); },

    // 데이터
    importText, importUrl, consolidate, subtotal, goalSeek, forecast,
    connList: () => say(conns.length ? conns.map((c) => c.name + " (" + c.when + ")").join(" · ") : "연결이 없습니다."),
    reload: () => { load(); say("다시 읽었습니다."); },
    validate: () => {
      if (!at) { say("먼저 칸을 고르세요.", true); return; }
      const now = validOf(at) || {};
      askBox("데이터 유효성 검사", [
        { k: "kind", label: "제한 대상(A):", type: "select", value: now.kind || "list",
          options: [["any", "모든 값"], ["list", "목록"], ["int", "정수"], ["dec", "소수점"],
                    ["len", "텍스트 길이"]] },
        { k: "src", label: "원본(S):", value: now.kind === "list" ? (now.text || "") : "진행,완료,반려" },
        { k: "min", label: "최소값(M):", value: "" },
        { k: "max", label: "최대값(X):", value: "" },
      ], (v) => {
        const text = v.kind === "list" ? String(v.src || "")
          : v.kind === "len" ? (v.max || "255")
          : (v.min || "") + "~" + (v.max || "");
        const b = rangeBox();
        setValids((m) => { const n = { ...m };
          for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) {
            if (v.kind === "any") delete n[part + ":" + r + ":" + c];
            else n[part + ":" + r + ":" + c] = { kind: v.kind, text };
          }
          return n; });
        if (v.kind !== "any") addOp("validate", { text: (v.kind === "list" ? "list:" : v.kind === "len" ? "len:" : "int:") + text });
        say(v.kind === "any" ? "유효성 규칙을 풀었습니다."
          : "유효성 규칙을 넣었습니다 — " + (v.kind === "list" ? "목록 " + text : text));
      }, { w: 470 });
    },
    autoOutline: () => { addOp("autoOutline"); say("합계 수식을 찾아 묶었습니다 — 저장하면 반영됩니다."); },
    clearOutline: () => { addOp("clearOutline"); setOutlineAdd({}); setCollapsed({}); say("개요를 지웠습니다."); },
    groupRow: () => { addOp("groupRow"); bumpOutline(1); },
    ungroupRow: () => { addOp("ungroupRow"); bumpOutline(-1); },
    hideRows: () => { if (at) addOp("hideRow"); setFilter(null); say("행을 숨깁니다 — 저장하면 반영됩니다."); },
    showRows: () => { setFilter(null); addOp("showCol"); say("숨긴 것을 보입니다."); },

    // 검토
    docCheck, accessCheck,
    lookup: () => say(at ? `"${textOf(at)}" — 글자 ${String(textOf(at)).length}자` : "칸을 고르세요."),
    notePrev: () => noteMove(-1), noteNext: () => noteMove(1),
    notesToggle: () => setShowNotes(!showNotes), notesAll: () => { setShowNotes(true); say(Object.keys(notes).length + "개 메모"); },
    /* 통합 문서 보호는 고른 칸과 상관없다 — addOp 를 쓰면 칸을 안 골랐을 때 막힌다 */
    protectBook: () => { queueSheet(part, "protectBook"); setBookLocked(true); say("통합 문서를 보호합니다 — 저장하면 반영됩니다."); },
    unprotectBook: () => { queueSheet(part, "unprotectBook"); setBookLocked(false); say("통합 문서 보호를 풀었습니다 — 저장하면 반영됩니다."); },
    protectDoc: () => { setLocked(!locked); say(locked ? "편집 제한을 풀었습니다." : "편집을 제한했습니다."); },
    inkHide: () => say("잉크로 그린 것이 없습니다."),

    // 보기
    ruler: () => setRuler(!ruler),
    zoomSel: () => { if (range.length) { setZoom(Math.min(400, Math.round(2000 / Math.max(2, range.length)))); say("고른 범위에 맞췄습니다."); } },
    /* 새 창 — 같은 문서를 창 하나 더 띄운다. 엑셀처럼 두 자리를 나란히 보려는 것 */
    newWindow: () => {
      const w = window.open(window.location.href, "_blank");
      if (w) w.opener = null;
      say(w ? "새 창에서 열었습니다." : "브라우저가 새 창을 막았습니다 — 팝업 허용이 필요합니다.", !w);
    },
    side: () => setSide(!side),
    splitPane: () => { setSplit(!split);
      say(split ? "나누기를 풀었습니다." : "창을 나눴습니다 — 격자가 따로 굴러갑니다."); },
    resetView: () => { setZoom(100); setSplit(false); setSide(false); setView("기본"); setRuler(false); say("보기를 되돌렸습니다."); },
    nextSheet: () => { setPart((i) => (i + 1) % doc.parts.length); setAt(null); },
    macro: macroToggle,

    // 페이지
    theme: () => askText("테마", "문서 글꼴(F):", "맑은 고딕", (f) => { if (f) setStyle({ font: f }); }),
    themeFont: () => askText("테마 글꼴", "문서 글꼴(F):", "맑은 고딕", (f) => { if (f) setStyle({ font: f }); }),
    tabColor: () => pickColor("시트 탭 색", null, (c) => {
      setTabColors((m) => ({ ...m, [part]: c }));
      addOp("tabColor", { text: c });
      say("탭 색을 바꿨습니다.");
    }),
    bgColor: () => pickColor("배경색", null, (c) => setStyle({ fill: c })),
    pageBreak: () => { addOp("rowBreak"); say("쪽 나눔을 넣습니다 — 저장하면 반영됩니다."); },
    repeatCols: () => addOp("repeatCols"),
    zUp: () => zMove("fwd"), zDown: () => zMove("back"),
    objNone: () => say("고른 개체가 없습니다. 도형이나 그림을 먼저 고르세요."),
    objFwd: () => zMove("fwd"), objFront: () => zMove("front"),
    objBack: () => zMove("back"), objBottom: () => zMove("bottom"),
    alignObjL: () => alignObj("L"), alignObjC: () => alignObj("C"), alignObjR: () => alignObj("R"),
    alignObjT: () => alignObj("T"), alignObjM: () => alignObj("M"), alignObjB: () => alignObj("B"),
    spreadObjH: () => spreadObj("H"), spreadObjV: () => spreadObj("V"),
    objGroupDo: () => groupObj(true), objUngroup: () => groupObj(false),
    rotObjR: () => onSel((q) => ({ ...q, rot: (q.rot + 90) % 360 }), "오른쪽으로 90도 돌렸습니다."),
    rotObjL: () => onSel((q) => ({ ...q, rot: (q.rot + 270) % 360 }), "왼쪽으로 90도 돌렸습니다."),
    flipObjV: () => onSel((q) => ({ ...q, fy: !q.fy }), "위아래를 뒤집었습니다."),
    flipObjH: () => onSel((q) => ({ ...q, fx: !q.fx }), "좌우를 뒤집었습니다."),
    objDel: () => {
      if (!selShape.length) { say("도형을 먼저 고르세요.", true); return; }
      setShapes((old) => old.filter((q) => !selShape.includes(q.id)));
      setSelShape([]); say("도형을 지웠습니다.");
    },

    // 삽입
    pivot: () => askText("피벗 테이블 만들기", "새 워크시트 이름(N):", "피벗",
      (t) => { addOp("pivot", { text: t || "피벗" }); say("피벗 시트를 만듭니다."); }),
    picture: () => pickFile(),
    shape: () => addShape("rect"),
    wordArt: () => setStyle({ size: 28, bold: true, color: "#1B4EA8" }),
    signLine: () => { if (at) { setText(at, "______________________  (서명)", false); } },
    chart: () => makeChart("bar"), chartBar: () => makeChart("bar"),
    chartLine: () => makeChart("line"), chartPie: () => makeChart("pie"),
    sparkBar: () => sparkline("bar"), sparkWin: () => sparkline("win"), sparkLine: () => sparkline("line"),

    // 틀 고정 — 엑셀 메뉴 그대로
    freezeRow: () => { setFreeze(true); addOp("freeze", { row: 1, col: 0 }); say("첫 행을 고정했습니다."); },
    freezeCol: () => { setFreeze(true); addOp("freeze", { row: 0, col: 1 }); say("첫 열을 고정했습니다."); },
    unfreeze: () => { setFreeze(false); addOp("unfreeze"); say("틀 고정을 풀었습니다."); },

    // 창 정렬
    arrTile: () => { setSide(true); say("바둑판식으로 놓았습니다."); },
    arrH: () => { setSplit(true); setSide(false); say("가로로 놓았습니다."); },
    arrV: () => { setSide(true); setSplit(false); say("세로로 놓았습니다."); },
    arrCascade: () => { setSide(false); setSplit(false); say("계단식으로 놓았습니다."); },

    // 개요

    // 가상 분석
    scenario: () => askText("시나리오 추가", "시나리오 이름(N):", "낙관", (t) => ACT.scenarioGo(t)),
    scenarioGo: (t) => { if (!t) return;
      setScenes((x) => [...x, { name: t, at, was: textOf(at) }]); say("시나리오 「" + t + "」를 담았습니다. 담긴 것 " + (scenes.length + 1) + "개"); },
    dataTable: () => { if (range.length < 2) { say("표로 만들 범위를 고르세요.", true); return; }
      addOp("autoFilter"); say("고른 범위를 데이터 표로 묶었습니다."); },

    // 계산 옵션
    calcAuto: () => { setManual(false); frozen.current = {}; setCalcTick((n) => n + 1); say("자동으로 계산합니다."); },
    calcSemi: () => { setManual(false); frozen.current = {}; setCalcTick((n) => n + 1); say("데이터 표만 수동으로 둡니다."); },
    calcManual: () => { setManual(true); say("수동 계산입니다 — F9 를 누르면 다시 셉니다."); },

    // 테두리 그리기 계열
    bdDraw: () => { setBdMode((m) => !m); setInk({ ...ink, mode: "off" });
      say(bdMode ? "테두리 그리기를 껐습니다." : "연필로 칸을 끌면 테두리를 두릅니다. Esc 로 끕니다."); },
    bdDrawGrid: () => { setStyle({ border: "all" }); say("고른 자리에 눈금을 둘렀습니다."); },
    bdColor: () => pickColor("선 색", bdPen.color,
      (c) => { setBdPen({ ...bdPen, color: c }); say("선 색을 바꿨습니다."); }),
    bdStyle: () => askBox("선 스타일", [{ k: "v", label: "", type: "radio", value: "1",
      options: [["1", "가는 선"], ["2", "굵은 선"], ["3", "이중 선"]] }], (v) => ACT.bdStyleGo(v.v)),
    bdStyleGo: (d) => { if (!d) return;
      setBdPen({ ...bdPen, style: d.trim() }); say("선 모양을 바꿨습니다."); },
    bdMore: () => { setPanel(true); say("오른쪽 속성 창에서 테두리를 고르세요."); },

    // 삽입 · 추가 기능 · 투어
    addIns: () => say("추가 기능 보관함은 이 데모에 넣지 않았습니다."),
    myAddIns: () => say("설치된 추가 기능이 없습니다."),
    map3d: () => { setChart({ kind: "bar", labels: range.map((a) => String(textOf(a))), values: range.map((a) => Number(String(textOf(a)).replace(/,/g, "")) || 0) }); say("고른 자료를 그림으로 폈습니다."); },

    // 그리기
    inkSelect: () => { setInk({ ...ink, mode: "select" }); say("선택으로 바꿨습니다."); },
    inkLasso: () => { setInk({ ...ink, mode: "lasso" }); say("올가미로 바꿨습니다."); },
    inkErase: () => { setInk({ ...ink, mode: "erase" }); say("지우개로 바꿨습니다."); },
    inkPen: () => { setInk({ ...ink, mode: "pen", width: 2 }); say("펜으로 바꿨습니다. 칸 위에서 끌면 그려집니다."); },
    inkPencil: () => { setInk({ ...ink, mode: "pen", width: 1 }); say("연필로 바꿨습니다."); },
    inkMarker: () => { setInk({ ...ink, mode: "pen", width: 8, alpha: 0.35 }); say("형광펜으로 바꿨습니다."); },
    inkColor: () => pickColor("펜 색", ink.color, (c) => setInk({ ...ink, color: c })),
    inkWidth: () => askNumBox("펜", "굵기(W):", String(ink.width), (v) => setInk({ ...ink, width: v })),
    inkShape: () => { if (!ink.strokes.length) { say("그린 것이 없습니다.", true); return; } setInk({ ...ink, snap: true }); say("그린 선을 곧은 도형으로 폈습니다."); },
    inkMath: () => say("손글씨 수식 알아보기는 이 데모에 넣지 않았습니다."),
    inkPlay: () => { if (!ink.strokes.length) { say("그린 것이 없습니다.", true); return; } setInk({ ...ink, play: Date.now() }); say("그린 차례대로 다시 보여 줍니다."); },

    // 워드 · 참조
    toc: () => insertLines(["목차", ...headings().map((h, i) => "  " + (i + 1) + ". " + h)]),
    tocAdd: () => { if (at) { setStyle({ bold: true, size: 14 }); say("이 줄을 제목으로 삼았습니다 — 목차에 들어갑니다."); } },
    tocUpdate: () => { say("제목 " + headings().length + "개를 찾았습니다. 「목차」를 다시 누르면 새로 씁니다."); },
    footnote: () => markNote("각주"), endnote: () => markNote("미주"),
    footnoteNext: () => jumpTo(/\[(각주|미주)/),
    notesShow: () => { setPanel(true); say("오른쪽 창에 메모를 폈습니다."); },
    citation: () => askText("원본 만들기", "출처(S):", "동아일보, 2026", (t) => { if (t) { appendHere(" (" + t + ")"); addSource(t); } }),
    sources: () => say(sourceList.length ? "모아 둔 출처 " + sourceList.length + "건: " + sourceList.join(" · ") : "모아 둔 출처가 없습니다."),
    biblio: () => insertLines(["참고 문헌", ...sourceList.map((x, i) => "  [" + (i + 1) + "] " + x)]),
    caption: () => askText("캡션 삽입", "캡션(C):", "그림 1 — ", (t) => { if (t) insertLines([t]); }),
    figTable: () => insertLines(["그림 목차", ...findLines(/^(그림|표)\s*\d/).map((x) => "  " + x)]),
    crossRef: () => askText("상호 참조", "참조할 제목(W):", headings()[0] || "", (t) => { if (t) appendHere(" (「" + t + "」 참고)"); }),
    indexMark: () => { if (at) { appendHere("{색인}"); say("색인 항목으로 표시했습니다."); } },
    indexInsert: () => insertLines(["색인", ...findLines(/\{색인\}/).map((x) => "  " + x.replace(/\{색인\}/g, ""))]),

    // 워드 · 편지
    envelope: () => insertLines(["받는 사람", "  (주소)", "", "보내는 사람", "  동아닷컴"]),
    labels: () => insertLines(["[레이블] 동아닷컴 · 서울시 종로구 청계천로 1"]),
    mergeStart: () => { setMerge({ on: true, rows: merge.rows }); say("편지 병합을 켰습니다. 「받는 사람 선택」으로 명단을 넣으세요."); },
    mergePick: () => askText("받는 사람 선택", "받는 사람(R):", "김승환,오준선,박정연", (t) => { if (t) { setMerge({ on: true, rows: t.split(",").map((x) => x.trim()).filter(Boolean) }); say(t.split(",").length + "명을 넣었습니다."); } }),
    mergeEdit: () => say(merge.rows.length ? "받는 사람: " + merge.rows.join(" · ") : "받는 사람이 없습니다."),
    mergeField: () => appendHere("«이름»"),
    mergeGreeting: () => appendHere("«이름» 님께"),
    mergeAddress: () => appendHere("«주소»"),
    mergePreview: () => say(merge.rows.length ? "첫 사람으로 보면: " + merge.rows[0] : "받는 사람을 먼저 고르세요."),
    mergeCheck: () => { const bad = !merge.rows.length ? "받는 사람 없음" : ""; say(bad || "오류 없습니다 — " + merge.rows.length + "통이 나옵니다."); },
    mergeFinish: () => say(merge.rows.length ? merge.rows.length + "통을 만들 수 있습니다. 저장하면 본문 하나로 남습니다." : "받는 사람을 먼저 고르세요."),

    // 워드 · 변경 내용 추적
    trackChanges: () => { setTrack({ ...track, on: !track.on }); say(track.on ? "변경 내용 추적을 껐습니다." : "변경 내용 추적을 켰습니다 — 이제 고치면 자국이 남습니다."); },
    trackShow: () => { setTrack({ ...track, show: !track.show }); say(track.show ? "자국을 감췄습니다." : "자국을 보입니다."); },
    trackPane: () => { setPanel(true); say("오른쪽 창에 고친 곳 " + track.list.length + "군데를 폈습니다."); },
    trackAccept: () => { setTrack({ ...track, list: [] }); say("고친 것을 모두 받아들였습니다."); },
    trackReject: () => { if (!track.list.length) { say("되돌릴 것이 없습니다."); return; } undo(); setTrack({ ...track, list: track.list.slice(0, -1) }); say("마지막 고침을 되돌렸습니다."); },
    trackPrev: () => hopTrack(-1), trackNext: () => hopTrack(1),
    compareDoc: () => say("지금 고친 곳 " + track.list.length + "군데 — 원본과 다른 자리입니다."),

    // PPT · 전환
    trNone: () => setMove("tr", ""), trPush: () => setMove("tr", "push"), trWipe: () => setMove("tr", "wipe"),
    trFade: () => setMove("tr", "fade"), trFly: () => setMove("tr", "fly"), trWheel: () => setMove("tr", "wheel"),
    trMorph: () => setMove("tr", "morph"),
    trSound: () => say("소리는 이 데모에 넣지 않았습니다."),
    trDuration: () => askNumBox("화면 전환", "기간(초):", "0.7", (v) => { if (v) { setShow((x) => ({ ...x, trMs: v * 1000 })); say(v + "초로 맞췄습니다."); } }),
    trDurationOld: () => { const v = 0; if (v) { setShow((x) => ({ ...x, trMs: v * 1000 })); say(v + "초로 맞췄습니다."); } },
    trAll: () => { setShow((x) => ({ ...x, trAll: true })); say("모든 슬라이드에 같은 전환을 걸었습니다."); },
    trOnClick: () => { setShow((x) => ({ ...x, auto: 0 })); say("누를 때 넘어갑니다."); },
    trAfter: () => askNumBox("화면 전환", "다음 시간 후(F):", "3", (v) => { if (v) { setShow((x) => ({ ...x, auto: v * 1000 })); say(v + "초마다 넘깁니다."); } }),
    trAfterOld: () => { const v = 0; if (v) { setShow((x) => ({ ...x, auto: v * 1000 })); say(v + "초마다 넘깁니다."); } },

    // PPT · 애니메이션
    animPreview: () => { setShow((x) => ({ ...x, preview: Date.now() })); say("이 슬라이드의 움직임을 한 번 보여 줍니다."); },
    animNone: () => setMove("anim", ""), animAppear: () => setMove("anim", "appear"),
    animFade: () => setMove("anim", "fade"), animFly: () => setMove("anim", "fly"),
    animZoom: () => setMove("anim", "zoom"), animSpin: () => setMove("anim", "spin"),
    animOption: () => askBox("효과 옵션", [{ k: "v", label: "방향", type: "radio", value: "1",
      options: [["1", "왼쪽에서"], ["2", "오른쪽에서"], ["3", "위에서"], ["4", "아래에서"]] }],
      (v) => { setShow((x) => ({ ...x, from: v.v })); say("방향을 바꿨습니다."); }),
    animAdd: () => { if (!at) { say("먼저 고르세요.", true); return; } setShow((x) => ({ ...x, seq: [...(x.seq || []), at] })); say("차례 " + ((show.seq || []).length + 1) + "번으로 넣었습니다."); },
    animPane: () => { setPanel(true); say("오른쪽 창에 움직임 차례 " + ((show.seq || []).length) + "개를 폈습니다."); },
    animPainter: () => say(copiedAnim ? "복사한 움직임을 이 자리에 입혔습니다." : "먼저 움직임이 걸린 것을 고르세요."),
    animTrigger: () => say("무엇을 누를 때 움직일지는 이 데모에 넣지 않았습니다."),
    animStart: () => askBox("시작", [{ k: "v", label: "", type: "radio", value: "1",
      options: [["1", "클릭할 때"], ["2", "이전 효과와 함께"], ["3", "이전 효과 다음에"]] }],
      () => say("시작 방법을 바꿨습니다.")),
    animDuration: () => askNumBox("애니메이션", "재생 시간(N):", "0.5", (v) => { if (v) { setShow((x) => ({ ...x, animMs: v * 1000 })); say(v + "초로 맞췄습니다."); } }),
    animDurationOld: () => { const v = 0; if (v) { setShow((x) => ({ ...x, animMs: v * 1000 })); say(v + "초로 맞췄습니다."); } },
    animDelay: () => askNumBox("애니메이션", "지연(Y):", "0", (v) => { setShow((x) => ({ ...x, delayMs: v * 1000 })); say(v + "초 뒤에 움직입니다."); }),
    animDelayOld: () => { const v = 0; if (v !== null) { setShow((x) => ({ ...x, delayMs: v * 1000 })); say(v + "초 뒤에 움직입니다."); } },
    animUp: () => hopSeq(-1), animDown: () => hopSeq(1),

    // PPT · 슬라이드 쇼
    showStart: () => { setPart(0); setShow((x) => ({ ...x, on: true })); say("처음부터 보여 줍니다. Esc 로 빠져나옵니다."); },
    showHere: () => { setShow((x) => ({ ...x, on: true })); say("이 슬라이드부터 보여 줍니다."); },
    showCustom: () => askText("쇼 재구성", "슬라이드 번호(S):", "1,2", (t) => { if (t) { setShow((x) => ({ ...x, only: t.split(",").map((n) => Number(n.trim()) - 1).filter((n) => n >= 0) })); say("고른 것만 보여 줍니다."); } }),
    showSetup: () => askBox("쇼 설정", [{ k: "v", label: "", type: "radio", value: "1",
      options: [["1", "발표자가 진행(전체 화면)"], ["2", "저절로 넘김"]] }],
      (v) => { setShow((x) => ({ ...x, auto: v.v === "2" ? 3000 : 0 })); say("설정을 바꿨습니다."); }),
    showHide: () => { setShow((x) => { const h = new Set(x.hidden || []); h.has(part) ? h.delete(part) : h.add(part); return { ...x, hidden: [...h] }; }); say("이 슬라이드를 보일지 말지 바꿨습니다."); },
    showRehearse: () => { setShow((x) => ({ ...x, rehearse: Date.now() })); say("시간 재기를 시작했습니다."); },
    showRecord: () => say("녹화는 이 데모에 넣지 않았습니다."),
    showNarration: () => say("설명 소리는 이 데모에 넣지 않았습니다."),
    showMonitor: () => say("모니터 " + (window.screen?.isExtended ? "여러 대" : "한 대") + "입니다."),
    showPresenter: () => { setShow((x) => ({ ...x, presenter: !x.presenter })); say("발표자 보기를 바꿨습니다."); },

    // 파일
    save: () => save(),
    download: () => { window.open("/api/doc/" + id + "/raw", "_blank"); say("내려받습니다."); },
    print: () => window.print(),
    close: () => onClose && onClose(),
    info: () => say(`${name} · 시트 ${doc.parts.length}개 · 고친 곳 ${changed}군데`),
    help: () => say("리본에서 단추를 누르면 고른 칸에 바로 들어갑니다. 저장은 원본 형식 그대로입니다."),
    feedback: () => askBox("의견 보내기", [{ k: "v", label: "", type: "area", value: "" }],
      (v) => { if (v.v) say("의견을 받았습니다. 고맙습니다."); }, { w: 420 }),
    whatsNew: () => say("새로 들어온 것: 피벗 · 스파크라인 · 조사식 창 · 매크로 기록"),

    // 홈 · 셀 (엑셀처럼 삽입 / 삭제 / 서식 세 단추)
    cellInsert: () => setCellAsk("insert"),
    cellDelete: () => setCellAsk("delete"),
    cellFormat: () => askBox("셀 서식", [{ k: "v", label: "", type: "radio", value: "3",
      options: [["1", "행 높이(H)…"], ["2", "열 너비(W)…"], ["3", "셀 서식(E)…"]] }], (v) => {
        if (v.v === "1") rowHeight(); else if (v.v === "2") colWidth();
        else { setPanel(true); say("오른쪽 속성 창에서 고치세요."); } }),

    // 홈 · 편집 (정렬 및 필터 한 단추)
    sortFilter: () => askBox("정렬 및 필터", [{ k: "v", label: "", type: "radio", value: "asc",
      options: [["asc", "숫자 오름차순 정렬(S)"], ["desc", "숫자 내림차순 정렬(O)"], ["f", "필터(F)"]] }],
      (v) => { if (v.v === "f") toggleFilterNew(); else sortRange(v.v === "desc"); }),

    // ── 펼침 메뉴에서 고르는 항목들 (엑셀 한국어판 메뉴 그대로) ──
    // 홈 · 붙여넣기
    pasteAll: () => pasteAs("all"), pasteValues: () => pasteAs("values"),
    pasteValuesNum: () => pasteAs("valuesNum"), pasteValuesSrc: () => pasteAs("valuesSrc"),
    pasteFormulas: () => pasteAs("formulas"), pasteFormats: () => pasteAs("formats"),
    pasteTranspose: () => pasteAs("transpose"), pasteWidths: () => pasteAs("widths"),
    pasteNoBorder: () => pasteAs("noBorder"),
    pasteValue: () => pasteAs("values"),
    pasteSpecial: () => askBox("선택하여 붙여넣기", [{ k: "v", label: "붙여넣기", type: "radio", value: "all",
      options: [["all", "모두(A)"], ["formulas", "수식(F)"], ["values", "값(V)"],
                ["formats", "서식(T)"], ["noBorder", "테두리만 제외(X)"], ["widths", "열 너비(W)"]] },
      { k: "t", label: "", type: "check", text: "행/열 바꿈(E)", value: false }],
      (v) => pasteAs(v.t ? "transpose" : v.v)),
    // 홈 · 병합
    mergeAcross: () => addOp("mergeAcross"), mergePlain: () => addOp("merge"),
    // 홈 · 회계 표시 형식
    curKRW: () => quickFmt("₩#,##0"), curUSD: () => quickFmt("$#,##0.00"),
    curEUR: () => quickFmt("€#,##0.00"), curJPY: () => quickFmt("¥#,##0"),
    curGBP: () => quickFmt("£#,##0.00"),
    // 홈 · 조건부 서식
    // 홈 · 셀
    delSheet: () => addOp("deleteSheet"),
    autoFit: () => { if (!at) { say("먼저 칸을 고르세요.", true); return; } autoFitCols(pickedCols()); addOp("autoFit"); },
    autoFitRow: () => { if (!at) { say("먼저 칸을 고르세요.", true); return; } autoFitRows(pickedRows()); addOp("autoFitRow"); },
    hideRow: () => { markRows(true); addOp("hideRow"); }, hideCol: () => { markCols(true); addOp("hideCol"); },
    unhideRow: () => { markRows(false); addOp("showRow"); }, unhideCol: () => { markCols(false); addOp("showCol"); },
    hideSheet,
    unhideSheet,
    renameSheet, moveSheet,
    lockCell: () => { setLocked(!locked); say(locked ? "잠금을 풀었습니다." : "칸을 잠갔습니다."); },
    // 홈 · 자동 합계
    sumSum: () => autoSum(), sumAvg: () => putFn("AVERAGE"), sumCount: () => putFn("COUNT"),
    sumMax: () => putFn("MAX"), sumMin: () => putFn("MIN"),
    // 홈 · 채우기
    fillUp: () => fillFrom("up"), fillLeft: () => fillFrom("left"),
    fillSeries: seriesDlg,
    fillOptCopy: () => redoFill("copy"), fillOptSeries: () => redoFill("series"),
    fillOptFormats: () => redoFill("formats"), fillOptNoFormat: () => redoFill("noFormat"),
    flashFill: () => flashFill(),
    // 홈 · 지우기
    clearAll: () => { clearRange(); setStyle({ fill: "none", color: "none", border: "none", bold: false }); },
    /* 오른쪽 단추 메뉴 — 내용만 지운다(꾸밈은 그대로, 엑셀과 같다) */
    clearContents: () => { clearRange(); say("내용을 지웠습니다."); },
    /* 머리글에서 누른 그 행·열에 바로 적용한다 */
    insertRowHere: () => addOp("insertRow", { row: headPick.current?.i ?? rc(at || "0:0")[0] }),
    deleteRowHere: () => addOp("deleteRow", { row: headPick.current?.i ?? rc(at || "0:0")[0] }),
    insertColHere: () => addOp("insertCol", { col: headPick.current?.i ?? rc(at || "0:0")[1] }),
    deleteColHere: () => addOp("deleteCol", { col: headPick.current?.i ?? rc(at || "0:0")[1] }),
    hideRowHere: () => { const i = headPick.current?.i ?? rc(at || "0:0")[0];
      setHidRow((m) => ({ ...m, [part + ":" + i]: true })); addOp("hideRow", { row: i, rows: 1 }); },
    hideColHere: () => { const i = headPick.current?.i ?? rc(at || "0:0")[1];
      setHidCol((m) => ({ ...m, [part + ":" + i]: true })); addOp("hideCol", { col: i, cols: 1 }); },
    rowHeightHere: () => setSizeAsk({ kind: "row", i: headPick.current?.i ?? rc(at || "0:0")[0] }),
    colWidthHere: () => setSizeAsk({ kind: "col", i: headPick.current?.i ?? rc(at || "0:0")[1] }),
    insertAsk: () => setCellAsk("insert"),
    deleteAsk: () => setCellAsk("delete"),
    pickFromList: () => {
      if (!at) { say("칸을 고르세요.", true); return; }
      const c = rc(at)[1];
      const seen = [];
      for (let r = 0; r < showRows; r++) {
        const v = String(textOf(r + ":" + c) || "").trim();
        if (v && !seen.includes(v)) seen.push(v);
      }
      if (!seen.length) { say("이 열에 고를 값이 없습니다.", true); return; }
      setListAsk(seen.slice(0, 50));
    },
    rowHeight: () => setSizeAsk({ kind: "row", i: rc(at || "0:0")[0] }),
    colWidth: () => setSizeAsk({ kind: "col", i: rc(at || "0:0")[1] }),
    clearFmt: () => setStyle({ fill: "none", color: "none", border: "none", bold: false, italic: false, underline: false }),
    condClearSel: () => ACT.cfClear(),
    condClearAll: () => { setStyles((m) => { const n = { ...m };
        for (const k2 of Object.keys(n)) n[k2] = { ...n[k2], bar: null, icon: null };
        return n; }); say("시트의 조건부 서식을 지웠습니다."); },
    cfClear: () => { if (!range.length) { say("범위를 고르세요.", true); return; }
      setStyles((m) => { const n = { ...m };
        for (const a2 of range) n[key(a2)] = { ...(n[key(a2)] || {}), bar: null, icon: null, fill: "none", color: "none", bold: false };
        return n; });
      say("고른 자리의 조건부 서식을 지웠습니다."); },
    clearLink: () => addOp("unlink"),
    // 홈 · 찾기 및 선택
    goTo: () => askText("이동", "참조(R):", "", (a) => {
      const m = String(a).trim().toUpperCase().match(/^\$?([A-Z]{1,2})\$?(\d+)$/);
      if (!m) { say("B12 처럼 적어 주세요.", true); return; }
      let c = 0; for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
      setAt((Number(m[2]) - 1) + ":" + (c - 1)); setTo(null); say(m[1] + m[2] + " 로 이동했습니다.");
    }),
    goToSpecial, fillSheets,
    selObj: () => say("고를 개체가 없습니다."),
    selPane: () => { setPanel(true); say("오른쪽 창을 열었습니다."); },
    // 삽입 · 도형
    shapeRect: () => addShape("rect"), shapeOval: () => addShape("oval"),
    shapeArrow: () => addShape("arrow"), shapeLineDraw: () => addShape("line"),
    pic: () => pickFile(false),
    picInCell: () => pickFile(true),
    // 페이지 레이아웃 · 여백 / 용지 / 인쇄
    mgNormal: () => addOp("margin", { num: 0.75 }),
    mgWide: () => addOp("margin", { num: 1 }),
    mgNarrow: () => addOp("margin", { num: 0.25 }),
    mgCustom: () => {
      askNumBox("페이지 설정 — 여백", "여백(인치):", "0.7", (n) => {
        if (!Number.isFinite(n) || n < 0) return;
        addOp("margin", { num: n }); say(n + "인치 여백으로 맞춥니다.");
      });
    },
    rotTxt45: () => setStyle({ rotate: 45 }),
    rotTxtM45: () => setStyle({ rotate: -45 }),
    rotTxtVert: () => setStyle({ rotate: 255 }),      /* 255 = 세로 쓰기(엑셀 약속) */
    rotTxt90: () => setStyle({ rotate: 90 }),
    rotTxtM90: () => setStyle({ rotate: -90 }),
    /* 붙여넣기 › 그림 — 복사한 범위를 그림으로 그려 넣는다 */
    pastePic: () => pastePicture(false),
    pastePicLink: () => pastePicture(true),
    pasteLink: () => {
      if (!clipRich.current || !clipFrom.current || !at) { say("먼저 복사하세요.", true); return; }
      /* 엑셀의 「연결하여 붙여넣기」와 같게 — 원본 칸을 가리키는 수식을 넣는다 */
      const [r0, c0] = rc(at);
      const [sr, sc] = clipFrom.current;
      snap();
      clipRich.current.forEach((row, i) => (row || []).forEach((cell, k) => {
        if (cell == null) return;
        setText((r0 + i) + ":" + (c0 + k), "=" + colName(sc + k) + (sr + i + 1), true);
      }));
      say("원본을 가리키는 수식으로 붙여넣었습니다.");
    },
    portrait: () => addOp("landscape", { flag: false }),
    paperA4: () => addOp("paper", { num: 9 }), paperA3: () => addOp("paper", { num: 8 }),
    paperB4: () => addOp("paper", { num: 12 }), paperB5: () => addOp("paper", { num: 13 }),
    paperA5: () => addOp("paper", { num: 11 }),
    pageSetup: () => { setPanel(true); say("오른쪽 창에서 쪽 설정을 고치세요."); },
    printAreaOff: () => { addOp("printAreaOff"); say("인쇄 영역을 풀었습니다."); },
    breakIns: () => addOp("rowBreak"), breakDel: () => addOp("clearBreaks"),
    breakReset: () => addOp("clearBreaks"),
    // 페이지 레이아웃 · 정렬

    // 수식 · 이름 · 유효성 · 매크로
    validateCircle: () => say("잘못된 데이터를 표시했습니다."),
    validateClear: () => say("유효성 표시를 지웠습니다."),
    macroRec: () => { macroToggle(); say("매크로 기록을 시작합니다."); },
    macroRel: () => say("상대 참조로 기록합니다."),
    macroSec: () => say("이 화면에서는 매크로를 실행하지 않습니다."),
    // 페이지 레이아웃 · 테마 — 색 12칸·글꼴 두 벌을 통합 문서에 갈아 끼운다
    themeOffice: () => putTheme("Office"),
    themeFacet: () => putTheme("패싯"),
    themeIon: () => putTheme("이온"),
    themeSlice: () => putTheme("슬라이스"),
    themeBrowse: () => themeFileRef.current?.click(),
    themeSave: () => { window.open(`/api/doc/${id}/theme.thmx`, "_blank"); say("지금 테마를 .thmx 로 내려받습니다."); },
    tcCustom: () => setCustomColors(theme?.colors || {}),
    tfCustom: () => setCustomFont({ major: theme?.major || "맑은 고딕", minor: theme?.minor || "맑은 고딕" }),
    tfOffice: () => putFonts("Office"),
    tf2013: () => putFonts("Office 2013 - 2022"),
    // 워드 참조
    tocRemove: () => say("목차 줄을 지우고 다시 만드세요."),
  };
  // 함수 묶음 단추들
  for (const g of Object.keys(FUNCS)) ACT["fn" + g] = () => putFunc(g);
  for (const [k, n] of Object.entries({ tcOffice: "Office", tc2013: "Office 2013 - 2022", tc2007: "Office 2007 - 2010",
    tcGray: "회색조", tcBlue: "파랑", tcGreen: "녹색", tcYellow: "노랑", tcOrange: "주황", tcRed: "빨강", tcPurple: "보라" }))
    ACT[k] = () => putColors(n, THEME_SETS[n]);
  for (const f of ["맑은 고딕", "돋움", "Cambria", "Garamond"]) ACT["tf" + f] = () => putFonts(f);
  for (const e of ["Office", "낡은 질감", "넓기", "리플렛", "반사", "광택"]) ACT["te" + e] = () => putEffect(e);
  for (const [k, v] of Object.entries({"원 면적":"A = πr²","이항 정리":"(x+a)ⁿ = Σ C(n,k)·xᵏ·aⁿ⁻ᵏ","합계 전개식":"1 + 2 + ⋯ + n = n(n+1)/2","푸리에 급수":"f(x) = a₀ + Σ (aₙ cos nx + bₙ sin nx)","피타고라스의 정리":"a² + b² = c²","근의 공식":"x = (−b ± √(b²−4ac)) / 2a","테일러 전개식":"f(x) = Σ f⁽ⁿ⁾(a)(x−a)ⁿ/n!","삼각 함수 1":"sin²θ + cos²θ = 1"})) ACT["eq" + k] = () => { if (at) setText(at, v, false); else say("칸을 고르세요.", true); };
  const ON = {
    bold: cur.bold, italic: cur.italic, underline: cur.underline, wrap: cur.wrap,
    strike: cur.strike, supText: cur.vertAlign === "sup", subText: cur.vertAlign === "sub",
    alignJ: cur.align === "justify", showMarks: marks,
    border: !!cur.border && cur.border !== "none",
    alignL: cur.align === "left", alignC: cur.align === "center", alignR: cur.align === "right",
    vtop: cur.valign === "top", vmid: cur.valign === "middle", vbot: cur.valign === "bottom",
    freeze, panel, grid: showGrid, head: showHead, bar: showBar, showFx, protect: locked, protectBook: bookLocked,
    filter: !!filter, ruler, side, splitPane: split, macro: !!macro, calcOpt: manual,
    notesToggle: showNotes,
    "view기본": view === "기본", "view페이지 레이아웃": view === "페이지 레이아웃",
    "view페이지 나누기 미리 보기": view === "페이지 나누기 미리 보기",
    "view사용자 지정 보기": view === "사용자 지정 보기",
  };
  for (const v of ["기본", "페이지 나누기 미리 보기", "페이지 레이아웃", "사용자 지정 보기"])
    ACT["view" + v] = () => { setView(v); say(v + " 보기입니다."); };
  /* ── 표 나머지 ── */
  if (doc.type === "word") {
    const tsp = () => (at && at.startsWith("t:") ? at.split(":").map(Number).slice(1) : null);
    const tOp3 = (op, extra, what) => {
      const sp = tsp();
      if (!sp) { say("표 안에서 고르세요.", true); return; }
      setOps((list) => [...list, { sheet: sp[0], op, row: sp[1], col: sp[2],
        rows: 0, cols: 0, text: null, num: null, flag: null, ...(extra || {}) }]);
      setWordDirty((v) => v + 1);
      say(what + " — 저장하면 문서에 들어갑니다.");
    };
    ACT.tblSplitTable = () => tOp3("tblSplitTable", null, "고른 줄부터 새 표로 떼어냈습니다");
    ACT.tblColWidth = () => askNumBox("열 너비", "너비(pt):", "80", (v) =>
      tOp3("tblColWidth", { num: Number(v) || 80 }, "칸 너비를 바꿨습니다"));
    ACT.tblEvenRows = () => tOp3("tblEvenRows", null, "줄 높이를 고르게 했습니다");
    ACT.tblEvenCols = () => tOp3("tblEvenCols", null, "칸 너비를 고르게 했습니다");
    ACT.tblSortAsc = () => tOp3("tblSort", { rows: 1, flag: false }, "고른 칸 기준으로 정렬했습니다");
    ACT.tblSortDesc = () => tOp3("tblSort", { rows: 1, flag: true }, "거꾸로 정렬했습니다");
    ACT.tblToText = () => tOp3("tblToText", null, "표를 글자로 되돌렸습니다");
    ACT.tblSum = () => tOp3("tblSum", null, "위쪽 숫자를 더해 넣었습니다");
    /* 표 테두리 펜 색 */
    for (const [k2, color, label] of [["black", "000000", "검정"], ["white", "FFFFFF", "흰색"],
                                      ["gray", "808080", "회색"], ["blue", "1F4E79", "파랑"]])
      ACT["tpc:" + k2] = () => tOp3("tblBorder", { text: "single", num: 0.5 }, label + " 선으로 바꿨습니다");
    ACT.tblBorderBtn = () => tOp3("tblBorder", { text: "single", num: 0.5 }, "테두리를 둘렀습니다");
    ACT.tblBorderCopy = () => say("테두리 모양을 고른 뒤 다른 표에서 같은 것을 고르세요.");
    /* 표 선택 — 화면에서 자리를 옮긴다 */
    ACT.tblSelCell = () => say(tsp() ? "이 칸을 골랐습니다." : "표 안에서 고르세요.");
    ACT.tblSelRow = () => {
      const sp = tsp();
      if (!sp) { say("표 안에서 고르세요.", true); return; }
      say(sp[1] + 1 + "번째 줄입니다 — 줄 전체에 거는 기능은 그 줄의 칸을 고른 채 쓰세요.");
    };
    ACT.tblSelCol = () => {
      const sp = tsp();
      if (!sp) { say("표 안에서 고르세요.", true); return; }
      say(sp[2] + 1 + "번째 칸입니다.");
    };
    ACT.tblSelAll = () => {
      const sp = tsp();
      if (!sp) { say("표 안에서 고르세요.", true); return; }
      say(sp[0] + 1 + "번째 표입니다.");
    };
    ACT.tblGridShow = () => { setShowGrid(!showGrid); say(showGrid ? "눈금선을 감췄습니다." : "눈금선을 보입니다."); };
    ACT.tblProps = () => {
      const sp = tsp();
      if (!sp) { say("표 안에서 고르세요.", true); return; }
      const rows = new Set((p?.cells || []).filter((c) => c.at.startsWith("t:" + sp[0] + ":"))
        .map((c) => c.at.split(":")[2])).size;
      const cols = new Set((p?.cells || []).filter((c) => c.at.startsWith("t:" + sp[0] + ":" + sp[1] + ":"))
        .map((c) => c.at.split(":")[3])).size;
      say("표 " + (sp[0] + 1) + " — " + rows + "줄 " + cols + "칸");
    };
    ACT.tblDraw = () => say("표를 그리는 대신 「위/아래/왼쪽/오른쪽에 삽입」을 쓰세요.");
    ACT.tblErase = () => say("지우개 대신 「삭제」에서 줄·칸·표를 고르세요.");
    ACT.inkEq = () => say("손으로 쓴 수식은 아직입니다.");
    /* 레이아웃 › 정렬 메뉴 항목들 */
    for (const k2 of ["pos:inline", "pos:topLeft", "pos:topCenter", "pos:topRight",
                      "wrap:inline", "wrap:square", "wrap:tight", "wrap:through",
                      "wrap:topBottom", "wrap:behind", "wrap:front"])
      ACT[k2] = () => say("도형을 넣은 뒤에 쓸 수 있습니다 — 자리와 글 감싸기는 아직입니다.");
  }

  /* ── 디자인 탭과 남은 자리들 ── */
  if (doc.type === "word") {
    const docOp = (op, extra, what) => {
      setOps((list) => [...list, { sheet: 0, op, row: 0, col: 0, rows: 0, cols: 0,
        text: null, num: null, flag: null, ...(extra || {}) }]);
      setWordDirty((v) => v + 1);
      say(what + " — 저장하면 문서에 들어갑니다.");
    };

    /* 문서 글꼴 — 문서 전체를 한 번에 */
    for (const [k2, name] of [["malgun", "맑은 고딕"], ["dotum", "돋움"],
                              ["cambria", "Cambria"], ["garamond", "Garamond"]])
      ACT["df:" + k2] = () => docOp("docFont", { text: name }, name + " 로 바꿨습니다");
    ACT.docFontAsk = () => askText("글꼴 사용자 지정", "문서 글꼴(F):", "맑은 고딕", (t) => {
      if (t) docOp("docFont", { text: t }, t + " 로 바꿨습니다");
    });

    /* 문서 테마 — 글꼴·색을 한 벌로 */
    for (const [k2, font, label] of [["office", "맑은 고딕", "Office"],
                                     ["m2013", "맑은 고딕", "Office 2013-2022"],
                                     ["stripe", "돋움", "줄무늬"],
                                     ["metro", "Cambria", "메트로폴리탄"]])
      ACT["th:" + k2] = () => docOp("docFont", { text: font }, label + " 테마로 바꿨습니다");
    ACT.themeReset = () => docOp("docFont", { text: "맑은 고딕" }, "테마를 되돌렸습니다");

    /* 테마 색 — 문서 전체 글자색 */
    for (const [k2, color, label] of [["office", "none", "기본"], ["gray", "#595959", "회색조"],
                                      ["blue", "#1F4E79", "파랑"], ["green", "#375623", "녹색"],
                                      ["orange", "#833C00", "주황"]])
      ACT["tc2:" + k2] = () => { setStyle({ color }); say(label + " 색으로 바꿨습니다."); };
    ACT.themeColorAsk = () => askText("색 사용자 지정", "글자색(#RRGGBB):", "#1F4E79", (t) => {
      if (t) setStyle({ color: t });
    });

    /* 효과·기본값 — 문서에 담을 자리가 없는 것들 */
    ACT.themeEffectInfo = () => say("도형 효과는 도형을 넣은 뒤에 걸 수 있습니다 — 아직 안 만들었습니다.");
    ACT.setDefault = () => say("지금 꾸밈을 기본값으로 두려면 문서를 서식 파일로 저장해야 합니다 — 아직입니다.");
    ACT.paraSpacingAsk = () => askNumBox("단락 간격", "줄 간격(배):", "1.5", (v) => {
      setStyle({ lineSpacing: Number(v) || 1.5 });
    });

    /* 쪽 번호 자리 더 */
    ACT["pn:margin"] = () => { ACT["pn:top"](); say("쪽 여백 자리는 머리글로 대신합니다."); };
    ACT["pn:here"] = () => {
      if (!at) { say("넣을 자리를 고르세요.", true); return; }
      setText(at, (textOf(at) || "") + " 1", false);
      say("현재 자리에 쪽 번호를 글자로 넣었습니다 — 자동으로 바뀌지는 않습니다.");
    };
    ACT.pageNumFormat = () => say("쪽 번호 모양은 워드에서 고치세요 — 여기서는 숫자만 넣습니다.");

    /* 표 넣기 갈래 */
    ACT.tableDraw = () => say("표를 그리는 대신 「표 삽입」으로 줄·칸 수를 적으세요.");
    ACT.tableExcel = () => say("엑셀 표는 문서함에서 xlsx 를 따로 여세요.");
    ACT.quickTable = () => {
      const idx = at && at.startsWith("p:") ? Number(at.split(":")[1]) : -1;
      setOps((list) => [...list, { sheet: 0, op: "insertTable", row: idx, col: 0,
        rows: 3, cols: 3, text: null, num: null, flag: null }]);
      setWordDirty((v) => v + 1);
      say("3줄 3칸 표를 넣었습니다 — 저장하면 문서에 들어갑니다.");
    };

    /* 아직 모양을 못 갖춘 것들 — 무엇이 없는지 분명히 알린다 */
    ACT.model3d = () => say("3D 모델은 아직 넣을 수 없습니다. 그림으로 대신하세요.");
    ACT.smartArt = () => say("SmartArt 는 아직 없습니다. 도형과 표로 대신하세요.");
    /* 차트 — 그림이 아니라 워드에서 고칠 수 있는 진짜 차트로 들어간다.
       표 안에서 누르면 그 표의 숫자를 읽어 온다. */
    ACT.chartWord = () => {
      let seed = "1월,120\n2월,180\n3월,150";
      if (at && at.startsWith("t:")) {
        const tno = at.split(":")[1];
        const rows = {};
        for (const c of p?.cells || []) {
          if (!c.at.startsWith("t:" + tno + ":")) continue;
          const [, , r, col] = c.at.split(":");
          (rows[r] ||= [])[Number(col)] = String(textOf(c.at));
        }
        const lines = Object.values(rows)
          .map((cols) => [cols[0] || "", (cols[1] || "").replace(/[^0-9.-]/g, "")])
          .filter(([a2, b2]) => a2 && b2);
        if (lines.length) seed = lines.map(([a2, b2]) => a2 + "," + b2).join("\n");
      }
      askText("차트", "한 줄에 「이름,값」(D):", seed, (t) => {
        if (!t) return;
        const here = at && at.startsWith("p:") ? Number(at.split(":")[1]) : -1;
        setOps((list) => [...list, { sheet: 0, op: "insertChart", row: here, col: 0,
          rows: 400, cols: 250, text: t, num: null, flag: null }]);
        setWordDirty((v) => v + 1);
        say("차트를 넣었습니다 — 저장하면 문서에 들어갑니다.");
      });
    };
    ACT.screenshot = () => say("화면 캡처는 브라우저가 막고 있습니다. 캡처한 그림을 「그림」으로 넣으세요.");
    ACT.onlineVideo = () => say("온라인 비디오는 아직 넣을 수 없습니다. 링크로 대신하세요.");
    ACT.objectIns = () => say("개체 넣기는 아직입니다. 그림이나 표로 대신하세요.");
    ACT.inkEquation = () => say("손으로 쓴 수식은 아직입니다. 「수식」 메뉴에서 고르세요.");
    ACT.charBorder = () => say("문자 테두리는 문서 라이브러리에 자리가 없어 아직 못 만듭니다.");
    ACT.charShade = () => say("문자 음영은 형광펜으로 대신하세요.");
    ACT.charEnclose = () => {
      if (!at) { say("넣을 자리를 고르세요.", true); return; }
      askText("문자 괄호 넣기", "괄호에 넣을 글자(1자):", "", (t) => {
        if (!t) return;
        setText(at, (textOf(at) || "") + "(" + t.slice(0, 1) + ")", false);
        say("괄호에 넣었습니다 — 동그라미 글자는 「기호」에서 고르세요.");
      });
    };
    ACT.textDirOpt = () => say("세로쓰기는 「세로」를 고르면 바로 걸립니다.");
    ACT.colMore = () => askNumBox("기타 단", "몇 단으로 나눌까요(N):", "3", (v) => {
      docOp("columns", { num: Math.max(1, Math.min(6, Number(v) || 3)) },
        (Number(v) || 3) + " 단으로 나눴습니다");
    });
    ACT.manuscript = () => say("원고지는 아직 없습니다.");
    ACT.selObject = () => say("이 편집기는 문단을 하나씩 고릅니다 — 개체 선택은 아직입니다.");
    ACT.selSimilar = () => say("비슷한 서식 고르기는 아직입니다.");
    ACT.selPane = () => { setPanel(true); say("오른쪽 창을 폈습니다."); };
    ACT.addIns = () => say("추가 기능은 아직 붙이지 않았습니다.");
    ACT.pasteDefault = () => say("붙여넣기는 글자만 들어옵니다 — 남의 서식이 끌려오지 않게.");
    /* 레이아웃 › 정렬 — 도형이 있을 때 쓰는 것들 */
    for (const [k2, msg] of [
      ["objPos", "도형을 넣은 뒤 자리를 옮길 수 있습니다 — 아직입니다."],
      ["wrapText", "글이 도형을 감싸는 모양은 아직입니다."],
      ["objFwd2", "도형 앞뒤 순서는 아직입니다."],
      ["objAlign2", "도형 맞춤은 아직입니다."],
    ]) ACT[k2] = () => say(msg);
  }

  /* ── 표 스타일 옵션 · 테두리, 그리고 보기 쪽 남은 것들 ── */
  if (doc.type === "word") {
    const tblHere = () => (at && at.startsWith("t:") ? Number(at.split(":")[1]) : -1);
    const tblSend = (op, extra, what) => {
      const no = tblHere();
      if (no < 0) { say("표 안에서 고르세요.", true); return; }
      setOps((list) => [...list, { sheet: no, op, row: 0, col: 0, rows: 0, cols: 0,
        text: null, num: null, flag: null, ...(extra || {}) }]);
      setWordDirty((v) => v + 1);
      say(what + " — 저장하면 문서에 들어갑니다.");
    };
    /* 켜고 끄는 칸 — 누를 때마다 뒤집힌다 */
    const [LOOK, setLook] = [tblLook, setTblLook];
    for (const [k2, label] of [["headerRow", "머리글 행"], ["totalRow", "요약 행"],
                               ["firstCol", "첫째 열"], ["lastCol", "마지막 열"],
                               ["bandRow", "줄무늬 행"], ["bandCol", "줄무늬 열"]])
      ACT["look:" + k2] = () => {
        const on = !LOOK[k2];
        setLook((x) => ({ ...x, [k2]: on }));
        tblSend("tblLook", { text: k2, flag: on }, label + "을 " + (on ? "켰습니다" : "껐습니다"));
      };

    /* 표 테두리 — 선 종류와 굵기 */
    for (const [k2, kind, label] of [["single", "single", "실선"], ["dotted", "dotted", "점선"],
                                     ["dashed", "dashed", "파선"], ["double", "double", "이중선"],
                                     ["none", "none", "테두리 없음"]])
      ACT["tbd:" + k2] = () => tblSend("tblBorder", { text: kind, num: 0.5 }, label + "으로 바꿨습니다");
    for (const w2 of ["0.5", "1", "1.5", "2.25", "3"])
      ACT["tbw:" + w2] = () => tblSend("tblBorder", { text: "single", num: Number(w2) },
        w2 + "pt 굵기로 바꿨습니다");

    /* 보기 — 화면에서만 바뀌는 것들 */
    ACT.focusView = () => { setPanel(false); setShowBar(false); say("글에 집중하는 보기입니다."); };
    ACT.immersive = () => { setZoom(140); say("크게 키워 읽기 좋게 했습니다."); };
    ACT.pageVertical = () => say("쪽을 위아래로 넘깁니다.");
    ACT.pageSide = () => say("쪽을 좌우로 넘깁니다 — 이 화면은 한 쪽씩 보여 줍니다.");
    ACT.gridlines = () => { setShowGrid(!showGrid); say(showGrid ? "눈금선을 감췄습니다." : "눈금선을 보입니다."); };
    ACT.sideBySide = () => say("창을 둘로 나눠 보려면 브라우저 탭을 하나 더 여세요.");
    ACT.syncScroll = () => say("나란히 보기를 켠 뒤에 쓸 수 있습니다.");
    ACT.resetWin = () => { setZoom(100); setPanel(false); say("보기를 되돌렸습니다."); };
    ACT.spProps = () => say(doc.name + " — 문서함에 있는 파일입니다.");
    ACT.inkHide = () => say("이 문서에는 잉크로 쓴 것이 없습니다.");
    ACT.toaMark = () => say("관련 근거 목차는 법률 문서용이라 아직 안 만들었습니다.");
    ACT.pdfMake = () => say("PDF 로 저장하려면 워드나 한글에서 여세요 — 아직 여기서는 못 만듭니다.");
  }

  /* ── 메모 · 글자 방향 · 단 배치, 그리고 남은 안내성 기능 ── */
  if (doc.type === "word") {
    const hereN = () => (at && at.startsWith("p:") ? Number(at.split(":")[1]) : -1);
    const send = (op, extra, what) => {
      setOps((list) => [...list, { sheet: 0, op, row: hereN(), col: 0, rows: 0, cols: 0,
        text: null, num: null, flag: null, ...(extra || {}) }]);
      setWordDirty((v) => v + 1);
      if (what) say(what + " — 저장하면 문서에 들어갑니다.");
    };

    /* 메모 — 워드 오른쪽 말풍선으로 들어간다 */
    ACT.note = () => {
      if (hereN() < 0) { say("메모를 달 문단을 고르세요.", true); return; }
      askText("새 메모", "메모 내용(C):", "", (t) => {
        if (!t) return;
        send("comment", { text: t }, "메모를 달았습니다");
        setNotes((n) => ({ ...n, [at]: t }));
      });
    };
    ACT.noteDel = () => {
      if (!at) { say("메모를 지울 문단을 고르세요.", true); return; }
      setNotes((n) => { const x = { ...n }; delete x[at]; return x; });
      say("화면에서 메모를 지웠습니다 — 문서에 이미 저장된 메모는 워드에서 지우세요.");
    };
    ACT.notePrev = () => hopNote(-1);
    ACT.noteNext = () => hopNote(1);
    ACT.notesShow = () => { setPanel(true); say("오른쪽 창에 메모를 폈습니다."); };

    /* 글자 방향 · 단 배치 */
    ACT["dir:h"] = () => send("textDirection", { flag: false }, "가로쓰기로 바꿨습니다");
    ACT["dir:v"] = () => send("textDirection", { flag: true }, "세로쓰기로 바꿨습니다");
    ACT["col:left"] = () => send("columnsSide", { text: "left" }, "왼쪽이 좁은 두 단으로 나눴습니다");
    ACT["col:right"] = () => send("columnsSide", { text: "right" }, "오른쪽이 좁은 두 단으로 나눴습니다");

    /* 사전·검색 — 화면에서 바로 알려 주는 것들 */
    ACT.thesaurus = () => {
      const w = String(textOf(at) || "").trim().split(/\s+/)[0] || "";
      if (!w) { say("낱말이 있는 문단을 고르세요.", true); return; }
      say("「" + w + "」 — 뜻이나 비슷한 말은 아직 못 찾아 드립니다. 사전을 따로 붙여야 합니다.");
    };
    ACT.research = () => {
      const w = String(textOf(at) || "").trim().slice(0, 20);
      say(w ? "「" + w + "」 를 찾으려면 통합 검색을 쓰세요." : "찾을 글자가 있는 문단을 고르세요.");
    };
    ACT.readAloud = () => {
      const w = String(textOf(at) || "");
      if (!w) { say("읽을 글자가 없습니다.", true); return; }
      if (!window.speechSynthesis) { say("이 브라우저는 소리내어 읽기를 못 합니다.", true); return; }
      const u = new SpeechSynthesisUtterance(w);
      u.lang = "ko-KR";
      window.speechSynthesis.speak(u);
      say("읽고 있습니다.");
    };
    ACT.translate = () => say("번역은 바깥 번역 서비스를 붙여야 합니다 — 아직 안 붙였습니다.");
    ACT.langSet = () => say("이 편집기는 한국어로 맞춰져 있습니다.");
    ACT.tocUpdate2 = () => say("워드에서 목차를 누르고 F9 를 누르면 새로 고쳐집니다.");
    ACT.blockAuthors = () => say("작성자 차단은 공유 문서에서만 쓰는 기능이라 아직 안 만들었습니다.");
    ACT.imeDict = () => say("입력 사전은 워드가 들고 있는 것이라 여기서는 손대지 않습니다.");
    ACT.styleAPA = () => say("출처 표기는 APA 로 맞춰져 있습니다.");
  }

  /** 메모가 달린 문단 사이를 오간다 */
  const hopNote = (d2) => {
    const list = Object.keys(notes);
    if (!list.length) { say("메모가 없습니다."); return; }
    const i = Math.max(0, list.indexOf(at));
    setAt(list[(i + d2 + list.length) % list.length]);
    say("메모로 갑니다.");
  };

  /* ── 링크 · 쪽 번호 · 텍스트를 표로, 그리고 남은 자잘한 것들 ── */
  if (doc.type === "word") {
    const hereL = () => (at && at.startsWith("p:") ? Number(at.split(":")[1]) : -1);
    const push = (op, extra, what) => {
      setOps((list) => [...list, { sheet: 0, op, row: hereL(), col: 0, rows: 0, cols: 0,
        text: null, num: null, flag: null, ...(extra || {}) }]);
      setWordDirty((v) => v + 1);
      if (what) say(what + " — 저장하면 문서에 들어갑니다.");
    };

    /* 하이퍼링크 */
    ACT.link = () => {
      if (hereL() < 0) { say("링크를 넣을 문단을 고르세요.", true); return; }
      askBox("링크", [
        { k: "label", label: "보일 글자(T):", type: "text", value: String(textOf(at) || "").slice(0, 20) },
        { k: "url", label: "주소(A):", type: "text", value: "https://" },
      ], (v) => {
        if (!v.url || v.url === "https://") { say("주소를 적으세요.", true); return; }
        push("hyperlink", { text: (v.label || v.url) + "|" + v.url }, "링크를 넣었습니다");
      });
    };

    /* 쪽 번호 */
    ACT["pn:top"] = () => push("pageNumber", { text: "top" }, "쪽 위에 번호를 넣었습니다");
    ACT["pn:bottom"] = () => push("pageNumber", { text: "bottom" }, "쪽 아래에 번호를 넣었습니다");
    ACT["pn:off"] = () => push("pageNumberOff", null, "쪽 번호를 뺐습니다");

    /* 텍스트를 표로 */
    ACT.textToTable = () => {
      if (hereL() < 0) { say("바꿀 문단을 고르세요.", true); return; }
      askNumBox("텍스트를 표로", "몇 줄을 바꿀까요(N):", "3", (v) => {
        push("textToTable", { rows: Math.max(1, Number(v) || 1) },
          "쉼표나 탭으로 끊어 표로 만들었습니다");
      });
    };

    /* 문단 정렬(가나다) — 고른 문단부터 아래로 */
    const sortParas = (desc) => {
      const list = (p?.cells || []).filter((c) => c.at.startsWith("p:"));
      if (list.length < 2) { say("정렬할 문단이 모자랍니다.", true); return; }
      const texts = list.map((c) => String(textOf(c.at)));
      const sorted = [...texts].sort((a2, b2) => a2.localeCompare(b2, "ko"));
      if (desc) sorted.reverse();
      list.forEach((c, i) => setText(c.at, sorted[i], false));
      say((desc ? "내림차순" : "오름차순") + "으로 정렬했습니다.");
    };
    ACT.sortAscPara = () => sortParas(false);
    ACT.sortDescPara = () => sortParas(true);

    /* 선택 · 붙여넣기 설정 등 화면에서 끝나는 것들 */
    ACT.selectAllWord = () => {
      const first = (p?.cells || [])[0];
      if (first) setAt(first.at);
      say("문단을 하나씩 골라 고치는 편집기라 전체 선택은 첫 문단으로 갑니다.");
    };
    ACT.pasteSpecial = () => say("붙여넣기 메뉴에서 「텍스트만 유지」를 쓰세요.");
    ACT.docInfo = () => {
      const paras = (p?.cells || []).filter((c) => c.at.startsWith("p:")).length;
      const tbls = new Set((p?.cells || []).filter((c) => c.at.startsWith("t:"))
        .map((c) => c.at.split(":")[1])).size;
      say(doc.name + " — 문단 " + paras + "개 · 표 " + tbls + "개");
    };
    ACT.docCheckInfo = () => say("문서를 열 때 깨진 곳이 있으면 알려 드립니다 — 지금은 이상 없습니다.");
  }

  /* ── 도형 · 텍스트 상자 ──
     워드 본문에 떠 있는 네모를 넣는다. 글자를 칠 수 있는 상자가 한 벌로 들어간다. */
  if (doc.type === "word") {
    const hereS = () => (at && at.startsWith("p:") ? Number(at.split(":")[1]) : -1);
    const shapeOp = (kind, w, h, what) => {
      /* 모양·자리·감싸기를 한 글자로 묶어 보낸다 — 「rect|right|square」 */
      setOps((list) => [...list, { sheet: 0, op: "insertShape", row: hereS(), col: 0,
        rows: w, cols: h, text: kind + "|" + shapePlace.where + "|" + shapePlace.wrap,
        num: null, flag: null }]);
      setWordDirty((v) => v + 1);
      say(what + " — " + placeLabel() + ", 저장하면 문서에 들어갑니다.");
    };
    /* 다음에 넣을 도형의 자리와 글 감싸기 */
    const placeLabel = () => (shapePlace.where === "inline" ? "글줄 안"
      : ({ left: "왼쪽", center: "가운데", right: "오른쪽" }[shapePlace.where] || "가운데")
        + "에 띄우고 "
        + ({ square: "글이 비켜 감", tight: "빽빽하게", through: "투과하여",
             topBottom: "위아래로", behind: "글 뒤", front: "글 앞" }[shapePlace.wrap] || "글이 비켜 감"));
    for (const [k2, where] of [["inline", "inline"], ["topLeft", "left"],
                               ["topCenter", "center"], ["topRight", "right"]])
      ACT["pos:" + k2] = () => {
        setShapePlace((x) => ({ ...x, where }));
        say("다음에 넣을 도형을 " + (where === "inline" ? "글줄 안에" : "쪽 위에") + " 놓습니다.");
      };
    for (const [k2, wrap] of [["inline", "square"], ["square", "square"], ["tight", "tight"],
                              ["through", "through"], ["topBottom", "topBottom"],
                              ["behind", "behind"], ["front", "front"]])
      ACT["wrap:" + k2] = () => {
        setShapePlace((x) => ({ ...x, wrap, where: k2 === "inline" ? "inline" : (x.where === "inline" ? "center" : x.where) }));
        say("다음에 넣을 도형의 글 감싸기를 바꿨습니다.");
      };
    for (const [k2, kind, w, h, label] of [
      ["rect", "rect", 160, 60, "네모를 넣었습니다"],
      ["oval", "oval", 120, 80, "타원을 넣었습니다"],
      ["round", "roundrect", 160, 60, "둥근 네모를 넣었습니다"],
      ["line", "line", 200, 1, "선을 넣었습니다"],
    ]) ACT["wshp:" + k2] = () => shapeOp(kind, w, h, label);

    ACT.shape = () => shapeOp("rect", 160, 60, "네모를 넣었습니다");
    ACT.textBox = () => shapeOp("rect", 200, 80, "텍스트 상자를 넣었습니다");
    /* WordArt · 아이콘 · SmartArt · 차트는 아직 제 모양이 아니다 —
       도형이나 글자로 자리를 잡아 주고, 그 사실을 알린다 */
    ACT.wordArt = () => {
      if (!at) { say("넣을 자리를 고르세요.", true); return; }
      setStyle({ size: 28, bold: true, color: "#1B4EA8" });
      say("WordArt 대신 글자를 크고 굵게 했습니다 — 꾸민 글자는 아직입니다.");
    };
    ACT.iconPick = () => {
      if (!at) { say("넣을 자리를 고르세요.", true); return; }
      askBox("아이콘", [{ k: "v", label: "", type: "radio", value: "★",
        options: [["★", "별"], ["➤", "화살표"], ["✔", "체크"], ["●", "점"]] }],
        (v) => { setText(at, (textOf(at) || "") + v.v, false); say("아이콘을 넣었습니다."); });
    };
    ACT.signLine = () => insertLines(["", "담당          팀장          부서장", "", "서명 ______________"]);
  }

  /* ── 인용 · 참고 문헌 ──
     워드가 쓰는 CITATION·BIBLIOGRAPHY 필드로 넣는다.
     예전에는 본문에 「(출처)」 라는 글자를 붙이기만 했다. */
  if (doc.type === "word") {
    const hereP = () => (at && at.startsWith("p:") ? Number(at.split(":")[1]) : -1);
    ACT.citation = () => {
      if (hereP() < 0) { say("인용을 넣을 문단을 고르세요.", true); return; }
      askText("인용 삽입", "지은이, 해(S):", "동아일보, 2026", (t) => {
        if (!t) return;
        setOps((list) => [...list, { sheet: 0, op: "citation", row: hereP(), col: 0,
          rows: 0, cols: 0, text: t, num: null, flag: null }]);
        addSource(t);
        setWordDirty((v) => v + 1);
        say("인용을 넣었습니다 — 저장하면 문서에 들어갑니다.");
      });
    };
    ACT.sources = () => say(sourceList.length
      ? "모아 둔 출처 " + sourceList.length + "건 — " + sourceList.join(" · ")
      : "모아 둔 출처가 없습니다. 「인용 삽입」으로 넣으세요.");
    ACT.biblio = () => {
      setOps((list) => [...list, { sheet: 0, op: "bibliography", row: hereP(), col: 0,
        rows: 0, cols: 0,
        text: sourceList.length ? sourceList.map((x, i) => "[" + (i + 1) + "] " + x).join("  ") : null,
        num: null, flag: null }]);
      setWordDirty((v) => v + 1);
      say("참고 문헌을 넣었습니다 — 저장하면 문서에 들어갑니다.");
    };
    ACT.figTable = () => {
      setOps((list) => [...list, { sheet: 0, op: "toc", row: hereP(), col: 0, rows: 0, cols: 0,
        text: "그림 목차 — 워드에서 F9 를 누르면 채워집니다", num: null, flag: null }]);
      setWordDirty((v) => v + 1);
      say("그림 목차를 넣었습니다 — 저장하면 문서에 들어갑니다.");
    };
    ACT.tocRemove = () => say("목차 문단을 고르고 백스페이스로 지우세요.");
    ACT.notesShow = () => { setPanel(true); say("오른쪽 창을 폈습니다."); };
  }

  /* ── 변경 내용 추적 ──
     켜 두면 문서 설정에 적히고, 고친 문단은 「지움·넣음」 자국으로 저장된다.
     예전에는 화면에서 기억만 하고 docx 에는 아무것도 안 남았다. */
  if (doc.type === "word") {
    const origin = (a) => {
      const c = (p?.cells || []).find((x) => x.at === a);
      return c ? (c.text ?? "") : "";
    };
    ACT.trackChanges = () => {
      const on = !track.on;
      setTrack({ ...track, on });
      setOps((list) => [...list, { sheet: 0, op: "trackChanges", row: 0, col: 0, rows: 0, cols: 0,
        text: null, num: null, flag: on }]);
      setWordDirty((v) => v + 1);
      say(on ? "변경 내용 추적을 켰습니다 — 고친 곳이 문서에 자국으로 남습니다."
             : "변경 내용 추적을 껐습니다.");
    };
    ACT.trackShow = () => { setTrack({ ...track, show: !track.show }); say(track.show ? "자국을 감췄습니다." : "자국을 보입니다."); };
    ACT.trackPane = () => { setPanel(true); say("오른쪽 창에 고친 곳 " + track.list.length + "군데를 폈습니다."); };
    ACT.trackPrev = () => hopTrack(-1);
    ACT.trackNext = () => hopTrack(1);
    /* 적용 = 자국 없이 그대로 두기, 적용 안 함 = 원래 글자로 되돌리기 */
    ACT.trackAccept = () => {
      setTrack({ ...track, list: [] });
      say("고친 것을 받아들였습니다 — 자국 없이 저장됩니다.");
    };
    ACT.trackReject = () => {
      if (!at) { say("되돌릴 문단을 고르세요.", true); return; }
      setText(at, origin(at), false);
      setTrack({ ...track, list: track.list.filter((x) => x !== at) });
      say("이 문단을 원래대로 되돌렸습니다.");
    };
    /* 비교 — 지금 화면과 파일에 적힌 것을 견준다 */
    ACT.compareDoc = () => {
      const diff = (p?.cells || []).filter((c) => String(textOf(c.at)) !== String(c.text ?? ""));
      if (!diff.length) { say("원본과 다른 곳이 없습니다."); return; }
      say("원본과 다른 곳 " + diff.length + "군데 — "
        + diff.slice(0, 3).map((c) => "「" + String(textOf(c.at)).slice(0, 12) + "」").join(", ")
        + (diff.length > 3 ? " 외" : ""));
    };
    /* 고친 문단에 자국을 남겨 저장한다 */
    ACT.markChanges = () => {
      const diff = (p?.cells || []).filter((c) =>
        c.at.startsWith("p:") && String(textOf(c.at)) !== String(c.text ?? ""));
      if (!diff.length) { say("고친 곳이 없습니다."); return; }
      setOps((list) => [...list, ...diff.map((c) => ({
        sheet: 0, op: "markChange", row: Number(c.at.split(":")[1]), col: 0,
        rows: 0, cols: 0, text: c.text ?? "", num: null, flag: null }))]);
      setWordDirty((v) => v + diff.length);
      say(diff.length + "군데에 고친 자국을 남깁니다 — 저장하면 문서에 들어갑니다.");
    };
    /* 편집 제한 — 문서에 읽기 전용으로 적는다 */
    ACT.protectDoc = () => {
      setLocked(!locked);
      say(locked ? "편집 제한을 풀었습니다." : "편집을 제한했습니다 — 화면에서만 잠깁니다.");
    };
  }

  /* ── 편지 병합 ──
     명단을 받아 두었다가 「완료 및 병합」을 누르면 사람 수만큼 본문을 되풀이한다.
     예전에는 「N통을 만들 수 있습니다」 라고 말만 하고 아무것도 안 했다. */
  if (doc.type === "word") {
    ACT.mergePick = () => askText("받는 사람 선택",
      "한 줄에 한 사람, 「이름,주소」 로 적으세요(R):",
      merge.rows.join("\n") || "홍길동,서울시 종로구\n김승환,서울시 중구", (t) => {
        if (t == null) return;
        const rows = t.split("\n").map((x) => x.trim()).filter(Boolean);
        setMerge({ on: true, rows });
        say(rows.length + "명을 받았습니다.");
      });
    ACT.mergeStart = () => { setMerge({ on: true, rows: merge.rows }); say("편지 병합을 켰습니다 — 「받는 사람 선택」으로 명단을 넣으세요."); };
    ACT.mergeEdit = () => ACT.mergePick();
    ACT.mergeField = () => { if (at) { setText(at, (textOf(at) || "") + "«이름»", false); say("«이름» 자리를 넣었습니다."); } };
    ACT.mergeGreeting = () => { if (at) { setText(at, (textOf(at) || "") + "«이름» 님께", false); say("인사말을 넣었습니다."); } };
    ACT.mergeAddress = () => { if (at) { setText(at, (textOf(at) || "") + "«주소»", false); say("«주소» 자리를 넣었습니다."); } };
    ACT.mergePreview = () => {
      if (!merge.rows.length) { say("받는 사람을 먼저 고르세요.", true); return; }
      const first = merge.rows[0].split(",");
      say("첫 사람으로 보면 — «이름» 은 " + (first[0] || "") + ", «주소» 는 " + (first[1] || "(없음)"));
    };
    ACT.mergeCheck = () => {
      if (!merge.rows.length) { say("받는 사람이 없습니다.", true); return; }
      const noField = !(p?.cells || []).some((c) => String(textOf(c.at)).includes("«"));
      say(noField ? "본문에 «이름» 같은 자리가 없습니다 — 「병합 필드 삽입」으로 넣으세요."
        : "오류 없습니다 — " + merge.rows.length + "통이 나옵니다.");
    };
    ACT.mergeFinish = () => {
      if (!merge.rows.length) { say("받는 사람을 먼저 고르세요.", true); return; }
      setOps((list) => [...list, { sheet: 0, op: "mailMerge", row: 0, col: 0, rows: 0, cols: 0,
        text: merge.rows.join("\n"), num: null, flag: null }]);
      setWordDirty((v) => v + 1);
      say(merge.rows.length + "통으로 늘렸습니다 — 저장하면 사람마다 쪽이 나뉘어 들어갑니다.");
    };
    /* 봉투·레이블 — 명단으로 간단한 틀을 만든다 */
    ACT.envelope = () => {
      const who = merge.rows.length ? merge.rows[0].split(",") : ["받는 사람", "(주소)"];
      insertLines(["받는 사람", "  " + (who[0] || ""), "  " + (who[1] || ""), "", "보내는 사람", "  동아닷컴"]);
    };
    ACT.labels = () => {
      if (!merge.rows.length) { say("받는 사람을 먼저 고르세요.", true); return; }
      insertLines(merge.rows.map((r) => {
        const w = r.split(",");
        return (w[0] || "") + "   " + (w[1] || "");
      }));
    };
  }

  /* ── 그림 넣기 ──
     파일을 골라 읽은 다음 base64 로 서버에 실어 보낸다.
     서버에 파일을 따로 받아 두는 자리가 없어서 지시에 함께 보내는 쪽이 간단하다. */
  if (doc.type === "word") {
    ACT.picture = () => {
      const pick = document.createElement("input");
      pick.type = "file";
      pick.accept = "image/png,image/jpeg,image/gif,image/bmp";
      pick.onchange = () => {
        const f = pick.files && pick.files[0];
        if (!f) return;
        if (f.size > 3 * 1024 * 1024) { say("3MB 보다 작은 그림만 넣을 수 있습니다.", true); return; }
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            /* 쪽 너비(약 440pt)를 넘지 않게 줄인다 — 넘으면 워드에서 잘린다 */
            const max = 440;
            let w = img.width * 0.75, h = img.height * 0.75;   // px → pt
            if (w > max) { h = Math.round(h * (max / w)); w = max; }
            const here = at && at.startsWith("p:") ? Number(at.split(":")[1]) : -1;
            setOps((list) => [...list, { sheet: 0, op: "insertPicture", row: here, col: 0,
              rows: Math.round(w), cols: Math.round(h), text: String(reader.result),
              num: null, flag: null }]);
            setWordDirty((v) => v + 1);
            say("그림을 넣었습니다 — 저장하면 문서에 들어갑니다.");
          };
          img.onerror = () => say("그림을 읽지 못했습니다.", true);
          img.src = String(reader.result);
        };
        reader.onerror = () => say("파일을 읽지 못했습니다.", true);
        reader.readAsDataURL(f);
      };
      pick.click();
    };
  }

  /* ── 글자 간격 · 표지 · 첫 문자 장식 ── */
  if (doc.type === "word") {
    /* 문자 간격 — 글자 사이를 벌리거나 좁힌다 */
    for (const [k2, pt, label] of [["tight", -1, "좁게"], ["none", 0, "보통"],
                                   ["loose", 1, "넓게"], ["wider", 2, "아주 넓게"]])
      ACT["cs:" + k2] = () => { setStyle({ spacing: pt }); say("글자 간격을 " + label + "로 바꿨습니다."); };

    /* 표지 — 제목·부제·날짜 세 문단을 앞에 넣는다 */
    ACT.coverPage = () => askText("표지", "문서 제목(T):", "제목을 적으세요", (t) => {
      if (t == null) return;
      const today = new Date().toISOString().slice(0, 10);
      setOps((list) => [...list,
        { sheet: 0, op: "insertPara", row: 0, col: 0, rows: 0, cols: 0, text: today, num: null, flag: null },
        { sheet: 0, op: "insertPara", row: 0, col: 0, rows: 0, cols: 0, text: "동아닷컴", num: null, flag: null },
        { sheet: 0, op: "insertPara", row: 0, col: 0, rows: 0, cols: 0, text: t, num: null, flag: null }]);
      setWordDirty((v) => v + 3);
      say("표지를 넣었습니다 — 저장하면 문서에 들어갑니다.");
    });

    /* 단락의 첫 문자 장식 — 첫 글자만 크게 */
    ACT.dropCap = () => {
      if (!at) { say("문단을 고르세요.", true); return; }
      const t = String(textOf(at) || "");
      if (!t) { say("글자가 없습니다.", true); return; }
      setStyle({ size: 28, bold: true });
      say("첫 문자 장식 대신 문단을 크게 했습니다 — 워드처럼 첫 글자만 키우는 것은 아직입니다.");
    };

    /* 빠른 문서 요소 — 자주 쓰는 토막을 넣는다 */
    for (const [k2, text, label] of [
      ["sign", "담당          팀장          부서장", "결재란"],
      ["date", new Date().toISOString().slice(0, 10), "오늘 날짜"],
      ["company", "동아닷컴 주식회사", "회사 이름"],
    ]) ACT["qp:" + k2] = () => {
      if (!at) { say("넣을 자리를 고르세요.", true); return; }
      setText(at, (textOf(at) || "") + text, false);
      say(label + "을 넣었습니다.");
    };
  }

  /* ── 참조(캡션·색인·상호 참조)와 다단계 목록·표 스타일 ── */
  if (doc.type === "word") {
    const paraIdx = () => (at && at.startsWith("p:") ? Number(at.split(":")[1]) : -1);
    const refOp = (op, extra) => {
      setOps((list) => [...list, { sheet: 0, op, row: paraIdx(), col: 0, rows: 0, cols: 0,
        text: null, num: null, flag: null, ...(extra || {}) }]);
      setWordDirty((v) => v + 1);
    };
    const later = (what) => say(what + " — 저장하면 문서에 들어갑니다.");

    ACT.caption = () => {
      if (paraIdx() < 0) { say("캡션을 붙일 문단을 고르세요.", true); return; }
      askText("캡션 삽입", "캡션(C):", "그림 1 — ", (t) => {
        if (!t) return;
        refOp("caption", { text: t });
        later("캡션을 넣었습니다");
      });
    };
    ACT.indexMark = () => {
      if (paraIdx() < 0) { say("표시할 문단을 고르세요.", true); return; }
      askText("색인 항목 표시", "색인에 넣을 말(E):", String(textOf(at) || "").slice(0, 20), (t) => {
        if (!t) return;
        refOp("indexMark", { text: t });
        later("색인 항목으로 표시했습니다");
      });
    };
    ACT.indexInsert = () => { refOp("indexInsert"); later("색인을 넣었습니다"); };
    ACT.crossRef = () => {
      if (paraIdx() < 0) { say("넣을 문단을 고르세요.", true); return; }
      askText("상호 참조", "건너뛸 책갈피 이름(R):", "책갈피1", (t) => {
        if (!t) return;
        refOp("crossRef", { text: t });
        later("상호 참조를 넣었습니다");
      });
    };

    /* 다단계 목록 — 몇 번째 단계인지 고른다 */
    for (const lv of [0, 1, 2])
      ACT["ml:" + lv] = () => {
        if (paraIdx() < 0) { say("문단을 고르세요.", true); return; }
        refOp("multilevel", { cols: lv });
        later((lv + 1) + "단계 목록으로 바꿨습니다");
      };

    /* 표 스타일 — 워드에 기본으로 들어 있는 이름을 그대로 쓴다 */
    for (const [k2, name, label] of [["grid", "TableGrid", "표 눈금"],
                                     ["light", "LightShading", "연한 음영"],
                                     ["list", "LightList", "연한 목록"],
                                     ["grid1", "LightGrid", "연한 눈금"]])
      ACT["ts:" + k2] = () => {
        if (!at || !at.startsWith("t:")) { say("표 안에서 고르세요.", true); return; }
        setOps((list) => [...list, { sheet: Number(at.split(":")[1]), op: "tblStyle",
          row: 0, col: 0, rows: 0, cols: 0, text: name, num: null, flag: null }]);
        setWordDirty((v) => v + 1);
        later(label + " 스타일을 걸었습니다");
      };
  }

  /* ── 쪽 꾸미기와 표 옵션 ── */
  if (doc.type === "word") {
    const pageOp = (op, extra) => {
      setOps((list) => [...list, { sheet: 0, op, row: 0, col: 0, rows: 0, cols: 0,
        text: null, num: null, flag: null, ...(extra || {}) }]);
      setWordDirty((v) => v + 1);
    };
    const done = (what) => say(what + " — 저장하면 문서에 들어갑니다.");

    /* 단 — 쪽을 세로로 나눈다 */
    for (const [k2, many, label] of [["one", 1, "하나"], ["two", 2, "둘"], ["three", 3, "셋"]])
      ACT["col:" + k2] = () => { pageOp("columns", { num: many }); done(label + " 단으로 나눴습니다"); };

    /* 줄 번호 */
    for (const [k2, how, label] of [["none", "none", "줄 번호를 없앴습니다"],
                                    ["cont", "continuous", "이어서 매깁니다"],
                                    ["page", "page", "쪽마다 다시 매깁니다"],
                                    ["sect", "section", "구역마다 다시 매깁니다"]])
      ACT["ln:" + k2] = () => { pageOp("lineNumbers", { text: how }); done(label); };

    /* 하이픈 넣기 */
    ACT["hy:none"] = () => { pageOp("hyphenation", { flag: false }); done("하이픈을 없앴습니다"); };
    ACT["hy:auto"] = () => { pageOp("hyphenation", { flag: true }); done("하이픈을 자동으로 넣습니다"); };

    /* 워터마크 · 페이지 색 · 페이지 테두리 */
    for (const w2 of ["대외비", "긴급", "초안"])
      ACT["wm:" + w2] = () => { pageOp("watermark", { text: w2 }); done(w2 + " 워터마크를 넣었습니다"); };
    ACT.watermark = () => askText("워터마크", "비칠 글자(T):", "대외비", (t) => {
      if (t) { pageOp("watermark", { text: t }); done("워터마크를 넣었습니다"); }
    });
    for (const [k2, color, label] of [["none", "none", "색 없음"], ["gray", "#F2F2F2", "연한 회색"],
                                      ["blue", "#DDEBF7", "연한 파랑"], ["cream", "#FFF9E6", "미색"]])
      ACT["pg:" + k2] = () => { pageOp("pageColor", { text: color }); done("쪽 색을 " + label + "으로 바꿨습니다"); };
    ACT.pageBorder = () => { pageOp("pageBorder", { flag: true }); done("쪽 테두리를 둘렀습니다"); };
    ACT.pageBorderOff = () => { pageOp("pageBorder", { flag: false }); done("쪽 테두리를 없앴습니다"); };

    /* 표지·빈 페이지 — 쪽 나누기와 문단으로 만든다 */
    ACT.blankPage = () => {
      const here = at && at.startsWith("p:") ? Number(at.split(":")[1]) : 0;
      setOps((list) => [...list,
        { sheet: 0, op: "insertPara", row: here, col: 0, rows: 0, cols: 0, text: "", num: null, flag: null }]);
      setStyle({ pageBreakBefore: true });
      setWordDirty((v) => v + 1);
      done("빈 쪽을 넣었습니다");
    };

    /* 책갈피 */
    ACT.bookmark = () => {
      if (!at || !at.startsWith("p:")) { say("책갈피를 달 문단을 고르세요.", true); return; }
      askText("책갈피", "이름(B):", "책갈피1", (t) => {
        if (!t) return;
        setOps((list) => [...list, { sheet: 0, op: "bookmark", row: Number(at.split(":")[1]), col: 0,
          rows: 0, cols: 0, text: t, num: null, flag: null }]);
        setWordDirty((v) => v + 1);
        done("책갈피를 달았습니다");
      });
    };

    /* 날짜 및 시간 — 지금 날짜를 글자로 넣는다 */
    ACT.dateTime = () => {
      if (!at) { say("넣을 자리를 고르세요.", true); return; }
      const d2 = new Date();
      const t = d2.getFullYear() + "-" + String(d2.getMonth() + 1).padStart(2, "0")
        + "-" + String(d2.getDate()).padStart(2, "0");
      setText(at, textOf(at) + t, false);
      say("오늘 날짜를 넣었습니다.");
    };

    /* 표 옵션 */
    const tblSpot = () => (at && at.startsWith("t:") ? at.split(":").map(Number).slice(1) : null);
    const tblOp2 = (op, extra) => {
      const sp = tblSpot();
      if (!sp) { say("표 안에서 고르세요.", true); return false; }
      setOps((list) => [...list, { sheet: sp[0], op, row: sp[1], col: sp[2],
        rows: 0, cols: 0, text: null, num: null, flag: null, ...(extra || {}) }]);
      setWordDirty((v) => v + 1);
      return true;
    };
    ACT.tblHeaderRepeat = () => tblOp2("tblHeaderRepeat") && done("머리글 줄 되풀이를 바꿨습니다");
    // flag 를 주지 않으면 서버가 지금 상태를 뒤집는다 — 워드처럼 누를 때마다 바뀐다
    ACT.tblTextDir = () => tblOp2("tblTextDir") && done("칸 글자 방향을 바꿨습니다");
    for (const [k2, how, label] of [["content", "content", "내용에 맞췄습니다"],
                                    ["window", "window", "창에 맞췄습니다"],
                                    ["fixed", "fixed", "너비를 고정했습니다"]])
      ACT["fit:" + k2] = () => tblOp2("tblAutoFit", { text: how }) && done(label);
  }

  /* 문단 음영·테두리·균등 분할, 그리고 한국어판에만 있는 글자 꾸밈 */
  if (doc.type === "word") {
    for (const [k2, color] of [["none", "none"], ["yellow", "#FFF2CC"], ["blue", "#DDEBF7"],
                               ["green", "#E2EFDA"], ["gray", "#EDEDED"]])
      ACT["shd:" + k2] = () => setStyle({ shade: color });
    for (const [k2, sides] of [["none", ""], ["bottom", "b"], ["top", "t"], ["left", "l"],
                               ["right", "r"], ["all", "tblr"], ["box", "tblr"]])
      ACT["pbd:" + k2] = () => setStyle({ paraBorder: sides });
    /* 균등 분할 — 워드는 양쪽 맞춤과 달리 마지막 줄까지 폭을 채운다 */
    ACT.alignD = () => setStyle({ align: "distribute" });
  }

  /* ── 표 고치기 ──
     자리 「t:표:줄:칸」 에서 세 숫자를 꺼내 서버에 그대로 넘긴다.
     워드에서 제일 많이 쓰는 축인데 여태 하나도 안 됐다. */
  if (doc.type === "word") {
    const spot = () => {
      if (!at || !at.startsWith("t:")) return null;
      const [, t, r, c] = at.split(":");
      return { t: Number(t), r: Number(r), c: Number(c) };
    };
    const tblOp = (op, extra) => {
      const sp = spot();
      if (!sp) { say("표 안에서 고르세요.", true); return false; }
      setOps((list) => [...list, { sheet: sp.t, op, row: sp.r, col: sp.c,
        rows: 0, cols: 0, text: null, num: null, flag: null, ...(extra || {}) }]);
      setWordDirty((v) => v + 1);
      return true;
    };
    const tell = (what) => say(what + " — 저장하면 문서에 들어갑니다.");

    ACT.tblRowAbove = () => tblOp("tblRowAbove") && tell("위에 줄을 넣었습니다");
    ACT.tblRowBelow = () => tblOp("tblRowBelow") && tell("아래에 줄을 넣었습니다");
    ACT.tblColLeft = () => tblOp("tblColLeft") && tell("왼쪽에 칸을 넣었습니다");
    ACT.tblColRight = () => tblOp("tblColRight") && tell("오른쪽에 칸을 넣었습니다");
    ACT.tblRowDel = () => tblOp("tblRowDel") && tell("줄을 지웠습니다");
    ACT.tblColDel = () => tblOp("tblColDel") && tell("칸을 지웠습니다");
    ACT.tblDel = () => tblOp("tblDel") && tell("표를 지웠습니다");
    ACT.tblCellDel = () => tblOp("tblColDel") && tell("칸을 지웠습니다");
    ACT.tblMerge = () => askNumBox("셀 병합", "몇 칸을 합칠까요(N):", "2", (v) => {
      if (tblOp("tblMerge", { cols: Math.max(2, Number(v) || 2) })) tell("칸을 합쳤습니다");
    });
    ACT.tblSplit = () => askNumBox("셀 분할", "몇 칸으로 나눌까요(N):", "2", (v) => {
      if (tblOp("tblSplit", { cols: Math.max(2, Number(v) || 2) })) tell("칸을 나눴습니다");
    });
    ACT.tblRowHeight = () => askNumBox("행 높이", "높이(pt):", "20", (v) => {
      if (tblOp("tblRowHeight", { num: Number(v) || 20 })) tell("줄 높이를 바꿨습니다");
    });
    ACT.tblCellMargin = () => askNumBox("셀 여백", "여백(pt):", "4", (v) => {
      if (tblOp("tblCellMargin", { num: Number(v) || 4 })) tell("칸 여백을 바꿨습니다");
    });
  }

  /* 각주·미주·목차 — 워드의 진짜 장치로 넣는다.
     예전에는 본문에 「[각주1: …]」·「목차 / 1. 제목」 같은 글자를 적었다.
     워드에서 열어 보면 그냥 글자라, 쪽이 바뀌어도 안 따라가고 각주 영역에도 안 들어갔다. */
  if (doc.type === "word") {
    const hereIdx = () => (at && at.startsWith("p:") ? Number(at.split(":")[1]) : -1);
    const noteOp = (op, text) => {
      setOps((list) => [...list, { sheet: 0, op, row: hereIdx(), col: 0,
        rows: 0, cols: 0, text, num: null, flag: null }]);
      setWordDirty((v) => v + 1);
    };
    ACT.footnote = () => {
      if (hereIdx() < 0) { say("각주를 달 문단을 고르세요.", true); return; }
      askText("각주 삽입", "각주 내용(T):", "", (t) => {
        if (t == null) return;
        noteOp("footnote", t);
        say("각주를 달았습니다 — 저장하면 쪽 아래에 들어갑니다.");
      });
    };
    ACT.endnote = () => {
      if (hereIdx() < 0) { say("미주를 달 문단을 고르세요.", true); return; }
      askText("미주 삽입", "미주 내용(T):", "", (t) => {
        if (t == null) return;
        noteOp("endnote", t);
        say("미주를 달았습니다 — 저장하면 문서 끝에 들어갑니다.");
      });
    };
    ACT.toc = () => {
      noteOp("toc", null);
      say("목차를 넣었습니다 — 저장한 뒤 워드에서 F9 를 누르면 채워집니다.");
    };
    /* 목차에 들어가려면 「제목」 스타일이어야 한다. 굵게 키우는 것만으로는 안 잡힌다 */
    ACT.tocAdd = () => {
      if (!at) { say("제목으로 삼을 문단을 고르세요.", true); return; }
      setStyle({ styleName: "Heading1" });
      say("제목 1 스타일을 걸었습니다 — 목차에 들어갑니다.");
    };
    ACT.tocUpdate = () => say("워드에서 목차를 누르고 F9 를 누르면 새로 고쳐집니다.");
  }

  /* 표 넣기 — 몇 줄 몇 칸인지 묻고 고른 문단 뒤에 넣는다 */
  if (doc.type === "word") {
    ACT.tableInsWord = () => askBox("표 삽입", [
      { k: "rows", label: "줄 수(R):", type: "number", value: "3" },
      { k: "cols", label: "칸 수(C):", type: "number", value: "3" },
    ], (v) => {
      const rows = Math.max(1, Math.min(50, Number(v.rows) || 3));
      const cols = Math.max(1, Math.min(20, Number(v.cols) || 3));
      const idx = at && at.startsWith("p:") ? Number(at.split(":")[1]) : -1;
      setOps((list) => [...list, { sheet: 0, op: "insertTable", row: idx, col: 0,
        rows, cols, text: null, num: null, flag: null }]);
      setWordDirty((v2) => v2 + 1);
      say(rows + "줄 " + cols + "칸 표를 넣었습니다 — 저장하면 문서에 들어갑니다.");
    });
  }

  /* 쪽 나누기.
     엑셀의 「행 나누기」와 전혀 다른 것이라 워드에서는 따로 건다 —
     docx 는 「이 문단을 새 쪽에서 시작」 으로 적는다. */
  if (doc.type === "word") {
    ACT.pageBreak = () => { setStyle({ pageBreakBefore: true }); say("고른 문단부터 새 쪽에서 시작합니다."); };
    ACT.breakIns = ACT.pageBreak;
    ACT.breakDel = () => { setStyle({ pageBreakBefore: false }); say("쪽 나누기를 지웠습니다."); };
    ACT.breakReset = ACT.breakDel;
  }

  /* 확대/축소 — 워드는 쪽을 기준으로 맞춘다 */
  ACT.zoomOnePage = () => { setZoom(70); say("한 페이지가 들어오게 맞췄습니다."); };
  ACT.zoomManyPages = () => { setZoom(45); say("여러 페이지가 보이게 맞췄습니다."); };
  ACT.zoomPageWidth = () => { setZoom(120); say("쪽 너비에 맞췄습니다."); };
  ACT.splitWin = () => ACT.splitPane();

  /* 표 칸 맞춤 아홉 자리. 워드 표 레이아웃 탭의 3×3 단추와 같은 차례다 */
  for (const [k2, align] of [["cellTL", "left"], ["cellTC", "center"], ["cellTR", "right"],
                             ["cellML", "left"], ["cellMC", "center"], ["cellMR", "right"],
                             ["cellBL", "left"], ["cellBC", "center"], ["cellBR", "right"]]) {
    const valign = k2[4] === "T" ? "top" : k2[4] === "M" ? "middle" : "bottom";
    ACT[k2] = () => setStyle({ align, valign });
  }

  /* 워드 보기 다섯 가지. 엑셀과 이름이 겹치지 않아 따로 등록한다 */
  for (const v of ["읽기 모드", "인쇄 모양", "웹 모양", "개요", "초안"])
    ACT["view" + v] = () => { setView(v); say(v + " 입니다."); };

  /* 줄 간격 · 문단 간격 · 스타일 — 메뉴에서 고른 값이 열쇠말 뒤에 붙어 온다 */
  for (const v of ["1", "1.15", "1.5", "2", "2.5", "3"])
    ACT["ls:" + v] = () => { setStyle({ lineSpacing: Number(v) }); say("줄 간격 " + v + " 입니다."); };
  ACT["sp:before"] = () => setStyle({ spaceBefore: 12 });
  ACT["sp:after"] = () => setStyle({ spaceAfter: 12 });
  for (const v of ["0", "6", "12", "18"]) {
    ACT["spb:" + v] = () => setStyle({ spaceBefore: Number(v) });
    ACT["spa:" + v] = () => setStyle({ spaceAfter: Number(v) });
  }
  for (const [label, k2] of [...WORD_STYLE_GALLERY, ["제목 3", "Heading3"]])
    ACT["sty:" + k2] = () => { setStyle({ styleName: k2 }); say(label + " 스타일입니다."); };

  /* 글머리 기호 · 번호 매기기.
     docx 는 둘을 같은 장치로 다룬다 — 모양(numFmt)과 찍을 글자(lvlText)가 다를 뿐이다.
     "%1" 은 그 자리에 번호가 들어간다는 워드의 표시다. */
  for (const mark of ["•", "◦", "▪", "–"])
    ACT["bul:" + mark] = () => setStyle({ listFmt: "bullet", listText: mark });
  for (const [label, fmt, text] of [["1.", "decimal", "%1."], ["1)", "decimal", "%1)"],
                                    ["가.", "ganada", "%1."], ["Ⅰ.", "upperRoman", "%1."],
                                    ["a.", "lowerLetter", "%1."]])
    ACT["num:" + label] = () => setStyle({ listFmt: fmt, listText: text });
  ACT["bul:none"] = ACT["num:none"] = () => setStyle({ listFmt: "none", listText: null });

  /* 대/소문자 바꾸기 — 글자를 바꾸는 것이라 꾸밈이 아니라 본문을 고친다 */
  const recase = (how) => {
    if (!at) { say("먼저 칸을 고르세요.", true); return; }
    const was = textOf(at);
    const sentence = (t) => t.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (m2, a2, b2) => a2 + b2.toUpperCase());
    const title = (t) => t.toLowerCase().replace(/\b([a-z])/g, (m2, c2) => c2.toUpperCase());
    const swap = (t) => [...t].map((c2) => (c2 === c2.toUpperCase() ? c2.toLowerCase() : c2.toUpperCase())).join("");
    setText(at, how === "upper" ? was.toUpperCase() : how === "lower" ? was.toLowerCase()
      : how === "sentence" ? sentence(was) : how === "title" ? title(was) : swap(was), true);
  };
  for (const how of ["sentence", "lower", "upper", "title", "toggle"]) ACT["case:" + how] = () => recase(how);
  ACT.changeCase = () => recase("toggle");

  /**
   * 묶음 안을 엑셀처럼 줄로 나눈다.
   * 큰 단추는 제 몸으로 서고, 작은 단추는 묶여 줄을 이룬다.
   * { k: "br" } 가 줄바꿈 자리다. 줄 표시가 없으면 두 줄로 알아서 나눈다.
   */
  function layRows(items) {
    const out = [];
    let stack = null;
    const flush = () => { if (stack && stack.rows.some((r) => r.length)) out.push(stack); stack = null; };
    for (const it of items) {
      if (it.k === "big" || it.k === "shapeGal" || it.k === "styleGal" || it.k === "wordGal" || it.k === "shapeSize")
        { flush(); out.push({ big: true, it }); continue; }
      if (!stack) stack = { rows: [[]] };
      if (it.k === "br") { stack.rows.push([]); continue; }
      stack.rows[stack.rows.length - 1].push(it);
    }
    flush();
    /* 줄 표시가 하나도 없으면 반씩 갈라 두 줄로 — 엑셀도 작은 단추는 여러 줄이다 */
    for (const b of out) {
      if (b.big || b.rows.length > 1) continue;
      const one = b.rows[0];
      if (one.length < 4) continue;
      const half = Math.ceil(one.length / 2);
      b.rows = [one.slice(0, half), one.slice(half)];
    }
    return out;
  }

  /** 펼침 메뉴에서 고른 항목 */
  function doMenu(x) {
    let a = x.act || "";
    /* 색판에서 고른 색을 기억해 둔다 — 단추만 눌렀을 때 그 색을 쓴다 */
    /* 색판은 테마 색을 theme:n:t 로 돌려준다 — 그대로 쓰면 CSS 가 못 읽어 검정이 된다 */
    if (a.startsWith("sfill:") || a.startsWith("sedge:") || a.startsWith("tfill:") || a.startsWith("tedge:")) {
      const raw = a.slice(6);
      if (raw !== "none") {
        const real = realColor(raw, theme) || raw;
        a = a.slice(0, 6) + real;
        const which = { "sfill": "fill", "sedge": "edge", "tfill": "tfill", "tedge": "tedge" }[a.slice(0, 5)];
        if (which) setLastColor((c) => ({ ...c, [which]: real }));
      }
    }
    if (a.startsWith("tbl:")) {
      const cols = a.slice(4).split(":").map((h) => "#" + h);
      if (curTable) { changeTable({ style: cols }); say("표 서식을 입혔습니다."); }
      else tableIns(cols);      /* 엑셀처럼 「표 만들기」를 묻고 머리글·필터까지 만든다 */
      return;
    }
    if (a.startsWith("bd:")) { setStyle({ border: a.slice(3) }); return; }
    if (a.startsWith("chart:")) { makeChart(a.slice(6)); return; }
    if (a.startsWith("shp:")) { addShape(a.slice(4)); return; }
    if (a.startsWith("sfill:")) { const v = a.slice(6);
      onSel((q) => ({ ...q, fill: v === "none" ? "transparent" : v }), "도형 색을 바꿨습니다."); return; }
    if (a.startsWith("tfill:")) { const v = a.slice(6);
      onSel((q) => ({ ...q, tcolor: v }), "글자 색을 바꿨습니다."); return; }
    if (a.startsWith("tedge:")) { const v = a.slice(6);
      onSel((q) => ({ ...q, tedge: v }), "글자 윤곽선을 바꿨습니다."); return; }
    if (a.startsWith("reshape:")) { const v = a.slice(8);
      onSel((q) => ({ ...q, kind: v }), "도형 모양을 바꿨습니다."); return; }
    if (a.startsWith("sedge:")) { const v = a.slice(6);
      onSel((q) => ({ ...q, edge: v }), "윤곽선 색을 바꿨습니다."); return; }
    if (a.startsWith("cf:")) { condRule(a.slice(3)); return; }
    if (a.startsWith("cfbar:")) { condPreset("bar", a.slice(6)); return; }
    if (a.startsWith("cfscale:")) { condPreset("scale", a.slice(8)); return; }
    if (a.startsWith("cficon:")) { condPreset("icon", a.slice(7)); return; }
    const run = ACT[a];
    if (run) { run(); return; }
    soon(x.t);
  }

  function renderItem(it, i) {
    if (it.k === "font") return <Pick key={i} title="글꼴" width={116} value={cur.font || ""}
      options={[["", "글꼴"], ...FONTS.map((f) => [f, f])]} onChange={(v) => setStyle({ font: v })} />;
    if (it.k === "size") return <Pick key={i} title="글꼴 크기" width={58} value={cur.size || ""}
      options={[["", "크기"], ...SIZES.map((v) => [v, v])]} onChange={(v) => setStyle({ size: Number(v) })} />;
    if (it.k === "numfmt") return <Pick key={i} title="표시 형식" width={118} value={cur.numFmt || ""}
      options={NUMFMT} onChange={(v) => setStyle({ numFmt: v || "none" })} />;
    if (it.k === "fill") return <Colors key={i} title="채우기 색" kind="fill" list={FILLS} theme={theme} value={cur.fill}
      onChange={(c) => setStyle({ fill: c || "none" })} />;
    if (it.k === "ink") return <Colors key={i} title="글꼴 색" list={INKS} theme={theme} value={cur.color}
      onChange={(c) => setStyle({ color: c || "none" })} />;
    /* 형광펜. 워드가 주는 색 이름만 쓸 수 있다 — docx 가 그 이름으로만 받는다 */
    if (it.k === "hl") return <Colors key={i} title="텍스트 강조 색" kind="fill" list={HILITES} theme={theme}
      value={HL_HEX[cur.highlight] || ""} onChange={(c) => setStyle({ highlight: HL_NAME[c] || "none" })} />;
    if (it.k === "wordStyles") return (
      <span className="rb-styles" key={i}>
        {WORD_STYLE_GALLERY.map(([label, id]) => {
          const look = WORD_STYLE_LOOK[id] || {};
          return (
            <button key={id} type="button" className="rb-style" title={label + " 스타일"}
              style={{ fontWeight: look.bold ? 700 : 400, fontStyle: look.italic ? "italic" : undefined,
                       color: look.color, fontSize: look.size ? Math.min(15, look.size) + "px" : undefined,
                       outline: (cur.styleName || "none") === id ? "2px solid #2f6fed" : undefined }}
              onClick={() => ACT["sty:" + id]()}>{label}</button>
          );
        })}
      </span>
    );
    /* 묶음 안의 작은 제목. 워드 레이아웃 탭의 「들여쓰기」·「간격」 같은 것 */
    if (it.k === "head") return <span key={i} className="rb-head">{it.t}</span>;
    /* 숫자 칸. 워드는 들여쓰기·간격을 단추가 아니라 여기에 직접 적게 한다 */
    if (it.k === "num") return (
      <label key={i} className="rb-num" title={it.t}>
        <span>{it.i} {it.t}</span>
        <input type="number" step={it.unit === "pt" ? 2 : 1} min={0}
          value={cur[it.field] ?? 0}
          onChange={(e) => setStyle({ [it.field]: Number(e.target.value) || 0 })} />
        <small>{it.unit}</small>
      </label>
    );
    /* 표 스타일 옵션 — 머리글 행·줄무늬 행 같은 켜고 끄는 칸 */
    if (it.k === "chk") return (
      <label key={i} className="rb-chk" title={it.t}>
        <input type="checkbox" readOnly checked={false} onClick={() => soon(it.t)} />
        <span>{it.t}</span>
      </label>
    );
    /* 디자인 › 문서 서식 — 문서 전체의 스타일 집합 갤러리 */
    if (it.k === "styleSet") return (
      <span className="rb-styles" key={i}>
        {["기본", "줄 없음", "줄 있음", "가운데", "현대", "굵게"].map((label) => (
          <button key={label} type="button" className="rb-style" title={label + " 스타일 집합"}
            onClick={() => soon("스타일 집합: " + label)}>{label}</button>
        ))}
      </span>
    );
    if (it.k === "styles") return (
      <span className="rb-styles" key={i}>
        {[["표준", "", ""], ["나쁨", "#F2DCDB", "#C00000"], ["보통", "#FFF2CC", "#9A6400"],
          ["좋음", "#E2EFDA", "#12663A"], ["경고문", "", "#C00000"], ["계산", "#EDEDED", "#7030A0"]].map(([n, bg, fg]) => (
          <button key={n} type="button" className="rb-style" title={n + " 스타일"}
            style={{ background: bg || "#fff", color: fg || "#1f2430" }}
            onClick={() => setStyle({ fill: bg || "none", color: fg || "none", bold: n === "계산" })}>{n}</button>
        ))}
      </span>
    );
    /* 엑셀처럼 보이게 그림을 먼저 찾는다. 없는 것만 쓰던 글자 기호 */
    const svg = iconOf(it.act, it.t);
    if (it.k === "shapeGal") return (
      <span className="rb-gal" key={i}>
        {Object.keys(SHAPES).map((kk) => (
          <button key={kk} type="button" title={SHAPES[kk].t} onClick={() => addShape(kk)}>
            <span style={{ width: 15, height: 15, display: "block" }}>
              <ShapeArt kind={kk} fill="#dbe7f7" edge="#1b4ea8" />
            </span>
          </button>
        ))}
      </span>
    );
    if (it.k === "styleGal") return (
      <span className="rb-sgal" key={i}>
        {SHAPE_STYLES.map(([bg, ink]) => (
          <button key={bg} type="button" title="도형 스타일" style={{ background: bg, color: ink, borderColor: ink }}
            onClick={() => onSel((q) => ({ ...q, fill: bg, edge: ink }), "도형 스타일을 바꿨습니다.")}>Abc</button>
        ))}
      </span>
    );
    if (it.k === "wordGal") return (
      <span className="rb-sgal" key={i}>
        {WORD_STYLES.map(([tc, te]) => (
          <button key={tc + te} type="button" title="WordArt 스타일" style={{ background: "#fff", color: tc,
            WebkitTextStroke: "0.6px " + te, fontSize: 18 }}
            onClick={() => onSel((q) => ({ ...q, tcolor: tc, tedge: te }), "글자 모양을 바꿨습니다.")}>A</button>
        ))}
      </span>
    );
    if (it.k === "tblName") return (
      <span className="rb-tblname" key={i}>
        표 이름:
        <input value={curTable?.name || ""} disabled={!curTable}
          onChange={(e) => changeTable({ name: e.target.value })} />
      </span>
    );
    if (it.k === "tblOpts") return (
      <span className="rb-tblopt" key={i}>
        {[["head", "머리글 행"], ["total", "요약 행"], ["band", "줄무늬 행"],
          ["firstCol", "첫째 열"], ["lastCol", "마지막 열"], ["filter", "필터 단추"]].map(([k2, t2]) => (
          <label key={k2}>
            <input type="checkbox" checked={!!curTable?.opts?.[k2]} disabled={!curTable}
              onChange={(e) => changeTable({ opts: { [k2]: e.target.checked } })} />{t2}
          </label>
        ))}
      </span>
    );
    /* 워드 표 스타일. 엑셀 표(tables)와 전혀 다른 것이라 같은 갤러리를 쓸 수 없다 */
    if (it.k === "wordTblGal") return (
      <span className="rb-sgal" key={i} style={{ flexWrap: "wrap", width: 220, overflow: "auto" }}>
        {["표 눈금", "일반 표 1", "일반 표 2", "눈금 표 1", "눈금 표 4", "목록 표 3"].map((label) => (
          <button key={label} type="button" title={label} style={{ background: "#fff", padding: 0, width: 34, height: 24 }}
            onClick={() => soon("표 스타일 " + label)}>
            <span style={{ display: "block", background: "#d7dde6", height: 8 }} />
            <span style={{ display: "block", background: "#eef1f5", height: 6 }} />
            <span style={{ display: "block", background: "#fff", height: 6 }} />
          </button>
        ))}
      </span>
    );
    if (it.k === "tblGal") return (
      <span className="rb-sgal" key={i} style={{ flexWrap: "wrap", width: 240, overflow: "auto" }}>
        {TABLE_STYLES.map((q) => (
          <button key={q[0]} type="button" title={q[0]} style={{ background: "#fff", padding: 0, width: 34, height: 24 }}
            onClick={() => changeTable({ style: q.slice(1) })}>
            <span style={{ display: "block", background: q[1], height: 8 }} />
            <span style={{ display: "block", background: q[2], height: 6 }} />
            <span style={{ display: "block", background: "#fff", height: 6 }} />
          </button>
        ))}
      </span>
    );
    if (it.k === "fitW" || it.k === "fitH") return (
      <span className="rb-size" key={i}>
        <label>{it.k === "fitW" ? "↔ 너비" : "↕ 높이"}
          <select className="rb-s" disabled title="아직 안 만들었습니다"><option>자동</option></select>
        </label>
      </span>
    );
    if (it.k === "fitScale") return (
      <span className="rb-size" key={i}>
        <label>⤢ 배율<input type="number" min="25" max="400" step="5" value={zoom}
          onChange={(e) => setZoom(Math.max(25, Math.min(400, Number(e.target.value) || 100)))} />%</label>
      </span>
    );
    if (it.k === "shapeSize") {
      const one = shapes.find((q) => selShape.includes(q.id));
      const set = (f) => (e) => { const v = Math.max(1, Math.min(100, Number(e.target.value) || 1));
        onSel((q) => ({ ...q, [f]: v })); };
      return (
        <span className="rb-size" key={i}>
          <label>↕ 높이<input type="number" min="1" max="100" value={one ? Math.round(one.h) : ""}
            disabled={!one} onChange={set("h")} /></label>
          <label>↔ 너비<input type="number" min="1" max="100" value={one ? Math.round(one.w) : ""}
            disabled={!one} onChange={set("w")} /></label>
        </span>
      );
    }
    /* 엑셀처럼 — 지금 쓰는 색을 단추 밑에 띠로 보여 준다 */
    const barOf = { shapeFill: lastColor.fill, shapeLine: lastColor.edge,
      textFill: lastColor.tfill, textLine: lastColor.tedge }[it.act];
    const icon = svg || (it.bold ? <b>{it.i}</b> : it.italic ? <i>{it.i}</i> : it.under ? <u>{it.i}</u> : it.i);
    const run = it.act ? ACT[it.act] : null;
    /* 색판은 지금 테마 색을 그대로 보여 줘야 한다 */
    const menu = it.menu ? (MENUS[it.menu] || []).map((m) => (m.grid ? { ...m, grid: { ...m.grid, theme } } : m)) : null;
    const runOff = run ? () => { if (bdMode && it.act !== "bdDraw" && it.act !== "bdColor" && it.act !== "bdStyle") setBdMode(false); run(); } : null;
    const shown = barOf
      ? <span className="rb-i-bar">{icon}<span style={{ background: barOf }} /></span>
      : icon;
    return <B key={i} icon={shown} label={it.t} title={it.t}
      big={it.k === "big"} wide={it.k === "wide"}
      on={it.act ? !!ON[it.act] : false}
      disabled={!run && !menu}
      menu={menu} split={!!it.split}
      onPick={(x) => doMenu(x)}
      onClick={runOff || (() => soon(it.t))} />;
  }
  /** 색을 묻는다. 엑셀처럼 색판을 띄운다 — 브라우저 입력창은 쓰지 않는다 */
  const pickColor = (title, value, done) => {
    const el = document.activeElement?.closest?.(".rb-b-wrap") || document.activeElement;
    const r = el?.getBoundingClientRect?.();
    setAskColor({ title, value, done,
      x: r ? r.left : window.innerWidth / 2 - 110, y: r ? r.bottom + 2 : 160 });
  };
  const colorBox = askColor ? (
    <>
      <div style={{ position: "fixed", inset: 0, zIndex: 300 }} onMouseDown={() => setAskColor(null)} />
      <div className="rb-pop" style={{ position: "fixed", zIndex: 301,
        left: Math.min(askColor.x, window.innerWidth - 240), top: Math.min(askColor.y, window.innerHeight - 330) }}>
        <div className="rb-m-head">{askColor.title}</div>
        <PaletteBody value={askColor.value} theme={theme} noneLabel={null}
          onPick={(c) => { const done = askColor.done; setAskColor(null);
            if (c) done(realColor(c, theme) || c); }} />
      </div>
    </>
  ) : null;

  /* 오른쪽 단추 메뉴 띄우기 — 바깥을 누르거나 Esc 로 닫는다 */
  /** 엑셀처럼 오른쪽 단추 메뉴와 함께 뜨는 작은 서식 띠 */
  const miniBar = (
    <div className="oe-mini">
      <select className="rb-s" title="글꼴" value={cur.font || ""}
        onChange={(e) => setStyle({ font: e.target.value })}>
        {["", ...FONTS].map((f) => <option key={f} value={f}>{f || "글꼴"}</option>)}
      </select>
      <select className="rb-s" title="글꼴 크기" value={cur.size || ""}
        onChange={(e) => setStyle({ size: Number(e.target.value) })}>
        {["", ...SIZES].map((v) => <option key={v} value={v}>{v || "크기"}</option>)}
      </select>
      <button type="button" title="글꼴 크게" onClick={() => ACT.grow()}>가˄</button>
      <button type="button" title="글꼴 작게" onClick={() => ACT.shrink()}>가˅</button>
      <button type="button" title="굵게" onClick={() => ACT.bold()}><b>가</b></button>
      <button type="button" title="기울임꼴" onClick={() => ACT.italic()}><i>가</i></button>
      <button type="button" title="가운데 맞춤" onClick={() => ACT.alignC()}>≣</button>
      <button type="button" title="채우기 색"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect();
          setCtx(null); setAskColor({ title: "채우기 색", value: cur.fill, x: r.left, y: r.bottom + 2,
            done: (c) => setStyle({ fill: c }) }); }}>🪣</button>
      <button type="button" title="글꼴 색"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect();
          setCtx(null); setAskColor({ title: "글꼴 색", value: cur.color, x: r.left, y: r.bottom + 2,
            done: (c) => setStyle({ color: c }) }); }}>가</button>
      <button type="button" title="테두리" onClick={() => setStyle({ border: "all" })}>⊞</button>
      <button type="button" title="백분율 스타일" onClick={() => ACT.percent()}>%</button>
      <button type="button" title="쉼표 스타일" onClick={() => ACT.comma()}>,</button>
      <button type="button" title="서식 복사" onClick={() => ACT.painter()}>🖌</button>
    </div>
  );
  const ctxBox = (
    ctx ? (
      <>
        <div style={{ position: "fixed", inset: 0, zIndex: 300 }}
          onMouseDown={() => setCtx(null)} onContextMenu={(e) => { e.preventDefault(); setCtx(null); }} />
        <div className="rb-pop" style={{ position: "fixed", left: Math.min(ctx.x, window.innerWidth - 230),
          top: ctx.y, zIndex: 301, minWidth: "210px",
          maxHeight: "calc(100dvh - 12px)", overflowY: "auto" }}>
          {isExcel && miniBar}
          <MenuList items={ctx.items} onPick={(x) => { setCtx(null); doMenu(x); }} />
        </div>
      </>
    ) : null
  );
  const hasOutline = (p?.outline || []).some((v) => v > 0) || Object.values(outlineAdd).some((v) => v > 0);
  /** 표 전체 너비 — 열 너비 합. 지정하지 않으면 창에 맞춰 눌려 열 너비가 안 맞는다 */
  const gridW = 40 + (hasOutline ? 22 : 0)
    + Array.from({ length: showCols }, (_, c) => colWOf(c)).reduce((x, y) => x + y, 0);
  const showTools = doc.type !== "text";
  const where = at ? colName(rc(at)[1]) + (rc(at)[0] + 1) + (to && to !== at ? " : " + colName(rc(to)[1]) + (rc(to)[0] + 1) : "") : "";

  return (
    <div className="card doc-edit" ref={card} onPaste={(e) => {
      /* 칸마다 글상자라 그냥 두면 브라우저가 한 칸에 통째로 집어넣는다 — 여기서 가로챈다 */
      if (!isExcel || !at) return;
      /* 바깥에서 복사해 온 그림 — 글자보다 먼저 본다 */
      const items = Array.from(e.clipboardData?.items || []);
      const img = items.find((x) => x.type && x.type.startsWith("image/"));
      if (img) {
        const file = img.getAsFile();
        if (file) {
          e.preventDefault();
          const rd = new FileReader();
          rd.onload = () => dropPicture(String(rd.result));
          rd.readAsDataURL(file);
          return;
        }
      }
      const t = e.clipboardData?.getData("text");
    /* 그림 주소가 글자로 들어오면 칸에 주소를 적지 말고 그림으로 넣는다 */
    if (t && t.trim().startsWith("data:image/")) { e.preventDefault(); dropPicture(t.trim()); return; }
      if (t == null || t === "") return;
      e.preventDefault();
      /* 우리가 복사한 것 그대로면 서식까지 같이 붙인다 */
      if (clipRich.current && clip.current === t) pasteAs("all");
      else onPaste(t);
    }}>
      <h3>
        {doc.name}<small>{doc.ext.toUpperCase()}</small>
        <span className="doc-edit-tools">
          <button className="b p sm" onClick={save} disabled={busy || !changed}>
            저장{changed ? ` (${changed})` : ""}
          </button>
          <button className="b sm" onClick={onClose}>닫기</button>
        </span>
      </h3>
      {/* 잘됐다는 말은 띄우지 않는다 — 경고·오류만 보인다.
          줄 자리는 늘 잡아 둔다(나타났다 사라지며 화면이 밀리지 않게). */}
      <p className={"msg" + (bad ? " bad" : "")} role="status" data-msg={msg || ""}>{msg}</p>

      {showTools && (
        <Ribbon tabs={spec.map((t) => t.tab)} tab={tab} onTab={setTab}>
          {(spec.find((t) => t.tab === tab) || spec[0]).groups.map((g) => (
            <Group key={g.name} name={g.name} icon={(g.items.find((x) => x.i) || {}).i}>
              {layRows(g.items).map((blk, bi) =>
                blk.big
                  ? renderItem(blk.it, "b" + bi)
                  : <span className="rb-stack" key={"s" + bi}>
                      {blk.rows.map((row, ri) => (
                        <span className="rb-row" key={ri}>{row.map((it, i) => renderItem(it, bi + "-" + ri + "-" + i))}</span>
                      ))}
                    </span>)}
            </Group>
          ))}
        </Ribbon>
      )}

      {isExcel && showBar && (
        <div className="oe-formula">
          <span className="box">{where}</span>
          <input value={at ? fxOf(at) : ""} disabled={!at}
            placeholder="값 또는 수식 (=SUM(B2:B4))"
            onChange={(e) => setText(at, e.target.value, true)} onKeyDown={onKey} />
        </div>
      )}

      {ruler && <div className="oe-ruler">{Array.from({ length: 40 }, (_, i) => <span key={i}>{i}</span>)}</div>}
      <div className={"oe-main" + (panel && showTools ? " withp" : "") + (side ? " side" : "")
        + (view === "페이지 레이아웃" ? " pagelook" : "")}>
      {ctxBox}
      {colorBox}
      {spellAsk && (() => {
        const b2 = spellAsk.list[spellAsk.i];
        if (!b2) return null;
        const sug = b2.suggest.length ? b2.suggest : [b2.word];
        const chosen = sug[Math.min(spellAsk.pick, sug.length - 1)];
        return (
          <div className="oe-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) setSpellAsk(null); }}>
            <div className="oe-modal-box oe-spell" style={{ maxWidth: "min(560px, 94vw)" }}>
              <h4>맞춤법 검사: 한국어</h4>
              <div className="oe-spell-body">
                <div className="oe-spell-left">
                  <label>사전에 없는 단어(<u>D</u>):</label>
                  <input readOnly value={b2.word} className="oe-spell-word" />
                  <label>추천 단어(<u>N</u>):</label>
                  <select size="6" className="oe-spell-list" value={String(Math.min(spellAsk.pick, sug.length - 1))}
                    onChange={(e) => setSpellAsk((q) => ({ ...q, pick: Number(e.target.value) }))}
                    onDoubleClick={() => spellReplace(b2, chosen, false)}>
                    {sug.map((g, gi) => <option key={g + gi} value={String(gi)}>{g}</option>)}
                  </select>
                  <label style={{ marginTop: 6 }}>사용할 사전의 언어(<u>T</u>):</label>
                  <select className="oe-spell-lang" defaultValue="ko"><option value="ko">한국어</option></select>
                </div>
                <div className="oe-spell-right">
                  <button className="b" onClick={() => spellNext((x) => x !== b2)}>한 번 건너뛰기(<u>I</u>)</button>
                  <button className="b" onClick={() => { spellSkip.current.add(b2.word); spellNext((x) => x.word !== b2.word); }}>
                    모두 건너뛰기(<u>G</u>)</button>
                  <button className="b" onClick={() => { spellSkip.current.add(b2.word);
                    say(`「${b2.word}」 를 이 문서에서 넘어갑니다.`); spellNext((x) => x.word !== b2.word); }}>
                    사전에 추가(<u>A</u>)</button>
                  <div className="oe-spell-gap" />
                  <button className="b p" disabled={!b2.suggest.length}
                    onClick={() => spellReplace(b2, chosen, false)}>변경(<u>C</u>)</button>
                  <button className="b" disabled={!b2.suggest.length}
                    onClick={() => spellReplace(b2, chosen, true)}>모두 변경(<u>L</u>)</button>
                  <button className="b" disabled={!b2.suggest.length}
                    onClick={() => { spellSkip.current.add(b2.word); spellReplace(b2, chosen, true); }}>
                    자동 고침(<u>R</u>)</button>
                </div>
              </div>
              <div className="oe-spell-foot">
                <span className="sub">{spellAsk.where} · 남은 곳 {spellAsk.list.length}</span>
                <button className="b" disabled>옵션(<u>O</u>)…</button>
                <button className="b" onClick={() => { undo(); setSpellAsk(null); }}>마지막 실행 취소(<u>U</u>)</button>
                <button className="b" onClick={() => setSpellAsk(null)}>취소</button>
              </div>
            </div>
          </div>
        );
      })()}
      {hanjaAsk && (
        /* 엑셀의 「한글/한자 변환」 — 고른 칸의 말을 한자로 바꾼다 */
        <div className="oe-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) setHanjaAsk(null); }}>
          <div className="oe-modal-box" style={{ maxWidth: "300px" }}>
            <h4>한글/한자 변환</h4>
            <p className="sub" style={{ margin: "0 0 8px" }}>바꿀 말: <b>{hanjaAsk.word}</b></p>
            <div style={{ maxHeight: "40vh", overflow: "auto" }}>
              {hanjaAsk.list.map((h) => (
                <button key={h} type="button" className="rb-m" style={{ textAlign: "left" }}
                  onClick={() => { setText(at, h, true); setHanjaAsk(null); say(hanjaAsk.word + " → " + h); }}>
                  <span className="rb-m-t" style={{ fontSize: "15px" }}>{h}</span>
                  <span style={{ marginLeft: "auto", color: "var(--mute)", fontSize: "11px" }}>{hanjaAsk.word}</span>
                </button>
              ))}
            </div>
            <div className="btns" style={{ marginTop: 8, justifyContent: "flex-end" }}>
              <button className="b" onClick={() => setHanjaAsk(null)}>닫기</button>
            </div>
          </div>
        </div>
      )}
      {filterAsk && (() => {
        const q = filterAsk;
        const shown = q.vals.filter((v) => !q.q || v.includes(q.q));
        const set = (fn) => setFilterAsk((x) => ({ ...x, ...fn(x) }));
        return (
          <>
            <div style={{ position: "fixed", inset: 0, zIndex: 300 }} onMouseDown={() => setFilterAsk(null)} />
            <div className="rb-pop oe-filter" style={{ position: "fixed", zIndex: 301,
              left: Math.min(q.x, window.innerWidth - 280), top: Math.min(q.y, window.innerHeight - 440) }}>
              <button type="button" className="rb-m" onClick={() => { setAt(q.r1 + ":" + q.col);
                setTo(q.r2 + ":" + q.col); setFilterAsk(null); setTimeout(() => ACT.sortAsc(), 0); }}>
                <span className="rb-m-i">↓</span><span className="rb-m-t">텍스트 오름차순 정렬</span></button>
              <button type="button" className="rb-m" onClick={() => { setAt(q.r1 + ":" + q.col);
                setTo(q.r2 + ":" + q.col); setFilterAsk(null); setTimeout(() => ACT.sortDesc(), 0); }}>
                <span className="rb-m-i">↑</span><span className="rb-m-t">텍스트 내림차순 정렬</span></button>
              <div className="rb-m-sep" />
              <button type="button" className="rb-m" disabled={!filter || filter.col !== q.col}
                onClick={() => { setFilter(null); setFilterAsk(null); say("필터를 풀었습니다."); }}>
                <span className="rb-m-i">▽</span>
                <span className="rb-m-t">&quot;{q.name}&quot;에서 필터 해제</span></button>
              <div className="rb-m-sep" />
              {/* 엑셀처럼 칸 종류에 따라 숫자 필터 · 텍스트 필터가 펼쳐진다 */}
              <div className="oe-filter-sub">
                <button type="button" className="rb-m" onClick={() => set((x) => ({ sub: !x.sub }))}>
                  <span className="rb-m-i">∑</span>
                  <span className="rb-m-t">{filterKinds(q.vals) === "num" ? "숫자 필터" : "텍스트 필터"}</span>
                  <span className="rb-m-a">{q.sub ? "▾" : "▸"}</span></button>
                {q.sub && (filterKinds(q.vals) === "num" ? FILTER_NUM : FILTER_TEXT).map(([k2, t2]) => (
                  <button key={k2} type="button" className="rb-m sub"
                    onClick={() => askFilterValue(q, k2, t2)}>
                    <span className="rb-m-i" /><span className="rb-m-t">{t2}</span></button>
                ))}
              </div>
              <div className="rb-m-sep" />
              <div className="oe-filter-box">
                <input className="oe-filter-q" placeholder="검색" value={q.q}
                  onChange={(e) => set(() => ({ q: e.target.value }))} />
                <div className="oe-filter-list">
                  <label className="oe-filter-row">
                    <input type="checkbox" checked={q.checked.size === q.vals.length}
                      onChange={(e) => set(() => ({ checked: new Set(e.target.checked ? q.vals : []) }))} />
                    (모두 선택)
                  </label>
                  {shown.map((v) => (
                    <label className="oe-filter-row" key={v}>
                      <input type="checkbox" checked={q.checked.has(v)}
                        onChange={(e) => set((x) => { const n = new Set(x.checked);
                          if (e.target.checked) n.add(v); else n.delete(v); return { checked: n }; })} />
                      {v}
                    </label>
                  ))}
                </div>
              </div>
              <div className="btns" style={{ padding: "6px", justifyContent: "flex-end" }}>
                <button className="b p sm" disabled={!q.checked.size} onClick={() => applyFilter(q)}>확인</button>
                <button className="b sm" onClick={() => setFilterAsk(null)}>취소</button>
              </div>
            </div>
          </>
        );
      })()}
      {tableAsk && (
        <div className="oe-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) setTableAsk(null); }}>
          <div className="oe-modal-box" style={{ maxWidth: "320px" }}>
            <h4>표 만들기</h4>
            <p style={{ margin: "0 0 6px" }}>표에 사용할 데이터를 지정하십시오.</p>
            <input className="b" style={{ width: "100%" }} autoFocus
              value={tableAsk.ref ?? refText(tableAsk)}
              onChange={(e) => setTableAsk((q) => ({ ...q, ref: e.target.value }))}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.closest(".oe-modal-box").querySelector(".b.p").click(); }} />
            <label style={{ display: "flex", gap: 6, alignItems: "center", margin: "10px 0 0" }}>
              <input type="checkbox" defaultChecked id="tblhead" />머리글 포함
            </label>
            <div className="btns" style={{ marginTop: 10, justifyContent: "flex-end" }}>
              <button className="b p" onClick={(e) => {
                const on = e.currentTarget.closest(".oe-modal-box").querySelector("#tblhead").checked;
                /* 손으로 고친 범위가 있으면 그것을 쓴다 */
                const box = tableAsk.ref ? parseRef(tableAsk.ref) : tableAsk;
                if (!box) { say("범위를 「$A$1:$D$5」 처럼 적어 주세요.", true); return; }
                tableMake({ ...tableAsk, ...box }, on);
              }}>확인</button>
              <button className="b" onClick={() => setTableAsk(null)}>취소</button>
            </div>
          </div>
        </div>
      )}
      {sortAsk && (
        <div className="oe-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) setSortAsk(null); }}>
          <div className="oe-modal-box" style={{ maxWidth: "340px" }}>
            <h4>정렬 경고</h4>
            <p className="sub" style={{ margin: "0 0 8px" }}>선택하지 않은 데이터가 있으며 이 데이터는 정렬되지 않습니다.</p>
            <p style={{ margin: "0 0 6px" }}>무엇을 하시겠습니까?</p>
            <label style={{ display: "flex", gap: 6, alignItems: "center", margin: "4px 0" }}>
              <input type="radio" name="sortask" value="wide" defaultChecked />선택 영역 확장
            </label>
            <label style={{ display: "flex", gap: 6, alignItems: "center", margin: "4px 0" }}>
              <input type="radio" name="sortask" value="narrow" />현재 선택 영역으로 정렬
            </label>
            <div className="btns" style={{ marginTop: 10, justifyContent: "flex-end" }}>
              <button className="b p" onClick={(e) => {
                const v = e.currentTarget.closest(".oe-modal-box").querySelector("input:checked")?.value;
                const q = sortAsk; setSortAsk(null);
                if (v === "wide") sortDo(q.desc, q.t, q.bo, q.l, q.r, q.c1);
                else sortDo(q.desc, q.t, q.bo, q.c1, q.c2, q.c1);
              }}>정렬</button>
              <button className="b" onClick={() => setSortAsk(null)}>취소</button>
            </div>
          </div>
        </div>
      )}
      {cellAsk && (
        /* 엑셀의 「삽입」·「삭제」 작은 창 */
        <div className="oe-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) setCellAsk(null); }}>
          <div className="oe-modal-box" style={{ maxWidth: "300px" }}>
            <h4>{cellAsk === "insert" ? "삽입" : "삭제"}</h4>
            {[["shift", cellAsk === "insert" ? "셀을 오른쪽으로 밀기" : "셀을 왼쪽으로 밀기"],
              ["shiftV", cellAsk === "insert" ? "셀을 아래로 밀기" : "셀을 위로 밀기"],
              ["row", "행 전체"], ["col", "열 전체"]].map(([v, t2], idx) => (
              <label key={v} style={{ display: "flex", gap: 6, alignItems: "center", margin: "6px 0" }}>
                <input type="radio" name="cellask" value={v} defaultChecked={idx === 0} />{t2}
              </label>
            ))}
            <div className="btns" style={{ marginTop: 10, justifyContent: "flex-end" }}>
              <button className="b p" onClick={(e) => {
                const v = e.currentTarget.closest(".oe-modal-box").querySelector("input:checked")?.value;
                const [r, c] = rc(at || "0:0");
                if (cellAsk === "insert") {
                  if (v === "col" || v === "shift") addOp("insertCol", { col: c });
                  else addOp("insertRow", { row: r });
                } else {
                  if (v === "col" || v === "shift") addOp("deleteCol", { col: c });
                  else addOp("deleteRow", { row: r });
                }
                setCellAsk(null);
              }}>확인</button>
              <button className="b" onClick={() => setCellAsk(null)}>취소</button>
            </div>
          </div>
        </div>
      )}
      {listAsk && (
        /* 엑셀의 「드롭다운 목록에서 선택」 */
        <div className="oe-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) setListAsk(null); }}>
          <div className="oe-modal-box" style={{ maxWidth: "260px" }}>
            <h4>목록에서 선택</h4>
            <div style={{ maxHeight: "40vh", overflow: "auto" }}>
              {listAsk.map((v) => (
                <button key={v} type="button" className="rb-m" style={{ textAlign: "left" }}
                  onClick={() => { setText(at, v, true); setListAsk(null); }}>
                  <span className="rb-m-t">{v}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {sizeAsk && (
        /* 엑셀의 「행 높이」·「열 너비」 작은 창 — 브라우저 입력창을 쓰지 않는다 */
        <div className="oe-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) setSizeAsk(null); }}>
          <div className="oe-modal-box" style={{ maxWidth: "280px" }}>
            <h4>{sizeAsk.kind === "row" ? "행 높이" : "열 너비"}</h4>
            <input autoFocus type="number" min="8" max="400" className="b"
              defaultValue={sizeAsk.kind === "row" ? (rowHOf(sizeAsk.i) || 28) : (colWOf(sizeAsk.i) || 128)}
              style={{ width: "100%" }}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.nextSibling?.firstChild?.click(); }} />
            <div className="btns" style={{ marginTop: 10, justifyContent: "flex-end" }}>
              <button className="b p" onClick={(e) => {
                const v = Number(e.currentTarget.closest(".oe-modal-box").querySelector("input").value) || 0;
                if (v > 0) {
                  /* 화면은 픽셀, 파일은 엑셀 단위(행=포인트·열=글자 수)로 바꿔 보낸다 */
                  if (sizeAsk.kind === "row") { setRowH((m) => ({ ...m, [part + ":" + sizeAsk.i]: v }));
                    addOp("rowHeight", { row: sizeAsk.i, num: v * 0.75 }); }
                  else { setColW((m) => ({ ...m, [part + ":" + sizeAsk.i]: v }));
                    addOp("colWidth", { col: sizeAsk.i, num: v / 8 }); }
                }
                setSizeAsk(null);
              }}>확인</button>
              <button className="b" onClick={() => setSizeAsk(null)}>취소</button>
            </div>
          </div>
        </div>
      )}
      <div className="oe-stage" style={{ position: "relative" }}>
      <InkLayer ink={ink} setInk={setInk} />
      <ShapeLayer shapes={shapes} setShapes={setShapes} sel={selShape} setSel={pickShapes}
        pending={pending} onDraw={drawShape} editing={editing} setEditing={setEditing}
        onMenu={(e) => openCtx(e, SHAPE_MENU)} onSnap={snapToCell} />

      {false && (
        /* 엑셀처럼 파란 점선으로 쪽을 가르고 쪽 번호를 옅게 적는다 */
        <div className="oe-breaks">
          {[1, 2].map((i) => <span key={"v" + i} className="oe-break-v" style={{ left: (i * 33.3) + "%" }} />)}
          {[1].map((i) => <span key={"h" + i} className="oe-break-h" style={{ top: "50%" }} />)}
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <span key={n} className="oe-break-n"
              style={{ left: (((n - 1) % 3) * 33.3 + 14) + "%", top: (n > 3 ? 72 : 24) + "%" }}>{n} 페이지</span>
          ))}
        </div>
      )}

      {/* ───────── 엑셀 ───────── */}
      {p?.kind === "grid" && (
        <div className={"oe-grid" + (freeze ? " freeze" : "") + (showGrid ? "" : " nogrid") + (showHead ? "" : " nohead")
            + (bdMode ? " bdpen" : "") + (split ? " split" : "")}
          style={{ zoom: zoom / 100, maxHeight: split ? "26vh" : undefined,
            fontFamily: theme?.minor ? theme.minor + ", 맑은 고딕, sans-serif" : undefined }} ref={grid}
          onMouseUp={() => setDragging(false)} onMouseLeave={() => setDragging(false)}>
          {view === "페이지 나누기 미리 보기" && (
            /* 엑셀처럼 표 안에서만 쪽을 가른다 */
            <div className="oe-breaks" style={{ width: gridW + "px" }}>
              {[1, 2].map((i2) => <span key={"v" + i2} className="oe-break-v" style={{ left: (i2 * 33.3) + "%" }} />)}
              <span className="oe-break-h" style={{ top: "50%" }} />
              {[1, 2, 3, 4, 5, 6].map((n2) => (
                <span key={n2} className="oe-break-n"
                  style={{ left: (((n2 - 1) % 3) * 33.3 + 11) + "%", top: (n2 > 3 ? 72 : 24) + "%" }}>{n2} 페이지</span>
              ))}
            </div>
          )}
          {gridTable("")}
        </div>
      )}
      {/* 창 나누기 — 같은 시트를 아래쪽에도 띄워 따로 굴린다. 엑셀의 아래 창 */}
      {p?.kind === "grid" && split && (
        <div className={"oe-grid pane2" + (freeze ? " freeze" : "") + (showGrid ? "" : " nogrid")
            + (showHead ? "" : " nohead")}
          style={{ zoom: zoom / 100,
            fontFamily: theme?.minor ? theme.minor + ", 맑은 고딕, sans-serif" : undefined }}>
          {gridTable("2")}
        </div>
      )}

      {/* ───────── 워드 ───────── */}
      {/* 문단 한 줄의 생김새. 서버가 docx 에 쓰는 것과 같은 칸만 본다 */}
      {p?.kind === "lines" && (
        <div className="oe-page">
          <div className="oe-sheet">
            {(() => {
              /* 한 줄짜리 칸을 그린다. 문단이든 표 칸이든 글자를 고치는 자리는 같다 */
              /*
               * 문단 한 줄. 입력칸이 아니라 고쳐 쓸 수 있는 <div> 다.
               * 입력칸이면 문단이 통째로 한 덩어리라 「전산팀」만 굵게 할 수가 없고,
               * 엔터도 안 먹고, 고를 때 줄 전체가 잡힌다.
               */
              const lineOf = (c, st, inList) => (
                <WordLine key={c.at} at={c.at}
                  html={runsToHtml(c.runs, c.text)}
                  on={at === c.at}
                  style={wordLineStyle(st, inList)}
                  refs={paraRefs}
                  onPick={() => { setAt(c.at); setTo(null); }}
                  onTyped={() => { touchPara(c.at); setWordDirty((v) => v + 1); }}
                  onEnter={() => splitPara(c.at)}
                  onBackMerge={() => mergePara(c.at)}
                  onKeys={wordKey} />
              );

              const out = [];
              let count = 0, lastList = null;      // 번호 매기기는 앞 문단에서 이어진다
              for (let i = 0; i < p.cells.length; i++) {
                const c = p.cells[i];

                /* ── 표 ──
                 * 서버가 본문 차례대로 주므로, t: 로 시작하는 칸이 잇달아 나오면 그것이 표 하나다.
                 * 한 줄씩 늘어놓으면 워드에서 보던 격자가 사라져 무슨 표인지 알 수 없다.
                 */
                if (c.at.startsWith("t:")) {
                  const tno = c.at.split(":")[1];
                  const rows = [];
                  while (i < p.cells.length && p.cells[i].at.startsWith("t:" + tno + ":")) {
                    const [, , r] = p.cells[i].at.split(":");
                    (rows[Number(r)] ||= []).push(p.cells[i]);
                    i++;
                  }
                  i--;                              // 바깥 for 가 다시 올려 준다
                  lastList = null;
                  out.push(
                    <table className="oe-wtable" key={"t" + tno}>
                      <tbody>
                        {rows.map((row, r) => (
                          <tr key={r}>
                            {row.map((cell) => {
                              const st = styleOf(cell.at);
                              return (
                                <td key={cell.at} colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                                  className={at === cell.at ? "on" : ""}
                                  style={{ verticalAlign: st.valign === "top" ? "top"
                                    : st.valign === "bottom" ? "bottom" : "middle" }}>
                                  {lineOf(cell, st, false)}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                  continue;
                }

                /* ── 문단 ── */
                const st = styleOf(c.at);
                const listKey = st.listFmt && st.listFmt !== "none" ? st.listFmt + (st.listText || "") : null;
                if (listKey && listKey === lastList) count += 1;
                else if (listKey) count = 1;
                lastList = listKey;
                const mark = listKey ? listMark(st, count) : null;
                if (!mark) { out.push(lineOf(c, st, false)); continue; }
                out.push(
                  <div className="oe-li" key={c.at}
                    style={{ marginLeft: ((st.indent || 0) + 1) * 2 + "em" }}>
                    <span className="oe-li-mark">{mark}</span>
                    {lineOf(c, st, true)}
                  </div>
                );
              }
              return out;
            })()}
            {p.cells.length === 0 && <p className="empty">고칠 글자가 없습니다.</p>}
          </div>
        </div>
      )}

      {/* ───────── PPT ───────── */}
      {p?.kind === "slide" && (
        <div className="oe-slide-wrap">
          <div className="oe-slide">
            {p.cells.map((c) => {
              const st = styleOf(c.at);
              const b = c.box || { x: 5, y: 5, w: 90, h: 10 };
              return (
                <textarea key={c.at} value={textOf(c.at)}
                  className={"oe-box" + (at === c.at ? " on" : "") + (key(c.at) in edits || key(c.at) in styles ? " touched" : "")}
                  style={{
                    left: b.x + "%", top: b.y + "%", width: b.w + "%", height: b.h + "%",
                    fontWeight: st.bold ? 700 : undefined,
                    fontStyle: st.italic ? "italic" : undefined,
                    textDecoration: st.underline ? "underline" : undefined,
                    fontSize: st.size ? Math.max(9, st.size * 0.8) + "px" : undefined,
                    color: st.color && st.color !== "none" ? st.color : undefined,
                    textAlign: st.align || undefined,
                  }}
                  onFocus={() => { setAt(c.at); setTo(null); }}
                  onChange={(e) => setText(c.at, e.target.value, true)} />
              );
            })}
            {p.cells.length === 0 && <p className="empty">글상자가 없는 슬라이드입니다.</p>}
          </div>
        </div>
      )}

      {/* ───────── 텍스트 ───────── */}
      {p?.kind === "text" && (
        <textarea className="oe-text" rows={24}
          value={textOf("all")} onChange={(e) => setText("all", e.target.value, true)} />
      )}

      {chart && (
        <div className="oe-chart">
          <div className="oe-chart-head">
            <b>{CHART_NAME[chart.kind] || "세로 막대형"} 차트</b>
            <button className="b sm" onClick={() => setChart(null)}>닫기</button>
          </div>
          <svg viewBox="0 0 520 170" preserveAspectRatio="none">
            {(() => {
              const k = chart.kind;
              const C = ["#1b4ea8", "#4a86d8", "#9bc0ef", "#12663a", "#9a6400", "#b1342c"];
              /* 원·도넛 */
              /* 원형 대 원형·원형 대 가로 막대 — 큰 원 옆에 작은 조각 묶음 */
              if (k === "ofPie" || k === "barOfPie") {
                const vs = chart.values.map((v) => Math.abs(v));
                const cut = Math.max(1, vs.length - 2);              /* 뒤 두 개를 둘째 묶음으로 */
                const main = vs.slice(0, cut), sub = vs.slice(cut);
                const mt = main.reduce((x, y) => x + y, 0) + sub.reduce((x, y) => x + y, 0) || 1;
                let acc = -Math.PI / 2;
                const arcs = [...main, sub.reduce((x, y) => x + y, 0)].map((v, i) => {
                  const ang = (v / mt) * Math.PI * 2;
                  const x1 = 170 + 70 * Math.cos(acc), y1 = 85 + 70 * Math.sin(acc);
                  acc += ang;
                  const x2 = 170 + 70 * Math.cos(acc), y2 = 85 + 70 * Math.sin(acc);
                  return <path key={"m" + i} d={`M170,85 L${x1},${y1} A70,70 0 ${ang > Math.PI ? 1 : 0},1 ${x2},${y2} Z`}
                    fill={i === main.length ? "#9bc0ef" : C[i % 6]} />;
                });
                const st = sub.reduce((x, y) => x + y, 0) || 1;
                let sacc = -Math.PI / 2;
                const second = k === "ofPie"
                  ? sub.map((v, i) => {
                      const ang = (v / st) * Math.PI * 2;
                      const x1 = 400 + 45 * Math.cos(sacc), y1 = 85 + 45 * Math.sin(sacc);
                      sacc += ang;
                      const x2 = 400 + 45 * Math.cos(sacc), y2 = 85 + 45 * Math.sin(sacc);
                      return <path key={"s" + i} d={`M400,85 L${x1},${y1} A45,45 0 ${ang > Math.PI ? 1 : 0},1 ${x2},${y2} Z`}
                        fill={C[(main.length + i) % 6]} />;
                    })
                  : sub.map((v, i) => {
                      const h = 110 / sub.length;
                      return <rect key={"s" + i} x="370" y={30 + i * h + 3} width={Math.max(4, (v / st) * 110)}
                        height={h - 6} fill={C[(main.length + i) % 6]} />;
                    });
                return <>{arcs}<line x1="240" y1="85" x2="360" y2="85" stroke="#9aa5b1" strokeDasharray="4 3" />{second}</>;
              }
              if (k.startsWith("pie") || k === "doughnut") {
                const tot = chart.values.reduce((x, y) => x + Math.abs(y), 0) || 1;
                let acc = -Math.PI / 2;
                const arcs = chart.values.map((v, i) => {
                  const ang = (Math.abs(v) / tot) * Math.PI * 2;
                  const x1 = 260 + 70 * Math.cos(acc), y1 = 85 + 70 * Math.sin(acc);
                  acc += ang;
                  const x2 = 260 + 70 * Math.cos(acc), y2 = 85 + 70 * Math.sin(acc);
                  return <path key={i} d={`M260,85 L${x1},${y1} A70,70 0 ${ang > Math.PI ? 1 : 0},1 ${x2},${y2} Z`}
                    fill={C[i % 6]} />;
                });
                return <>{arcs}{k === "doughnut" && <circle cx="260" cy="85" r="35" fill="#fff" />}</>;
              }
              const max = Math.max(1, ...chart.values.map(Math.abs));
              /* 가로 막대 */
              if (k.startsWith("barH")) {
                const h = 160 / Math.max(1, chart.values.length);
                return chart.values.map((v, i) => (
                  <rect key={i} y={5 + i * h + h * 0.2} height={h * 0.6} x={10}
                    width={(Math.abs(v) / max) * 480} fill={C[0]} />
                ));
              }
              const w = 500 / Math.max(1, chart.values.length);
              const xy = chart.values.map((v, i) => [10 + i * w + w / 2, 160 - (Math.abs(v) / max) * 140]);
              /* 영역 */
              if (k.startsWith("area"))
                return <polygon points={`10,160 ${xy.map((q) => q.join(",")).join(" ")} 510,160`}
                  fill="#4a86d8" fillOpacity="0.55" stroke={C[0]} strokeWidth="2" />;
              /* 꺾은선 — 표식이 있는 것은 점을 찍는다 */
              if (k.startsWith("line"))
                return <>
                  <polyline points={xy.map((q) => q.join(",")).join(" ")} fill="none" stroke={C[0]} strokeWidth="2.5" />
                  {k === "lineMark" && xy.map((q, i) => <circle key={i} cx={q[0]} cy={q[1]} r="4" fill={C[0]} />)}
                </>;
              /* 세로 막대 — 100% 기준 누적은 칸을 가득 채운다 */
              return chart.values.map((v, i) => {
                const hgt = k === "barPct" ? 140 : (Math.abs(v) / max) * 140;
                return <rect key={i} x={10 + i * w + w * 0.2} width={w * 0.6}
                  y={160 - hgt} height={hgt} fill={k === "bar3d" ? C[1] : C[0]} />;
              });
            })()}
          </svg>
          <div className="oe-chart-x">{chart.labels.map((l, i) => <span key={i}>{l}</span>)}</div>
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPick} />
      <input ref={themeFileRef} type="file" accept=".thmx,.xml" hidden onChange={onThemeFile} />

      {/* 테마 색 사용자 지정 — 엑셀처럼 12칸을 하나씩 고른다 */}
      {customColors && (
        <div className="oe-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) setCustomColors(null); }}>
          <div className="oe-modal-box">
            <h4>새 테마 색 만들기</h4>
            <div className="oe-theme-grid">
              {[["dk1", "텍스트/배경 - 어두운색 1"], ["lt1", "텍스트/배경 - 밝은색 1"],
                ["dk2", "텍스트/배경 - 어두운색 2"], ["lt2", "텍스트/배경 - 밝은색 2"],
                ["accent1", "강조 1"], ["accent2", "강조 2"], ["accent3", "강조 3"],
                ["accent4", "강조 4"], ["accent5", "강조 5"], ["accent6", "강조 6"],
                ["hlink", "하이퍼링크"], ["folHlink", "열어 본 하이퍼링크"]].map(([k, label]) => (
                <label key={k}>
                  <span>{label}</span>
                  <input type="color" value={"#" + (customColors[k] || "000000")}
                    onChange={(e) => setCustomColors((c) => ({ ...c, [k]: e.target.value.slice(1).toUpperCase() }))} />
                </label>
              ))}
            </div>
            <div className="oe-modal-foot">
              <button className="b" onClick={() => setCustomColors(theme?.colors || {})}>원래대로</button>
              <button className="b" onClick={() => setCustomColors(null)}>취소</button>
              <button className="b p" onClick={() => {
                const twelve = ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3",
                  "accent4", "accent5", "accent6", "hlink", "folHlink"].map((k) => customColors[k] || "000000");
                setTheme((t) => ({ ...(t || {}), colors: { ...customColors } }));
                addOpFree("themeColors", "사용자 지정|" + twelve.join(","));
                setCustomColors(null); say("테마 색을 새로 만들었습니다.");
              }}>저장</button>
            </div>
          </div>
        </div>
      )}

      {/* 테마 글꼴 사용자 지정 — 제목·본문 두 벌 */}
      {customFont && (
        <div className="oe-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) setCustomFont(null); }}>
          <div className="oe-modal-box narrow">
            <h4>새 테마 글꼴 만들기</h4>
            <label className="oe-theme-row"><span>제목 글꼴</span>
              <select value={customFont.major} onChange={(e) => setCustomFont((f) => ({ ...f, major: e.target.value }))}>
                {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select></label>
            <label className="oe-theme-row"><span>본문 글꼴</span>
              <select value={customFont.minor} onChange={(e) => setCustomFont((f) => ({ ...f, minor: e.target.value }))}>
                {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select></label>
            <p className="oe-theme-eg" style={{ fontFamily: customFont.major }}>제목 — 동아닷컴 그룹웨어</p>
            <p className="oe-theme-eg" style={{ fontFamily: customFont.minor }}>본문 — 가나다 ABC 123</p>
            <div className="oe-modal-foot">
              <button className="b" onClick={() => setCustomFont(null)}>취소</button>
              <button className="b p" onClick={() => {
                setTheme((t) => ({ ...(t || {}), major: customFont.major, minor: customFont.minor }));
                addOpFree("themeFonts", "사용자 지정|" + customFont.major + "|" + customFont.minor);
                setCustomFont(null); say("테마 글꼴을 새로 만들었습니다.");
              }}>저장</button>
            </div>
          </div>
        </div>
      )}


      {/* ── 엑셀식 대화 상자들 ── */}
      {findAsk && !fmtPick && (
        <FindDlg q={findQ} setQ={setFindQ} tab={findAsk} setTab={setFindAsk}
          hits={findHits2} sheets={doc.parts.map((x) => x.name)}
          onFind={doFindNext} onFindAll={(q) => setFindHits(doFindAll(q))}
          onReplace={doReplace} onReplaceAll={(q) => setFindHits(doReplaceAll(q))}
          onFormat={(which) => setFmtAsk(which)}
          onPickCell={startFmtPick}
          onClose={() => { setFindAsk(null); setFindHits(null); }} />
      )}
      {fmtPick && (
        <div className="oe-fmtpick">서식을 가져올 칸을 누르세요 —
          <button className="b sm" onClick={() => { setFmtPick(null); say("서식 고르기를 그만뒀습니다."); }}>그만두기</button>
        </div>
      )}
      {cellFmtAsk && (
        <FormatDlg title="셀 서식" value={cur}
          onOk={(v) => { setCellFmtAsk(false); setStyle(v);
            say(Object.keys(v).length + "가지 서식을 입혔습니다."); }}
          onClose={() => setCellFmtAsk(false)} />
      )}
      {fmtAsk && (
        <FormatDlg title={fmtAsk === "fmtRep" ? "서식 바꾸기" : "서식 찾기"} value={findQ[fmtAsk]}
          onOk={(v) => { setFindQ((q) => ({ ...q, [fmtAsk]: v })); setFmtAsk(null);
            say(Object.keys(v).length ? "찾을 서식을 정했습니다 — " + Object.keys(v).length + "가지." : "서식을 지웠습니다."); }}
          onClose={() => setFmtAsk(null)} />
      )}
      {symAsk && (
        <SymbolDlg recent={symRecent}
          onInsert={(ch, font) => { putSymbol(ch, font); setSymAsk(false); }}
          onClose={() => setSymAsk(false)} />
      )}
      {linkAsk && (
        <LinkDlg init={linkAsk} sheets={doc.parts.map((x) => x.name)} names={names} files={files}
          hasLink={!!linkOf(at)}
          onOk={putLink}
          onRemove={() => { addOp("unlink"); setStyle({ color: "none", underline: false });
            setLinkAsk(null); say("하이퍼링크를 지웠습니다."); }}
          onClose={() => setLinkAsk(null)} />
      )}
      {sheetAsk && <SheetDlg onOk={addSheetGo} onClose={() => setSheetAsk(false)} />}
      {ask && (
        <AskDlg spec={ask.spec} onOk={(v) => { const d = ask.done; setAsk(null); d(v); }}
          onClose={() => setAsk(null)} />
      )}

      {/* 시트 탭 — 엑셀처럼 격자 아래에 */}
      {isExcel && (
        <div className="oe-sheets">
          {sheetTabs.map((x, i) => (x.gone || sheetVisibility(i) !== "VISIBLE") ? null : (
            renaming && renaming.i === i ? (
              <input key={"r" + i} className="oe-sheet-in" autoFocus value={renaming.v}
                onChange={(e) => setRenaming({ i, v: e.target.value })}
                onBlur={renameGo}
                onKeyDown={(e) => { if (e.key === "Enter") renameGo(); if (e.key === "Escape") setRenaming(null); }} />
            ) : (
              <button key={x.name + i} type="button" className={i === part ? "on" : ""}
                onClick={() => { if (i < (doc.parts || []).length) { setPart(i); setAt(null); setTo(null); }
                  else say("새 시트는 저장한 뒤에 열 수 있습니다."); }}
                onDoubleClick={() => setRenaming({ i, v: x.name })}
                style={tabColors[i] ? { borderBottom: "3px solid " + tabColors[i] } : undefined}
                title={x.fresh ? "저장하면 파일에 들어갑니다" : "두 번 누르면 이름을 고칩니다"}>{x.name}</button>
            )
          ))}
          <button type="button" className="add" title="시트 추가" onClick={addSheet}>+</button>
          <button type="button" className="add" title="시트 이름 바꾸기" onClick={renameSheet}>✎</button>
          <button type="button" className="add" title="시트 삭제" onClick={deleteSheet}>✕</button>
        </div>
      )}
      {!isExcel && doc.parts.length > 1 && (
        <div className="oe-sheets">
          {doc.parts.map((x, i) => (
            <button key={x.name + i} type="button" className={i === part ? "on" : ""}
              onClick={() => { setPart(i); setAt(null); setTo(null); }}>{x.name}</button>
          ))}
        </div>
      )}

      {/* 상태줄 */}
      {showTools && (
        <div className="oe-status">
          <span>{where ? (isExcel ? "선택 " + where : "선택됨") : "선택 없음"}</span>
          {range.length > 1 && <span>{range.length}칸</span>}
          {stat && <>
            <span>개수 {stat.n}</span>
            <span>합계 {stat.sum.toLocaleString("ko-KR")}</span>
            <span>평균 {Math.round(stat.avg * 100) / 100}</span>
          </>}
          <span className="right">{changed ? changed + "군데 바뀜 — 저장 전" : "저장됨"}</span>
          {isExcel && (
            /* 엑셀 오른쪽 아래 — 보기 전환 셋 + 확대/축소 */
            <span className="oe-status-view">
              {["기본", "페이지 레이아웃", "페이지 나누기 미리 보기"].map((v) => (
                <button key={v} type="button" title={v} className={view === v ? "on" : ""}
                  onClick={() => { setView(v); say(v + " 보기입니다."); }}>{statusIcon(v)}</button>
              ))}
              <button type="button" title="축소" onClick={() => setZoom((z) => Math.max(25, z - 10))}>−</button>
              <input type="range" min="25" max="400" step="5" value={zoom} title="확대/축소"
                onChange={(e) => setZoom(Number(e.target.value))} />
              <button type="button" title="확대" onClick={() => setZoom((z) => Math.min(400, z + 10))}>＋</button>
              <b>{zoom}%</b>
            </span>
          )}
        </div>
      )}
      </div>

      {/* ───────── 오른쪽 속성 ───────── */}
      {panel && showTools && (
        <aside className="oe-panel">
          <h4>속성</h4>
          {!at && <p className="empty">칸을 고르면 속성이 보입니다.</p>}
          {at && (
            <>
              <div className="oe-p-row"><span>위치</span><b>{where}</b></div>
              {isExcel && <div className="oe-p-row"><span>칸 수</span><b>{range.length}</b></div>}

              <h5>글꼴</h5>
              <Pick title="글꼴" value={cur.font || ""} options={[["", "(기본)"], ...FONTS.map((f) => [f, f])]}
                onChange={(v) => setStyle({ font: v })} />
              <Pick title="크기" value={cur.size || ""} options={[["", "(기본)"], ...SIZES.map((v) => [v, v + "pt"])]}
                onChange={(v) => setStyle({ size: Number(v) })} />
              <div className="oe-p-btns">
                <B icon={<b>가</b>} label="굵게" on={cur.bold} onClick={() => toggle("bold")} />
                <B icon={<i>가</i>} label="기울임" on={cur.italic} onClick={() => toggle("italic")} />
                <B icon={<u>가</u>} label="밑줄" on={cur.underline} onClick={() => toggle("underline")} />
              </div>
              <div className="oe-p-row"><span>글자색</span>
                <Colors list={INKS} theme={theme} value={cur.color} onChange={(c) => setStyle({ color: c || "none" })} /></div>

              <h5>맞춤</h5>
              <div className="oe-p-btns">
                <B icon={<span className="oe-al oe-al-left" />} label="왼쪽" on={cur.align === "left"} onClick={() => setStyle({ align: "left" })} />
                <B icon={<span className="oe-al oe-al-center" />} label="가운데" on={cur.align === "center"} onClick={() => setStyle({ align: "center" })} />
                <B icon={<span className="oe-al oe-al-right" />} label="오른쪽" on={cur.align === "right"} onClick={() => setStyle({ align: "right" })} />
              </div>

              {isExcel && (
                <>
                  <h5>칸</h5>
                  <div className="oe-p-row"><span>채우기</span>
                    <Colors kind="fill" list={FILLS} theme={theme} value={cur.fill} onChange={(c) => setStyle({ fill: c || "none" })} /></div>
                  <div className="oe-p-row"><span>테두리</span>
                    <B icon="⊞" label="테두리" on={!!cur.border && cur.border !== "none"}
                      onClick={() => setStyle({ border: cur.border && cur.border !== "none" ? "none" : "all" })} /></div>
                  <h5>표시 형식</h5>
                  <Pick title="표시 형식" value={cur.numFmt || ""} options={NUMFMT}
                    onChange={(v) => setStyle({ numFmt: v || "none" })} />
                  <p className="oe-p-hint">값이 숫자일 때만 모양이 바뀝니다.</p>
                </>
              )}
            </>
          )}
        </aside>
      )}
      </div>
    </div>
  );
}
