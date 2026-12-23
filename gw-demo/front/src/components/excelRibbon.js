/**
 * 엑셀 리본 전체 구성.
 *
 * 탭 → 묶음 → 단추를 실제 엑셀 그대로 적어 둔다.
 * act 가 있으면 도는 기능, 없으면 아직 안 만든 것(흐리게 보이고 누르면 알려 준다).
 * 자리를 비워 두지 않는 이유는, 어디까지 됐는지 화면만 봐도 알 수 있게 하기 위해서다.
 *
 *   k  : "b" 단추 · "big" 큰 단추 · "wide" 옆으로 긴 단추
 *        "font" 글꼴 고르기 · "size" 크기 · "numfmt" 표시 형식
 *        "fill" 채우기 색 · "ink" 글자색 · "styles" 셀 스타일 갤러리
 */
export const EXCEL_RIBBON = [
  {
    tab: "파일",
    groups: [
      { name: "문서", items: [
        { k: "big", i: "💾", t: "저장", act: "save" },
        { k: "big", i: "⬇", t: "다른 이름으로 저장", act: "download" },
        { k: "big", i: "🖨", t: "인쇄", act: "print" },
        { k: "big", i: "✖", t: "닫기", act: "close" },
      ] },
      { name: "페이지 설정", items: [
        /* 「페이지 레이아웃」 탭을 두지 않기로 해서, 인쇄 전에 거치는 자리를 여기에 모았다 */
        { k: "big", i: "▭", t: "여백", act: "mgNormal", menu: "margin" },
        { k: "big", i: "▯", t: "용지 방향", act: "portrait", menu: "orientPage" },
        { k: "big", i: "📄", t: "용지 크기", act: "paperA4", menu: "paper" },
        { k: "big", i: "▣", t: "인쇄 영역", act: "printArea", menu: "printArea" },
        { k: "big", i: "⎘", t: "페이지 나누기", act: "breakIns", menu: "pageBreak" },
      ] },
      { name: "정보", items: [
        { k: "wide", i: "ⓘ", t: "문서 정보", act: "info" },
        { k: "br" },
        { k: "wide", i: "🔒", t: "문서 보호", act: "protectBook" },
        { k: "br" },
        { k: "wide", i: "✓", t: "문서 검사", act: "docCheck" },
      ] },
    ],
  },
  {
    tab: "홈",
    groups: [
      { name: "클립보드", items: [
        { k: "big", i: "📋", t: "붙여넣기", act: "paste", menu: "paste", split: true },
        { k: "wide", i: "✂", t: "잘라내기", act: "cut" },
        { k: "br" },
        { k: "wide", i: "⧉", t: "복사", act: "copy" },
        { k: "br" },
        { k: "wide", i: "🖌", t: "서식 복사", act: "painter" },
      ] },
      { name: "글꼴", items: [
        { k: "font" }, { k: "size" },
        { k: "b", i: "가˄", t: "글꼴 크게", act: "grow" },
        { k: "b", i: "가˅", t: "글꼴 작게", act: "shrink" },
        { k: "br" },
        { k: "b", i: "가", bold: true, t: "굵게", act: "bold" },
        { k: "b", i: "가", italic: true, t: "기울임꼴", act: "italic" },
        { k: "b", i: "가", under: true, t: "밑줄", act: "underline" },
        { k: "b", i: "⊞", t: "테두리", act: "border", split: true, menu: "border" },
        { k: "fill" }, { k: "ink" },
        { k: "b", i: "내천", t: "윗주 필드", act: "ruby" },
      ] },
      { name: "맞춤", items: [
        { k: "b", i: "⤒", t: "위쪽 맞춤", act: "vtop" },
        { k: "b", i: "⤢", t: "가운데 맞춤", act: "vmid" },
        { k: "b", i: "⤓", t: "아래쪽 맞춤", act: "vbot" },
        { k: "b", i: "↗", t: "방향", act: "rotate", menu: "orient" },
        { k: "wide", i: "↵", t: "자동 줄 바꿈", act: "wrap" },
        { k: "br" },
        { k: "b", i: "≡", t: "왼쪽 맞춤", act: "alignL" },
        { k: "b", i: "≣", t: "가운데 맞춤", act: "alignC" },
        { k: "b", i: "≡", t: "오른쪽 맞춤", act: "alignR" },
        { k: "b", i: "⇥", t: "들여쓰기 줄임", act: "indentDec" },
        { k: "b", i: "⇤", t: "들여쓰기 늘림", act: "indentInc" },
        { k: "wide", i: "⿴", t: "병합하고 가운데 맞춤", act: "mergeCenter", menu: "merge", split: true },
      ] },
      { name: "표시 형식", items: [
        { k: "numfmt" },
        { k: "br" },
        { k: "b", i: "₩", t: "회계 표시 형식", act: "currency", menu: "accounting", split: true },
        { k: "b", i: "%", t: "백분율 스타일", act: "percent" },
        { k: "b", i: ",", t: "쉼표 스타일", act: "comma" },
        { k: "b", i: "◂0", t: "자릿수 늘림", act: "decInc" },
        { k: "b", i: "0▸", t: "자릿수 줄임", act: "decDec" },
      ] },
      { name: "스타일", items: [
        { k: "big", i: "▦", t: "조건부 서식", act: "cond", menu: "cond" },
        { k: "big", i: "▤", t: "표 서식", act: "tableFmt", menu: "tableStyles" },
        { k: "styles" },
      ] },
      { name: "셀", items: [
        { k: "big", i: "⊞", t: "삽입", act: "cellInsert", menu: "cellIns", split: true },
        { k: "big", i: "⊟", t: "삭제", act: "cellDelete", menu: "cellDel", split: true },
        { k: "big", i: "⚙", t: "서식", act: "cellFormat", menu: "cellFmtMenu" },
      ] },
      { name: "편집", items: [
        /* 엑셀처럼 셋을 세로로 쌓는다 — 한 줄로 늘어놓으면 묶음이 세 배로 넓어져 접힌다 */
        { k: "wide", i: "Σ", t: "자동 합계", act: "autoSum", menu: "autoSum", split: true },
        { k: "br" },
        { k: "wide", i: "⬇", t: "채우기", act: "fillDown", menu: "fill" },
        { k: "br" },
        { k: "wide", i: "⌫", t: "지우기", act: "clear", menu: "clear" },
        { k: "big", i: "⇅", t: "정렬 및 필터", act: "sortFilter", menu: "sortFilter" },
        { k: "big", i: "🔍", t: "찾기 및 선택", act: "find", menu: "findSel" },
      ] },
    ],
  },
  {
    tab: "삽입",
    /* 묶음 차례는 엑셀 2021 삽입 탭 그대로:
       표 · 일러스트레이션 · 추가 기능 · 차트 · 투어 · 스파크라인 · 필터 · 링크 · 메모 · 텍스트 · 기호 */
    groups: [
      { name: "표", items: [
        { k: "big", i: "▦", t: "피벗 테이블", act: "pivot", menu: "pivot", split: true },
        { k: "big", i: "▩", t: "추천 피벗 테이블", act: "pivot" },
        { k: "big", i: "▤", t: "표", act: "tableIns" },
      ] },
      { name: "일러스트레이션", items: [
        { k: "big", i: "▣", t: "그림", act: "picture", menu: "picture" },
        { k: "big", i: "◇", t: "도형", act: "shape", menu: "shape" },
        { k: "big", i: "★", t: "아이콘", act: "iconPick" },
        { k: "wide", i: "◧", t: "3D 모델", act: "shape", menu: "model3d" },
        { k: "br" },
        { k: "wide", i: "✦", t: "SmartArt", act: "smartArt" },
        { k: "br" },
        { k: "wide", i: "⛶", t: "스크린샷", act: "picture", menu: "screenshot" },
      ] },
      { name: "차트", items: [
        { k: "big", i: "?", t: "추천 차트", act: "chart" },
        { k: "b", i: "▥", t: "세로 막대형", act: "chartBar", menu: "chartBar" },
        { k: "b", i: "／", t: "꺾은선형", act: "chartLine", menu: "chartLine" },
        { k: "b", i: "◔", t: "원형", act: "chartPie", menu: "chartPie" },
        { k: "br" },
        { k: "b", i: "▤", t: "계층 구조형", act: "chartBar" },
        { k: "b", i: "▽", t: "폭포형", act: "chartBar" },
        { k: "b", i: "∷", t: "분산형", act: "chartLine" },
        { k: "big", i: "◎", t: "지도", act: "chartBar", menu: "chartMap" },
        { k: "big", i: "▦", t: "피벗 차트", act: "chartBar", menu: "chartPivot" },
      ] },
      { name: "스파크라인", items: [
        { k: "big", i: "〰", t: "꺾은선형", act: "sparkLine" },
        { k: "big", i: "▮", t: "열", act: "sparkBar" },
        { k: "big", i: "⊟", t: "승패(W)", act: "sparkWin" },
      ] },
      { name: "필터", items: [
        { k: "big", i: "▤", t: "슬라이서", act: "slicer" },
        { k: "big", i: "⌛", t: "시간 표시 막대", act: "timeline" },
      ] },
      { name: "링크", items: [{ k: "big", i: "⛓", t: "링크", act: "link" }] },
      { name: "텍스트", items: [
        { k: "big", i: "▭", t: "텍스트 상자", act: "textBox" },
        { k: "big", i: "▬", t: "머리글/바닥글", act: "headFoot" },
        { k: "big", i: "Ａ", t: "WordArt", act: "wordArt" },
        { k: "big", i: "✍", t: "서명란", act: "signLine" },
        { k: "big", i: "▣", t: "개체", act: "picture" },
      ] },
      { name: "기호", items: [
        { k: "big", i: "π", t: "수식", act: "fx", menu: "equation", split: true },
        { k: "big", i: "Ω", t: "기호", act: "symbol" },
      ] },
    ],
  },
  {
    tab: "수식",
    groups: [
      { name: "함수 라이브러리", items: [
        { k: "big", i: "ƒx", t: "함수 삽입", act: "fx" },
        { k: "big", i: "Σ", t: "자동 합계", act: "autoSum", menu: "autoSum", split: true },
        { k: "big", i: "⌚", t: "최근 사용 항목", act: "fn최근 사용 항목" },
        { k: "big", i: "💰", t: "재무", act: "fn재무" },
        { k: "big", i: "❓", t: "논리", act: "fn논리" },
        { k: "big", i: "🅰", t: "텍스트", act: "fn텍스트" },
        { k: "big", i: "📅", t: "날짜 및 시간", act: "fn날짜 및 시간" },
        { k: "big", i: "🔎", t: "찾기/참조 영역", act: "fn찾기/참조 영역" },
        { k: "big", i: "θ", t: "수학/삼각", act: "fn수학/삼각" },
        { k: "big", i: "⋯", t: "함수 더 보기", act: "fn함수 더 보기", menu: "moreFn" },
      ] },
      { name: "정의된 이름", items: [
        { k: "big", i: "🏷", t: "이름 관리자", act: "nameMgr" },
        { k: "wide", i: "✎", t: "이름 정의", act: "defineName", menu: "nameDef" },
        { k: "br" },
        { k: "wide", i: "ƒ", t: "수식에서 사용", act: "useName" },
        { k: "br" },
        { k: "wide", i: "▦", t: "선택 영역에서 만들기", act: "defineName" },
      ] },
      { name: "수식 분석", items: [
        { k: "wide", i: "⇠", t: "참조되는 셀 추적", act: "tracePrec" },
        { k: "wide", i: "ƒx", t: "수식 표시", act: "showFx" },
        { k: "br" },
        { k: "wide", i: "⇢", t: "참조하는 셀 추적", act: "traceDep" },
        { k: "wide", i: "⚠", t: "오류 검사", act: "errCheck", menu: "errCheckMenu" },
        { k: "br" },
        { k: "wide", i: "✖", t: "연결선 제거", act: "traceOff", menu: "traceOffMenu" },
        { k: "wide", i: "Ⓐ", t: "수식 계산", act: "evalFx" },
        { k: "big", i: "👓", t: "조사식 창", act: "watch" },
      ] },
      { name: "계산", items: [
        { k: "big", i: "🖩", t: "계산 옵션", act: "calcOpt", menu: "calc" },
        { k: "wide", i: "▦", t: "지금 계산", act: "recalc" },
        { k: "br" },
        { k: "wide", i: "▤", t: "시트 계산", act: "recalc" },
      ] },
    ],
  },
  {
    tab: "데이터",
    groups: [
      { name: "데이터 가져오기 및 변환", items: [
        { k: "big", i: "🗄", t: "데이터 가져오기", act: "importText", menu: "getData" },
        { k: "big", i: "📄", t: "텍스트/CSV에서", act: "importText" },
        { k: "big", i: "🌐", t: "웹", act: "importUrl" },
        { k: "big", i: "▦", t: "테이블/범위에서", act: "tableFmt" },
        { k: "big", i: "🕘", t: "최근에 사용한 원본", act: "connList" },
        { k: "big", i: "🔗", t: "기존 연결", act: "connList" },
      ] },
      { name: "쿼리 및 연결", items: [
        { k: "big", i: "↻", t: "모두 새로 고침", act: "reload" },
        { k: "wide", i: "▤", t: "쿼리 및 연결", act: "connList" },
        { k: "br" },
        { k: "wide", i: "⚙", t: "속성", act: "cellFmt" },
        { k: "br" },
        { k: "wide", i: "🔗", t: "통합 문서 연결", act: "connList" },
      ] },
      { name: "정렬 및 필터", items: [
        { k: "b", i: "↓A", t: "오름차순 정렬", act: "sortAsc" },
        { k: "br" },
        { k: "b", i: "↑A", t: "내림차순 정렬", act: "sortDesc" },
        { k: "big", i: "⇅", t: "정렬", act: "sortAsk" },
        { k: "big", i: "▽", t: "필터", act: "filter" },
        { k: "wide", i: "✖", t: "지우기", act: "filterOff" },
        { k: "br" },
        { k: "wide", i: "↻", t: "다시 적용", act: "filter" },
        { k: "br" },
        { k: "wide", i: "▼", t: "고급", act: "filter" },
      ] },
      { name: "데이터 도구", items: [
        { k: "big", i: "⇹", t: "텍스트 나누기", act: "split" },
        { k: "big", i: "⚡", t: "빠른 채우기", act: "fillDown" },
        { k: "big", i: "⧉", t: "중복된 항목 제거", act: "dedupe" },
        { k: "big", i: "✓", t: "데이터 유효성 검사", act: "validate", menu: "validate", split: true },
        { k: "big", i: "⊞", t: "통합", act: "consolidate" },
        { k: "big", i: "🗃", t: "데이터 모델", act: "connList" },
      ] },
      { name: "예측", items: [
        { k: "big", i: "❓", t: "가상 분석", act: "goalSeek", menu: "whatIf" },
        { k: "big", i: "📈", t: "예측 시트", act: "forecast" },
      ] },
      { name: "개요", items: [
        { k: "big", i: "▥", t: "그룹", act: "groupRow", split: true, menu: "group" },
        { k: "big", i: "▤", t: "그룹 해제", act: "ungroupRow", split: true, menu: "ungroup" },
        { k: "big", i: "Σ", t: "부분합", act: "subtotal" },
        { k: "wide", i: "+", t: "하위 수준 표시", act: "showRows" },
        { k: "br" },
        { k: "wide", i: "−", t: "하위 수준 숨기기", act: "hideRows" },
      ] },
    ],
  },
  {
    tab: "검토",
    groups: [
      { name: "언어 교정", items: [
        { k: "big", i: "✓", t: "맞춤법 검사", act: "docCheck" },
        { k: "big", i: "🔢", t: "통합 문서 통계", act: "stats" },
      ] },
      { name: "접근성", items: [{ k: "big", i: "♿", t: "접근성 검사", act: "accessCheck" }] },
      { name: "정보 활용", items: [{ k: "big", i: "ⓘ", t: "스마트 조회", act: "lookup" }] },
      { name: "언어", items: [
        { k: "big", i: "漢", t: "한글/한자 변환", act: "hanja" },
      ] },
      { name: "메모", items: [
        { k: "big", i: "➕", t: "새 메모", act: "note" },
        { k: "big", i: "✖", t: "삭제", act: "noteDel" },
        { k: "big", i: "◀", t: "이전", act: "notePrev" },
        { k: "big", i: "▶", t: "다음", act: "noteNext" },
        { k: "wide", i: "💬", t: "메모 표시/숨기기", act: "notesToggle" },
        { k: "br" },
        { k: "wide", i: "💬", t: "메모 모두 표시", act: "notesAll" },
      ] },
      { name: "보호", items: [
        { k: "big", i: "🔒", t: "시트 보호", act: "protect" },
        { k: "big", i: "🔐", t: "통합 문서 보호", act: "protectBook" },
        { k: "big", i: "✎", t: "범위 편집 허용", act: "protect" },
        { k: "big", i: "👥", t: "통합 문서 공유 해제", act: "unprotectBook" },
      ] },
      { name: "잉크", items: [{ k: "big", i: "✒", t: "잉크 숨기기", act: "inkHide" }] },
    ],
  },
  {
    tab: "보기",
    groups: [
      { name: "통합 문서 보기", items: [
        { k: "big", i: "▦", t: "기본", act: "view기본" },
        { k: "big", i: "⎘", t: "페이지 나누기 미리 보기", act: "view페이지 나누기 미리 보기" },
        { k: "big", i: "📄", t: "페이지 레이아웃", act: "view페이지 레이아웃" },
        { k: "big", i: "👁", t: "사용자 지정 보기", act: "view사용자 지정 보기" },
      ] },
      { name: "표시", items: [
        /* 엑셀처럼 두 칸씩 — 눈금자·머리글 / 눈금선·속성 창 / 수식 입력줄 */
        { k: "wide", i: "☐", t: "눈금자", act: "ruler" },
        { k: "wide", i: "☑", t: "머리글", act: "head" },
        { k: "br" },
        { k: "wide", i: "☑", t: "눈금선", act: "grid" },
        { k: "wide", i: "▤", t: "속성 창", act: "panel" },
        { k: "br" },
        { k: "wide", i: "☑", t: "수식 입력줄", act: "bar" },
      ] },
      { name: "확대/축소", items: [
        { k: "big", i: "🔍", t: "확대/축소", act: "zoomAsk" },
        { k: "big", i: "100", t: "100%", act: "zoom100" },
        { k: "big", i: "⛶", t: "선택 영역 확대/축소", act: "zoomSel" },
      ] },
      { name: "창", items: [
        { k: "big", i: "➕", t: "새 창", act: "newWindow" },
        { k: "big", i: "▦", t: "모두 정렬", act: "side", menu: "arrange" },
        { k: "big", i: "❄", t: "틀 고정", act: "freeze", menu: "freeze" },
        /* 엑셀처럼 두 칸씩 세 줄 */
        { k: "wide", i: "⊟", t: "나누기", act: "splitPane" },
        { k: "wide", i: "▥", t: "나란히 보기", act: "side" },
        { k: "br" },
        { k: "wide", i: "👁", t: "숨기기", act: "hideRows" },
        { k: "wide", i: "⇅", t: "동시 스크롤", act: "splitPane" },
        { k: "br" },
        { k: "wide", i: "👁", t: "숨기기 취소", act: "showRows" },
        { k: "wide", i: "⟲", t: "창 위치 다시 정렬", act: "resetView" },
        { k: "big", i: "🗗", t: "창 전환", act: "nextSheet", menu: "switchWin" },
      ] },
      { name: "매크로", items: [{ k: "big", i: "▶", t: "매크로", act: "macro", menu: "macroMenu" }] },
    ],
  },
];

