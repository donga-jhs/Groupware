/**
 * PPT 리본.
 *
 * 탭·묶음·단추의 이름과 차례는 **이 컴퓨터에 깔린 한국어판 파워포인트(Office 16)의
 * 리본을 UI Automation 으로 그대로 읽어 와** 맞춘 것이다. 기억으로 적지 않았다.
 * 읽어 온 원본은 scratchpad/ppt_real_menu.txt · ppt_anim.txt · ppt_trans.txt 에 있다.
 *
 * 「파일」은 파워포인트에서 탭이 아니라 백스테이지 단추라 UI Automation 에 탭으로
 * 안 잡힌다. 우리 시연본은 엑셀·워드와 같이 탭으로 두었다(저장·인쇄가 거기 있다).
 *
 *   k  : "b" 단추 · "big" 큰 단추 · "wide" 옆으로 긴 단추 · "br" 줄 바꿈
 *        "font" 글꼴 고르기 · "size" 크기 · "ink" 글자색 · "hl" 형광펜
 *        "shapeGal" 도형 갤러리 · "styleGal" 테마 갤러리
 *   act : 있으면 도는 기능 · menu : 펼침 메뉴(PPT_MENUS 를 가리킨다)
 */

/** 전환 효과 — 파워포인트 갤러리에 있는 차례 그대로 */
export const TRANSITIONS = [
  ["none", "없음"], ["morph", "모핑"], ["fade", "밝기 변화"], ["push", "밀어내기"],
  ["wipe", "닦아내기"], ["split", "나누기"], ["appear", "나타내기"], ["cut", "자르기"],
  ["wheel", "실선 무늬"], ["shape", "도형"], ["pull", "당기기"], ["cover", "덮기"],
  ["blink", "깜박이기"], ["fall", "넘어지기"], ["drape", "늘어뜨리기"], ["curtain", "커튼"],
  ["wind", "바람"], ["prestige", "등장하기"], ["shatter", "부서지기"], ["crush", "구겨지기"],
  ["peel", "벗겨내기"], ["pageCurl", "페이지 말아 넘기기"], ["airplane", "비행기"],
  ["origami", "종이 접기"], ["dissolve", "흩어 뿌리기"], ["checker", "바둑판 무늬"],
  ["blinds", "블라인드"], ["clock", "시계"], ["ripple", "파장"], ["honeycomb", "벌집형"],
  ["glitter", "반짝이기"], ["vortex", "소용돌이"], ["shred", "조각"], ["switch", "전환"],
  ["flip", "넘기기"], ["gallery", "갤러리"], ["cube", "큐브"], ["doors", "문"],
  ["box", "상자"], ["comb", "빗질"],
];

/** 애니메이션 효과 — 갤러리 차례 그대로 */
export const ANIMATIONS = [
  ["none", "없음"], ["appear", "나타내기"], ["fade", "밝기 변화"], ["fly", "날아오기"],
  ["float", "올라오기"], ["split", "나누기"], ["wipe", "닦아내기"], ["shape", "도형"],
  ["wheel", "시계 방향 회전"], ["wheelLine", "실선 무늬"], ["spinFade", "회전하며 밝기 변화"],
  ["zoom", "확대/축소"], ["spin", "회전"], ["bounce", "바운드"], ["pulse", "펄스"],
  ["colorWave", "색 파동"], ["shake", "흔들기"], ["spin2", "회전"], ["grow", "크게/작게"],
  ["blur", "흐리기"], ["darken", "어둡게 만들기"], ["lighten", "연하게 만들기"],
];

const menuOf = (list, kind) => list.map(([k, t]) => ({ i: "✦", t, act: kind + ":" + k }));

