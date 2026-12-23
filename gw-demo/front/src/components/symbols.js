/* 엑셀 「기호」 창에 쓰는 표 — 하위 집합·유니코드 이름·특수 문자
   이름은 유니코드 표준 이름(영문)을 그대로 쓴다. 표에 없는 글자는 규칙대로 지어낸다. */

/** 하위 집합 — 이름과 코드 범위(16진수) */
export const SUBSETS = [
  ["기본 라틴 문자", 0x0021, 0x007e],
  ["라틴어-1 추가", 0x00a1, 0x00ff],
  ["라틴어 확장-A", 0x0100, 0x017f],
  ["그리스어 및 콥트어", 0x0391, 0x03c9],
  ["키릴 자모", 0x0410, 0x044f],
  ["일반 문장 부호", 0x2010, 0x205e],
  ["통화 기호", 0x20a0, 0x20bf],
  ["문자꼴 기호", 0x2100, 0x214f],
  ["숫자 모양", 0x2150, 0x218b],
  ["화살표", 0x2190, 0x21ff],
  ["수학 연산자", 0x2200, 0x22ff],
  ["기타 기술 기호", 0x2300, 0x23ff],
  ["괄호 묶음 문자", 0x2460, 0x24ff],
  ["상자 그리기", 0x2500, 0x257f],
  ["블록 요소", 0x2580, 0x259f],
  ["도형 기호", 0x25a0, 0x25ff],
  ["기타 기호", 0x2600, 0x26ff],
  ["딩뱃", 0x2701, 0x27be],
  ["한중일 기호 및 구두점", 0x3000, 0x303f],
  ["한글 자모", 0x3131, 0x318e],
  ["한중일 호환용 문자", 0x3200, 0x327f],
  ["한글 음절", 0xac00, 0xafff],
  ["한중일 통합 한자", 0x4e00, 0x4fff],
  ["반자 및 전자 모양", 0xff01, 0xff5e],
];