EXCEL_RIBBON.push({
  tab: "도움말",
  groups: [
    { name: "도움말", items: [
      { k: "big", i: "❓", t: "도움말", act: "help" },
      { k: "big", i: "💬", t: "의견 보내기", act: "feedback" },
      { k: "big", i: "✨", t: "새로운 기능", act: "whatsNew" },
    ] },
  ],
});

/** 워드 · PPT 는 쓰는 것만 추려 둔다 (엑셀 전용 기능은 뺀다) */
const DROP_FOR_DOC = new Set([
  "표시 형식", "스타일", "셀", "스파크라인", "필터", "조사식", "계산",
  "데이터 가져오기 및 변환", "쿼리 및 연결", "정렬 및 필터", "데이터 도구", "예측", "개요",
  "시트 옵션", "보호",
]);

/* PPT·글자문서가 아직 엑셀 리본에서 갈라 쓰는 자리.
   워드처럼 따로 떼어내야 하지만, 그 전까지는 엑셀 전용 묶음만 걷어내고 쓴다. */
const COMMON_DOC = EXCEL_RIBBON
  .filter((t) => t.tab !== "데이터")
  .map((t) => ({ ...t, groups: t.groups.filter((g) => !DROP_FOR_DOC.has(g.name)) }))
  .map((t) => (t.tab !== "검토" ? t : { ...t, groups: t.groups.map((g) =>
    g.name !== "언어 교정" ? g
      : { ...g, items: g.items.map((i) => (i.t === "통합 문서 통계" ? { ...i, t: "단어 개수" } : i)) }) }))
  .filter((t) => t.groups.length);

