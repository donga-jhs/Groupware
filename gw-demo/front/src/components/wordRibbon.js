/**
 * 워드 리본.
 *
 * 엑셀 리본에서 갈라 쓰지 않는다. 워드와 엑셀은 다루는 것이 달라서
 * (엑셀은 칸, 워드는 문단) 묶음 이름부터 단추 차례까지 같을 수가 없다.
 *
 * 탭·묶음·단추의 차례와 이름은 **한국어판 워드 화면 그대로** 적었다.
 * 워드를 오래 쓴 사람은 「홈 › 셋째 묶음이 단락」, 「단락 둘째 줄 넷째가 양쪽 맞춤」 처럼
 * 자리로 기억한다. 차례를 바꾸면 기능이 다 있어도 손이 헤맨다.
 *
 *   k  : "b" 단추 · "big" 큰 단추 · "wide" 옆으로 긴 단추 · "br" 줄 바꿈
 *        "font" 글꼴 고르기 · "size" 크기 · "ink" 글자색 · "hl" 형광펜
 *        "wordStyles" 스타일 갤러리(표준·제목 1·제목 2…)
 *   act : 있으면 도는 기능, 없으면 아직 안 만든 것(흐리게 보이고 누르면 알려 준다)
 */

export const WORD_RIBBON = [
  { tab: "파일",
    groups: [
      { name: "문서", items: [
        { k: "big", i: "💾", t: "저장", act: "save" },
        { k: "big", i: "🖨", t: "인쇄", act: "print" },
        { k: "big", i: "✖", t: "닫기", act: "close" },
      ] },
      { name: "정보", items: [
        { k: "big", i: "🔒", t: "문서 보호", act: "protectDoc" },
        { k: "big", i: "🔍", t: "문서 검사", act: "docCheckInfo" },
      ] },
    ] },

  /* ── 홈 ──
   * 묶음 차례 클립보드 › 글꼴 › 단락 › 스타일 › 편집 은 바꾸지 않는다.
   * 글꼴·단락 묶음은 워드가 두 줄로 나누는 자리까지 그대로 뒀다.
   */
  { tab: "홈",
    groups: [
      { name: "클립보드", items: [
        { k: "big", i: "📋", t: "붙여넣기", act: "paste", menu: "pasteWord" },
        { k: "wide", i: "✂", t: "잘라내기", act: "cut" },
        { k: "br" },
        { k: "wide", i: "⧉", t: "복사", act: "copy" },
        { k: "br" },
        { k: "wide", i: "🖌", t: "서식 복사", act: "painter" },
      ] },
      { name: "글꼴", items: [
        { k: "font" }, { k: "size" },
        { k: "b", i: "가˄", t: "글꼴 크기 크게", act: "grow" },
        { k: "b", i: "가˅", t: "글꼴 크기 작게", act: "shrink" },
        { k: "b", i: "Aa", t: "대/소문자 바꾸기", act: "changeCase", menu: "changeCase" },
        { k: "b", i: "⌫", t: "모든 서식 지우기", act: "clearFmt" },
        { k: "b", i: "내천", t: "윗주 달기", act: "ruby" },
        { k: "b", i: "가⬚", t: "문자 테두리", act: "charBorder" },
        { k: "br" },
        { k: "b", i: "가", bold: true, t: "굵게", act: "bold" },
        { k: "b", i: "가", italic: true, t: "기울임꼴", act: "italic" },
        { k: "b", i: "가", under: true, t: "밑줄", act: "underline" },
        { k: "b", i: "S", t: "취소선", act: "strike" },
        { k: "b", i: "X₂", t: "아래 첨자", act: "subText" },
        { k: "b", i: "X²", t: "위 첨자", act: "supText" },
        { k: "b", i: "A✒", t: "문자 간격", menu: "charSpacing" },
        { k: "hl" }, { k: "ink" },
        { k: "b", i: "가▨", t: "문자 음영", act: "charShade" },
        { k: "b", i: "㉮", t: "문자 괄호 넣기", act: "charEnclose" },
      ] },
      { name: "단락", items: [
        { k: "b", i: "•≡", t: "글머리 기호", menu: "bullet" },
        { k: "b", i: "1≡", t: "번호 매기기", menu: "numbering" },
        { k: "b", i: "⊞≡", t: "다단계 목록", menu: "multilevel" },
        { k: "b", i: "⇤", t: "들여쓰기 줄임", act: "indentDec" },
        { k: "b", i: "⇥", t: "들여쓰기 늘림", act: "indentInc" },
        { k: "b", i: "⇄", t: "텍스트 방향", menu: "textDir" },
        { k: "b", i: "↓가", t: "정렬", menu: "sortPara" },
        { k: "b", i: "¶", t: "편집 기호 표시/숨기기", act: "showMarks" },
        { k: "br" },
        { k: "b", i: "≡", t: "왼쪽 맞춤", act: "alignL" },
        { k: "b", i: "≣", t: "가운데 맞춤", act: "alignC" },
        { k: "b", i: "≡", t: "오른쪽 맞춤", act: "alignR" },
        { k: "b", i: "☰", t: "양쪽 맞춤", act: "alignJ" },
        { k: "b", i: "▤", t: "균등 분할", act: "alignD" },
        { k: "b", i: "↕≡", t: "줄 간격", act: "lineSpace", menu: "lineSpace" },
        { k: "b", i: "▨", t: "음영", menu: "shading" },
        { k: "b", i: "⊞", t: "테두리", menu: "paraBorder" },
      ] },
      { name: "스타일", items: [
        { k: "wordStyles" },
      ] },
      { name: "편집", items: [
        { k: "wide", i: "🔍", t: "찾기", act: "find" },
        { k: "br" },
        { k: "wide", i: "⇄", t: "바꾸기", act: "find" },
        { k: "br" },
        { k: "wide", i: "⬚", t: "선택", menu: "selectWord" },
      ] },
      { name: "Adobe Acrobat", items: [
        { k: "big", i: "📕", t: "PDF 만들기", act: "pdfMake" },
      ] },
      { name: "추가 기능", items: [
        { k: "big", i: "🧩", t: "추가 기능", act: "addIns" },
      ] },
    ] },

  { tab: "삽입",
    groups: [
      { name: "페이지", items: [
        { k: "big", i: "📘", t: "표지", act: "coverPage", menu: "coverPage" },
        { k: "big", i: "⬜", t: "새 페이지", act: "blankPage" },
        { k: "big", i: "⤓", t: "페이지 나누기", act: "pageBreak" },
      ] },
      { name: "표", items: [
        { k: "big", i: "▦", t: "표", menu: "tableWord" },
      ] },
      { name: "일러스트레이션", items: [
        { k: "big", i: "🖼", t: "그림", act: "picture" },
        { k: "big", i: "⬟", t: "도형", act: "shape", menu: "wordShape" },
        { k: "big", i: "★", t: "아이콘", act: "iconPick" },
        { k: "big", i: "🧊", t: "3D 모델", act: "model3d" },
        { k: "big", i: "🗂", t: "SmartArt", act: "smartArt" },
        { k: "big", i: "📊", t: "차트", act: "chartWord" },
        { k: "big", i: "📷", t: "스크린샷", act: "screenshot" },
      ] },
      { name: "미디어", items: [
        { k: "big", i: "🎬", t: "온라인 비디오", act: "onlineVideo" },
      ] },
      { name: "링크", items: [
        { k: "big", i: "🔗", t: "링크", act: "link" },
        { k: "big", i: "🔖", t: "책갈피", act: "bookmark" },
        { k: "big", i: "↔", t: "상호 참조", act: "crossRef" },
      ] },
      { name: "메모", items: [
        { k: "big", i: "💬", t: "메모", act: "note" },
      ] },
      { name: "머리글/바닥글", items: [
        { k: "big", i: "▔", t: "머리글", act: "headFoot" },
        { k: "big", i: "▁", t: "바닥글", act: "headFoot" },
        { k: "big", i: "#", t: "페이지 번호", menu: "pageNo" },
      ] },
      { name: "텍스트", items: [
        { k: "big", i: "가⬚", t: "텍스트 상자", act: "textBox" },
        { k: "big", i: "📄", t: "빠른 문서 요소", menu: "quickParts" },
        { k: "big", i: "🅰", t: "WordArt", act: "wordArt" },
        { k: "big", i: "가┆", t: "단락의 첫 문자 장식", act: "dropCap" },
        { k: "wide", i: "✒", t: "서명란", act: "signLine" },
        { k: "br" },
        { k: "wide", i: "📅", t: "날짜 및 시간", act: "dateTime" },
        { k: "br" },
        { k: "wide", i: "⬛", t: "개체", act: "objectIns" },
      ] },
      { name: "기호", items: [
        { k: "big", i: "π", t: "수식", menu: "equation" },
        { k: "big", i: "Ω", t: "기호", act: "symbol" },
      ] },
    ] },

  /* 디자인 — 문서 전체의 모양. 엑셀에는 없는 탭이다 */
  { tab: "디자인",
    groups: [
      { name: "문서 서식", items: [
        { k: "big", i: "🎨", t: "테마", menu: "themeWord" },
        { k: "styleSet" },
        { k: "big", i: "🖍", t: "색", menu: "themeColorWord" },
        { k: "big", i: "가", t: "글꼴", menu: "themeFontWord" },
        { k: "wide", i: "↕", t: "단락 간격", menu: "paraSpacing" },
        { k: "br" },
        { k: "wide", i: "✨", t: "효과", menu: "themeEffectWord" },
        { k: "br" },
        { k: "wide", i: "✓", t: "기본값으로 설정", act: "setDefault" },
      ] },
      { name: "페이지 배경", items: [
        { k: "big", i: "💧", t: "워터마크", act: "watermark", menu: "watermark" },
        { k: "big", i: "🎨", t: "페이지 색", menu: "pageColor" },
        { k: "big", i: "▣", t: "페이지 테두리", act: "pageBorder" },
      ] },
    ] },

  /* 레이아웃 — 엑셀의 「페이지 레이아웃」과 이름도 내용도 다르다 */
  { tab: "레이아웃",
    groups: [
      { name: "페이지 설정", items: [
        { k: "big", i: "⇵가", t: "텍스트 방향", menu: "textDir" },
        { k: "big", i: "⬓", t: "여백", act: "margin", menu: "margin" },
        { k: "big", i: "⬔", t: "용지 방향", act: "portrait", menu: "orientPage" },
        { k: "big", i: "📄", t: "크기", act: "paper", menu: "paper" },
        { k: "big", i: "⫼", t: "단", menu: "columns" },
        { k: "wide", i: "⤓", t: "나누기", act: "pageBreak", menu: "pageBreak" },
        { k: "br" },
        { k: "wide", i: "1₂", t: "줄 번호", menu: "lineNo" },
        { k: "br" },
        { k: "wide", i: "-", t: "하이픈 넣기", menu: "hyphen" },
      ] },
      { name: "원고지", items: [
        { k: "big", i: "▦", t: "원고지 설정", act: "manuscript" },
      ] },
      /* 워드는 여기를 단추가 아니라 숫자 칸으로 둔다. 들여쓰기 왼쪽·오른쪽, 간격 앞·뒤 */
      { name: "단락", items: [
        { k: "head", t: "들여쓰기" },
        { k: "num", i: "⇥", t: "왼쪽", field: "indent", unit: "글자" },
        { k: "br" },
        { k: "num", i: "⇤", t: "오른쪽", field: "indentRight", unit: "글자" },
        { k: "head", t: "간격" },
        { k: "num", i: "⤒", t: "앞", field: "spaceBefore", unit: "pt" },
        { k: "br" },
        { k: "num", i: "⤓", t: "뒤", field: "spaceAfter", unit: "pt" },
      ] },
      { name: "정렬", items: [
        { k: "big", i: "⌗", t: "위치", act: "objPos", menu: "objPos" },
        { k: "big", i: "⤻", t: "텍스트 줄 바꿈", act: "wrapText", menu: "wrapText" },
        { k: "big", i: "⬆", t: "앞으로 가져오기", act: "objFwd2" },
        { k: "big", i: "⬇", t: "뒤로 보내기", act: "objFwd2" },
        { k: "big", i: "⬚", t: "선택 창", act: "selPane" },
        { k: "wide", i: "⊨", t: "맞춤", act: "objAlign2" },
        { k: "br" },
        { k: "wide", i: "⧉", t: "그룹화", act: "objAlign2" },
        { k: "br" },
        { k: "wide", i: "↻", t: "회전", act: "objAlign2" },
      ] },
    ] },

  { tab: "참조",
    groups: [
      { name: "목차", items: [
        { k: "big", i: "📑", t: "목차", act: "toc", menu: "toc" },
        { k: "wide", i: "➕", t: "텍스트 추가", act: "tocAdd", menu: "tocAdd" },
        { k: "br" },
        { k: "wide", i: "⟳", t: "목차 업데이트", act: "tocUpdate" },
      ] },
      { name: "각주", items: [
        { k: "big", i: "가¹", t: "각주 삽입", act: "footnote" },
        { k: "wide", i: "📝", t: "미주 삽입", act: "endnote" },
        { k: "br" },
        { k: "wide", i: "⇣", t: "다음 각주", act: "footnoteNext" },
        { k: "br" },
        { k: "wide", i: "👁", t: "각주/미주 표시", act: "notesShow" },
      ] },
      { name: "리서치", items: [
        { k: "big", i: "🔎", t: "검색", act: "research" },
      ] },
      { name: "인용 및 참고 문헌", items: [
        { k: "big", i: "❝", t: "인용 삽입", menu: "citation" },
        { k: "wide", i: "📚", t: "출처 관리", act: "sources" },
        { k: "br" },
        { k: "wide", i: "Aa", t: "스타일: APA", act: "styleAPA" },
        { k: "br" },
        { k: "wide", i: "📖", t: "참고 문헌", act: "biblio", menu: "biblio" },
      ] },
      { name: "캡션", items: [
        { k: "big", i: "🏷", t: "캡션 삽입", act: "caption" },
        { k: "wide", i: "🖼", t: "그림 목차 삽입", act: "figTable" },
        { k: "br" },
        { k: "wide", i: "⟳", t: "목차 업데이트", act: "tocUpdate2" },
        { k: "br" },
        { k: "wide", i: "🔗", t: "상호 참조", act: "crossRef" },
      ] },
      { name: "색인", items: [
        { k: "big", i: "🔖", t: "항목 표시", act: "indexMark" },
        { k: "wide", i: "📋", t: "색인 삽입", act: "indexInsert" },
        { k: "br" },
        { k: "wide", i: "⟳", t: "색인 업데이트", act: "tocUpdate2" },
      ] },
      { name: "관련 근거 목차", items: [
        { k: "big", i: "⚖", t: "인용 표시", act: "toaMark" },
        { k: "wide", i: "📋", t: "관련 근거 목차 삽입", act: "toaMark" },
        { k: "br" },
        { k: "wide", i: "⟳", t: "목차 업데이트", act: "tocUpdate2" },
      ] },
    ] },

  { tab: "편지",
    groups: [
      { name: "만들기", items: [
        { k: "big", i: "✉", t: "봉투", act: "envelope" },
        { k: "big", i: "🏷", t: "레이블", act: "labels" },
      ] },
      { name: "편지 병합 시작", items: [
        { k: "big", i: "📨", t: "편지 병합 시작", act: "mergeStart", menu: "mergeStart" },
        { k: "big", i: "👥", t: "받는 사람 선택", act: "mergePick" },
        { k: "wide", i: "✎", t: "받는 사람 목록 편집", act: "mergeEdit" },
      ] },
      { name: "필드 쓰기 및 삽입", items: [
        { k: "wide", i: "🔤", t: "병합 필드 삽입", act: "mergeField" },
        { k: "br" },
        { k: "wide", i: "👤", t: "인사말 포함", act: "mergeGreeting" },
        { k: "br" },
        { k: "wide", i: "🏠", t: "주소 블록", act: "mergeAddress" },
      ] },
      { name: "결과 미리 보기", items: [
        { k: "big", i: "👁", t: "결과 미리 보기", act: "mergePreview" },
        { k: "wide", i: "⚠", t: "오류 확인", act: "mergeCheck" },
      ] },
      { name: "마침", items: [
        { k: "big", i: "✔", t: "완료 및 병합", act: "mergeFinish" },
      ] },
    ] },

  { tab: "검토",
    groups: [
      { name: "언어 교정", items: [
        { k: "big", i: "✓가", t: "맞춤법 및 문법 검사", act: "docCheck" },
        { k: "big", i: "📕", t: "동의어 사전", act: "thesaurus" },
        { k: "big", i: "123", t: "단어 개수", act: "stats" },
      ] },
      { name: "음성", items: [
        { k: "big", i: "🔊", t: "소리내어 읽기", act: "readAloud" },
      ] },
      { name: "접근성", items: [
        { k: "big", i: "♿", t: "접근성 검사", act: "accessCheck" },
      ] },
      { name: "언어", items: [
        { k: "big", i: "🌐", t: "번역", menu: "translate" },
        { k: "big", i: "가A", t: "언어", menu: "language" },
        { k: "big", i: "漢", t: "한글/한자 변환", act: "hanja" },
      ] },
      { name: "메모", items: [
        { k: "big", i: "💬", t: "새 메모", act: "note" },
        { k: "big", i: "🗑", t: "삭제", act: "noteDel" },
        { k: "wide", i: "⇡", t: "이전", act: "notePrev" },
        { k: "br" },
        { k: "wide", i: "⇣", t: "다음", act: "noteNext" },
        { k: "big", i: "👁", t: "메모 표시", act: "notesShow" },
      ] },
      { name: "추적", items: [
        { k: "big", i: "✍", t: "변경 내용 추적", act: "trackChanges" },
        { k: "big", i: "📘", t: "입력 사전 업데이트", act: "imeDict" },
        { k: "wide", i: "📝", t: "고친 자국 남기기", act: "markChanges" },
        { k: "br" },
        { k: "wide", i: "👁", t: "변경 내용 표시", act: "trackShow" },
        { k: "br" },
        { k: "wide", i: "📋", t: "검토 창", act: "trackPane" },
      ] },
      { name: "변경 내용", items: [
        { k: "big", i: "✔", t: "적용", act: "trackAccept" },
        { k: "big", i: "✖", t: "적용 안 함", act: "trackReject" },
        { k: "wide", i: "⇡", t: "이전", act: "trackPrev" },
        { k: "br" },
        { k: "wide", i: "⇣", t: "다음", act: "trackNext" },
      ] },
      { name: "비교", items: [
        { k: "big", i: "⚖", t: "비교", act: "compareDoc" },
      ] },
      { name: "보호", items: [
        { k: "big", i: "🚫", t: "작성자 차단", act: "blockAuthors" },
        { k: "big", i: "✎", t: "편집 제한", act: "protectDoc" },
      ] },
      { name: "잉크", items: [
        { k: "big", i: "🖊", t: "잉크 숨기기", act: "inkHide" },
      ] },
    ] },

  { tab: "보기",
    groups: [
      { name: "보기", items: [
        { k: "big", i: "📖", t: "읽기 모드", act: "view읽기 모드" },
        { k: "big", i: "📄", t: "인쇄 모양", act: "view인쇄 모양" },
        { k: "big", i: "🌐", t: "웹 모양", act: "view웹 모양" },
        { k: "wide", i: "☰", t: "개요", act: "view개요" },
        { k: "br" },
        { k: "wide", i: "✎", t: "초안", act: "view초안" },
      ] },
      { name: "몰입형", items: [
        { k: "big", i: "⬛", t: "포커스", act: "focusView" },
        { k: "big", i: "🔉", t: "몰입형 리더", act: "immersive" },
      ] },
      { name: "페이지 이동", items: [
        { k: "big", i: "⇕", t: "세로", act: "pageVertical" },
        { k: "big", i: "⇔", t: "나란히", act: "pageSide" },
      ] },
      { name: "표시", items: [
        { k: "wide", i: "📏", t: "눈금자", act: "ruler" },
        { k: "br" },
        { k: "wide", i: "▦", t: "눈금선", act: "gridlines" },
        { k: "br" },
        { k: "wide", i: "🧭", t: "탐색 창", act: "panel" },
      ] },
      { name: "확대/축소", items: [
        { k: "big", i: "🔍", t: "확대/축소", act: "zoomAsk" },
        { k: "big", i: "💯", t: "100%", act: "zoom100" },
        { k: "wide", i: "📄", t: "한 페이지", act: "zoomOnePage" },
        { k: "br" },
        { k: "wide", i: "📑", t: "여러 페이지", act: "zoomManyPages" },
        { k: "br" },
        { k: "wide", i: "↔", t: "페이지 너비", act: "zoomPageWidth" },
      ] },
      { name: "창", items: [
        { k: "big", i: "🗗", t: "새 창", act: "newWindow" },
        { k: "big", i: "▤", t: "모두 정렬", menu: "arrange" },
        { k: "big", i: "⊟", t: "나누기", act: "splitWin" },
        { k: "wide", i: "⧉", t: "나란히 보기", act: "sideBySide" },
        { k: "br" },
        { k: "wide", i: "⇅", t: "동시 스크롤", act: "syncScroll" },
        { k: "br" },
        { k: "wide", i: "⌗", t: "창 위치 다시 정렬", act: "resetWin" },
        { k: "big", i: "🔀", t: "창 전환", menu: "switchWinWord" },
      ] },
      { name: "매크로", items: [
        { k: "big", i: "⚙", t: "매크로", act: "macro", menu: "macroMenu" },
      ] },
      { name: "SharePoint", items: [
        { k: "big", i: "📋", t: "속성", act: "spProps" },
      ] },
    ] },

  { tab: "도움말",
    groups: [
      { name: "도움말", items: [
        { k: "big", i: "❓", t: "도움말", act: "help" },
        { k: "big", i: "💡", t: "새로운 기능", act: "whatsNew" },
      ] },
    ] },

  { tab: "Acrobat",
    groups: [
      { name: "Adobe Acrobat", items: [
        { k: "big", i: "📕", t: "PDF 만들기", act: "pdfMake" },
        { k: "big", i: "🔗", t: "PDF 생성 및 링크 공유", act: "pdfMake" },
      ] },
    ] },
];