/* 유니코드 이름 — 자주 쓰는 글자만 적어 둔다 */
const NAME = {
  0x0021: "Exclamation Mark", 0x0023: "Number Sign", 0x0024: "Dollar Sign", 0x0025: "Percent Sign",
  0x0026: "Ampersand", 0x002a: "Asterisk", 0x0040: "Commercial At", 0x005c: "Reverse Solidus",
  0x007c: "Vertical Line", 0x007e: "Tilde",
  0x00a1: "Inverted Exclamation Mark", 0x00a2: "Cent Sign", 0x00a3: "Pound Sign", 0x00a5: "Yen Sign",
  0x00a7: "Section Sign", 0x00a9: "Copyright Sign", 0x00ae: "Registered Sign", 0x00b0: "Degree Sign",
  0x00b1: "Plus-Minus Sign", 0x00b5: "Micro Sign", 0x00b6: "Pilcrow Sign", 0x00b7: "Middle Dot",
  0x00bc: "Vulgar Fraction One Quarter", 0x00bd: "Vulgar Fraction One Half", 0x00be: "Vulgar Fraction Three Quarters",
  0x00d7: "Multiplication Sign", 0x00f7: "Division Sign",
  0x2010: "Hyphen", 0x2013: "En Dash", 0x2014: "Em Dash", 0x2018: "Left Single Quotation Mark",
  0x2019: "Right Single Quotation Mark", 0x201c: "Left Double Quotation Mark", 0x201d: "Right Double Quotation Mark",
  0x2020: "Dagger", 0x2021: "Double Dagger", 0x2022: "Bullet", 0x2026: "Horizontal Ellipsis",
  0x2030: "Per Mille Sign", 0x2032: "Prime", 0x2033: "Double Prime", 0x203b: "Reference Mark",
  0x20a9: "Won Sign", 0x20ac: "Euro Sign", 0x20bd: "Ruble Sign", 0x20b9: "Indian Rupee Sign",
  0x2103: "Degree Celsius", 0x2109: "Degree Fahrenheit", 0x2116: "Numero Sign", 0x2122: "Trade Mark Sign",
  0x2126: "Ohm Sign", 0x212b: "Angstrom Sign", 0x2153: "Vulgar Fraction One Third",
  0x2160: "Roman Numeral One", 0x2161: "Roman Numeral Two", 0x2162: "Roman Numeral Three",
  0x2170: "Small Roman Numeral One", 0x2171: "Small Roman Numeral Two",
  0x2190: "Leftwards Arrow", 0x2191: "Upwards Arrow", 0x2192: "Rightwards Arrow", 0x2193: "Downwards Arrow",
  0x2194: "Left Right Arrow", 0x2195: "Up Down Arrow", 0x2196: "North West Arrow", 0x2197: "North East Arrow",
  0x2198: "South East Arrow", 0x2199: "South West Arrow",
  0x21d0: "Leftwards Double Arrow", 0x21d2: "Rightwards Double Arrow", 0x21d4: "Left Right Double Arrow",
  0x2200: "For All", 0x2202: "Partial Differential", 0x2203: "There Exists", 0x2205: "Empty Set",
  0x2206: "Increment", 0x2207: "Nabla", 0x2208: "Element Of", 0x220b: "Contains As Member",
  0x220f: "N-Ary Product", 0x2211: "N-Ary Summation", 0x2212: "Minus Sign", 0x221a: "Square Root",
  0x221d: "Proportional To", 0x221e: "Infinity", 0x2220: "Angle", 0x2225: "Parallel To",
  0x2227: "Logical And", 0x2228: "Logical Or", 0x2229: "Intersection", 0x222a: "Union",
  0x222b: "Integral", 0x222c: "Double Integral", 0x222e: "Contour Integral",
  0x2234: "Therefore", 0x2235: "Because", 0x223c: "Tilde Operator", 0x2248: "Almost Equal To",
  0x2260: "Not Equal To", 0x2261: "Identical To", 0x2264: "Less-Than Or Equal To", 0x2265: "Greater-Than Or Equal To",
  0x226a: "Much Less-Than", 0x226b: "Much Greater-Than", 0x2282: "Subset Of", 0x2283: "Superset Of",
  0x2286: "Subset Of Or Equal To", 0x2287: "Superset Of Or Equal To", 0x2299: "Circled Dot Operator",
  0x22a5: "Up Tack", 0x2312: "Arc",
  0x2460: "Circled Digit One", 0x2461: "Circled Digit Two", 0x2462: "Circled Digit Three",
  0x2463: "Circled Digit Four", 0x2464: "Circled Digit Five", 0x2465: "Circled Digit Six",
  0x2466: "Circled Digit Seven", 0x2467: "Circled Digit Eight", 0x2468: "Circled Digit Nine",
  0x2469: "Circled Number Ten", 0x2474: "Parenthesized Digit One",
  0x25a0: "Black Square", 0x25a1: "White Square", 0x25b2: "Black Up-Pointing Triangle",
  0x25b3: "White Up-Pointing Triangle", 0x25b6: "Black Right-Pointing Triangle",
  0x25bc: "Black Down-Pointing Triangle", 0x25c6: "Black Diamond", 0x25c7: "White Diamond",
  0x25cb: "White Circle", 0x25cf: "Black Circle", 0x25ce: "Bullseye",
  0x2600: "Black Sun With Rays", 0x2601: "Cloud", 0x260e: "Black Telephone", 0x2611: "Ballot Box With Check",
  0x2614: "Umbrella With Rain Drops", 0x2660: "Black Spade Suit", 0x2661: "White Heart Suit",
  0x2663: "Black Club Suit", 0x2665: "Black Heart Suit", 0x2666: "Black Diamond Suit",
  0x266a: "Eighth Note", 0x266b: "Beamed Eighth Notes", 0x2669: "Quarter Note",
  0x2680: "Die Face-1", 0x2690: "White Flag",
  0x2702: "Black Scissors", 0x2706: "Telephone Location Sign", 0x2708: "Airplane",
  0x270c: "Victory Hand", 0x2713: "Check Mark", 0x2714: "Heavy Check Mark", 0x2715: "Multiplication X",
  0x2717: "Ballot X", 0x2726: "Black Four Pointed Star", 0x2729: "Stress Outlined White Star",
  0x272a: "Circled White Star", 0x2731: "Heavy Asterisk", 0x273f: "Black Florette",
  0x3000: "Ideographic Space", 0x3001: "Ideographic Comma", 0x3002: "Ideographic Full Stop",
  0x300c: "Left Corner Bracket", 0x300d: "Right Corner Bracket", 0x300e: "Left White Corner Bracket",
  0x300f: "Right White Corner Bracket", 0x3010: "Left Black Lenticular Bracket",
  0x3011: "Right Black Lenticular Bracket", 0x3013: "Geta Mark", 0x301c: "Wave Dash",
  0x25fb: "White Medium Square", 0x2605: "Black Star", 0x2606: "White Star",
};