const PPT_PROTECT = { name: "보호", items: [
  { k: "big", i: "🔒", t: "프레젠테이션 보호", act: "protectDoc" },
] };

/* PPT 고유 — 전환 · 애니메이션 · 슬라이드 쇼 */
const PPT_ONLY = [
  {
    tab: "전환",
    groups: [
      { name: "이 슬라이드로 전환", items: [
        { k: "big", i: "⊘", t: "없음", act: "trNone" },
        { k: "big", i: "▭", t: "밀어내기", act: "trPush" },
        { k: "big", i: "◐", t: "닦아내기", act: "trWipe" },
        { k: "big", i: "✦", t: "나타내기", act: "trFade" },
        { k: "big", i: "⬈", t: "날아오기", act: "trFly" },
        { k: "big", i: "⟳", t: "실선 무늬", act: "trWheel" },
        { k: "big", i: "⬛", t: "모핑", act: "trMorph" },
      ] },
      { name: "타이밍", items: [
        { k: "wide", i: "🔊", t: "소리", act: "trSound" },
        { k: "br" },
        { k: "wide", i: "⏱", t: "기간", act: "trDuration" },
        { k: "br" },
        { k: "wide", i: "📄", t: "모두 적용", act: "trAll" },
        { k: "br" },
        { k: "wide", i: "🖱", t: "클릭할 때", act: "trOnClick" },
        { k: "br" },
        { k: "wide", i: "⏲", t: "다음 시간 후", act: "trAfter" },
      ] },
    ],
  },
  {
    tab: "애니메이션",
    groups: [
      { name: "미리 보기", items: [
        { k: "big", i: "▶", t: "미리 보기", act: "animPreview" },
      ] },
      { name: "애니메이션", items: [
        { k: "big", i: "⊘", t: "없음", act: "animNone" },
        { k: "big", i: "✦", t: "나타내기", act: "animAppear" },
        { k: "big", i: "◐", t: "흐리게", act: "animFade" },
        { k: "big", i: "⬈", t: "날아오기", act: "animFly" },
        { k: "big", i: "⤢", t: "확대/축소", act: "animZoom" },
        { k: "big", i: "⟳", t: "회전", act: "animSpin" },
        { k: "wide", i: "⚙", t: "효과 옵션", act: "animOption" },
      ] },
      { name: "고급 애니메이션", items: [
        { k: "big", i: "➕", t: "애니메이션 추가", act: "animAdd" },
        { k: "wide", i: "📋", t: "애니메이션 창", act: "animPane" },
        { k: "br" },
        { k: "wide", i: "🖌", t: "애니메이션 복사", act: "animPainter" },
        { k: "br" },
        { k: "wide", i: "🖱", t: "트리거", act: "animTrigger" },
      ] },
      { name: "타이밍", items: [
        { k: "wide", i: "▶", t: "시작", act: "animStart" },
        { k: "br" },
        { k: "wide", i: "⏱", t: "재생 시간", act: "animDuration" },
        { k: "br" },
        { k: "wide", i: "⏳", t: "지연", act: "animDelay" },
        { k: "br" },
        { k: "wide", i: "⇡", t: "앞으로 이동", act: "animUp" },
        { k: "br" },
        { k: "wide", i: "⇣", t: "뒤로 이동", act: "animDown" },
      ] },
    ],
  },
  {
    tab: "슬라이드 쇼",
    groups: [
      { name: "슬라이드 쇼 시작", items: [
        { k: "big", i: "▶", t: "처음부터", act: "showStart" },
        { k: "big", i: "▷", t: "현재 슬라이드부터", act: "showHere" },
        { k: "wide", i: "🎥", t: "슬라이드 쇼 재구성", act: "showCustom" },
      ] },
      { name: "설정", items: [
        { k: "big", i: "⚙", t: "슬라이드 쇼 설정", act: "showSetup" },
        { k: "wide", i: "🙈", t: "슬라이드 숨기기", act: "showHide" },
        { k: "br" },
        { k: "wide", i: "⏱", t: "예행 연습", act: "showRehearse" },
        { k: "br" },
        { k: "wide", i: "⏺", t: "슬라이드 쇼 녹화", act: "showRecord" },
        { k: "br" },
        { k: "wide", i: "🔊", t: "설명 재생", act: "showNarration" },
      ] },
      { name: "모니터", items: [
        { k: "wide", i: "🖥", t: "모니터", act: "showMonitor" },
        { k: "br" },
        { k: "wide", i: "👤", t: "발표자 보기 사용", act: "showPresenter" },
      ] },
    ],
  },
];

