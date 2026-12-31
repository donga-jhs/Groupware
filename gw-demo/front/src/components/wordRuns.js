/**
 * 문단 안의 글자 조각 ↔ 화면 HTML.
 *
 * 워드는 한 문단을 꾸밈이 같은 토막(run)으로 쪼개 저장한다.
 * 「기안부서: 전산팀」 에서 「전산팀」만 굵게 하면 조각이 둘이 된다.
 *
 * 화면은 그 조각을 <span> 으로 그리고, 저장할 때 다시 조각으로 되돌린다.
 * 문단을 통째로 한 덩어리로 다루면 일부만 굵게 할 수가 없다 —
 * 예전에 그렇게 만들어 두어서 한 줄을 고치면 줄 전체가 바뀌었다.
 */

/** 워드가 받는 형광펜 색 이름 ↔ 화면 색 */
export const HL_TO_HEX = {
  yellow: "#FFFF00", green: "#00FF00", cyan: "#00FFFF",
  magenta: "#FF00FF", red: "#FF0000", blue: "#0000FF",
  darkYellow: "#808000", lightGray: "#C0C0C0",
};
export const HEX_TO_HL = Object.fromEntries(
  Object.entries(HL_TO_HEX).map(([name, hex]) => [hex.toLowerCase(), name]));