/* ── 표 안에 있을 때만 붙는 탭 두 개 ──
 * 엑셀의 「테이블 디자인」과 이름은 같지만 안이 전혀 다르다. 워드 표에는
 * 피벗도 슬라이서도 없고, 대신 셀 병합·셀 여백·머리글 행 반복이 있다.
 */
export const WORD_TABLE_DESIGN = { tab: "테이블 디자인",
  groups: [
    { name: "표 스타일 옵션", items: [
      { k: "chk", t: "머리글 행", opt: "headerRow", act: "look:headerRow" },
      { k: "chk", t: "첫째 열", opt: "firstCol", act: "look:firstCol" },
      { k: "br" },
      { k: "chk", t: "요약 행", opt: "totalRow", act: "look:totalRow" },
      { k: "chk", t: "마지막 열", opt: "lastCol", act: "look:lastCol" },
      { k: "br" },
      { k: "chk", t: "줄무늬 행", opt: "bandRow", act: "look:bandRow" },
      { k: "chk", t: "줄무늬 열", opt: "bandCol", act: "look:bandCol" },
    ] },
    { name: "표 스타일", items: [
      { k: "wordTblGal" },
      { k: "big", i: "▨", t: "음영", menu: "tblShading" },
    ] },
    { name: "테두리", items: [
      { k: "wide", i: "━", t: "테두리 스타일", menu: "bdStyleWord" },
      { k: "br" },
      { k: "wide", i: "┅", t: "선 종류", menu: "bdKind" },
      { k: "br" },
      { k: "wide", i: "½", t: "선 두께", menu: "bdWeight" },
      { k: "big", i: "✒", t: "펜 색", menu: "bdColor" },
      { k: "big", i: "⊞", t: "테두리", act: "tblBorderBtn" },
      { k: "big", i: "🖌", t: "테두리 복사", act: "tblBorderCopy" },
    ] },
  ] };