const put = (list, after, tabs) => {
  const out = [...list];
  const i = out.findIndex((t) => t.tab === after);
  out.splice(i < 0 ? out.length : i + 1, 0, ...tabs);
  return out;
};

/* 워드 리본은 여기 없다 — wordRibbon.js 에 따로 있다.
   예전에는 이 파일에서 엑셀 리본을 깎아 만들었는데, 그 바람에 워드에
   「병합하고 가운데 맞춤」·「자동 합계」가 들어가고 「단락」·「스타일」 묶음이 빠졌다. */

/** PPT — 공통 + 전환 · 애니메이션 · 슬라이드 쇼 */
export const PPT_RIBBON = put(COMMON_DOC, "페이지 레이아웃", PPT_ONLY)
  .map((t) => (t.tab === "검토" ? { ...t, groups: [...t.groups, PPT_PROTECT] } : t));

/** 글자만 있는 문서는 공통 리본 */
export const DOC_RIBBON = COMMON_DOC;

/**
 * 펼침 메뉴. 리본 항목의 menu 열쇠말이 여기를 가리킨다.
 * 「테두리」는 엑셀 메뉴 차례 그대로 — 미리 만든 테두리 13가지, 구분선, 그리기 계열.
 */
export const MENUS = {
  /* 보기 › 창 › 틀 고정 — Microsoft 지원 문서로 확인 */
  freeze: [
    { i: "❄", t: "틀 고정", act: "freeze" },
    { i: "▔", t: "첫 행 고정", act: "freezeRow" },
    { i: "▏", t: "첫 열 고정", act: "freezeCol" },
    { sep: true },
    { i: "✖", t: "틀 고정 취소", act: "unfreeze" },
  ],
  /* 보기 › 창 › 모두 정렬 — 네 가지 정렬 방식 */
  arrange: [
    { i: "▦", t: "바둑판식", act: "arrTile" },
    { i: "▤", t: "가로", act: "arrH" },
    { i: "▥", t: "세로", act: "arrV" },
    { i: "▧", t: "계단식", act: "arrCascade" },
  ],
  /* 데이터 › 개요 › 그룹 · 그룹 해제 */
  group: [
    { i: "▥", t: "그룹", act: "groupRow" },
    { i: "⊞", t: "자동 개요", act: "autoOutline" },
  ],
  ungroup: [
    { i: "▤", t: "그룹 해제", act: "ungroupRow" },
    { i: "✖", t: "개요 지우기", act: "clearOutline" },
  ],
  /* 데이터 › 예측 › 가상 분석 */
  whatIf: [
    { i: "🗂", t: "시나리오 관리자…", act: "scenario" },
    { i: "🎯", t: "목표값 찾기…", act: "goalSeek" },
    { i: "▦", t: "데이터 표…", act: "dataTable" },
  ],
  /* 수식 › 계산 › 계산 옵션 */
  calc: [
    { i: "⚙", t: "자동", act: "calcAuto" },
    { i: "⚙", t: "데이터 표만 수동", act: "calcSemi" },
    { i: "✋", t: "수동", act: "calcManual" },
  ],
  /* 데이터 › 데이터 가져오기 — 우리가 실제로 할 수 있는 것만 보이고,
     나머지 분류는 들어가면 「아직」이라고 알린다 */
  getData: [
    { i: "📁", t: "파일에서", sub: [
      { i: "📄", t: "텍스트/CSV에서", act: "importText" },
      { i: "📗", t: "Excel 통합 문서에서", act: "importText" },
      { i: "🗒", t: "XML에서", act: "importText" },
      { i: "{}", t: "JSON에서", act: "importText" },
    ] },
    { i: "🌐", t: "기타 원본에서", sub: [
      { i: "▦", t: "테이블/범위에서", act: "tableFmt" },
      { i: "🌐", t: "웹에서", act: "importUrl" },
      { i: "⬜", t: "빈 쿼리", act: "connList" },
    ] },
    { sep: true },
    { i: "🔗", t: "기존 연결", act: "connList" },
  ],
  border: [
    { head: "테두리" },
    { i: "▁", t: "아래쪽 테두리", act: "bd:bottom" },
    { i: "▔", t: "위쪽 테두리", act: "bd:top" },
    { i: "▏", t: "왼쪽 테두리", act: "bd:left" },
    { i: "▕", t: "오른쪽 테두리", act: "bd:right" },
    { sep: true },
    { i: "⬜", t: "테두리 없음", act: "bd:none" },
    { i: "▦", t: "모든 테두리", act: "bd:all" },
    { i: "▣", t: "바깥쪽 테두리", act: "bd:outside" },
    { i: "◼", t: "굵은 상자 테두리", act: "bd:thickOutside" },
    { sep: true },
    { i: "═", t: "아래쪽 이중 테두리", act: "bd:doubleBottom" },
    { i: "▂", t: "굵은 아래쪽 테두리", act: "bd:thickBottom" },
    { i: "▤", t: "위쪽/아래쪽 테두리", act: "bd:topBottom" },
    { i: "▥", t: "위쪽/굵은 아래쪽 테두리", act: "bd:topThickBottom" },
    { i: "▧", t: "위쪽/아래쪽 이중 테두리", act: "bd:topDoubleBottom" },
    { sep: true },
    { head: "테두리 그리기" },
    { i: "✎", t: "테두리 그리기", act: "bdDraw" },
    { i: "▦", t: "테두리 눈금 그리기", act: "bdDrawGrid" },
    { i: "🧽", t: "테두리 지우기", act: "bd:none" },
    { i: "🎨", t: "선 색", act: "bdColor" },
    { i: "〰", t: "선 스타일", act: "bdStyle" },
    { i: "⚙", t: "다른 테두리…", act: "bdMore" },
  ],
/* 홈 › 클립보드 › 붙여넣기 */
  paste: [
    { head: "붙여넣기" },
    { i: "📋", t: "붙여넣기", act: "pasteAll" },
    { i: "ƒ", t: "수식", act: "pasteFormulas" },
    { i: "🎨", t: "서식", act: "pasteFormats" },
    { i: "↔", t: "원본 열 너비 유지", act: "pasteWidths" },
    { i: "⤡", t: "행/열 바꿈", act: "pasteTranspose" },
    { head: "값 붙여넣기" },
    { i: "1", t: "값", act: "pasteValues" },
    { i: "1", t: "값 및 숫자 서식", act: "pasteValuesNum" },
    { i: "1", t: "값 및 원본 서식", act: "pasteValuesSrc" },
    { head: "기타 붙여넣기 옵션" },
    { i: "▢", t: "테두리 없음", act: "pasteNoBorder" },
    { i: "🔗", t: "연결하여 붙여넣기", act: "pasteLink" },
    { i: "🖼", t: "그림", act: "pastePic" },
    { i: "🖼", t: "연결된 그림", act: "pastePicLink" },
    { sep: true },
    { i: "⚙", t: "선택하여 붙여넣기…", act: "pasteSpecial" },
  ],
  /* 홈 › 맞춤 › 방향 */
  orient: [
    { i: "↗", t: "시계 반대 방향 각도", act: "rotTxt45" },
    { i: "↘", t: "시계 방향 각도", act: "rotTxtM45" },
    { i: "⇅", t: "세로 쓰기", act: "rotTxtVert" },
    { i: "⤒", t: "텍스트 위로 회전", act: "rotTxt90" },
    { i: "⤓", t: "텍스트 아래로 회전", act: "rotTxtM90" },
    { sep: true },
    { i: "⚙", t: "셀 서식 맞춤…", act: "cellFmt" },
  ],
  /* 홈 › 맞춤 › 병합하고 가운데 맞춤 */
  merge: [
    { i: "⿴", t: "병합하고 가운데 맞춤", act: "mergeCenter" },
    { i: "▤", t: "전체 병합", act: "mergeAcross" },
    { i: "▦", t: "셀 병합", act: "mergePlain" },
    { i: "▥", t: "셀 병합 취소", act: "unmerge" },
    { i: "✖", t: "셀 분할", act: "unmerge" },
  ],
  /* 홈 › 표시 형식 › 회계 표시 형식 */
  accounting: [
    { i: "₩", t: "₩ 한국어", act: "curKRW" },
    { i: "$", t: "$ 영어(미국)", act: "curUSD" },
    { i: "€", t: "€ 유로(€ 123)", act: "curEUR" },
    { i: "¥", t: "¥ 중국어(간체)", act: "curJPY" },
    { i: "£", t: "£ 영어(영국)", act: "curGBP" },
    { sep: true },
    { i: "⚙", t: "기타 회계 표시 형식…", act: "cellFmt" },
  ],
  /* 홈 › 스타일 › 조건부 서식 */
  cond: [
    { i: "▦", t: "셀 강조 규칙", ic: "cf셀 강조 규칙", sub: [
      { i: ">", t: "보다 큼…", act: "cf:gt" },
      { i: "<", t: "보다 작음…", act: "cf:lt" },
      { i: "↔", t: "다음 값의 사이에 있음…", act: "cf:between" },
      { i: "=", t: "같음…", act: "cf:eq" },
      { i: "가", t: "텍스트 포함…", act: "cf:contains" },
      { i: "📅", t: "발생 날짜…", act: "cf:today" },
      { i: "⧉", t: "중복 값…", act: "cf:dup" },
      { sep: true },
      { i: "⚙", t: "기타 규칙…", act: "cond" },
    ] },
    { i: "⇅", t: "상위/하위 규칙", ic: "cf상위/하위 규칙", sub: [
      { i: "▲", t: "상위 10개 항목…", act: "cf:top" },
      { i: "％", t: "상위 10%…", act: "cf:topPct" },
      { i: "▼", t: "하위 10개 항목…", act: "cf:bottom" },
      { i: "％", t: "하위 10%…", act: "cf:bottomPct" },
      { i: "＋", t: "평균 초과…", act: "cf:aboveAvg" },
      { i: "－", t: "평균 미만…", act: "cf:belowAvg" },
      { sep: true },
      { i: "⚙", t: "기타 규칙…", act: "cond" },
    ] },
    { i: "▬", t: "데이터 막대", ic: "cf데이터 막대", sub: [
      { head: "그라데이션 채우기" },
      { i: "▬", t: "파랑 데이터 막대", ic: "cf파랑 데이터 막대", act: "cfbar:638EC6" },
      { i: "▬", t: "녹색 데이터 막대", ic: "cf녹색 데이터 막대", act: "cfbar:63C384" },
      { i: "▬", t: "빨강 데이터 막대", ic: "cf빨강 데이터 막대", act: "cfbar:FF555A" },
      { i: "▬", t: "주황 데이터 막대", ic: "cf주황 데이터 막대", act: "cfbar:FFB628" },
      { sep: true },
      { i: "⚙", t: "기타 규칙…", act: "cond" },
    ] },
    { i: "🎨", t: "색조", ic: "cf색조", sub: [
      { i: "🟩", t: "녹색 - 노랑 - 빨강 색조", ic: "cf녹색 - 노랑 - 빨강 색조", act: "cfscale:gyr" },
      { i: "🟥", t: "빨강 - 노랑 - 녹색 색조", ic: "cf빨강 - 노랑 - 녹색 색조", act: "cfscale:ryg" },
      { i: "🟦", t: "파랑 - 흰색 색조", ic: "cf파랑 - 흰색 색조", act: "cfscale:bw" },
      { sep: true },
      { i: "⚙", t: "기타 규칙…", act: "cond" },
    ] },
    { i: "◧", t: "아이콘 집합", ic: "cf아이콘 집합", sub: [
      { head: "방향" }, { i: "▲", t: "3방향 화살표(컬러)", ic: "cf3방향 화살표(컬러)", act: "cficon:arrow" },
      { head: "모양" }, { i: "●", t: "3색 신호등(테두리 없음)", ic: "cf3색 신호등(테두리 없음)", act: "cficon:light" },
      { head: "표시" }, { i: "✔", t: "3가지 기호(원)", ic: "cf3가지 기호(원)", act: "cficon:mark" },
      { head: "점수" }, { i: "★", t: "별 3개", ic: "cf별 3개", act: "cficon:star" },
      { sep: true },
      { i: "⚙", t: "기타 규칙…", act: "cond" },
    ] },
    { sep: true },
    { i: "＋", t: "새 규칙…", ic: "cf새 규칙", act: "cond" },
    { i: "✖", t: "규칙 지우기", ic: "cf규칙 지우기", sub: [
      { i: "✖", t: "선택한 셀에서 규칙 지우기", act: "condClearSel" },
      { i: "✖", t: "시트에서 규칙 지우기", act: "condClearAll" },
    ] },
    { i: "⚙", t: "규칙 관리…", ic: "cf규칙 관리", act: "cond" },
  ],
  /* 홈 › 셀 › 삽입 · 삭제 · 서식 */
  cellIns: [
    { i: "⊞", t: "셀 삽입…", act: "insertRow" },
    { i: "▤", t: "시트 행 삽입", act: "insertRow" },
    { i: "▥", t: "시트 열 삽입", act: "insertCol" },
    { i: "📄", t: "시트 삽입", act: "addSheet" },
  ],
  cellDel: [
    { i: "⊟", t: "셀 삭제…", act: "deleteRow" },
    { i: "▤", t: "시트 행 삭제", act: "deleteRow" },
    { i: "▥", t: "시트 열 삭제", act: "deleteCol" },
    { i: "📄", t: "시트 삭제", act: "delSheet" },
  ],
  cellFmtMenu: [
    { head: "셀 크기" },
    { i: "↕", t: "행 높이…", act: "rowHeight" },
    { i: "↕", t: "행 높이 자동 맞춤", act: "autoFitRow" },
    { i: "↔", t: "열 너비…", act: "colWidth" },
    { i: "↔", t: "열 너비 자동 맞춤", act: "autoFit" },
    { i: "↔", t: "기본 너비…", act: "colWidth" },
    { head: "표시 유형" },
    { i: "👁", t: "숨기기 및 숨기기 취소", sub: [
      { i: "▤", t: "행 숨기기", act: "hideRow" },
      { i: "▥", t: "열 숨기기", act: "hideCol" },
      { i: "📄", t: "시트 숨기기", act: "hideSheet" },
      { sep: true },
      { i: "▤", t: "행 숨기기 취소", act: "unhideRow" },
      { i: "▥", t: "열 숨기기 취소", act: "unhideCol" },
      { i: "📄", t: "시트 숨기기 취소…", act: "unhideSheet" },
    ] },
    { head: "시트 구성" },
    { i: "✎", t: "시트 이름 바꾸기", act: "renameSheet" },
    { i: "⎘", t: "시트 이동/복사…", act: "moveSheet" },
    { i: "🎨", t: "탭 색…", act: "tabColor" },
    { head: "보호" },
    { i: "🔒", t: "시트 보호…", act: "protect" },
    { i: "🔑", t: "셀 잠금", act: "lockCell" },
    { i: "⚙", t: "셀 서식…", act: "cellFmt" },
  ],
  /* 홈 › 편집 › 자동 합계 · 채우기 · 지우기 · 정렬 및 필터 · 찾기 및 선택 */
  autoSum: [
    { i: "Σ", t: "합계", act: "sumSum" },
    { i: "x̄", t: "평균", act: "sumAvg" },
    { i: "#", t: "숫자 개수", act: "sumCount" },
    { i: "▲", t: "최대값", act: "sumMax" },
    { i: "▼", t: "최소값", act: "sumMin" },
    { sep: true },
    { i: "ƒ", t: "기타 함수…", act: "fx" },
  ],
  fill: [
    { i: "⬇", t: "아래로 채우기", act: "fillDown" },
    { i: "➡", t: "오른쪽으로 채우기", act: "fillRight" },
    { i: "⬆", t: "위로 채우기", act: "fillUp" },
    { i: "⬅", t: "왼쪽으로 채우기", act: "fillLeft" },
    { sep: true },
    { i: "📄", t: "시트 그룹 채우기…", act: "fillSheets" },
    { i: "📈", t: "계열…", act: "fillSeries" },
    { i: "≡", t: "양쪽 맞춤" },
    { sep: true },
    { i: "⚡", t: "빠른 채우기", act: "flashFill" },
  ],
  clear: [
    { i: "⌫", t: "모두 지우기", act: "clearAll" },
    { i: "🎨", t: "서식 지우기", act: "clearFmt" },
    { i: "✖", t: "내용 지우기", act: "clear" },
    { i: "💬", t: "메모 및 노트 지우기", act: "noteDel" },
    { i: "🔗", t: "하이퍼링크 지우기", act: "clearLink" },
  ],
  sortFilter: [
    { i: "↑", t: "숫자 오름차순 정렬", act: "sortAsc" },
    { i: "↓", t: "숫자 내림차순 정렬", act: "sortDesc" },
    { i: "⚙", t: "사용자 지정 정렬…", act: "sortAsk" },
    { sep: true },
    { i: "▽", t: "필터", act: "filter" },
    { i: "✖", t: "지우기", act: "filterOff" },
    { i: "↻", t: "다시 적용", act: "filter" },
  ],
  findSel: [
    { i: "🔍", t: "찾기…", act: "find" },
    { i: "⇄", t: "바꾸기…", act: "find" },
    { i: "➤", t: "이동…", act: "goTo" },
    { i: "⚙", t: "이동 옵션…", act: "goToSpecial" },
    { sep: true },
    { i: "◻", t: "개체 선택", act: "selObj" },
    { i: "📋", t: "선택 창…", act: "selPane" },
  ],
/* ── 삽입 탭 ── (이 PC 한국어 Excel 365 화면으로 확인) */
  pivot: [
    { i: "▦", t: "테이블/범위에서", act: "pivot" },
    { i: "🗄", t: "외부 데이터 원본에서" },
    { i: "🧩", t: "데이터 모델에서" },
  ],
  picture: [
    { i: "▦", t: "셀에 배치", sub: [
      { head: "다음에서 그림 삽입:" },
      { i: "💻", t: "이 디바이스…", act: "picInCell" },
      { i: "🖼", t: "스톡 이미지…" },
      { i: "🌐", t: "온라인 그림…" },
    ] },
    { i: "▧", t: "셀 위에 배치", sub: [
      { head: "다음에서 그림 삽입:" },
      { i: "💻", t: "이 디바이스…", act: "pic" },
      { i: "🖼", t: "스톡 이미지…" },
      { i: "🌐", t: "온라인 그림…" },
    ] },
  ],
  shape: [
    { head: "최근에 사용한 도형" },
    { i: "▭", t: "직사각형", act: "shp:rect" },
    { i: "○", t: "타원", act: "shp:oval" },
    { i: "→", t: "화살표", act: "shp:arrow" },
    { head: "선" },
    { i: "／", t: "선", act: "shp:line" },
    { i: "↗", t: "화살표: 선", act: "shp:lineArrow" },
    { head: "사각형" },
    { i: "▭", t: "직사각형", act: "shp:rect" },
    { i: "▢", t: "사각형: 둥근 모서리", act: "shp:round" },
    { head: "기본 도형" },
    { i: "○", t: "타원", act: "shp:oval" },
    { i: "△", t: "이등변 삼각형", act: "shp:tri" },
    { i: "◇", t: "다이아몬드", act: "shp:diamond" },
    { i: "⬡", t: "육각형", act: "shp:hex" },
    { head: "블록 화살표" },
    { i: "➡", t: "화살표: 오른쪽", act: "shp:arrow" },
    { i: "⬇", t: "화살표: 아래쪽", act: "shp:arrowDown" },
    { head: "수식 도형" },
    { i: "＋", t: "더하기 기호", act: "shp:plus" },
    { head: "순서도" },
    { i: "▭", t: "순서도: 처리", act: "shp:flowProc" },
    { i: "◇", t: "순서도: 판단", act: "shp:flowDec" },
    { head: "별 및 현수막" },
    { i: "★", t: "별: 꼭짓점 5개", act: "shp:star5" },
    { head: "설명선" },
    { i: "💬", t: "말풍선: 사각형", act: "shp:callout" },
  ],
  chartBar: [
    { head: "2차원 세로 막대형" },
    { i: "▥", t: "묶은 세로 막대형", act: "chart:bar" },
    { i: "▤", t: "누적 세로 막대형", act: "chart:barStack" },
    { i: "▦", t: "100% 기준 누적 세로 막대형", act: "chart:barPct" },
    { head: "3차원 세로 막대형" },
    { i: "▥", t: "3차원 묶은 세로 막대형", act: "chart:bar3d" },
    { head: "2차원 가로 막대형" },
    { i: "▤", t: "묶은 가로 막대형", act: "chart:barH" },
    { i: "▤", t: "누적 가로 막대형", act: "chart:barHStack" },
    { sep: true },
    { i: "⚙", t: "세로 막대형 차트 더 보기…", act: "chart:bar" },
  ],
  chartLine: [
    { head: "2차원 꺾은선형" },
    { i: "📈", t: "꺾은선형", act: "chart:line" },
    { i: "📈", t: "누적 꺾은선형", act: "chart:lineStack" },
    { i: "📈", t: "표식이 있는 꺾은선형", act: "chart:lineMark" },
    { head: "2차원 영역형" },
    { i: "▰", t: "영역형", act: "chart:area" },
    { i: "▰", t: "누적 영역형", act: "chart:areaStack" },
    { sep: true },
    { i: "⚙", t: "다른 꺾은선형 차트…", act: "chart:line" },
  ],
  chartPie: [
    { head: "2차원 원형" },
    { i: "◔", t: "원형", act: "chart:pie" },
    { i: "◑", t: "3차원 원형", act: "chart:pie3d" },
    { i: "◍", t: "원형 대 원형", act: "chart:ofPie" },
    { i: "◧", t: "원형 대 가로 막대", act: "chart:barOfPie" },
    { head: "도넛형" },
    { i: "◎", t: "도넛형", act: "chart:doughnut" },
    { sep: true },
    { i: "⚙", t: "다른 원형 차트…", act: "chart:pie" },
  ],
  /* ── 페이지 레이아웃 탭 ── */
  margin: [
    { i: "▭", t: "기본", act: "mgNormal" },
    { i: "▭", t: "넓게", act: "mgWide" },
    { i: "▭", t: "좁게", act: "mgNarrow" },
    { sep: true },
    { i: "⚙", t: "사용자 지정 여백…", act: "mgCustom" },
  ],
  orientPage: [
    { i: "▯", t: "세로", act: "portrait" },
    { i: "▭", t: "가로", act: "landscape" },
  ],
  paper: [
    { i: "📄", t: "A4(210x297mm)", act: "paperA4" },
    { i: "📄", t: "A3(297x420mm)", act: "paperA3" },
    { i: "📄", t: "B4(257x364mm)", act: "paperB4" },
    { i: "📄", t: "B5(182x257mm)", act: "paperB5" },
    { i: "📄", t: "A5(148x210mm)", act: "paperA5" },
    { sep: true },
    { i: "⚙", t: "기타 용지 크기…", act: "pageSetup" },
  ],
  printArea: [
    { i: "▣", t: "인쇄 영역 설정", act: "printArea" },
    { i: "✖", t: "인쇄 영역 해제", act: "printAreaOff" },
    { i: "➕", t: "인쇄 영역에 추가", act: "printArea" },
  ],
  pageBreak: [
    { i: "⎘", t: "페이지 나누기 삽입", act: "breakIns" },
    { i: "✖", t: "페이지 나누기 제거", act: "breakDel" },
    { i: "↻", t: "페이지 나누기 모두 원래대로", act: "breakReset" },
  ],
  bringFwd: [
    { i: "⬆", t: "앞으로 가져오기", act: "objFwd" },
    { i: "⏫", t: "맨 앞으로 가져오기", act: "objFront" },
  ],
  sendBack: [
    { i: "⬇", t: "뒤로 보내기", act: "objBack" },
    { i: "⏬", t: "맨 뒤로 보내기", act: "objBottom" },
  ],
  objAlign: [
    { i: "⬅", t: "왼쪽 맞춤", act: "alignObjL" }, { i: "↔", t: "가운데 맞춤", act: "alignObjC" },
    { i: "➡", t: "오른쪽 맞춤", act: "alignObjR" },
    { i: "⬆", t: "위쪽 맞춤", act: "alignObjT" }, { i: "↕", t: "중간 맞춤", act: "alignObjM" },
    { i: "⬇", t: "아래쪽 맞춤", act: "alignObjB" },
    { sep: true },
    { i: "⇿", t: "가로 간격을 동일하게", act: "spreadObjH" },
    { i: "⇳", t: "세로 간격을 동일하게", act: "spreadObjV" },
    { sep: true },
    { i: "☑", t: "눈금선 보기", act: "grid" },
  ],
  objGroup: [
    { i: "⊞", t: "그룹", act: "objGroupDo" },
    { i: "⊟", t: "그룹 해제", act: "objUngroup" },
  ],
  objRotate: [
    { i: "↻", t: "오른쪽으로 90도 회전", act: "rotObjR" },
    { i: "↺", t: "왼쪽으로 90도 회전", act: "rotObjL" },
    { i: "⇅", t: "상하 대칭", act: "flipObjV" },
    { i: "⇄", t: "좌우 대칭", act: "flipObjH" },
  ],
/* 수식 › 함수 라이브러리 › 함수 더 보기 (이름은 이 PC 엑셀 GetLabelMso 로 확인) */
  moreFn: [
    { i: "📊", t: "통계", act: "fn통계" },
    { i: "⚙", t: "공학", act: "fn공학" },
    { i: "⬛", t: "정육면체", act: "fn정육면체" },
    { i: "ⓘ", t: "정보", act: "fn정보" },
    { i: "↺", t: "호환성", act: "fn호환성" },
    { i: "🌐", t: "웹", act: "fn웹" },
  ],
  /* 수식 › 정의된 이름 › 이름 정의 */
  nameDef: [
    { i: "✎", t: "이름 정의…", act: "defineName" },
    { i: "▦", t: "선택 영역에서 만들기…", act: "defineName" },
  ],
  /* 데이터 › 데이터 도구 › 데이터 유효성 검사 */
  validate: [
    { i: "✓", t: "데이터 유효성 검사…", act: "validate" },
    { i: "○", t: "잘못된 데이터", act: "validateCircle" },
    { i: "✖", t: "유효성 표시 지우기", act: "validateClear" },
  ],
  /* 보기 › 매크로 */
  macroMenu: [
    { i: "▶", t: "매크로 보기", act: "macro" },
    { i: "⏺", t: "매크로 기록…", act: "macroRec" },
    { i: "⇱", t: "상대 참조로 기록", act: "macroRel" },
    { sep: true },
    { i: "🔒", t: "매크로 보안", act: "macroSec" },
  ],
  /* 보기 › 창 › 창 전환 */
  switchWin: [
    { i: "🗗", t: "1 이 문서", act: "nextSheet" },
  ],
  /* 페이지 레이아웃 › 테마 */
  theme: [
    { head: "Office" },
    { i: "🎨", t: "Office", act: "themeOffice" },
    { i: "🎨", t: "패싯", act: "themeFacet" },
    { i: "🎨", t: "이온", act: "themeIon" },
    { i: "🎨", t: "슬라이스", act: "themeSlice" },
    { sep: true },
    { i: "📁", t: "테마 찾아보기…", act: "themeBrowse" },
    { i: "💾", t: "현재 테마 저장…", act: "themeSave" },
  ],
  themeColor: [
    { head: "Office" },
    { i: "🎨", t: "Office", act: "tcOffice" },
    { i: "🎨", t: "Office 2013 - 2022", act: "tc2013" },
    { i: "🎨", t: "Office 2007 - 2010", act: "tc2007" },
    { i: "◼", t: "회색조", act: "tcGray" },
    { i: "🟦", t: "파랑", act: "tcBlue" },
    { i: "🟩", t: "녹색", act: "tcGreen" },
    { i: "🟨", t: "노랑", act: "tcYellow" },
    { i: "🟧", t: "주황", act: "tcOrange" },
    { i: "🟥", t: "빨강", act: "tcRed" },
    { i: "🟪", t: "보라", act: "tcPurple" },
    { sep: true },
    { i: "⚙", t: "색 사용자 지정…", act: "tcCustom" },
  ],
  themeFont: [
    { head: "Office" },
    { i: "가", t: "Office  맑은 고딕 / 맑은 고딕", act: "tfOffice" },
    { i: "가", t: "Office 2013 - 2022", act: "tf2013" },
    { i: "가", t: "맑은 고딕", act: "tf맑은 고딕" },
    { i: "가", t: "돋움", act: "tf돋움" },
    { i: "가", t: "Cambria", act: "tfCambria" },
    { i: "가", t: "Garamond", act: "tfGaramond" },
    { sep: true },
    { i: "⚙", t: "글꼴 사용자 지정…", act: "tfCustom" },
  ],
  themeEffect: [
    { head: "Office" },
    { i: "✨", t: "Office", act: "teOffice" },
    { i: "✨", t: "낡은 질감", act: "te낡은 질감" },
    { i: "✨", t: "넓기", act: "te넓기" },
    { i: "✨", t: "리플렛", act: "te리플렛" },
    { i: "✨", t: "반사", act: "te반사" },
    { i: "✨", t: "광택", act: "te광택" },
  ],
  /* 삽입 › 기호 › 수식 */
  equation: [
    { i: "π", t: "원 면적", act: "eq원 면적" },
    { i: "π", t: "이항 정리", act: "eq이항 정리" },
    { i: "π", t: "합계 전개식", act: "eq합계 전개식" },
    { i: "π", t: "푸리에 급수", act: "eq푸리에 급수" },
    { i: "π", t: "피타고라스의 정리", act: "eq피타고라스의 정리" },
    { i: "π", t: "근의 공식", act: "eq근의 공식" },
    { i: "π", t: "테일러 전개식", act: "eq테일러 전개식" },
    { i: "π", t: "삼각 함수 1", act: "eq삼각 함수 1" },
    { sep: true },
    { i: "➕", t: "새 수식 삽입", act: "fx" },
    { i: "✒", t: "잉크 수식", act: "inkEquation" },
  ],
  /* 워드 참조 탭 */
  toc: [
    { head: "기본 제공" },
    { i: "📑", t: "자동 목차 1", act: "toc" },
    { i: "📑", t: "자동 목차 2", act: "toc" },
    { i: "📑", t: "수동 목차", act: "toc" },
    { sep: true },
    { i: "⟳", t: "목차 업데이트…", act: "tocUpdate" },
    { i: "✖", t: "목차 제거", act: "tocRemove" },
  ],
  tocAdd: [
    { i: "1", t: "수준 1", act: "tocAdd" },
    { i: "2", t: "수준 2", act: "tocAdd" },
    { i: "3", t: "수준 3", act: "tocAdd" },
    { i: "✖", t: "포함 안 함", act: "tocAdd" },
  ],
  citation: [
    { i: "➕", t: "새 원본 추가…", act: "citation" },
    { i: "▢", t: "새 자리 표시자 추가…", act: "citation" },
  ],
  biblio: [
    { head: "기본 제공" },
    { i: "📖", t: "참고 문헌", act: "biblio" },
    { i: "📖", t: "인용된 문헌", act: "biblio" },
    { i: "📖", t: "참조", act: "biblio" },
    { sep: true },
    { i: "➕", t: "참고 문헌 삽입", act: "biblio" },
  ],
  /* 워드 편지 탭 */
  mergeStart: [
    { i: "✉", t: "편지", act: "mergeStart" },
    { i: "📧", t: "전자 메일 메시지", act: "mergeStart" },
    { i: "✉", t: "봉투…", act: "mergeStart" },
    { i: "🏷", t: "레이블…", act: "mergeStart" },
    { i: "📋", t: "디렉터리", act: "mergeStart" },
    { sep: true },
    { i: "🧭", t: "단계별 편지 병합 마법사…", act: "mergeStart" },
  ],
};

