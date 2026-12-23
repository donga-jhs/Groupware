/**
 * 리본 아이콘.
 *
 * 엑셀 아이콘은 글자가 아니라 작은 그림이다. 글자 기호(⊞ ◇ ★ ▾)로는
 * 굵기·색·모양이 글꼴에 끌려다녀 엑셀처럼 보이지 않는다 — 그래서 직접 그린다.
 * 찾는 차례는 act → 이름(t). 없으면 쓰던 글자 기호를 그대로 쓴다.
 *
 * 모두 16×16 자리에 그린다. 색은 오피스 쓰는 색으로 맞춘다.
 */

import { ICONS2 } from "./ribbonIcons2";
import { ICONS3, ICONS3_BY_ACT } from "./ribbonIcons3";

const G = "#505a68";          // 선
const L = "#9aa5b4";          // 옅은 선
const GREEN = "#217346";      // 엑셀 초록
const BLUE = "#2b579a";       // 오피스 파랑
const SKY = "#4a89dc";
const ORANGE = "#e8761e";
const RED = "#c43e1c";
const YELLOW = "#f2c744";
const GREY = "#c7cdd6";

/** 공통 틀 */
const S = ({ children, w = 16 }) => (
  <svg className="rb-svg" width={w} height={w} viewBox="0 0 16 16" aria-hidden="true" focusable="false">{children}</svg>
);

/** 표 한 장 — 많은 아이콘의 바탕이 된다 */
const sheet = (x = 1, y = 2, w = 14, h = 12, head = BLUE) => (
  <>
    <rect x={x} y={y} width={w} height={h} rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x={x} y={y} width={w} height="3" fill={head} />
    <path d={`M${x} ${y + 6}h${w}M${x} ${y + 9}h${w}M${x + 4.6} ${y + 3}v${h - 3}M${x + 9.3} ${y + 3}v${h - 3}`}
      stroke={L} strokeWidth=".8" />
  </>
);

/* ───────── 홈 › 셀 ───────── */
const cellInsert = (
  <S>{sheet(1, 1, 11, 11, GREY)}
    <path d="M11.5 11.5h4M13.5 9.5v4" stroke={GREEN} strokeWidth="2" strokeLinecap="round" />
  </S>
);
const cellDelete = (
  <S>{sheet(1, 1, 11, 11, GREY)}
    <path d="M10.6 10.1l3.8 3.8M14.4 10.1l-3.8 3.8" stroke={RED} strokeWidth="1.8" strokeLinecap="round" />
  </S>
);
const cellFormat = (
  <S>{sheet(1, 1, 11, 11, GREY)}
    <path d="M9.6 14.3l.6-2.4 3.6-3.6 1.8 1.8-3.6 3.6z" fill={YELLOW} stroke={G} strokeWidth=".7"
      strokeLinejoin="round" />
  </S>
);