export const PPT_MENUS = {
  pptTransition: menuOf(TRANSITIONS, "tr"),
  pptAnimation: menuOf(ANIMATIONS, "anim"),
  /* 홈 › 그리기 › 정렬 — 파워포인트의 정렬 메뉴 */
  pptArrange: [
    { i: "⬆", t: "맨 앞으로 가져오기", act: "zTop" },
    { i: "⬇", t: "맨 뒤로 보내기", act: "zBottom" },
    { sep: true },
    { i: "⬅", t: "왼쪽 맞춤", act: "alignObjL" },
    { i: "⬌", t: "가운데 맞춤", act: "alignObjC" },
    { i: "➡", t: "오른쪽 맞춤", act: "alignObjR" },
    { i: "⬆", t: "위쪽 맞춤", act: "alignObjT" },
    { i: "⬍", t: "중간 맞춤", act: "alignObjM" },
    { i: "⬇", t: "아래쪽 맞춤", act: "alignObjB" },
    { sep: true },
    { i: "↔", t: "가로 간격을 동일하게", act: "spreadObjH" },
    { i: "↕", t: "세로 간격을 동일하게", act: "spreadObjV" },
  ],
  /* 홈 › 슬라이드 › 구역 */
  pptSection: [
    { i: "➕", t: "구역 추가", act: "sectionAdd" },
    { i: "✎", t: "구역 이름 바꾸기", act: "sectionRename" },
    { i: "🗑", t: "구역 제거", act: "sectionDel" },
    { sep: true },
    { i: "▸", t: "모두 축소", act: "sectionCollapse" },
    { i: "▾", t: "모두 확장", act: "sectionExpand" },
  ],
  /* 홈 › 슬라이드 › 새 슬라이드 아래 화살표에 들어 있는 것 */
  pptNewSlide: [
    { i: "🗋", t: "새 슬라이드", act: "newSlideLayout" },
    { i: "⧉", t: "슬라이드 복제", act: "dupSlide" },
    { sep: true },
    { i: "⇡", t: "슬라이드 앞으로", act: "slideUp" },
    { i: "⇣", t: "슬라이드 뒤로", act: "slideDown" },
    { sep: true },
    { i: "🗑", t: "슬라이드 삭제", act: "delSlide" },
  ],
  /* 홈 › 그리기 › 도형 효과 */
  pptShapeEffect: [
    { i: "◱", t: "그림자", act: "shapeShadow" },
    { i: "◼", t: "그림자 없음", act: "shapeNoShadow" },
    { sep: true },
    { i: "◉", t: "반사", act: "shapeReflect" },
    { i: "✺", t: "네온", act: "shapeGlow" },
    { i: "◌", t: "부드러운 가장자리", act: "shapeSoft" },
    { sep: true },
    { i: "⊘", t: "효과 없음", act: "shapeNoEffect" },
  ],
  /* 삽입 › 미디어 */
  pptMedia: [
    { i: "🎞", t: "내 PC 의 비디오", act: "videoFile" },
    { i: "🎥", t: "카메라로 찍기", act: "videoCam" },
  ],
  /* 보기 › 컬러/회색조 */
  pptColor: [
    { i: "🎨", t: "컬러", act: "viewColor" },
    { i: "◐", t: "회색조", act: "viewGray" },
    { i: "◼", t: "흑백", act: "viewBW" },
  ],
};