/**
 * 도형 서식 — 엑셀처럼 도형을 고르고 있을 때만 탭이 생긴다.
 * 고른 도형이 없으면 리본에서 아예 빠진다.
 */
export const SHAPE_TAB = {
  tab: "도형 서식",
  groups: [
    { name: "도형 삽입", items: [
      { k: "shapeGal" },
      { k: "wide", i: "◈", t: "도형 편집", act: "shapeEditPt", menu: "shapeEdit" },
      { k: "br" },
      { k: "wide", i: "▭", t: "텍스트 상자", act: "textBox" },
      { k: "br" },
      { k: "wide", i: "✎", t: "텍스트 편집", act: "shapeText" },
    ] },
    { name: "도형 스타일", items: [
      { k: "styleGal" },
      { k: "wide", i: "🎨", t: "도형 채우기", act: "shapeFill", menu: "shapeFill", split: true },
      { k: "br" },
      { k: "wide", i: "✏", t: "도형 윤곽선", act: "shapeLine", menu: "shapeLine", split: true },
      { k: "br" },
      { k: "wide", i: "✨", t: "도형 효과", act: "shapeShadow", menu: "shapeEffect" },
    ] },
    { name: "WordArt 스타일", items: [
      { k: "wordGal" },
      { k: "wide", i: "가", t: "텍스트 채우기", act: "textFill", menu: "textFill", split: true },
      { k: "br" },
      { k: "wide", i: "가", t: "텍스트 윤곽선", act: "textLine", menu: "textLine", split: true },
      { k: "br" },
      { k: "wide", i: "가", t: "텍스트 효과", act: "textEffect", menu: "textEffect" },
    ] },
    { name: "접근성", items: [
      { k: "big", i: "♿", t: "대체 텍스트", act: "altText" },
    ] },
    { name: "정렬", items: [
      { k: "wide", i: "⬆", t: "앞으로 가져오기", act: "objFwd", menu: "objFrontMenu", split: true },
      { k: "br" },
      { k: "wide", i: "⬇", t: "뒤로 보내기", act: "objBack", menu: "objBackMenu", split: true },
      { k: "br" },
      { k: "wide", i: "▤", t: "선택 창", act: "selPane" },
      { k: "big", i: "⊢", t: "맞춤", act: "objNone", menu: "objAlign" },
      { k: "big", i: "⧉", t: "그룹화", act: "objGroupDo", menu: "objGroup" },
      { k: "big", i: "↻", t: "회전", act: "rotObjR", menu: "objRotate" },
    ] },
    { name: "크기", items: [
      { k: "shapeSize" },
    ] },
  ],
};

