/**
 * 리본 아이콘 둘째 벌 — 수식 · 데이터 · 검토 · 보기 탭.
 *
 * 이 탭들은 글자 기호만 달려 있어 엑셀과 전혀 달라 보였다.
 * 자주 쓰는 것은 따로 그리고, 함수 묶음처럼 비슷한 것은 같은 틀에 기호만 바꿔 넣는다.
 */

const G = "#505a68";
const L = "#9aa5b4";
const BLUE = "#2b579a";
const SKY = "#4a89dc";
const GREEN = "#217346";
const ORANGE = "#e8761e";
const RED = "#c43e1c";
const YELLOW = "#f2c744";
const GREY = "#c7cdd6";

const S = ({ children }) => (
  <svg className="rb-svg" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">{children}</svg>
);

/** 같은 틀에 기호만 바꿔 넣는다 — 엑셀 함수 묶음 단추들이 이런 꼴이다 */
const tile = (sym, color = BLUE, size = 9) => (
  <S>
    <rect x="1.2" y="2" width="13.6" height="12" rx="2" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="1.2" y="2" width="13.6" height="3" fill={color} />
    <text x="8" y="12.4" textAnchor="middle" fontSize={size} fontWeight="700" fill={color}>{sym}</text>
  </S>
);

/* ── 수식 ── */
const fxIns = (
  <S><text x="8" y="12.6" textAnchor="middle" fontSize="12" fontStyle="italic" fontWeight="700" fill={BLUE}>fx</text></S>
);
const recent = (
  <S><circle cx="8" cy="8" r="6" fill="#fff" stroke={BLUE} strokeWidth="1.3" />
    <path d="M8 4.4V8l2.6 1.6" fill="none" stroke={BLUE} strokeWidth="1.3" strokeLinecap="round" /></S>
);
const nameMgr = (
  <S><path d="M1.6 7.2l5.6-5.6h6.2a1 1 0 011 1v6.2l-5.6 5.6a1 1 0 01-1.4 0L1.6 8.6a1 1 0 010-1.4z"
    fill="#dbe7f7" stroke={BLUE} strokeWidth="1" strokeLinejoin="round" />
    <circle cx="11" cy="5" r="1.2" fill={BLUE} /></S>
);
const tracePrec = (
  <S><rect x="1.4" y="5.4" width="5" height="5" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" />
    <path d="M14.4 8H7.4M9.4 5.6L7 8l2.4 2.4" fill="none" stroke={ORANGE} strokeWidth="1.3"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const traceDep = (
  <S><rect x="9.6" y="5.4" width="5" height="5" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" />
    <path d="M1.6 8h7M6.6 5.6L9 8l-2.4 2.4" fill="none" stroke={ORANGE} strokeWidth="1.3"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const traceOff = (
  <S><path d="M1.6 8h8" stroke={GREY} strokeWidth="1.3" strokeLinecap="round" />
    <path d="M10.6 5.4l4 5.2M14.6 5.4l-4 5.2" stroke={RED} strokeWidth="1.5" strokeLinecap="round" /></S>
);
const showFx = (
  <S><rect x="1.2" y="2.4" width="13.6" height="11.2" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <text x="8" y="11.4" textAnchor="middle" fontSize="8" fontStyle="italic" fontWeight="700" fill={BLUE}>=fx</text></S>
);
const errCheck = (
  <S><path d="M8 1.8l6.4 11.4H1.6z" fill={YELLOW} stroke={ORANGE} strokeWidth="1" strokeLinejoin="round" />
    <path d="M8 6v3.2" stroke="#7a5200" strokeWidth="1.4" strokeLinecap="round" />
    <circle cx="8" cy="11.2" r=".8" fill="#7a5200" /></S>
);
const evalFx = (
  <S><rect x="1.2" y="2.4" width="13.6" height="11.2" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <circle cx="6" cy="8" r="2.6" fill="none" stroke={BLUE} strokeWidth="1.2" />
    <path d="M10 6.4h3.4M10 9.6h3.4" stroke={ORANGE} strokeWidth="1.2" strokeLinecap="round" /></S>
);
const watch = (
  <S><path d="M1.4 8s2.4-4 6.6-4 6.6 4 6.6 4-2.4 4-6.6 4S1.4 8 1.4 8z" fill="#fff" stroke={BLUE} strokeWidth="1.1" />
    <circle cx="8" cy="8" r="2" fill={SKY} /></S>
);
const calcOpt = (
  <S><rect x="2.4" y="1.4" width="11.2" height="13.2" rx="1.4" fill="#fff" stroke={G} strokeWidth="1" />
    <rect x="3.8" y="2.8" width="8.4" height="2.6" fill="#dbe7f7" />
    <g fill={BLUE}>{[0, 1, 2].map((r) => [0, 1, 2].map((c) => (
      <rect key={r + "" + c} x={4 + c * 2.8} y={6.8 + r * 2.2} width="1.8" height="1.6" rx=".3" />
    )))}</g></S>
);
const recalc = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M1.2 6h13.6M5.6 6v8M10 6v8" stroke={L} strokeWidth=".8" />
    <path d="M11.4 3.4a2.6 2.6 0 10.8 2.2" fill="none" stroke={GREEN} strokeWidth="1.3" strokeLinecap="round" /></S>
);

/* ── 데이터 ── */
const getData = (
  <S><ellipse cx="8" cy="3.6" rx="5.4" ry="2.2" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" />
    <path d="M2.6 3.6v8.8c0 1.2 2.4 2.2 5.4 2.2s5.4-1 5.4-2.2V3.6" fill="none" stroke={BLUE} strokeWidth="1" />
    <path d="M2.6 8c0 1.2 2.4 2.2 5.4 2.2s5.4-1 5.4-2.2" fill="none" stroke={BLUE} strokeWidth="1" /></S>
);
const fromWeb = (
  <S><circle cx="8" cy="8" r="6.2" fill="#e6f0fb" stroke={BLUE} strokeWidth="1" />
    <path d="M1.8 8h12.4M8 1.8c2 2.4 2 10.2 0 12.4M8 1.8c-2 2.4-2 10.2 0 12.4" fill="none" stroke={BLUE} strokeWidth=".9" /></S>
);
const reload = (
  <S><path d="M13 5.6A5.4 5.4 0 103.4 9.4" fill="none" stroke={GREEN} strokeWidth="1.5" strokeLinecap="round" />
    <path d="M13.6 2v4h-4" fill="none" stroke={GREEN} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></S>
);
const sortAsc = (
  <S><text x="2" y="7" fontSize="6" fontWeight="700" fill={G}>A</text>
    <text x="2" y="14" fontSize="6" fontWeight="700" fill={G}>Z</text>
    <path d="M12 2.6v10.4M9.6 10.6L12 13.2l2.4-2.6" fill="none" stroke={BLUE} strokeWidth="1.3"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const sortDesc = (
  <S><text x="2" y="7" fontSize="6" fontWeight="700" fill={G}>Z</text>
    <text x="2" y="14" fontSize="6" fontWeight="700" fill={G}>A</text>
    <path d="M12 13.4V3M9.6 5.4L12 2.8l2.4 2.6" fill="none" stroke={ORANGE} strokeWidth="1.3"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const funnel = (
  <S><path d="M1.6 2.6h12.8l-4.8 5.6v5l-3.2-1.8v-3.2z" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" strokeLinejoin="round" /></S>
);
const funnelOff = (
  <S><path d="M1.6 2.6h12.8l-4.8 5.6v5l-3.2-1.8v-3.2z" fill="#f1f3f7" stroke={GREY} strokeWidth="1" strokeLinejoin="round" />
    <path d="M10 10l4 4M14 10l-4 4" stroke={RED} strokeWidth="1.5" strokeLinecap="round" /></S>
);
const splitText = (
  <S><rect x="1.2" y="3" width="13.6" height="10" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M8 2v12" stroke={ORANGE} strokeWidth="1.4" strokeDasharray="2 1.6" />
    <path d="M3 7.4h3M10 7.4h3" stroke={L} strokeWidth="1" strokeLinecap="round" /></S>
);
const dedupe = (
  <S><rect x="1.4" y="1.6" width="8" height="8" rx="1" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" />
    <rect x="6.6" y="6.4" width="8" height="8" rx="1" fill="#fff" stroke={BLUE} strokeWidth="1" />
    <path d="M8.6 10.6l1.8 1.8 3-3.2" fill="none" stroke={GREEN} strokeWidth="1.4"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const validate = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M3.4 8.4l2.4 2.4 5-5.4" fill="none" stroke={GREEN} strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const consolidate = (
  <S><rect x="1.2" y="2" width="5.6" height="5" fill="#dbe7f7" stroke={BLUE} strokeWidth=".9" />
    <rect x="1.2" y="9" width="5.6" height="5" fill="#dbe7f7" stroke={BLUE} strokeWidth=".9" />
    <rect x="9.4" y="5" width="5.4" height="6" fill={SKY} stroke={BLUE} strokeWidth=".9" />
    <path d="M7 4.6h2M7 11.4h2" stroke={ORANGE} strokeWidth="1.1" strokeLinecap="round" /></S>
);
const whatIf = (
  <S><path d="M1.6 13.2h12.8" stroke={G} strokeWidth="1" />
    <path d="M2.6 11l3-3.4 2.6 2L13.4 3.4" fill="none" stroke={BLUE} strokeWidth="1.4"
      strokeLinecap="round" strokeLinejoin="round" strokeDasharray="3 1.6" />
    <text x="12" y="13" fontSize="7" fontWeight="700" fill={ORANGE}>?</text></S>
);
const forecast = (
  <S><path d="M1.6 13.2h12.8" stroke={G} strokeWidth="1" />
    <path d="M2.6 10.6l3.4-3.2 2.4 1.8" fill="none" stroke={BLUE} strokeWidth="1.4" strokeLinecap="round" />
    <path d="M8.4 9.2l5-5" fill="none" stroke={GREEN} strokeWidth="1.4" strokeDasharray="2.4 1.6" strokeLinecap="round" /></S>
);
const groupRow = (
  <S><rect x="4.4" y="2" width="10.4" height="3.4" fill="#dbe7f7" stroke={BLUE} strokeWidth=".9" />
    <rect x="4.4" y="6.4" width="10.4" height="3.4" fill="#dbe7f7" stroke={BLUE} strokeWidth=".9" />
    <path d="M2 2v8.4h2.4" fill="none" stroke={ORANGE} strokeWidth="1.2" />
    <rect x="1" y="11.2" width="3" height="3" fill="#fff" stroke={ORANGE} strokeWidth="1" />
    <path d="M1.8 12.7h1.4" stroke={ORANGE} strokeWidth="1.1" /></S>
);
const ungroupRow = (
  <S><rect x="4.4" y="2" width="10.4" height="3.4" fill="#f1f3f7" stroke={GREY} strokeWidth=".9" />
    <rect x="4.4" y="6.4" width="10.4" height="3.4" fill="#f1f3f7" stroke={GREY} strokeWidth=".9" />
    <path d="M1 3.4l3 3M4 3.4l-3 3" stroke={RED} strokeWidth="1.4" strokeLinecap="round" /></S>
);

/* ── 검토 ── */
const spell = (
  <S><text x="1" y="9.6" fontSize="8" fontWeight="700" fill={G}>ABC</text>
    <path d="M4 13.4l2.4 2 5-5.4" fill="none" stroke={GREEN} strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const thes = (
  <S><path d="M2 2.6h5.6v10.8H2z" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" />
    <path d="M8.4 2.6H14v10.8H8.4z" fill="#fff" stroke={BLUE} strokeWidth="1" />
    <path d="M9.6 6h3.2M9.6 8.4h3.2" stroke={L} strokeWidth=".9" strokeLinecap="round" /></S>
);
const stats = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <text x="8" y="11.4" textAnchor="middle" fontSize="8" fontWeight="700" fill={BLUE}>123</text></S>
);
const access = (
  <S><circle cx="8" cy="3.4" r="1.6" fill={BLUE} />
    <path d="M3.4 6h9.2M8 6v4M8 10l-2.6 4M8 10l2.6 4" fill="none" stroke={BLUE} strokeWidth="1.4" strokeLinecap="round" /></S>
);
const translate = (
  <S><text x="0.6" y="8" fontSize="7" fontWeight="700" fill={G}>가</text>
    <text x="8" y="14" fontSize="7" fontWeight="700" fill={BLUE}>A</text>
    <path d="M7.6 4.6l3.6 3.6" stroke={ORANGE} strokeWidth="1.2" strokeLinecap="round" /></S>
);
const hanja = (
  <S><text x="8" y="12.4" textAnchor="middle" fontSize="11" fontWeight="700" fill={BLUE}>漢</text></S>
);
const noteNew = (
  <S><path d="M1.4 2.6h13.2v8.2H6.4L3.2 13.8v-3H1.4z" fill="#fffbe6" stroke={ORANGE} strokeWidth="1" strokeLinejoin="round" />
    <path d="M4.4 5.6h7.4M4.4 8h4.8" stroke={ORANGE} strokeWidth="1" strokeLinecap="round" /></S>
);
const noteDel = (
  <S><path d="M1.4 2.6h13.2v8.2H6.4L3.2 13.8v-3H1.4z" fill="#f1f3f7" stroke={GREY} strokeWidth="1" strokeLinejoin="round" />
    <path d="M9.4 4.6l4 4M13.4 4.6l-4 4" stroke={RED} strokeWidth="1.4" strokeLinecap="round" /></S>
);
const prev = (
  <S><path d="M10.4 2.6L4.6 8l5.8 5.4" fill="none" stroke={BLUE} strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" /></S>
);
const next = (
  <S><path d="M5.6 2.6L11.4 8l-5.8 5.4" fill="none" stroke={BLUE} strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" /></S>
);
const notesAll = (
  <S><path d="M1.4 2.2h9.4v6.2H5.6L3.2 10.6V8.4H1.4z" fill="#fffbe6" stroke={ORANGE} strokeWidth=".9" strokeLinejoin="round" />
    <path d="M5.4 6.2h9.2v6.2h-5.2l-2.4 2.2v-2.2H5.4z" fill="#fff" stroke={BLUE} strokeWidth=".9" strokeLinejoin="round" /></S>
);
const lock = (
  <S><rect x="3" y="7" width="10" height="7" rx="1.2" fill={YELLOW} stroke={G} strokeWidth="1" />
    <path d="M5.4 7V5.2a2.6 2.6 0 015.2 0V7" fill="none" stroke={G} strokeWidth="1.3" />
    <circle cx="8" cy="10.4" r="1.1" fill={G} /></S>
);
const lockBook = (
  <S><rect x="1.6" y="2" width="12.8" height="9" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="1.6" y="2" width="12.8" height="2.6" fill={BLUE} />
    <rect x="5.6" y="8.6" width="7.4" height="5.4" rx="1" fill={YELLOW} stroke={G} strokeWidth="1" />
    <path d="M7.4 8.6V7.4a1.9 1.9 0 013.8 0v1.2" fill="none" stroke={G} strokeWidth="1.1" /></S>
);
const share = (
  <S><circle cx="4" cy="8" r="2" fill={SKY} /><circle cx="12" cy="4" r="2" fill={SKY} />
    <circle cx="12" cy="12" r="2" fill={SKY} />
    <path d="M5.8 7l4.4-2.2M5.8 9l4.4 2.2" stroke={BLUE} strokeWidth="1.1" /></S>
);
const inkHide = (
  <S><path d="M2.6 13.4l1-3 6.4-6.4 2 2-6.4 6.4z" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" strokeLinejoin="round" />
    <path d="M11.4 11.4l3 3M14.4 11.4l-3 3" stroke={RED} strokeWidth="1.3" strokeLinecap="round" /></S>
);

/* ── 보기 ── */
const viewNormal = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="1.2" y="2" width="13.6" height="2.6" fill={GREEN} />
    <path d="M1.2 7.6h13.6M1.2 10.8h13.6M6 4.6v9.4M10.4 4.6v9.4" stroke={L} strokeWidth=".8" /></S>
);
const viewBreak = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M8 2v12" stroke={BLUE} strokeWidth="1.3" strokeDasharray="2.4 1.8" />
    <text x="4" y="10" textAnchor="middle" fontSize="6" fill={L}>1</text>
    <text x="12" y="10" textAnchor="middle" fontSize="6" fill={L}>2</text></S>
);
const viewPage = (
  <S><rect x="2.6" y="1.4" width="10.8" height="13.2" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <path d="M4.6 4.4h6.8M4.6 7h6.8M4.6 9.6h4.4" stroke={L} strokeWidth="1" strokeLinecap="round" /></S>
);
const viewCustom = (
  <S><path d="M1.4 8s2.4-4 6.6-4 6.6 4 6.6 4-2.4 4-6.6 4S1.4 8 1.4 8z" fill="#fff" stroke={G} strokeWidth="1" />
    <circle cx="8" cy="8" r="2" fill={GREEN} /></S>
);
const ruler = (
  <S><rect x="1.2" y="5" width="13.6" height="6" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <path d="M4 5v2.4M6.4 5v3.4M8.8 5v2.4M11.2 5v3.4M13.6 5v2.4" stroke={G} strokeWidth=".9" /></S>
);
const gridlines = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M1.2 6h13.6M1.2 10h13.6M5.8 2v12M10.2 2v12" stroke={SKY} strokeWidth=".9" /></S>
);
const fxBar = (
  <S><rect x="1.2" y="5.6" width="13.6" height="4.8" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <text x="3.6" y="9.6" fontSize="5.6" fontStyle="italic" fontWeight="700" fill={BLUE}>fx</text>
    <path d="M7.4 8h6" stroke={L} strokeWidth=".9" strokeLinecap="round" /></S>
);
const headers = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="1.2" y="2" width="13.6" height="3" fill={SKY} />
    <rect x="1.2" y="2" width="3.4" height="12" fill="#cfe0f7" />
    <path d="M1.2 5h13.6M4.6 2v12" stroke={L} strokeWidth=".8" /></S>
);
const panel = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <path d="M10 2v12" stroke={L} strokeWidth="1" />
    <path d="M11 5h2.6M11 7.6h2.6M11 10.2h2" stroke={L} strokeWidth=".9" strokeLinecap="round" /></S>
);
const zoom = (
  <S><circle cx="7" cy="7" r="4.4" fill="#fff" stroke={BLUE} strokeWidth="1.4" />
    <path d="M10.4 10.4l3.4 3.4" stroke={BLUE} strokeWidth="1.8" strokeLinecap="round" />
    <path d="M5 7h4M7 5v4" stroke={BLUE} strokeWidth="1.1" strokeLinecap="round" /></S>
);
const zoom100 = (
  <S><circle cx="7" cy="7" r="4.4" fill="#fff" stroke={BLUE} strokeWidth="1.3" />
    <text x="7" y="9.2" textAnchor="middle" fontSize="5" fontWeight="700" fill={BLUE}>100</text>
    <path d="M10.4 10.4l3.4 3.4" stroke={BLUE} strokeWidth="1.6" strokeLinecap="round" /></S>
);
const zoomSel = (
  <S><rect x="1.2" y="2.6" width="13.6" height="10.8" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="4.4" y="5" width="6" height="5" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" />
    <path d="M10.6 10.2l3 3" stroke={BLUE} strokeWidth="1.4" strokeLinecap="round" /></S>
);
const newWin = (
  <S><rect x="1.2" y="3.4" width="9.4" height="9.4" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <rect x="1.2" y="3.4" width="9.4" height="2.2" fill={BLUE} />
    <path d="M12.6 3v6M9.6 6h6" stroke={GREEN} strokeWidth="1.6" strokeLinecap="round" /></S>
);
const arrangeAll = (
  <S><rect x="1.2" y="2" width="6.2" height="5.4" fill="#dbe7f7" stroke={BLUE} strokeWidth=".9" />
    <rect x="8.6" y="2" width="6.2" height="5.4" fill="#fff" stroke={BLUE} strokeWidth=".9" />
    <rect x="1.2" y="8.6" width="6.2" height="5.4" fill="#fff" stroke={BLUE} strokeWidth=".9" />
    <rect x="8.6" y="8.6" width="6.2" height="5.4" fill="#dbe7f7" stroke={BLUE} strokeWidth=".9" /></S>
);
const freeze = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="1.2" y="2" width="13.6" height="3.2" fill="#dbe7f7" />
    <path d="M1.2 5.2h13.6" stroke={BLUE} strokeWidth="1.5" />
    <path d="M5.2 2v12" stroke={BLUE} strokeWidth="1.5" /></S>
);
const splitWin = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M1.2 8h13.6" stroke={ORANGE} strokeWidth="1.6" strokeDasharray="2.6 1.6" /></S>
);
const hideWin = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#f1f3f7" stroke={GREY} strokeWidth="1" />
    <path d="M3.4 8h9.2" stroke={GREY} strokeWidth="1.6" strokeLinecap="round" /></S>
);
const sideBySide = (
  <S><rect x="1.2" y="2.6" width="6" height="10.8" fill="#fff" stroke={BLUE} strokeWidth="1" />
    <rect x="8.8" y="2.6" width="6" height="10.8" fill="#fff" stroke={BLUE} strokeWidth="1" />
    <path d="M2.4 5.4h3.6M2.4 7.6h3.6M10 5.4h3.6M10 7.6h3.6" stroke={L} strokeWidth=".8" /></S>
);
const syncScroll = (
  <S><rect x="1.2" y="2.6" width="6" height="10.8" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="8.8" y="2.6" width="6" height="10.8" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M4.2 11V5M2.6 6.6L4.2 5l1.6 1.6M11.8 11V5M10.2 6.6L11.8 5l1.6 1.6"
      fill="none" stroke={GREEN} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" /></S>
);
const resetWin = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M11.6 5.4a3 3 0 10.8 2.6" fill="none" stroke={ORANGE} strokeWidth="1.3" strokeLinecap="round" />
    <path d="M12.6 3.4v2.4h-2.4" fill="none" stroke={ORANGE} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></S>
);
const switchWin = (
  <S><rect x="1.2" y="4.4" width="9.4" height="9.4" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <rect x="5.4" y="1.4" width="9.4" height="9.4" rx="1" fill="#eef3fb" stroke={BLUE} strokeWidth="1" />
    <rect x="5.4" y="1.4" width="9.4" height="2.2" fill={BLUE} /></S>
);
const macro = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M6 5.4l5 2.8-5 2.8z" fill={GREEN} /></S>
);

