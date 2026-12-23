/**
 * 리본 아이콘 셋째 벌 — 파일 · 홈 · 도움말.
 *
 * 굵게·기울임·밑줄은 엑셀도 글자(가)를 쓰므로 그대로 둔다.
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
/** 글줄 몇 개로 맞춤을 나타낸다 */
const lines = (w) => (
  <S>{w.map((x, i) => (
    <rect key={i} x={x[0]} y={2.6 + i * 2.7} width={x[1]} height="1.6" rx=".6" fill={i % 2 ? L : G} />
  ))}</S>
);

/* ── 파일 ── */
const save = (
  <S><path d="M2 2.6h9.4L14 5.2v8.2a1 1 0 01-1 1H3a1 1 0 01-1-1z" fill={BLUE} />
    <rect x="4.6" y="2.6" width="6" height="4" fill="#fff" />
    <rect x="4.6" y="9" width="6.8" height="5.4" fill="#dbe7f7" />
    <rect x="8.6" y="3.4" width="1.4" height="2.4" fill={BLUE} /></S>
);
const saveAs = (
  <S><path d="M2 2.6h8.4L13 5.2v5.4H2z" fill={BLUE} />
    <rect x="4.6" y="2.6" width="5" height="3.4" fill="#fff" />
    <path d="M9.6 14.2V9.4M7.4 12l2.2 2.2 2.2-2.2" fill="none" stroke={GREEN} strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const printIcon = (
  <S><rect x="3.4" y="1.6" width="9.2" height="4" fill="#fff" stroke={G} strokeWidth="1" />
    <rect x="1.4" y="5.6" width="13.2" height="5.4" rx="1" fill={GREY} stroke={G} strokeWidth="1" />
    <rect x="3.4" y="9.4" width="9.2" height="5" fill="#fff" stroke={G} strokeWidth="1" />
    <circle cx="12.6" cy="7.6" r=".8" fill={GREEN} /></S>
);
const closeIcon = (
  <S><path d="M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8" stroke={RED} strokeWidth="2" strokeLinecap="round" /></S>
);
const info = (
  <S><circle cx="8" cy="8" r="6.2" fill="#fff" stroke={BLUE} strokeWidth="1.3" />
    <circle cx="8" cy="5" r="1" fill={BLUE} />
    <path d="M8 7.4v4" stroke={BLUE} strokeWidth="1.6" strokeLinecap="round" /></S>
);
const protectBook = (
  <S><rect x="1.6" y="2" width="12.8" height="9" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="1.6" y="2" width="12.8" height="2.6" fill={BLUE} />
    <rect x="5.6" y="8.6" width="7.4" height="5.4" rx="1" fill={YELLOW} stroke={G} strokeWidth="1" />
    <path d="M7.4 8.6V7.4a1.9 1.9 0 013.8 0v1.2" fill="none" stroke={G} strokeWidth="1.1" /></S>
);
const docCheck = (
  <S><rect x="2.6" y="1.4" width="10.8" height="13.2" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M4.6 4.4h6.8M4.6 6.8h6.8" stroke={L} strokeWidth="1" strokeLinecap="round" />
    <path d="M4.8 10.6l2.2 2.2 4.4-4.6" fill="none" stroke={GREEN} strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);

/* ── 홈 · 글꼴 ── */
const grow = (
  <S><text x="1" y="13" fontSize="12" fontWeight="700" fill={BLUE}>가</text>
    <path d="M12.4 3.4l2.2 3.4h-4.4z" fill={BLUE} /></S>
);
const shrink = (
  <S><text x="1" y="12.4" fontSize="9.5" fontWeight="700" fill={BLUE}>가</text>
    <path d="M12.4 7.4l2.2-3.4h-4.4z" fill={BLUE} /></S>
);
const borders = (
  <S><rect x="1.4" y="1.4" width="13.2" height="13.2" fill="#fff" stroke={G} strokeWidth="1.4" />
    <path d="M8 1.4v13.2M1.4 8h13.2" stroke={L} strokeWidth=".9" strokeDasharray="2 1.4" /></S>
);
const ruby = (
  <S><text x="8" y="6.4" textAnchor="middle" fontSize="5" fill={L}>かな</text>
    <text x="8" y="14" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={BLUE}>漢</text></S>
);

/* ── 홈 · 맞춤 ── */
const vTop = (
  <S><path d="M1.6 2h12.8" stroke={ORANGE} strokeWidth="1.6" strokeLinecap="round" />
    <rect x="4" y="4" width="8" height="4.6" rx=".6" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" /></S>
);
const vMid = (
  <S><path d="M1.6 8h12.8" stroke={ORANGE} strokeWidth="1.6" strokeLinecap="round" />
    <rect x="4" y="5.4" width="8" height="5.2" rx=".6" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" /></S>
);
const vBot = (
  <S><path d="M1.6 14h12.8" stroke={ORANGE} strokeWidth="1.6" strokeLinecap="round" />
    <rect x="4" y="7.4" width="8" height="4.6" rx=".6" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" /></S>
);
const rotate = (
  <S><text x="2" y="13" fontSize="9" fontWeight="700" fill={BLUE} transform="rotate(-45 6 10)">가</text>
    <path d="M9.6 3.4a4.4 4.4 0 013.6 3.6" fill="none" stroke={ORANGE} strokeWidth="1.2" strokeLinecap="round" />
    <path d="M13.8 7.6l-1.4-2 2.4-.2z" fill={ORANGE} /></S>
);
const wrapText = (
  <S><path d="M1.6 3.4h12.8" stroke={G} strokeWidth="1.4" strokeLinecap="round" />
    <path d="M1.6 7.6h9.4a2.2 2.2 0 110 4.4H8" fill="none" stroke={BLUE} strokeWidth="1.4" strokeLinecap="round" />
    <path d="M9.6 10.4L8 12l1.6 1.6" fill="none" stroke={BLUE} strokeWidth="1.4"
      strokeLinecap="round" strokeLinejoin="round" />
    <path d="M1.6 12h3.6" stroke={G} strokeWidth="1.4" strokeLinecap="round" /></S>
);
const alignL = lines([[1.6, 12.8], [1.6, 8], [1.6, 12.8], [1.6, 8], [1.6, 12.8]]);
const alignC = lines([[1.6, 12.8], [4, 8], [1.6, 12.8], [4, 8], [1.6, 12.8]]);
const alignR = lines([[1.6, 12.8], [6.4, 8], [1.6, 12.8], [6.4, 8], [1.6, 12.8]]);
const indentInc = (
  <S><path d="M6 2.6h8.4M6 6h8.4M6 9.4h8.4M6 12.8h8.4" stroke={L} strokeWidth="1.4" strokeLinecap="round" />
    <path d="M1.4 5l2.8 2.6-2.8 2.6z" fill={BLUE} /></S>
);
const indentDec = (
  <S><path d="M6 2.6h8.4M6 6h8.4M6 9.4h8.4M6 12.8h8.4" stroke={L} strokeWidth="1.4" strokeLinecap="round" />
    <path d="M4.4 5L1.6 7.6l2.8 2.6z" fill={BLUE} /></S>
);
const mergeCenter = (
  <S><rect x="1.2" y="3.4" width="13.6" height="9.2" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M5.4 3.4v9.2M10.6 3.4v9.2" stroke={GREY} strokeWidth=".9" strokeDasharray="2 1.4" />
    <path d="M3 8h3M13 8h-3M6.6 6.4L5 8l1.6 1.6M9.4 6.4L11 8l-1.6 1.6" fill="none" stroke={ORANGE}
      strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" /></S>
);
const unmerge = (
  <S><rect x="1.2" y="3.4" width="13.6" height="9.2" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M8 3.4v9.2" stroke={ORANGE} strokeWidth="1.4" />
    <path d="M4.6 8h-3M11.4 8h3M3 6.4L1.6 8 3 9.6M13 6.4L14.4 8 13 9.6" fill="none" stroke={ORANGE}
      strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" /></S>
);

/* ── 홈 · 표시 형식 ── */
const currency = (
  <S><text x="8" y="12.4" textAnchor="middle" fontSize="11" fontWeight="700" fill={GREEN}>￦</text></S>
);
const percent = (
  <S><text x="8" y="12.4" textAnchor="middle" fontSize="11" fontWeight="700" fill={BLUE}>%</text></S>
);
const comma = (
  <S><text x="8" y="12.4" textAnchor="middle" fontSize="12" fontWeight="700" fill={BLUE}>,</text></S>
);
const decInc = (
  <S><text x="1" y="11.6" fontSize="7" fontWeight="700" fill={G}>.00</text>
    <path d="M12.6 4l2 3.2h-4z" fill={GREEN} />
    <text x="11" y="13.6" fontSize="6" fontWeight="700" fill={GREEN}>0</text></S>
);
const decDec = (
  <S><text x="1" y="11.6" fontSize="7" fontWeight="700" fill={G}>.00</text>
    <path d="M12.6 7.6l2-3.2h-4z" fill={RED} />
    <text x="11" y="13.6" fontSize="6" fontWeight="700" fill={RED}>0</text></S>
);
const condFmt = (
  <S><rect x="1.2" y="2" width="13.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="1.8" y="2.6" width="6.4" height="3.2" fill="#f8696b" />
    <rect x="1.8" y="6.2" width="9.4" height="3.2" fill="#ffeb84" />
    <rect x="1.8" y="9.8" width="12.4" height="3.2" fill="#63be7b" /></S>
);
const fillColor = (
  <S><path d="M3 8.4l5-5 4.6 4.6-5 5z" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" strokeLinejoin="round" />
    <path d="M12.8 9.6c.9 1.4 1.4 2.2 1.4 2.8a1.4 1.4 0 11-2.8 0c0-.6.5-1.4 1.4-2.8z" fill={YELLOW} /></S>
);
const fontColor = (
  <S><text x="8" y="11.4" textAnchor="middle" fontSize="10" fontWeight="700" fill={G}>가</text></S>
);

/* ── 도움말 ── */
const help = (
  <S><circle cx="8" cy="8" r="6.2" fill="#fff" stroke={BLUE} strokeWidth="1.3" />
    <path d="M6.2 6.2a1.9 1.9 0 113 1.8c-.6.4-.8.8-.8 1.4" fill="none" stroke={BLUE}
      strokeWidth="1.4" strokeLinecap="round" />
    <circle cx="8.3" cy="11.4" r=".9" fill={BLUE} /></S>
);
const feedback = (
  <S><path d="M1.4 2.6h13.2v8.2H6.4L3.2 13.8v-3H1.4z" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" strokeLinejoin="round" />
    <path d="M4.4 5.6h7.4M4.4 8h4.8" stroke={BLUE} strokeWidth="1" strokeLinecap="round" /></S>
);
const whatsNew = (
  <S><path d="M8 1.4l1.8 4 4.4.6-3.2 3 .8 4.4L8 11.3l-3.8 2.1.8-4.4-3.2-3 4.4-.6z"
    fill={YELLOW} stroke={ORANGE} strokeWidth=".8" strokeLinejoin="round" /></S>
);

/* ── 홈 · 클립보드 ── */
const paste = (
  <S><rect x="3" y="2.4" width="10" height="12" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <rect x="5.4" y="1.2" width="5.2" height="2.6" rx=".8" fill={GREY} stroke={G} strokeWidth="1" />
    <rect x="5" y="6" width="6.4" height="1.3" fill={L} /><rect x="5" y="8.6" width="6.4" height="1.3" fill={L} />
    <rect x="5" y="11.2" width="4" height="1.3" fill={L} /></S>
);
const cut = (
  <S><path d="M4 2l8 8.4M12 2L4 10.4" stroke={BLUE} strokeWidth="1.3" strokeLinecap="round" />
    <circle cx="4.4" cy="12.6" r="1.8" fill="none" stroke={G} strokeWidth="1.2" />
    <circle cx="11.6" cy="12.6" r="1.8" fill="none" stroke={G} strokeWidth="1.2" /></S>
);
const copy = (
  <S><rect x="1.6" y="1.6" width="8.4" height="10" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="5.6" y="4.4" width="8.8" height="10" rx="1" fill="#fff" stroke={BLUE} strokeWidth="1" />
    <path d="M7.4 7.4h5.2M7.4 9.8h5.2M7.4 12.2h3.4" stroke={L} strokeWidth=".9" strokeLinecap="round" /></S>
);
const painter = (
  <S><rect x="2.4" y="1.6" width="8.4" height="3.6" rx=".8" fill={YELLOW} stroke={G} strokeWidth="1" />
    <path d="M6.6 5.2v3.2h3.2v2.2" fill="none" stroke={G} strokeWidth="1.1" />
    <rect x="8.4" y="10.6" width="3.2" height="4" rx=".8" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" /></S>
);

export const ICONS3 = {
  "붙여넣기": paste, "잘라내기": cut, "복사": copy, "서식 복사": painter,
  /* 파일 */
  "저장": save, "다른 이름으로 저장": saveAs, "인쇄": printIcon, "닫기": closeIcon,
  "문서 정보": info, "문서 보호": protectBook, "문서 검사": docCheck,
  /* 홈 */
  "글꼴 크게": grow, "글꼴 작게": shrink, "테두리": borders, "윗주 필드": ruby,
  "위쪽 맞춤": vTop, "가운데 맞춤": vMid, "아래쪽 맞춤": vBot, "방향": rotate,
  "자동 줄 바꿈": wrapText,
  "왼쪽 맞춤": alignL, "오른쪽 맞춤": alignR,
  "들여쓰기 늘림": indentInc, "들여쓰기 줄임": indentDec,
  "병합하고 가운데 맞춤": mergeCenter, "병합 해제": unmerge,
  "회계 표시 형식": currency, "백분율 스타일": percent, "쉼표 스타일": comma,
  "자릿수 늘림": decInc, "자릿수 줄임": decDec,
  "조건부 서식": condFmt,
  "채우기 색": fillColor, "글꼴 색": fontColor,
  /* 도움말 */
  "도움말": help, "의견 보내기": feedback, "새로운 기능": whatsNew,
};

/** 세로 가운데 맞춤과 가로 가운데 맞춤은 이름이 같다 — 하는 일로 가른다 */
export const ICONS3_BY_ACT = { vmid: vMid, alignC, alignL, alignR };