/** 색 고르는 판 하나 — pre 는 act 앞에 붙는 말(sfill: · sedge: · tfill:) */
const palette = (pre) => ([{ grid: { pre } }]);

MENUS.shapeFill = [
  ...palette("sfill:"),
  { sep: true },
  { i: "✖", t: "채우기 없음", act: "sfill:none" },
];
MENUS.shapeLine = [
  ...palette("sedge:"),
  { sep: true },
  { i: "✖", t: "윤곽선 없음", act: "sedge:none" },
];
MENUS.textFill = [...palette("tfill:")];
MENUS.textLine = [
  ...palette("tedge:"),
  { sep: true },
  { i: "✖", t: "윤곽선 없음", act: "tedge:none" },
];
MENUS.textEffect = [
  { i: "◼", t: "그림자", act: "textShadow" },
  { i: "◻", t: "그림자 없음", act: "textNoShadow" },
];
MENUS.shapeEdit = [
  { i: "◈", t: "도형 모양 변경", sub: [
    { i: "▭", t: "직사각형", act: "reshape:rect" },
    { i: "▢", t: "사각형: 둥근 모서리", act: "reshape:round" },
    { i: "◯", t: "타원", act: "reshape:oval" },
    { i: "△", t: "이등변 삼각형", act: "reshape:tri" },
    { i: "◇", t: "다이아몬드", act: "reshape:diamond" },
    { i: "⬡", t: "육각형", act: "reshape:hex" },
    { i: "➡", t: "화살표: 오른쪽", act: "reshape:arrow" },
    { i: "★", t: "별: 꼭짓점 5개", act: "reshape:star5" },
  ] },
  { i: "✎", t: "점 편집" },
];
MENUS.objFrontMenu = [
  { i: "⬆", t: "앞으로 가져오기", act: "objFwd" },
  { i: "⤒", t: "맨 앞으로 가져오기", act: "objFront" },
];
MENUS.objBackMenu = [
  { i: "⬇", t: "뒤로 보내기", act: "objBack" },
  { i: "⤓", t: "맨 뒤로 보내기", act: "objBottom" },
];
MENUS.model3d = [
  { head: "다음에서 3D 모델 삽입:" },
  { i: "💻", t: "이 디바이스…" },
  { i: "📦", t: "스톡 3D 모델…" },
];
MENUS.screenshot = [
  { head: "사용할 수 있는 창" },
  { i: "⛶", t: "화면 캡처" },
];
MENUS.chartMap = [
  { head: "지도" },
  { i: "◎", t: "등치 지역도" },
];
MENUS.chartPivot = [
  { i: "▦", t: "피벗 차트", act: "chartBar" },
  { i: "▩", t: "피벗 차트 및 피벗 테이블" },
];
MENUS.shapeEffect = [
  { i: "◼", t: "그림자", act: "shapeShadow" },
  { i: "◻", t: "그림자 없음", act: "shapeNoShadow" },
];