export const WORD_TABLE_LAYOUT = { tab: "표 레이아웃",
  groups: [
    { name: "표", items: [
      { k: "big", i: "⬚", t: "선택", menu: "tblSelect" },
      { k: "big", i: "▦", t: "눈금선 보기", act: "tblGridShow" },
      { k: "big", i: "⚙", t: "속성", act: "tblProps" },
    ] },
    { name: "그리기", items: [
      { k: "big", i: "✎", t: "표 그리기", act: "tblDraw" },
      { k: "big", i: "⌫", t: "지우개", act: "tblErase" },
    ] },
    { name: "행 및 열", items: [
      { k: "big", i: "✖", t: "삭제", menu: "tblDelete" },
      { k: "big", i: "⬆", t: "위에 삽입", act: "tblRowAbove" },
      { k: "big", i: "⬇", t: "아래에 삽입", act: "tblRowBelow" },
      { k: "big", i: "⬅", t: "왼쪽에 삽입", act: "tblColLeft" },
      { k: "big", i: "➡", t: "오른쪽에 삽입", act: "tblColRight" },
    ] },
    { name: "병합", items: [
      { k: "wide", i: "⿴", t: "셀 병합", act: "tblMerge" },
      { k: "br" },
      { k: "wide", i: "⿻", t: "셀 분할", act: "tblSplit" },
      { k: "br" },
      { k: "wide", i: "⊟", t: "표 분할", act: "tblSplitTable" },
    ] },
    { name: "셀 크기", items: [
      { k: "big", i: "⤢", t: "자동 맞춤", menu: "tblAutoFit" },
      { k: "wide", i: "↕", t: "높이", act: "tblRowHeight" },
      { k: "br" },
      { k: "wide", i: "↔", t: "너비", act: "tblColWidth" },
      { k: "wide", i: "≡", t: "행 높이를 같게", act: "tblEvenRows" },
      { k: "br" },
      { k: "wide", i: "⫼", t: "열 너비를 같게", act: "tblEvenCols" },
    ] },
    { name: "맞춤", items: [
      { k: "b", i: "⬔", t: "위쪽 왼쪽 맞춤", act: "cellTL" },
      { k: "b", i: "⬒", t: "위쪽 가운데 맞춤", act: "cellTC" },
      { k: "b", i: "⬓", t: "위쪽 오른쪽 맞춤", act: "cellTR" },
      { k: "big", i: "가→", t: "텍스트 방향 변경", act: "tblTextDir" },
      { k: "br" },
      { k: "b", i: "◧", t: "가운데 왼쪽 맞춤", act: "cellML" },
      { k: "b", i: "▣", t: "가운데 맞춤", act: "cellMC" },
      { k: "b", i: "◨", t: "가운데 오른쪽 맞춤", act: "cellMR" },
      { k: "big", i: "⬚", t: "셀 여백", act: "tblCellMargin" },
      { k: "br" },
      { k: "b", i: "⬕", t: "아래쪽 왼쪽 맞춤", act: "cellBL" },
      { k: "b", i: "⬖", t: "아래쪽 가운데 맞춤", act: "cellBC" },
      { k: "b", i: "⬗", t: "아래쪽 오른쪽 맞춤", act: "cellBR" },
    ] },
    { name: "데이터", items: [
      { k: "big", i: "⇅", t: "정렬", act: "tblSortAsc" },
      { k: "big", i: "▤", t: "페이지마다 머리글 행 반복", act: "tblHeaderRepeat" },
      { k: "big", i: "가", t: "텍스트로 변환", act: "tblToText" },
      { k: "big", i: "fx", t: "수식", act: "tblSum" },
    ] },
  ] };