export const PPT_RIBBON = [
  /* 파워포인트에서는 백스테이지. 시연본은 엑셀·워드와 같이 탭으로 둔다 */
  { tab: "파일",
    groups: [
      { name: "프레젠테이션", items: [
        { k: "big", i: "💾", t: "저장", act: "save" },
        { k: "big", i: "🖨", t: "인쇄", act: "print" },
        { k: "big", i: "⬇", t: "내려받기", act: "download" },
        { k: "big", i: "✖", t: "닫기", act: "close" },
      ] },
      { name: "정보", items: [
        { k: "big", i: "🔒", t: "프레젠테이션 보호", act: "protectDoc" },
        { k: "big", i: "ℹ", t: "문서 정보", act: "info" },
      ] },
    ] },

  { tab: "홈",
    groups: [
      { name: "클립보드", items: [
        { k: "big", i: "📋", t: "붙여넣기", act: "paste", menu: "paste", split: true },
        { k: "wide", i: "✂", t: "잘라내기", act: "cut" },
        { k: "br" },
        { k: "wide", i: "⧉", t: "복사", act: "copy" },
        { k: "br" },
        { k: "wide", i: "🖌", t: "서식 복사", act: "painter" },
        { k: "br" },
        { k: "wide", i: "🗂", t: "Office 클립보드...", act: "clipboardPane" },
      ] },
      { name: "슬라이드", items: [
        { k: "big", i: "🗋", t: "새 슬라이드", act: "newSlideLayout", menu: "pptNewSlide", split: true },
        { k: "wide", i: "▦", t: "레이아웃", act: "slideLayout" },
        { k: "br" },
        { k: "wide", i: "↺", t: "다시 설정", act: "slideReset" },
        { k: "br" },
        { k: "wide", i: "§", t: "구역", act: "sectionAdd", menu: "pptSection", split: true },
      ] },
      { name: "글꼴", items: [
        { k: "font" }, { k: "size" },
        { k: "b", i: "가˄", t: "글꼴 크기 크게", act: "grow" },
        { k: "b", i: "가˅", t: "글꼴 크기 작게", act: "shrink" },
        { k: "b", i: "⌫", t: "서식 지우기", act: "clearFmt" },
        { k: "br" },
        { k: "b", i: "가", bold: true, t: "굵게", act: "bold" },
        { k: "b", i: "가", italic: true, t: "기울임꼴", act: "italic" },
        { k: "b", i: "가", under: true, t: "밑줄", act: "underline" },
        { k: "b", i: "A✦", t: "그림자", act: "textShadow" },
        { k: "b", i: "S", t: "취소선", act: "strike" },
        { k: "b", i: "A↔", t: "문자 간격", act: "charSpace" },
        { k: "b", i: "Aa", t: "대/소문자 바꾸기", act: "changeCase", menu: "changeCase" },
        { k: "hl" },
        { k: "ink" },
        { k: "b", i: "가…", t: "글꼴...", act: "fontDlg" },
      ] },
      { name: "단락", items: [
        { k: "b", i: "•≡", t: "글머리 기호", act: "bullets" },
        { k: "b", i: "1≡", t: "번호 매기기", act: "numbering" },
        { k: "b", i: "⇤", t: "내어쓰기", act: "indentDec" },
        { k: "b", i: "⇥", t: "들여쓰기", act: "indentInc" },
        { k: "b", i: "↕", t: "줄 간격", act: "lineSpace", menu: "lineSpace" },
        { k: "br" },
        { k: "b", i: "⬅", t: "왼쪽 맞춤", act: "alignL" },
        { k: "b", i: "⬌", t: "가운데 맞춤", act: "alignC" },
        { k: "b", i: "➡", t: "오른쪽 맞춤", act: "alignR" },
        { k: "b", i: "☰", t: "양쪽 맞춤", act: "alignJ" },
        { k: "b", i: "⇹", t: "균등 분할", act: "alignDist" },
        { k: "b", i: "▥", t: "단", act: "textColumns" },
        { k: "b", i: "⇵", t: "텍스트 방향", act: "rotTxtVert" },
        { k: "b", i: "⇕", t: "텍스트 맞춤", act: "textVAlign" },
        { k: "b", i: "🧩", t: "SmartArt로 변환", act: "toSmartArt" },
        { k: "b", i: "¶…", t: "단락...", act: "paraDlg" },
      ] },
      { name: "그리기", items: [
        { k: "shapeGal" },
        { k: "wide", i: "▦", t: "정렬", act: "alignObjL", menu: "pptArrange", split: true },
        { k: "br" },
        { k: "wide", i: "✨", t: "빠른 스타일", act: "shapeQuick" },
        { k: "br" },
        { k: "wide", i: "🎨", t: "도형 채우기", act: "shapeFill" },
        { k: "br" },
        { k: "wide", i: "✒", t: "도형 윤곽선", act: "shapeLine" },
        { k: "br" },
        { k: "wide", i: "◱", t: "도형 효과", act: "shapeShadow", menu: "pptShapeEffect", split: true },
        { k: "br" },
        { k: "wide", i: "⚙", t: "개체 서식...", act: "shapeFormatDlg" },
      ] },
      { name: "편집", items: [
        { k: "wide", i: "🔍", t: "찾기...", act: "find" },
        { k: "br" },
        { k: "wide", i: "⇄", t: "바꾸기...", act: "replaceAsk" },
        { k: "br" },
        { k: "wide", i: "▣", t: "선택", act: "selPane" },
      ] },
    ] },

  { tab: "삽입",
    groups: [
      { name: "슬라이드", items: [
        { k: "big", i: "🗋", t: "새 슬라이드", act: "newSlideLayout", menu: "pptNewSlide", split: true },
      ] },
      { name: "표", items: [
        { k: "big", i: "▦", t: "표", act: "insertAsk" },
      ] },
      { name: "이미지", items: [
        { k: "big", i: "🖼", t: "그림", act: "picture" },
        { k: "wide", i: "📷", t: "스크린샷", act: "screenshot" },
        { k: "br" },
        { k: "wide", i: "🖼", t: "사진 앨범...", act: "photoAlbum" },
        { k: "br" },
        { k: "wide", i: "🆕", t: "새 사진 앨범...", act: "photoAlbumNew" },
      ] },
      { name: "카메라", items: [
        { k: "big", i: "🎥", t: "카메오", act: "cameo" },
      ] },
      { name: "일러스트레이션", items: [
        { k: "shapeGal" },
        { k: "wide", i: "★", t: "아이콘", act: "iconIns" },
        { k: "br" },
        { k: "wide", i: "🧊", t: "3D 모델", act: "model3d" },
        { k: "br" },
        { k: "wide", i: "🧩", t: "SmartArt...", act: "smartArt" },
        { k: "br" },
        { k: "wide", i: "📊", t: "차트...", act: "chart" },
      ] },
      { name: "링크", items: [
        { k: "big", i: "🔎", t: "확대/축소", act: "zoomLink" },
        { k: "wide", i: "🔗", t: "링크", act: "link" },
        { k: "br" },
        { k: "wide", i: "▶", t: "실행", act: "actionSet" },
      ] },
      { name: "메모", items: [
        { k: "big", i: "💬", t: "메모", act: "noteNew" },
      ] },
      { name: "텍스트", items: [
        { k: "big", i: "🗛", t: "텍스트 상자", act: "addTextBox" },
        { k: "wide", i: "▭", t: "가로 텍스트 상자 그리기", act: "addTextBoxDraw" },
        { k: "br" },
        { k: "wide", i: "📄", t: "머리글/바닥글...", act: "headFoot" },
        { k: "br" },
        { k: "wide", i: "🅰", t: "WordArt", act: "wordArt" },
        { k: "br" },
        { k: "wide", i: "📅", t: "날짜 및 시간...", act: "dateTimeIns" },
        { k: "br" },
        { k: "wide", i: "#", t: "슬라이드 번호", act: "slideNumberIns" },
        { k: "br" },
        { k: "wide", i: "📦", t: "개체...", act: "objectIns" },
      ] },
      { name: "기호", items: [
        { k: "big", i: "√x", t: "수식", act: "equation" },
        { k: "wide", i: "Ω", t: "기호...", act: "symbol" },
      ] },
      { name: "미디어", items: [
        { k: "big", i: "🎞", t: "비디오", act: "videoFile", menu: "pptMedia", split: true },
        { k: "wide", i: "🔊", t: "오디오", act: "audioFile" },
        { k: "br" },
        { k: "wide", i: "⏺", t: "화면 녹화...", act: "screenRec" },
      ] },
    ] },

  { tab: "디자인",
    groups: [
      { name: "테마", items: [
        { k: "styleGal" },
        { k: "wide", i: "🎨", t: "테마", act: "themeOffice" },
      ] },
      { name: "적용", items: [
        { k: "big", i: "◈", t: "적용", act: "themeVariant" },
        { k: "wide", i: "🔤", t: "테마 글꼴", act: "themeFont" },
        { k: "br" },
        { k: "wide", i: "💾", t: "현재 테마 저장", act: "themeSave" },
      ] },
      { name: "사용자 지정", items: [
        { k: "big", i: "⬜", t: "슬라이드 크기", act: "paper" },
        { k: "wide", i: "🖌", t: "배경 서식", act: "bgColor" },
      ] },
    ] },

  { tab: "전환",
    groups: [
      { name: "미리 보기", items: [
        { k: "big", i: "▶", t: "미리 보기", act: "trPreview" },
      ] },
      { name: "슬라이드 화면 전환", items: [
        { k: "big", i: "⊘", t: "없음", act: "tr:none" },
        { k: "big", i: "⬛", t: "모핑", act: "tr:morph" },
        { k: "big", i: "◐", t: "밝기 변화", act: "tr:fade" },
        { k: "big", i: "▭", t: "밀어내기", act: "tr:push" },
        { k: "big", i: "◧", t: "닦아내기", act: "tr:wipe" },
        { k: "big", i: "▤", t: "나누기", act: "tr:split" },
        { k: "big", i: "✦", t: "나타내기", act: "tr:appear" },
        { k: "wide", i: "▾", t: "화면 전환 효과", act: "trGallery", menu: "pptTransition", split: true },
        { k: "br" },
        { k: "wide", i: "⚙", t: "효과 옵션", act: "trOption" },
      ] },
      { name: "타이밍", items: [
        { k: "wide", i: "🔊", t: "소리:", act: "trSound" },
        { k: "br" },
        { k: "wide", i: "⏱", t: "기간", act: "trDuration" },
        { k: "br" },
        { k: "wide", i: "📄", t: "모두 적용", act: "trAll" },
        { k: "br" },
        { k: "wide", i: "🖱", t: "마우스를 클릭할 때", act: "trOnClick" },
        { k: "br" },
        { k: "wide", i: "⏲", t: "다음 시간 후", act: "trAfter" },
      ] },
    ] },

  { tab: "애니메이션",
    groups: [
      { name: "미리 보기", items: [
        { k: "big", i: "▶", t: "미리 보기", act: "animPreview" },
      ] },
      { name: "애니메이션 스타일", items: [
        { k: "big", i: "⊘", t: "없음", act: "anim:none" },
        { k: "big", i: "✦", t: "나타내기", act: "anim:appear" },
        { k: "big", i: "◐", t: "밝기 변화", act: "anim:fade" },
        { k: "big", i: "⬈", t: "날아오기", act: "anim:fly" },
        { k: "big", i: "⤒", t: "올라오기", act: "anim:float" },
        { k: "big", i: "⤢", t: "확대/축소", act: "anim:zoom" },
        { k: "big", i: "⟳", t: "회전", act: "anim:spin" },
        { k: "wide", i: "▾", t: "애니메이션 스타일", act: "animGallery", menu: "pptAnimation", split: true },
        { k: "br" },
        { k: "wide", i: "⚙", t: "효과 옵션", act: "animOption" },
      ] },
      { name: "고급 애니메이션", items: [
        { k: "big", i: "➕", t: "애니메이션 추가", act: "animAdd" },
        { k: "wide", i: "📋", t: "애니메이션 창...", act: "animPane" },
        { k: "br" },
        { k: "wide", i: "🖱", t: "트리거", act: "animTrigger" },
        { k: "br" },
        { k: "wide", i: "🖌", t: "애니메이션 복사", act: "animPainter" },
      ] },
      { name: "타이밍", items: [
        { k: "wide", i: "▶", t: "시작:", act: "animStart" },
        { k: "br" },
        { k: "wide", i: "⏱", t: "애니메이션 재생 시간", act: "animDuration" },
        { k: "br" },
        { k: "wide", i: "⏳", t: "애니메이션 지연", act: "animDelay" },
        { k: "br" },
        { k: "wide", i: "⇡", t: "앞으로 이동", act: "animUp" },
        { k: "br" },
        { k: "wide", i: "⇣", t: "뒤로 이동", act: "animDown" },
      ] },
    ] },

  { tab: "슬라이드 쇼",
    groups: [
      { name: "슬라이드 쇼 시작", items: [
        { k: "big", i: "▶", t: "처음부터", act: "showStart" },
        { k: "big", i: "▷", t: "현재 슬라이드부터", act: "showHere" },
        { k: "wide", i: "🎥", t: "슬라이드 쇼 재구성", act: "showCustom" },
      ] },
      { name: "설정", items: [
        { k: "big", i: "⚙", t: "슬라이드 쇼 설정...", act: "showSetup" },
        { k: "wide", i: "🙈", t: "슬라이드 숨기기", act: "showHide" },
        { k: "br" },
        { k: "wide", i: "⏱", t: "예행 연습", act: "showRehearse" },
        { k: "br" },
        { k: "wide", i: "⏺", t: "레코드", act: "showRecord" },
        { k: "br" },
        { k: "wide", i: "⏺", t: "현재 슬라이드에서...", act: "showRecordHere" },
        { k: "br" },
        { k: "wide", i: "🔊", t: "설명 재생", act: "showNarration" },
        { k: "br" },
        { k: "wide", i: "⏲", t: "시간 사용", act: "useTimings" },
        { k: "br" },
        { k: "wide", i: "🎛", t: "미디어 컨트롤 표시", act: "mediaCtl" },
      ] },
      { name: "모니터", items: [
        { k: "wide", i: "🖥", t: "모니터", act: "showMonitor" },
        { k: "br" },
        { k: "wide", i: "👤", t: "발표자 보기 사용", act: "showPresenter" },
      ] },
    ] },

  { tab: "녹음/녹화",
    groups: [
      { name: "미리 보기", items: [
        { k: "big", i: "▶", t: "미리 보기", act: "recPreview" },
      ] },
      { name: "카메라", items: [
        { k: "big", i: "🎥", t: "카메오", act: "cameo" },
      ] },
      { name: "녹음/녹화", items: [
        { k: "big", i: "⏺", t: "처음부터...", act: "recFromStart" },
        { k: "big", i: "⏺", t: "현재 슬라이드에서...", act: "showRecordHere" },
        { k: "wide", i: "🖥", t: "화면 녹화", act: "screenRec" },
        { k: "br" },
        { k: "wide", i: "🔊", t: "오디오", act: "showRecord" },
      ] },
      { name: "편집", items: [
        { k: "big", i: "🗑", t: "녹음/녹화 지우기", act: "recClear" },
        { k: "wide", i: "↺", t: "Cameo로 다시 설정", act: "cameoReset" },
      ] },
      { name: "내보내기", items: [
        { k: "big", i: "💾", t: "쇼로 저장", act: "saveAsShow" },
        { k: "wide", i: "🎞", t: "비디오로 내보내기", act: "exportVideo" },
      ] },
    ] },

  { tab: "검토",
    groups: [
      { name: "언어 교정", items: [
        { k: "big", i: "✓", t: "맞춤법 검사...", act: "docCheck" },
        { k: "wide", i: "📖", t: "동의어 사전...", act: "thesaurus" },
      ] },
      { name: "접근성", items: [
        { k: "big", i: "♿", t: "접근성 검사", act: "accessCheck" },
      ] },
      { name: "정보 활용", items: [
        { k: "big", i: "🔎", t: "검색", act: "researchPane" },
      ] },
      { name: "언어", items: [
        { k: "big", i: "🌐", t: "번역", act: "translate" },
        { k: "wide", i: "漢", t: "한글/한자 변환", act: "hanja" },
        { k: "br" },
        { k: "wide", i: "🗣", t: "언어", act: "language" },
      ] },
      { name: "메모", items: [
        { k: "big", i: "💬", t: "새 메모", act: "noteNew" },
        { k: "wide", i: "🗑", t: "삭제", act: "noteDel" },
        { k: "br" },
        { k: "wide", i: "◀", t: "이전", act: "notePrev" },
        { k: "br" },
        { k: "wide", i: "▶", t: "다음", act: "noteNext" },
        { k: "br" },
        { k: "wide", i: "👁", t: "메모 표시", act: "noteShow" },
      ] },
      { name: "비교", items: [
        { k: "big", i: "⇄", t: "비교", act: "compareDoc" },
        { k: "wide", i: "✔", t: "적용", act: "trackAccept" },
        { k: "br" },
        { k: "wide", i: "✔✔", t: "변경 내용 적용", act: "trackAcceptAll" },
        { k: "br" },
        { k: "wide", i: "✖", t: "적용 안 함", act: "trackReject" },
        { k: "br" },
        { k: "wide", i: "✖✖", t: "변경 내용 취소", act: "trackRejectAll" },
        { k: "br" },
        { k: "wide", i: "◀", t: "이전", act: "trackPrev" },
        { k: "br" },
        { k: "wide", i: "▶", t: "다음", act: "trackNext" },
        { k: "br" },
        { k: "wide", i: "📋", t: "검토 창", act: "trackPane" },
        { k: "br" },
        { k: "wide", i: "🏁", t: "검토 끝내기", act: "reviewEnd" },
      ] },
      { name: "잉크", items: [
        { k: "big", i: "🖊", t: "잉크 숨기기", act: "inkHide" },
      ] },
    ] },

  { tab: "보기",
    groups: [
      { name: "프레젠테이션 보기", items: [
        { k: "big", i: "▦", t: "기본", act: "resetView" },
        { k: "big", i: "☰", t: "개요 보기", act: "outlineView" },
        { k: "big", i: "⊞", t: "여러 슬라이드", act: "sorterView" },
        { k: "big", i: "🗒", t: "슬라이드 노트", act: "notesToggle" },
        { k: "big", i: "📖", t: "읽기용 보기", act: "readingView" },
      ] },
      { name: "마스터 보기", items: [
        { k: "big", i: "▥", t: "슬라이드 마스터", act: "masterSlide" },
        { k: "wide", i: "📄", t: "유인물 마스터", act: "masterHandout" },
        { k: "br" },
        { k: "wide", i: "🗒", t: "슬라이드 노트 마스터", act: "masterNotes" },
      ] },
      { name: "표시", items: [
        { k: "wide", i: "📏", t: "눈금자", act: "ruler" },
        { k: "br" },
        { k: "wide", i: "▦", t: "눈금선", act: "gridLines" },
        { k: "br" },
        { k: "wide", i: "┼", t: "안내선", act: "grid" },
        { k: "br" },
        { k: "wide", i: "🗒", t: "슬라이드 노트", act: "notesToggle" },
        { k: "br" },
        { k: "wide", i: "⚙", t: "눈금 설정...", act: "gridSet" },
      ] },
      { name: "확대/축소", items: [
        { k: "big", i: "🔍", t: "확대/축소...", act: "zoomAsk" },
        { k: "wide", i: "⬜", t: "창에 맞춤", act: "fitWin" },
      ] },
      { name: "컬러/회색조", items: [
        { k: "big", i: "🎨", t: "컬러", act: "viewColor", menu: "pptColor", split: true },
        { k: "wide", i: "◐", t: "회색조", act: "viewGray" },
        { k: "br" },
        { k: "wide", i: "◼", t: "흑백", act: "viewBW" },
      ] },
      { name: "창", items: [
        { k: "wide", i: "🗗", t: "새 창", act: "newWindow" },
        { k: "br" },
        { k: "wide", i: "⊞", t: "모두 정렬", act: "arrTile" },
        { k: "br" },
        { k: "wide", i: "▧", t: "계단식", act: "arrCascade" },
        { k: "br" },
        { k: "wide", i: "↔", t: "분할줄 이동", act: "moveSplit" },
        { k: "br" },
        { k: "wide", i: "🔄", t: "창 전환", act: "switchWin" },
      ] },
      { name: "매크로", items: [
        { k: "big", i: "▶", t: "매크로", act: "macro" },
      ] },
    ] },
];

export default PPT_RIBBON;