/* ── 표 스타일 갤러리 — 엑셀의 밝게 · 중간 · 어둡게 ── */
const T_COLORS = [
  ["회색", "#A6A6A6", "#D9D9D9", "#F2F2F2"],
  ["파랑", "#4472C4", "#B4C6E7", "#D9E2F3"],
  ["주황", "#ED7D31", "#F8CBAD", "#FBE5D5"],
  ["회녹", "#A5A5A5", "#DBDBDB", "#EDEDED"],
  ["노랑", "#FFC000", "#FFE699", "#FFF2CC"],
  ["하늘", "#5B9BD5", "#BDD7EE", "#DEEBF7"],
  ["녹색", "#70AD47", "#C5E0B3", "#E2EFD9"],
];
MENUS.tableStyles = [
  { gallery: {
    groups: [
      { head: "밝게", rows: T_COLORS.map(([n, d, m, l]) => ({ t: "밝은 " + n, head: l, band: "#FFFFFF", line: m,
        act: "tbl:" + l.slice(1) + ":" + "FFFFFF" + ":" + m.slice(1) + ":" + d.slice(1) })) },
      { head: "중간", rows: T_COLORS.map(([n, d, m, l]) => ({ t: "중간 " + n, head: d, band: l, line: m,
        act: "tbl:" + d.slice(1) + ":" + l.slice(1) + ":" + m.slice(1) + ":FFFFFF" })) },
      { head: "어둡게", rows: T_COLORS.map(([n, d, m, l]) => ({ t: "어두운 " + n, head: "#1F2430", band: m, line: d,
        act: "tbl:1F2430:" + m.slice(1) + ":" + d.slice(1) + ":FFFFFF" })) },
    ],
  } },
  { sep: true },
  { i: "✖", t: "지우기", act: "tblClear" },
];