/* 한글 음절 이름 짓는 규칙 — 유니코드 표준대로 */
const L = ["G", "GG", "N", "D", "DD", "R", "M", "B", "BB", "S", "SS", "", "J", "JJ", "C", "K", "T", "P", "H"];
const V = ["A", "AE", "YA", "YAE", "EO", "E", "YEO", "YE", "O", "WA", "WAE", "OE", "YO", "U", "WEO", "WE", "WI", "YU", "EU", "YI", "I"];
const T = ["", "G", "GG", "GS", "N", "NJ", "NH", "D", "L", "LG", "LM", "LB", "LS", "LT", "LP", "LH", "M", "B", "BS", "S", "SS", "NG", "J", "C", "K", "T", "P", "H"];

/** 글자 하나의 유니코드 이름 */
export function nameOf(cp) {
  if (NAME[cp]) return NAME[cp];
  if (cp >= 0x0041 && cp <= 0x005a) return "Latin Capital Letter " + String.fromCodePoint(cp);
  if (cp >= 0x0061 && cp <= 0x007a) return "Latin Small Letter " + String.fromCodePoint(cp).toUpperCase();
  if (cp >= 0x0030 && cp <= 0x0039) return "Digit " + ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][cp - 0x30];
  if (cp >= 0xac00 && cp <= 0xd7a3) {
    const i = cp - 0xac00;
    return "Hangul Syllable " + L[Math.floor(i / 588)] + V[Math.floor((i % 588) / 28)] + T[i % 28];
  }
  if (cp >= 0x4e00 && cp <= 0x9fff) return "CJK Unified Ideograph-" + cp.toString(16).toUpperCase().padStart(4, "0");
  if (cp >= 0x3131 && cp <= 0x318e) return "Hangul Letter";
  if (cp >= 0x2500 && cp <= 0x257f) return "Box Drawings";
  if (cp >= 0x2580 && cp <= 0x259f) return "Block Element";
  if (cp >= 0xff01 && cp <= 0xff5e) return "Fullwidth " + (NAME[cp - 0xfee0] || String.fromCodePoint(cp - 0xfee0));
  return "U+" + cp.toString(16).toUpperCase().padStart(4, "0");
}

/** 특수 문자 탭 — 엑셀과 같은 차림 */
export const SPECIALS = [
  ["—", "엠 대시", "Alt+Ctrl+-"],
  ["–", "엔 대시", "Ctrl+-"],
  ["­", "소프트 하이픈", "Ctrl+-"],
  ["‑", "줄바꿈하지 않는 하이픈", "Ctrl+Shift+-"],
  [" ", "줄바꿈하지 않는 공백", "Ctrl+Shift+Space"],
  ["©", "저작권 기호", "Alt+Ctrl+C"],
  ["®", "등록 기호", "Alt+Ctrl+R"],
  ["™", "상표 기호", "Alt+Ctrl+T"],
  ["§", "섹션 기호", ""],
  ["¶", "단락 기호", ""],
  ["…", "줄임표", "Alt+Ctrl+."],
  ["‘", "여는 작은따옴표", "Ctrl+`,`"],
  ["’", "닫는 작은따옴표", "Ctrl+','"],
  ["“", "여는 큰따옴표", "Ctrl+`,\""],
  ["”", "닫는 큰따옴표", "Ctrl+',\""],
];

/** 글꼴 목록 — 「(현재 글꼴)」 이 먼저 */
export const SYM_FONTS = ["(현재 글꼴)", "맑은 고딕", "굴림", "돋움", "바탕", "궁서",
  "Arial", "Calibri", "Cambria", "Courier New", "Segoe UI Symbol", "Times New Roman", "Wingdings"];