/* ── 조건부 서식 메뉴 미리보기 ── */
const cfCells = (fills) => (
  <S><rect x="1.2" y="2.6" width="13.6" height="10.8" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    {fills.map((f, i) => <rect key={i} x="2" y={3.4 + i * 3.4} width="12" height="2.8" fill={f} />)}
  </S>
);
const cfBar = (c) => (
  <S><rect x="1.2" y="2.6" width="13.6" height="10.8" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    <rect x="2" y="3.4" width="11" height="2.8" fill={c} />
    <rect x="2" y="6.8" width="7" height="2.8" fill={c} />
    <rect x="2" y="10.2" width="4" height="2.8" fill={c} /></S>
);
const cfIcons = (set) => (
  <S><rect x="1.2" y="2.6" width="13.6" height="10.8" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    {set.map((t, i) => <text key={i} x="3" y={6.4 + i * 3.4} fontSize="3.6" fill={t}>●</text>)}
    {set.map((t, i) => <rect key={"r" + i} x="7" y={3.8 + i * 3.4} width="6.4" height="1.8" fill="#e7eaf0" />)}
  </S>
);
const cfHigh = (
  <S><rect x="1.2" y="2.6" width="13.6" height="10.8" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    <rect x="2" y="3.4" width="12" height="2.8" fill="#f2dcdb" />
    <rect x="2" y="6.8" width="12" height="2.8" fill="#fff" />
    <rect x="2" y="10.2" width="12" height="2.8" fill="#f2dcdb" />
    <text x="12.4" y="6" fontSize="4.6" fontWeight="700" fill={RED}>&gt;</text></S>
);
const cfTop = (
  <S><rect x="1.2" y="2.6" width="13.6" height="10.8" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    <rect x="2" y="3.4" width="12" height="2.8" fill="#fbe5d5" />
    <rect x="2" y="6.8" width="12" height="2.8" fill="#fff" />
    <rect x="2" y="10.2" width="12" height="2.8" fill="#fff" />
    <path d="M12.6 12.6l1.6-2.6 1.6 2.6z" fill={ORANGE} /></S>
);
const cfNew = (
  <S><rect x="1.2" y="2.6" width="10" height="10.8" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    <rect x="2" y="3.4" width="8.4" height="2.4" fill="#dbe7f7" />
    <path d="M11.6 10.4h4M13.6 8.4v4" stroke={GREEN} strokeWidth="1.6" strokeLinecap="round" /></S>
);
const cfClear = (
  <S><rect x="1.2" y="2.6" width="10" height="10.8" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    <rect x="2" y="3.4" width="8.4" height="2.4" fill="#e7eaf0" />
    <path d="M11.6 8.6l4 4M15.6 8.6l-4 4" stroke={RED} strokeWidth="1.5" strokeLinecap="round" /></S>
);
const cfManage = (
  <S><rect x="1.2" y="2.6" width="13.6" height="10.8" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    <rect x="2" y="3.4" width="12" height="2.4" fill="#dbe7f7" />
    <path d="M2 7.6h12M2 10.4h12" stroke={L} strokeWidth=".9" />
    <circle cx="12.4" cy="11.4" r="2.2" fill="#fff" stroke={BLUE} strokeWidth="1" />
    <path d="M12.4 10.2v2.4M11.2 11.4h2.4" stroke={BLUE} strokeWidth=".9" /></S>
);