/* ── 테이블 디자인 — 표 안에 커서가 있을 때만 생기는 탭 ── */
export const TABLE_TAB = {
  tab: "테이블 디자인",
  groups: [
    { name: "속성", items: [
      { k: "tblName" },
    ] },
    { name: "도구", items: [
      { k: "wide", i: "▦", t: "피벗 테이블로 요약", act: "pivot" },
      { k: "br" },
      { k: "wide", i: "⧉", t: "중복된 항목 제거", act: "dedupe" },
      { k: "br" },
      { k: "wide", i: "▤", t: "범위로 변환", act: "tblToRange" },
      { k: "big", i: "▤", t: "슬라이서 삽입", act: "slicer" },
    ] },
    { name: "표 스타일 옵션", items: [
      { k: "tblOpts" },
    ] },
    { name: "표 스타일", items: [
      { k: "tblGal" },
    ] },
  ],
};

MENUS.errCheckMenu = [
  { i: "⚠", t: "오류 검사…", act: "errCheck" },
  { i: "Ⓐ", t: "오류 추적", act: "tracePrec" },
  { i: "✖", t: "순환 참조", act: "errCheck" },
];
MENUS.traceOffMenu = [
  { i: "✖", t: "연결선 모두 제거", act: "traceOff" },
  { i: "⇠", t: "참조되는 셀 연결선 제거", act: "traceOff" },
  { i: "⇢", t: "참조하는 셀 연결선 제거", act: "traceOff" },
];