/* ───────── 홈 › 편집 ───────── */
const autoSum = (
  <S><path d="M12.5 2.5h-9l4 5.5-4 5.5h9" fill="none" stroke={BLUE} strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" /></S>
);
const fillDown = (
  <S><rect x="2.5" y="1.5" width="11" height="4" rx="1" fill={SKY} stroke={BLUE} strokeWidth=".8" />
    <path d="M8 7v5.5M5 10l3 3.5 3-3.5" fill="none" stroke={BLUE} strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const clear = (
  <S><path d="M6.2 13.5h7.3" stroke={G} strokeWidth="1.4" strokeLinecap="round" />
    <path d="M2.3 9.4l5-5a1.2 1.2 0 011.7 0l3.3 3.3a1.2 1.2 0 010 1.7l-3.1 3.1H4.6z"
      fill={ORANGE} stroke={G} strokeWidth=".8" strokeLinejoin="round" /></S>
);
const sortFilter = (
  <S><path d="M4 13V3M4 3L2 5.4M4 3l2 2.4" fill="none" stroke={BLUE} strokeWidth="1.4"
    strokeLinecap="round" strokeLinejoin="round" />
    <path d="M12 3v10M12 13l-2-2.4M12 13l2-2.4" fill="none" stroke={ORANGE} strokeWidth="1.4"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const find = (
  <S><circle cx="7" cy="7" r="4.3" fill="#fff" stroke={BLUE} strokeWidth="1.5" />
    <path d="M10.3 10.3l3.4 3.4" stroke={BLUE} strokeWidth="1.8" strokeLinecap="round" /></S>
);

/* ───────── 삽입 › 표 ───────── */
const pivot = (
  <S>{sheet(1, 2, 14, 12, BLUE)}
    <rect x="1" y="8" width="14" height="6" fill="#e9eef7" stroke={L} strokeWidth=".8" />
    <path d="M1 11h14M5.6 8v6M10.3 8v6" stroke={L} strokeWidth=".8" /></S>
);
const pivotRec = (
  <S>{sheet(1, 2, 11, 12, BLUE)}
    <path d="M13 4.2a1.6 1.6 0 112.2 1.5c-.5.3-.7.6-.7 1.1" fill="none" stroke={ORANGE}
      strokeWidth="1.3" strokeLinecap="round" />
    <circle cx="14.5" cy="9" r=".8" fill={ORANGE} /></S>
);
const tableIn = (
  <S>{sheet(1, 2, 14, 12, GREEN)}</S>
);

/* ───────── 삽입 › 일러스트레이션 ───────── */
const picture = (
  <S><rect x="1.5" y="2.5" width="13" height="11" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <circle cx="5.3" cy="6" r="1.3" fill={YELLOW} />
    <path d="M1.5 11.5l3.6-3.4 2.6 2.4 3-3 3.8 4v2h-13z" fill={GREEN} /></S>
);
const shape = (
  <S><circle cx="5.6" cy="5.6" r="3.8" fill={SKY} opacity=".85" />
    <rect x="6.6" y="6.6" width="7.4" height="7" rx="1" fill={BLUE} /></S>
);
const iconPick = (
  <S><path d="M8 1.6l1.9 4 4.4.6-3.2 3.1.8 4.4L8 11.6l-3.9 2.1.8-4.4L1.7 6.2l4.4-.6z"
    fill={YELLOW} stroke={ORANGE} strokeWidth=".8" strokeLinejoin="round" /></S>
);
const model3d = (
  <S><path d="M8 1.6l6 3.2v6.4L8 14.4 2 11.2V4.8z" fill="#dce7f7" stroke={BLUE} strokeWidth="1"
    strokeLinejoin="round" />
    <path d="M2 4.8l6 3.2 6-3.2M8 8v6.4" fill="none" stroke={BLUE} strokeWidth="1" /></S>
);
const smartArt = (
  <S><rect x="5.6" y="1.4" width="5" height="3.6" rx=".6" fill={BLUE} />
    <rect x="1" y="10.2" width="5" height="3.6" rx=".6" fill={SKY} />
    <rect x="10" y="10.2" width="5" height="3.6" rx=".6" fill={SKY} />
    <path d="M8.1 5v2.6M3.5 10.2V7.6h9.1v2.6" fill="none" stroke={G} strokeWidth=".9" /></S>
);
const screenshot = (
  <S><rect x="1.5" y="3" width="13" height="9" rx="1" fill="#eef2f8" stroke={G} strokeWidth="1" />
    <path d="M1.5 3v2.4M14.5 3v2.4M1.5 12V9.6M14.5 12V9.6" stroke={BLUE} strokeWidth="1.6" />
    <path d="M5.6 7.6h4.8" stroke={G} strokeWidth=".9" /></S>
);

/* ───────── 삽입 › 차트 ───────── */
const chartRec = (
  <S><rect x="1.4" y="2" width="9.6" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M3.4 11.4V8M6 11.4V5.6M8.6 11.4V7" stroke={BLUE} strokeWidth="1.6" strokeLinecap="round" />
    <path d="M12 4.3a1.6 1.6 0 112.2 1.5c-.5.3-.7.6-.7 1.1" fill="none" stroke={ORANGE}
      strokeWidth="1.3" strokeLinecap="round" />
    <circle cx="13.5" cy="9.1" r=".8" fill={ORANGE} /></S>
);
const chartBar = (
  <S><path d="M1.6 14h12.8" stroke={G} strokeWidth="1" />
    <rect x="2.4" y="7" width="2.8" height="6.2" fill={BLUE} />
    <rect x="6.6" y="3.6" width="2.8" height="9.6" fill={SKY} />
    <rect x="10.8" y="9" width="2.8" height="4.2" fill={ORANGE} /></S>
);
const chartLine = (
  <S><path d="M1.6 14V2M1.6 14h12.8" stroke={G} strokeWidth="1" />
    <path d="M3 11l3-3.6 2.8 2.2L13.6 4" fill="none" stroke={BLUE} strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const chartPie = (
  <S><circle cx="8" cy="8" r="6.2" fill={SKY} />
    <path d="M8 8V1.8A6.2 6.2 0 0114.2 8z" fill={ORANGE} />
    <circle cx="8" cy="8" r="6.2" fill="none" stroke="#fff" strokeWidth=".8" /></S>
);
const chartHier = (
  <S><rect x="1.4" y="2.2" width="7" height="7" fill={BLUE} />
    <rect x="9" y="2.2" width="5.6" height="4" fill={SKY} />
    <rect x="9" y="6.8" width="5.6" height="2.4" fill="#8db4e8" />
    <rect x="1.4" y="9.8" width="13.2" height="4" fill={ORANGE} opacity=".85" /></S>
);
const chartWaterfall = (
  <S><path d="M1.6 14h12.8" stroke={G} strokeWidth="1" />
    <rect x="2.2" y="9" width="2.4" height="4" fill={BLUE} />
    <rect x="5.4" y="6" width="2.4" height="3.4" fill={GREEN} />
    <rect x="8.6" y="4" width="2.4" height="2.6" fill={GREEN} />
    <rect x="11.8" y="7" width="2.4" height="3" fill={RED} /></S>
);
const chartMap = (
  <S><circle cx="8" cy="8" r="6.3" fill="#e6f0fb" stroke={BLUE} strokeWidth="1" />
    <path d="M1.7 8h12.6M8 1.7c2 2.4 2 10.2 0 12.6M8 1.7c-2 2.4-2 10.2 0 12.6"
      fill="none" stroke={BLUE} strokeWidth=".9" /></S>
);
const chartPivot = (
  <S><rect x="1.4" y="2" width="13.2" height="12" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="1.4" y="2" width="13.2" height="3" fill={BLUE} />
    <path d="M3.4 12V8.4M6 12V6.4M8.6 12V9.2M11.2 12V7" stroke={ORANGE} strokeWidth="1.5"
      strokeLinecap="round" /></S>
);

/* ───────── 삽입 › 스파크라인 ───────── */
const sparkLine = (
  <S><rect x="1.3" y="3.4" width="13.4" height="9.2" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    <path d="M3 10.4l2.6-3 2.4 2 3.9-4.2" fill="none" stroke={BLUE} strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" /></S>
);
const sparkBar = (
  <S><rect x="1.3" y="3.4" width="13.4" height="9.2" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    <rect x="3" y="7.4" width="2" height="3.6" fill={BLUE} />
    <rect x="6.2" y="5.4" width="2" height="5.6" fill={BLUE} />
    <rect x="9.4" y="8.4" width="2" height="2.6" fill={BLUE} />
    <rect x="12" y="6.4" width="2" height="4.6" fill={BLUE} /></S>
);
const sparkWin = (
  <S><rect x="1.3" y="3.4" width="13.4" height="9.2" rx="1" fill="#fff" stroke={L} strokeWidth=".9" />
    <path d="M1.3 8h13.4" stroke={L} strokeWidth=".8" />
    <rect x="3" y="5.2" width="2" height="2.6" fill={BLUE} />
    <rect x="6.2" y="8.2" width="2" height="2.6" fill={RED} />
    <rect x="9.4" y="5.2" width="2" height="2.6" fill={BLUE} />
    <rect x="12" y="8.2" width="2" height="2.6" fill={RED} /></S>
);

/* ───────── 삽입 › 필터·링크·텍스트·기호 ───────── */
const slicer = (
  <S><rect x="2.4" y="1.6" width="11.2" height="12.8" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <rect x="3.8" y="3.2" width="8.4" height="2.4" fill={BLUE} />
    <rect x="3.8" y="6.8" width="8.4" height="2.4" fill={GREY} />
    <rect x="3.8" y="10.4" width="8.4" height="2.4" fill={GREY} /></S>
);
const timeline = (
  <S><rect x="1.3" y="4" width="13.4" height="8" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <path d="M1.3 9.4h13.4" stroke={L} strokeWidth=".9" />
    <rect x="4.4" y="5.2" width="5" height="3" fill={BLUE} />
    <path d="M4 11.4v1.4M8 11.4v1.4M12 11.4v1.4" stroke={G} strokeWidth=".9" /></S>
);
const link = (
  <S><path d="M6.4 9.6a2.8 2.8 0 010-4l2-2a2.8 2.8 0 014 4l-1 1" fill="none" stroke={BLUE}
    strokeWidth="1.5" strokeLinecap="round" />
    <path d="M9.6 6.4a2.8 2.8 0 010 4l-2 2a2.8 2.8 0 01-4-4l1-1" fill="none" stroke={BLUE}
      strokeWidth="1.5" strokeLinecap="round" /></S>
);
const textBox = (
  <S><rect x="1.3" y="3" width="13.4" height="10" rx="1" fill="#fff" stroke={G} strokeWidth="1"
    strokeDasharray="2.2 1.6" />
    <path d="M5 6h6M8 6v5" stroke={BLUE} strokeWidth="1.5" strokeLinecap="round" /></S>
);
const headFoot = (
  <S><rect x="1.5" y="1.6" width="13" height="12.8" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <rect x="1.5" y="1.6" width="13" height="3" fill={BLUE} />
    <rect x="1.5" y="11.4" width="13" height="3" fill={BLUE} />
    <path d="M4 7h8M4 9.2h5.6" stroke={L} strokeWidth="1" strokeLinecap="round" /></S>
);
const wordArt = (
  <S><text x="8" y="12.6" textAnchor="middle" fontSize="13" fontWeight="700" fill={SKY}
    stroke={BLUE} strokeWidth=".7">A</text></S>
);
const signLine = (
  <S><rect x="1.4" y="2.4" width="13.2" height="11.2" rx="1" fill="#fff" stroke={L} strokeWidth="1" />
    <path d="M3.4 10.6h9.2" stroke={G} strokeWidth=".9" />
    <path d="M4.2 9.4c1.6-3.4 2.8-3.4 3.6-1.4.7 1.8 1.8 1.8 3.4-1.4" fill="none" stroke={BLUE}
      strokeWidth="1.3" strokeLinecap="round" /></S>
);
const objectIns = (
  <S><rect x="1.4" y="1.6" width="9.4" height="9.4" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <rect x="5.2" y="5.4" width="9.4" height="9" rx="1" fill="#e6eefa" stroke={BLUE} strokeWidth="1" /></S>
);
const fxIns = (
  <S><path d="M10.6 2.4c-1.6-.5-2.6.2-2.9 2L6 13.6" fill="none" stroke={BLUE} strokeWidth="1.5"
    strokeLinecap="round" />
    <path d="M4.6 6h5.2" stroke={BLUE} strokeWidth="1.4" strokeLinecap="round" /></S>
);
const symbolIns = (
  <S><text x="8" y="12.4" textAnchor="middle" fontSize="12.5" fill={BLUE} fontWeight="600">Ω</text></S>
);

/* ───────── 도형 서식 ───────── */
const shapeFill = (
  <S><path d="M3 8.2l4.6-4.6 4.4 4.4-4.4 4.4z" fill="#dbe7f7" stroke={BLUE} strokeWidth="1"
    strokeLinejoin="round" />
    <path d="M12.6 9.4c.9 1.4 1.4 2.2 1.4 2.8a1.4 1.4 0 11-2.8 0c0-.6.5-1.4 1.4-2.8z" fill={ORANGE} /></S>
);
const shapeLine = (
  <S><path d="M2.6 9.4l4.4-4.4 4.2 4.2-4.2 4.2z" fill="none" stroke={BLUE} strokeWidth="1.2"
    strokeLinejoin="round" /></S>
);
const shapeEffect = (
  <S><rect x="2" y="2.4" width="8.6" height="8.6" rx="1" fill="#dbe7f7" stroke={BLUE} strokeWidth="1" />
    <path d="M5 13.6h8.6V5" fill="none" stroke={GREY} strokeWidth="2" strokeLinecap="round" /></S>
);
const shapeEdit = (
  <S><path d="M2.6 8l5.4-5.4L13.4 8 8 13.4z" fill="none" stroke={BLUE} strokeWidth="1.1"
    strokeLinejoin="round" />
    <rect x="1.4" y="6.8" width="2.4" height="2.4" fill="#fff" stroke={G} strokeWidth=".9" />
    <rect x="12.2" y="6.8" width="2.4" height="2.4" fill="#fff" stroke={G} strokeWidth=".9" /></S>
);
const textFill = (
  <S><text x="6" y="11.4" textAnchor="middle" fontSize="11" fontWeight="700" fill={BLUE}>가</text></S>
);
const textLine = (
  <S><text x="6" y="11.4" textAnchor="middle" fontSize="11" fontWeight="700" fill="none"
    stroke={BLUE} strokeWidth=".9">가</text></S>
);
const textEffect = (
  <S><text x="7" y="11.6" textAnchor="middle" fontSize="12" fontWeight="700" fill={SKY}
    stroke={BLUE} strokeWidth=".6">가</text>
    <path d="M11.6 2.4l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z" fill={YELLOW} /></S>
);
const altText = (
  <S><rect x="1.4" y="2.4" width="8" height="8" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <path d="M1.4 8.8l2.4-2.2 2 1.8 1.6-1.6 2 2v2.2h-8z" fill={GREEN} />
    <path d="M9.6 12.4h5M9.6 14.4h3.4" stroke={BLUE} strokeWidth="1.4" strokeLinecap="round" /></S>
);
const selPane = (
  <S><rect x="1.4" y="2" width="13.2" height="12" rx="1" fill="#fff" stroke={G} strokeWidth="1" />
    <path d="M9 2v12" stroke={L} strokeWidth=".9" />
    <rect x="10" y="4" width="3.6" height="1.8" fill={BLUE} />
    <rect x="10" y="7" width="3.6" height="1.8" fill={GREY} />
    <rect x="10" y="10" width="3.6" height="1.8" fill={GREY} /></S>
);
const objFront = (
  <S><rect x="5.4" y="5.4" width="9.2" height="9.2" rx="1" fill={GREY} />
    <rect x="1.4" y="1.4" width="9.2" height="9.2" rx="1" fill={SKY} stroke={BLUE} strokeWidth="1" /></S>
);
const objBack = (
  <S><rect x="1.4" y="1.4" width="9.2" height="9.2" rx="1" fill={GREY} />
    <rect x="5.4" y="5.4" width="9.2" height="9.2" rx="1" fill={SKY} stroke={BLUE} strokeWidth="1" /></S>
);
const objAlign = (
  <S><path d="M2 1.6v12.8" stroke={ORANGE} strokeWidth="1.4" strokeLinecap="round" />
    <rect x="4.4" y="3" width="9.6" height="3.4" fill={SKY} />
    <rect x="4.4" y="9" width="6.4" height="3.4" fill={GREY} /></S>
);
const objGroup = (
  <S><rect x="1.2" y="1.2" width="6.4" height="6.4" fill={SKY} />
    <rect x="8.4" y="8.4" width="6.4" height="6.4" fill={SKY} />
    <path d="M1.2 1.2h2M1.2 1.2v2M14.8 14.8h-2M14.8 14.8v-2" stroke={BLUE} strokeWidth="1.4" /></S>
);
const objRotate = (
  <S><path d="M3 8a5 5 0 105-5" fill="none" stroke={BLUE} strokeWidth="1.5" strokeLinecap="round" />
    <path d="M8 .8v4.4L11.4 3z" fill={BLUE} /></S>
);

/* ───────── 화살표 ───────── */
export const CaretDown = () => (
  <svg className="rb-caret" width="8" height="5" viewBox="0 0 8 5" aria-hidden="true" focusable="false">
    <path d="M0 0h8L4 5z" fill="currentColor" />
  </svg>
);
export const CaretRight = () => (
  <svg className="rb-caret" width="5" height="8" viewBox="0 0 5 8" aria-hidden="true" focusable="false">
    <path d="M0 0v8l5-4z" fill="currentColor" />
  </svg>
);

/** act → 그림. 같은 act 를 여러 탭이 나눠 쓰므로 이름으로도 한 번 더 찾는다 */
export const ICONS = {
  /* 홈 */
  cellInsert, cellDelete, cellFormat,
  autoSum, fillDown, clear, sortFilter, find,
  /* 삽입 */
  pivot, pivotRec, tableFmt: tableIn,
  picture, shape, iconPick, model3d, smartArt, screenshot,
  chart: chartRec, chartBar, chartLine, chartPie, chartHier, chartWaterfall, chartMap, chartPivot,
  sparkLine, sparkBar, sparkWin,
  slicer, timeline, link,
  textBox, headFoot, wordArt, signLine, objectIns, fx: fxIns, symbol: symbolIns,
  /* 도형 서식 */
  shapeFill, shapeLine, shapeShadow: shapeEffect, shapeEdit,
  textFill, textLine, textEffect, altText, selPane,
  objFront, objBottom: objBack, objFwd: objFront, objBack,
  objNone: objAlign, objGroupDo: objGroup, rotObjR: objRotate,
};

/** 이름(t)으로도 찾을 수 있게 — 같은 act 를 다른 뜻으로 쓰는 자리가 있다 */
export const ICONS_BY_NAME = {
  "추천 피벗 테이블": pivotRec,
  "표": tableIn,
  "3D 모델": model3d,
  "스크린샷": screenshot,
  "계층 구조형": chartHier,
  "폭포형": chartWaterfall,
  "지도": chartMap,
  "피벗 차트": chartPivot,
  "꺾은선형": chartLine,
  "열": sparkBar,
  "승패(W)": sparkWin,
  "개체": objectIns,
  "맞춤": objAlign,
  "그룹화": objGroup,
  "회전": objRotate,
  "선택 창": selPane,
  "대체 텍스트": altText,
  "도형 편집": shapeEdit,
  "앞으로 가져오기": objFront,
  "뒤로 보내기": objBack,
  "맨 앞으로 가져오기": objFront,
  "맨 뒤로 보내기": objBack,
};

/** 리본 한 칸에 들어갈 그림을 고른다. 없으면 null — 쓰던 글자 기호를 그대로 둔다 */
export function iconOf(act, name) {
  if (act && ICONS3_BY_ACT[act]) return ICONS3_BY_ACT[act];
  if (name && ICONS_BY_NAME[name]) return ICONS_BY_NAME[name];
  if (name && ICONS2[name]) return ICONS2[name];
  if (name && ICONS3[name]) return ICONS3[name];
  if (act && ICONS[act]) return ICONS[act];
  return null;
}