/** 이름(t) 로 찾는다 — 같은 act 를 여러 뜻으로 쓰기 때문 */
export const ICONS2 = {
  /* 조건부 서식 메뉴 */
  "cf셀 강조 규칙": cfHigh,
  "cf상위/하위 규칙": cfTop,
  "cf데이터 막대": cfBar("#638ec6"),
  "cf파랑 데이터 막대": cfBar("#638ec6"),
  "cf녹색 데이터 막대": cfBar("#63c384"),
  "cf빨강 데이터 막대": cfBar("#ff555a"),
  "cf주황 데이터 막대": cfBar("#ffb628"),
  "cf색조": cfCells(["#63be7b", "#ffeb84", "#f8696b"]),
  "cf녹색 - 노랑 - 빨강 색조": cfCells(["#63be7b", "#ffeb84", "#f8696b"]),
  "cf빨강 - 노랑 - 녹색 색조": cfCells(["#f8696b", "#ffeb84", "#63be7b"]),
  "cf파랑 - 흰색 색조": cfCells(["#5a8ac6", "#9dc3e6", "#ffffff"]),
  "cf아이콘 집합": cfIcons(["#63be7b", "#ffc000", "#f8696b"]),
  "cf3방향 화살표(컬러)": cfIcons(["#63be7b", "#ffc000", "#f8696b"]),
  "cf3색 신호등(테두리 없음)": cfIcons(["#63be7b", "#ffc000", "#f8696b"]),
  "cf3가지 기호(원)": cfIcons(["#63be7b", "#ffc000", "#f8696b"]),
  "cf별 3개": cfIcons(["#f2c744", "#f2c744", "#c7cdd6"]),
  "cf새 규칙": cfNew,
  "cf규칙 지우기": cfClear,
  "cf규칙 관리": cfManage,
  /* 수식 */
  "함수 삽입": fxIns,
  "최근 사용 항목": recent,
  "재무": tile("￦", GREEN),
  "논리": tile("?", ORANGE),
  "텍스트": tile("가", BLUE),
  "날짜 및 시간": tile("17", RED, 8),
  "찾기/참조 영역": tile("⌕", SKY),
  "수학/삼각": tile("θ", BLUE),
  "함수 더 보기": tile("…", G),
  "이름 관리자": nameMgr,
  "이름 정의": nameMgr,
  "수식에서 사용": fxIns,
  "선택 영역에서 만들기": nameMgr,
  "참조되는 셀 추적": tracePrec,
  "참조하는 셀 추적": traceDep,
  "연결선 제거": traceOff,
  "수식 표시": showFx,
  "오류 검사": errCheck,
  "수식 계산": evalFx,
  "조사식 창": watch,
  "계산 옵션": calcOpt,
  "지금 계산": recalc,
  "시트 계산": recalc,
  /* 데이터 */
  "데이터 가져오기": getData,
  "텍스트/CSV에서": tile("C", GREEN),
  "웹": fromWeb,
  "테이블/범위에서": tile("▦", BLUE),
  "최근에 사용한 원본": recent,
  "기존 연결": getData,
  "모두 새로 고침": reload,
  "쿼리 및 연결": getData,
  "속성": panel,
  "통합 문서 연결": getData,
  "오름차순 정렬": sortAsc,
  "내림차순 정렬": sortDesc,
  "정렬": sortAsc,
  "필터": funnel,
  "지우기": funnelOff,
  "다시 적용": reload,
  "고급": funnel,
  "텍스트 나누기": splitText,
  "빠른 채우기": validate,
  "중복된 항목 제거": dedupe,
  "데이터 유효성 검사": validate,
  "통합": consolidate,
  "데이터 모델": getData,
  "가상 분석": whatIf,
  "예측 시트": forecast,
  "그룹": groupRow,
  "그룹 해제": ungroupRow,
  "부분합": consolidate,
  "하위 수준 표시": tile("＋", GREEN),
  "하위 수준 숨기기": tile("－", RED),
  /* 검토 */
  "맞춤법 검사": spell,
  "동의어 사전": thes,
  "통합 문서 통계": stats,
  "접근성 검사": access,
  "스마트 조회": zoom,
  "번역": translate,
  "한글/한자 변환": hanja,
  "새 메모": noteNew,
  "삭제": noteDel,
  "이전": prev,
  "다음": next,
  "메모 표시/숨기기": noteNew,
  "메모 모두 표시": notesAll,
  "시트 보호": lock,
  "통합 문서 보호": lockBook,
  "범위 편집 허용": lock,
  "통합 문서 공유 해제": share,
  "잉크 숨기기": inkHide,
  /* 보기 */
  "기본": viewNormal,
  "페이지 나누기 미리 보기": viewBreak,
  "페이지 레이아웃": viewPage,
  "사용자 지정 보기": viewCustom,
  "눈금자": ruler,
  "눈금선": gridlines,
  "수식 입력줄": fxBar,
  "머리글": headers,
  "속성 창": panel,
  "확대/축소": zoom,
  "100%": zoom100,
  "선택 영역 확대/축소": zoomSel,
  "새 창": newWin,
  "모두 정렬": arrangeAll,
  "틀 고정": freeze,
  "나누기": splitWin,
  "숨기기": hideWin,
  "숨기기 취소": viewNormal,
  "나란히 보기": sideBySide,
  "동시 스크롤": syncScroll,
  "창 위치 다시 정렬": resetWin,
  "창 전환": switchWin,
  "매크로": macro,
};