/**
 * 워드에만 있는 펼침 메뉴. 공용 메뉴(붙여넣기·그림·도형·테마 …)는 excelRibbon 에 있다.
 */
export const WORD_MENUS = { /* 홈 › 클립보드 › 붙여넣기.
     엑셀 메뉴(수식·원본 열 너비·행/열 바꿈)는 워드에 없는 것들이라 따로 둔다. */
  pasteWord: [
    { head: "붙여넣기 옵션" },
    { i: "📋", t: "원본 서식 유지", act: "pasteAll" },
    { i: "🎨", t: "서식 병합", act: "pasteFormats" },
    { i: "🖼", t: "그림", act: "pastePic" },
    { i: "가", t: "텍스트만 유지", act: "pasteValues" },
    { sep: true },
    { i: "⚙", t: "선택하여 붙여넣기…", act: "pasteSpecial" },
    { i: "📋", t: "기본 붙여넣기 설정…", act: "pasteDefault" },
  ],

  /* 보기 › 창 › 창 전환 — 엑셀 메뉴를 쓰면 시트를 넘기려 든다. 워드에는 시트가 없다 */
  switchWinWord: [
    { i: "🗗", t: "1 이 문서", act: "spProps" },
  ],

  /* 삽입 › 일러스트레이션 › 도형 */
  wordShape: [
    { head: "기본 도형" },
    { i: "▭", t: "직사각형", act: "wshp:rect" },
    { i: "◯", t: "타원", act: "wshp:oval" },
    { i: "▢", t: "사각형: 둥근 모서리", act: "wshp:round" },
    { i: "─", t: "선", act: "wshp:line" },
  ],

  /* 홈 › 글꼴 › 대/소문자 바꾸기 */
  changeCase: [
    { i: "Aa", t: "문장의 첫 글자를 대문자로", act: "case:sentence" },
    { i: "aa", t: "소문자", act: "case:lower" },
    { i: "AA", t: "대문자", act: "case:upper" },
    { i: "Aa", t: "각 단어의 첫 글자를 대문자로", act: "case:title" },
    { i: "aA", t: "대/소문자 바꾸기", act: "case:toggle" },
  ],
  /* 홈 › 단락 › 줄 간격 */
  lineSpace: [
    { i: "1", t: "1.0", act: "ls:1" },
    { i: "1", t: "1.15", act: "ls:1.15" },
    { i: "1", t: "1.5", act: "ls:1.5" },
    { i: "2", t: "2.0", act: "ls:2" },
    { i: "2", t: "2.5", act: "ls:2.5" },
    { i: "3", t: "3.0", act: "ls:3" },
    { sep: true },
    { i: "⤒", t: "단락 앞에 공백 추가", act: "sp:before" },
    { i: "⤓", t: "단락 뒤에 공백 추가", act: "sp:after" },
  ],
  bullet: [
    { head: "글머리 기호" },
    { i: "•", t: "채운 둥근 글머리 기호", act: "bul:•" },
    { i: "◦", t: "빈 둥근 글머리 기호", act: "bul:◦" },
    { i: "▪", t: "채운 사각 글머리 기호", act: "bul:▪" },
    { i: "–", t: "줄표", act: "bul:–" },
    { sep: true },
    { i: "✖", t: "없음", act: "bul:none" },
  ],
  numbering: [
    { head: "번호 매기기" },
    { i: "1.", t: "1. 2. 3.", act: "num:1." },
    { i: "1)", t: "1) 2) 3)", act: "num:1)" },
    { i: "가.", t: "가. 나. 다.", act: "num:가." },
    { i: "Ⅰ.", t: "Ⅰ. Ⅱ. Ⅲ.", act: "num:Ⅰ." },
    { i: "a.", t: "a. b. c.", act: "num:a." },
    { sep: true },
    { i: "✖", t: "없음", act: "num:none" },
  ],
  multilevel: [
    { head: "단계 고르기" },
    { i: "1", t: "1단계  (1.)", act: "ml:0" },
    { i: "1.1", t: "2단계  (1.1.)", act: "ml:1" },
    { i: "1.1.1", t: "3단계  (1.1.1.)", act: "ml:2" },
    { sep: true },
    { i: "✖", t: "목록 없음", act: "num:none" },
  ],
  /* 홈 › 단락 › 텍스트 방향(한국어판 고유) */
  textDir: [
    { i: "→", t: "가로", act: "dir:h" },
    { i: "↓", t: "세로", act: "dir:v" },
    { sep: true },
    { i: "⚙", t: "텍스트 방향 옵션…", act: "textDirOpt" },
  ],
  /* 홈 › 단락 › 정렬(가나다 순) */
  sortPara: [
    { i: "↓가", t: "오름차순", act: "sortAscPara" },
    { i: "↑가", t: "내림차순", act: "sortDescPara" },
  ],
  shading: [
    { head: "음영" },
    { i: "▨", t: "노랑", act: "shd:yellow" },
    { i: "▨", t: "연한 파랑", act: "shd:blue" },
    { i: "▨", t: "연한 녹색", act: "shd:green" },
    { i: "▨", t: "연한 회색", act: "shd:gray" },
    { sep: true },
    { i: "⬜", t: "색 없음", act: "shd:none" },
  ],
  /* 홈 › 단락 › 테두리 — 문단 테두리. 표 테두리와 다른 것이다 */
  paraBorder: [
    { head: "테두리" },
    { i: "▁", t: "아래쪽 테두리", act: "pbd:bottom" },
    { i: "▔", t: "위쪽 테두리", act: "pbd:top" },
    { i: "▏", t: "왼쪽 테두리", act: "pbd:left" },
    { i: "▕", t: "오른쪽 테두리", act: "pbd:right" },
    { sep: true },
    { i: "▦", t: "모든 테두리", act: "pbd:all" },
    { i: "▣", t: "바깥쪽 테두리", act: "pbd:box" },
    { i: "⬜", t: "테두리 없음", act: "pbd:none" },
  ],
  selectWord: [
    { i: "⬚", t: "모두 선택", act: "selectAllWord" },
    { i: "⬟", t: "개체 선택", act: "selObject" },
    { i: "🖌", t: "비슷한 서식의 텍스트 선택", act: "selSimilar" },
    { sep: true },
    { i: "📋", t: "선택 창", act: "selPane" },
  ],
  coverPage: [
    { head: "기본 제공" },
    { i: "📄", t: "제목·회사·날짜", act: "coverPage" },
  ],
  /* 홈 › 글꼴 › 문자 간격 — 글자 사이를 벌리거나 좁힌다 */
  charSpacing: [
    { i: "⟨", t: "좁게", act: "cs:tight" },
    { i: "|", t: "보통", act: "cs:none" },
    { i: "⟩", t: "넓게", act: "cs:loose" },
    { i: "⟫", t: "아주 넓게", act: "cs:wider" },
  ],
  /* 삽입 › 텍스트 › 빠른 문서 요소 */
  quickParts: [
    { head: "자주 쓰는 토막" },
    { i: "✎", t: "결재란", act: "qp:sign" },
    { i: "📅", t: "오늘 날짜", act: "qp:date" },
    { i: "🏢", t: "회사 이름", act: "qp:company" },
  ],
  tableWord: [
    { head: "표 삽입" },
    { i: "▦", t: "표 삽입…", act: "tableInsWord" },
    { i: "✎", t: "표 그리기", act: "tableDraw" },
    { i: "가▦", t: "텍스트를 표로 변환…", act: "textToTable" },
    { i: "📗", t: "Excel 스프레드시트", act: "tableExcel" },
    { i: "⚡", t: "빠른 표", act: "quickTable" },
  ],
  pageNo: [
    { i: "▔", t: "페이지 위쪽", act: "pn:top" },
    { i: "▁", t: "페이지 아래쪽", act: "pn:bottom" },
    { i: "▕", t: "페이지 여백", act: "pn:margin" },
    { i: "⌖", t: "현재 위치", act: "pn:here" },
    { sep: true },
    { i: "⚙", t: "페이지 번호 서식…", act: "pageNumFormat" },
    { i: "✖", t: "페이지 번호 제거", act: "pn:off" },
  ],
  /* 디자인 › 문서 서식 › 단락 간격 — 문서 전체의 줄 간격을 한꺼번에 */
  paraSpacing: [
    { head: "기본 제공" },
    { i: "1", t: "줄 간격 없음", act: "ls:1" },
    { i: "1", t: "좁게", act: "ls:1.15" },
    { i: "1", t: "보통", act: "ls:1.5" },
    { i: "2", t: "느슨하게", act: "ls:2" },
    { i: "2", t: "두 배", act: "ls:2.5" },
    { sep: true },
    { i: "⚙", t: "사용자 지정 단락 간격…", act: "paraSpacingAsk" },
  ],
  /* 문서 테마. 글자 하나하나가 아니라 docx 의 테마 파일을 고치는 일이라 아직 못 한다 */
  themeWord: [
    { head: "Office" },
    { i: "🎨", t: "Office", act: "th:office" },
    { i: "🎨", t: "Office 2013 - 2022 테마", act: "th:m2013" },
    { i: "🎨", t: "줄무늬", act: "th:stripe" },
    { i: "🎨", t: "메트로폴리탄", act: "th:metro" },
    { sep: true },
    { i: "🔄", t: "테마 다시 설정", act: "themeReset" },
  ],
  themeColorWord: [
    { head: "Office" },
    { i: "▨", t: "Office", act: "tc2:office" },
    { i: "▨", t: "회색조", act: "tc2:gray" },
    { i: "▨", t: "파랑", act: "tc2:blue" },
    { i: "▨", t: "녹색", act: "tc2:green" },
    { i: "▨", t: "주황", act: "tc2:orange" },
    { sep: true },
    { i: "⚙", t: "색 사용자 지정…", act: "themeColorAsk" },
  ],
  themeFontWord: [
    { head: "Office" },
    { i: "가", t: "맑은 고딕 / 맑은 고딕", act: "df:malgun" },
    { i: "가", t: "돋움 / 돋움", act: "df:dotum" },
    { i: "가", t: "Cambria / Calibri", act: "df:cambria" },
    { i: "가", t: "Garamond / Garamond", act: "df:garamond" },
    { sep: true },
    { i: "⚙", t: "글꼴 사용자 지정…", act: "docFontAsk" },
  ],
  themeEffectWord: [
    { head: "Office" },
    { i: "✨", t: "Office", act: "themeEffectInfo" },
    { i: "✨", t: "반사", act: "themeEffectInfo" },
    { i: "✨", t: "광택", act: "themeEffectInfo" },
    { i: "✨", t: "낡은 질감", act: "themeEffectInfo" },
  ],
  watermark: [
    { head: "기밀" },
    { i: "💧", t: "대외비", act: "wm:대외비" },
    { i: "💧", t: "긴급", act: "wm:긴급" },
    { i: "💧", t: "초안", act: "wm:초안" },
    { sep: true },
    { i: "⚙", t: "사용자 지정 워터마크…", act: "watermark" },
  ],
  pageColor: [
    { head: "테마 색" },
    { i: "⬜", t: "색 없음", act: "pg:none" },
    { i: "▨", t: "연한 회색", act: "pg:gray" },
    { i: "▨", t: "연한 파랑", act: "pg:blue" },
    { i: "▨", t: "미색", act: "pg:cream" },
  ],
  columns: [
    { i: "▯", t: "하나", act: "col:one" },
    { i: "▯▯", t: "둘", act: "col:two" },
    { i: "▯▯▯", t: "셋", act: "col:three" },
    { i: "▌▯", t: "왼쪽", act: "col:left" },
    { i: "▯▌", t: "오른쪽", act: "col:right" },
    { sep: true },
    { i: "⚙", t: "기타 단…", act: "colMore" },
  ],
  lineNo: [
    { i: "✖", t: "없음", act: "ln:none" },
    { i: "1", t: "연속", act: "ln:cont" },
    { i: "1", t: "각 페이지마다 다시 시작", act: "ln:page" },
    { i: "1", t: "각 구역마다 다시 시작", act: "ln:sect" },
  ],
  hyphen: [
    { i: "✖", t: "없음", act: "hy:none" },
    { i: "-", t: "자동", act: "hy:auto" },
  ],
  objPos: [
    { head: "텍스트 줄 안" },
    { i: "⌗", t: "텍스트 줄 안", act: "pos:inline" },
    { head: "텍스트 배치" },
    { i: "◰", t: "왼쪽 위", act: "pos:topLeft" },
    { i: "▲", t: "가운데 위", act: "pos:topCenter" },
    { i: "◳", t: "오른쪽 위", act: "pos:topRight" },
  ],
  wrapText: [
    { i: "⌗", t: "텍스트 줄 안", act: "pos:inline" },
    { i: "▦", t: "정사각형", act: "wrap:square" },
    { i: "◇", t: "빽빽하게", act: "wrap:tight" },
    { i: "⬚", t: "투과하여", act: "wrap:through" },
    { i: "⇕", t: "위/아래", act: "wrap:topBottom" },
    { i: "▤", t: "텍스트 뒤", act: "wrap:behind" },
    { i: "▥", t: "텍스트 앞", act: "wrap:front" },
  ],
  /* 레이아웃 › 단락 › 간격 */
  spaceBefore: [
    { i: "0", t: "0 pt", act: "spb:0" },
    { i: "6", t: "6 pt", act: "spb:6" },
    { i: "12", t: "12 pt", act: "spb:12" },
    { i: "18", t: "18 pt", act: "spb:18" },
  ],
  spaceAfter: [
    { i: "0", t: "0 pt", act: "spa:0" },
    { i: "6", t: "6 pt", act: "spa:6" },
    { i: "12", t: "12 pt", act: "spa:12" },
    { i: "18", t: "18 pt", act: "spa:18" },
  ],
  translate: [
    { i: "가", t: "선택 영역 번역", act: "translate" },
    { i: "📄", t: "문서 번역", act: "translate" },
  ],
  language: [
    { i: "가", t: "언어 교정 언어 설정…", act: "langSet" },
    { i: "⚙", t: "언어 기본 설정…", act: "langSet" },
  ],
  /* 표 레이아웃 › 표 › 선택 */
  tblSelect: [
    { i: "⬚", t: "셀 선택", act: "tblSelCell" },
    { i: "▤", t: "열 선택", act: "tblSelCol" },
    { i: "▥", t: "행 선택", act: "tblSelRow" },
    { i: "▦", t: "표 선택", act: "tblSelAll" },
  ],
  tblDelete: [
    { i: "⬚", t: "셀 삭제…", act: "tblCellDel" },
    { i: "▤", t: "열 삭제", act: "tblColDel" },
    { i: "▥", t: "행 삭제", act: "tblRowDel" },
    { i: "▦", t: "표 삭제", act: "tblDel" },
  ],
  tblAutoFit: [
    { i: "⤢", t: "내용에 자동으로 맞춤", act: "fit:content" },
    { i: "↔", t: "창에 자동으로 맞춤", act: "fit:window" },
    { i: "⚙", t: "고정 열 너비", act: "fit:fixed" },
  ],
  tblShading: [
    { head: "표 스타일" },
    { i: "▦", t: "표 눈금", act: "ts:grid" },
    { i: "▨", t: "연한 음영", act: "ts:light" },
    { i: "▤", t: "연한 목록", act: "ts:list" },
    { i: "▥", t: "연한 눈금", act: "ts:grid1" },
  ],
  bdStyleWord: [
    { head: "테두리 샘플" },
    { i: "━", t: "실선 ½pt", act: "tbw:0.5" },
    { i: "━", t: "실선 1pt", act: "tbw:1" },
    { i: "┅", t: "점선 ½pt", act: "tbd:dotted" },
  ],
  bdKind: [
    { i: "━", t: "실선", act: "tbd:single" },
    { i: "┅", t: "점선", act: "tbd:dotted" },
    { i: "╍", t: "파선", act: "tbd:dashed" },
    { i: "═", t: "이중선", act: "tbd:double" },
    { sep: true },
    { i: "✖", t: "테두리 없음", act: "tbd:none" },
  ],
  bdWeight: [
    { i: "½", t: "½ pt", act: "tbw:0.5" },
    { i: "1", t: "1 pt", act: "tbw:1" },
    { i: "1½", t: "1½ pt", act: "tbw:1.5" },
    { i: "2¼", t: "2¼ pt", act: "tbw:2.25" },
    { i: "3", t: "3 pt", act: "tbw:3" },
  ],
  bdColor: [
    { head: "테마 색" },
    { i: "⬛", t: "검정", act: "tpc:black" },
    { i: "⬜", t: "흰색", act: "tpc:white" },
    { i: "▨", t: "회색", act: "tpc:gray" },
    { i: "▨", t: "파랑", act: "tc2:blue" },
  ] };