const esc = (t) => String(t ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** 조각 하나를 꾸밀 CSS */
export function runCss(r) {
  const css = [];
  if (r.bold) css.push("font-weight:700");
  if (r.italic) css.push("font-style:italic");
  const line = [r.underline && "underline", r.strike && "line-through"].filter(Boolean);
  if (line.length) css.push("text-decoration:" + line.join(" "));
  if (r.size) css.push("font-size:" + r.size + "pt");
  if (r.font) css.push("font-family:" + r.font);
  if (r.color && r.color !== "none") css.push("color:" + r.color);
  if (r.highlight && r.highlight !== "none") {
    css.push("background-color:" + (HL_TO_HEX[r.highlight] || r.highlight));
  }
  if (r.spacing) css.push("letter-spacing:" + r.spacing + "pt");
  /* \ubb38\uc790 \ud14c\ub450\ub9ac\u00b7\uc74c\uc601 \u2014 \ud615\uad11\ud39c\uacfc \uac19\uc740 background-color \ub97c \uc4f0\uba74 \ub458\uc774 \uc11e\uc5ec
     \uc11c\ub85c\ub97c \uc9c0\uc6b4\ub2e4. \uc74c\uc601\uc740 box-shadow \ub85c \uae54\uc544 \uac08\ub77c \ub454\ub2e4. */
  if (r.charBorder) css.push("border:1px solid currentColor");
  if (r.charShade && r.charShade !== "none") css.push("box-shadow:inset 0 0 0 999px " + r.charShade);
  if (r.vertAlign === "sup") css.push("vertical-align:super;font-size:smaller");
  else if (r.vertAlign === "sub") css.push("vertical-align:sub;font-size:smaller");
  return css.join(";");
}

/** 조각 목록 → 화면 HTML */
export function runsToHtml(runs, fallbackText) {
  if (!runs || !runs.length) return esc(fallbackText || "");
  return runs.map((r) => {
    const css = runCss(r);
    const t = esc(r.text).replace(/ {2}/g, " &nbsp;");
    return css ? `<span style="${css}">${t}</span>` : t;
  }).join("") || "";
}

/** 화면에서 읽은 꾸밈 하나를 조각으로 */
function pieceOf(text, style) {
  const r = { text };
  if (style.bold) r.bold = true;
  if (style.italic) r.italic = true;
  if (style.underline) r.underline = true;
  if (style.strike) r.strike = true;
  if (style.size) r.size = style.size;
  if (style.font) r.font = style.font;
  if (style.color) r.color = style.color;
  if (style.highlight) r.highlight = style.highlight;
  if (style.vertAlign) r.vertAlign = style.vertAlign;
  if (style.spacing) r.spacing = style.spacing;
  if (style.charBorder) r.charBorder = true;
  if (style.charShade) r.charShade = style.charShade;
  return r;
}

/** 두 꾸밈이 같은가 — 같으면 조각을 합친다 */
function sameLook(a, b) {
  const keys = ["bold", "italic", "underline", "strike", "size", "font", "color", "highlight", "vertAlign", "spacing", "charBorder", "charShade"];
  return keys.every((k) => (a[k] ?? null) === (b[k] ?? null));
}

const PT = { 1: 8, 2: 10, 3: 12, 4: 14, 5: 18, 6: 24, 7: 36 };   // 브라우저가 쓰는 1~7 단계

/** 색을 #RRGGBB 로 — 브라우저는 rgb(0, 0, 0) 으로 돌려준다 */
function hex(c) {
  if (!c) return null;
  const s = String(c).trim();
  if (s.startsWith("#")) return s.length === 4
    ? "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : s.toUpperCase();
  const m = s.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (!m) return null;
  const n = (v) => Number(v).toString(16).padStart(2, "0");
  return ("#" + n(m[1]) + n(m[2]) + n(m[3])).toUpperCase();
}

/**
 * 화면 HTML → 조각 목록.
 *
 * 브라우저가 만든 <b>·<font>·<span style> 을 모두 알아본다.
 * 글자 꾸밈 명령(execCommand)이 어느 태그를 쓸지는 브라우저가 정하기 때문이다.
 */
export function htmlToRuns(root) {
  const out = [];
  const push = (text, look) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last && sameLook(last, look)) { last.text += text; return; }
    out.push(pieceOf(text, look));
  };

  const walk = (node, look) => {
    for (const kid of node.childNodes) {
      if (kid.nodeType === 3) { push(kid.nodeValue.replace(/\u00a0/g, " "), look); continue; }
      if (kid.nodeType !== 1) continue;
      const tag = kid.tagName.toLowerCase();
      if (tag === "br") { push("\n", look); continue; }

      const next = { ...look };
      if (tag === "b" || tag === "strong") next.bold = true;
      if (tag === "i" || tag === "em") next.italic = true;
      if (tag === "u") next.underline = true;
      if (tag === "s" || tag === "strike" || tag === "del") next.strike = true;
      if (tag === "sup") next.vertAlign = "sup";
      if (tag === "sub") next.vertAlign = "sub";
      if (tag === "font") {
        if (kid.getAttribute("color")) next.color = hex(kid.getAttribute("color"));
        if (kid.getAttribute("face")) next.font = kid.getAttribute("face");
        const sz = Number(kid.getAttribute("size"));
        if (PT[sz]) next.size = PT[sz];
      }
      const st = kid.style || {};
      if (st.fontWeight === "bold" || Number(st.fontWeight) >= 600) next.bold = true;
      if (st.fontStyle === "italic") next.italic = true;
      if (st.textDecoration || st.textDecorationLine) {
        const d = (st.textDecoration || "") + " " + (st.textDecorationLine || "");
        if (d.includes("underline")) next.underline = true;
        if (d.includes("line-through")) next.strike = true;
      }
      if (st.fontSize && st.fontSize.endsWith("pt")) next.size = Math.round(parseFloat(st.fontSize));
      else if (st.fontSize && st.fontSize.endsWith("px")) next.size = Math.round(parseFloat(st.fontSize) * 0.75);
      if (st.fontFamily) next.font = st.fontFamily.split(",")[0].replace(/['"]/g, "").trim();
      if (st.color) next.color = hex(st.color);
      if (st.backgroundColor) {
        const h = (hex(st.backgroundColor) || "").toLowerCase();
        if (h && h !== "#ffffff") next.highlight = HEX_TO_HL[h] || "yellow";
      }
      if (st.letterSpacing && st.letterSpacing.endsWith("pt")) next.spacing = Math.round(parseFloat(st.letterSpacing));
      if (st.border && !st.border.startsWith("none") && !st.border.startsWith("0")) next.charBorder = true;
      if (st.boxShadow && st.boxShadow.includes("inset")) {
        const h = hex(st.boxShadow.match(/rgba?\([^)]*\)|#[0-9a-f]{3,6}/i)?.[0]);
        if (h) next.charShade = h;
      }
      if (st.verticalAlign === "super") next.vertAlign = "sup";
      else if (st.verticalAlign === "sub") next.vertAlign = "sub";

      walk(kid, next);
    }
  };
  walk(root, {});
  return out;
}

/** 조각 목록에서 글자만 */
export const runsText = (runs) => (runs || []).map((r) => r.text).join("");
