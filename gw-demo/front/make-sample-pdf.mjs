// 문서함에 넣어 볼 PDF 를 하나 만든다 (PDF 뷰어 확인용).
import puppeteer from "puppeteer-core";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const page1 = (no, title, body) => `
<section>
  <header>
    <div class="who">동아닷컴</div>
    <div class="doc">문서번호 전산-2026-${String(no).padStart(3, "0")}</div>
  </header>
  <h1>${title}</h1>
  ${body}
  <footer>동아닷컴 전산팀 · 2026-11-30 · ${no} / 3</footer>
</section>`;

const html = `
<!doctype html><meta charset="utf-8">
<style>
  @page { size: A4; margin: 0; }
  body { margin:0; font-family:"Malgun Gothic","맑은 고딕",sans-serif; color:#1f2430; }
  section { width:210mm; height:297mm; padding:24mm 20mm; box-sizing:border-box;
            page-break-after:always; position:relative; }
  header { display:flex; align-items:baseline; border-bottom:2px solid #1b4ea8; padding-bottom:8px; }
  .who { font-size:15pt; font-weight:800; color:#1b4ea8; letter-spacing:-.5px; }
  .doc { margin-left:auto; font-size:9pt; color:#6d7682; }
  h1 { font-size:19pt; margin:22px 0 14px; letter-spacing:-.6px; }
  h2 { font-size:12.5pt; margin:20px 0 8px; color:#163d82; }
  p, li { font-size:10.5pt; line-height:1.75; }
  table { width:100%; border-collapse:collapse; margin:10px 0 16px; font-size:10pt; }
  th, td { border:1px solid #c9d2df; padding:7px 9px; }
  th { background:#eef3fa; text-align:left; font-weight:700; }
  td.r { text-align:right; }
  .note { background:#f7f9fc; border-left:3px solid #1b4ea8; padding:10px 14px; font-size:10pt;
          line-height:1.8; margin:14px 0; }
  footer { position:absolute; left:20mm; right:20mm; bottom:16mm;
           border-top:1px solid #dde2ea; padding-top:7px; font-size:8.5pt; color:#8a93a1; }
</style>

${page1(1, "그룹웨어 내재화 추진 계획", `
<p>사내 그룹웨어를 직접 개발해 운영하고, 도급사에 납품하기 위한 계획입니다.</p>
<h2>1. 배경</h2>
<p>현재 사용 중인 그룹웨어는 기능 변경 때마다 외부 요청이 필요하고, 비용이 인원수에 비례해 늘어납니다.
직접 개발하면 화면을 필요한 대로 고칠 수 있고, 라이선스 비용이 들지 않습니다.</p>
<h2>2. 화면 규모</h2>
<table>
  <tr><th>구분</th><th class="r">본화면</th><th class="r">팝업</th><th class="r">합계</th></tr>
  <tr><td>그룹웨어</td><td class="r">258</td><td class="r">28</td><td class="r">286</td></tr>
  <tr><td>인사</td><td class="r">241</td><td class="r">31</td><td class="r">272</td></tr>
  <tr><td>회계</td><td class="r">236</td><td class="r">0</td><td class="r">236</td></tr>
  <tr><th>합계</th><th class="r">735</th><th class="r">59</th><th class="r">794</th></tr>
</table>
<div class="note">
  이 PDF 는 <b>PDF.js</b> 가 브라우저에서 바로 열 수 있는지 확인하려고 만든 보기용 문서입니다.
  내려받지 않고 문서함 안에서 바로 읽힙니다.
</div>`)}

${page1(2, "쓰기로 한 오픈소스", `
<h2>1. 영역별 선정</h2>
<table>
  <tr><th>영역</th><th>선정</th><th>허가</th></tr>
  <tr><td>전자결재</td><td>Flowable</td><td>Apache 2.0</td></tr>
  <tr><td>문서 편집</td><td>Collabora Online</td><td>MPL 2.0</td></tr>
  <tr><td>검색</td><td>OpenSearch + Tika</td><td>Apache 2.0</td></tr>
  <tr><td>목록</td><td>AG Grid Community</td><td>MIT</td></tr>
  <tr><td>본문 편집</td><td>TipTap</td><td>MIT</td></tr>
  <tr><td>그래프</td><td>ECharts</td><td>Apache 2.0</td></tr>
  <tr><td>일정</td><td>FullCalendar</td><td>MIT</td></tr>
  <tr><td>예약 현황표</td><td>vis-timeline</td><td>Apache 2.0</td></tr>
  <tr><td>엑셀</td><td>Apache POI</td><td>Apache 2.0</td></tr>
  <tr><td>정기 작업</td><td>Quartz</td><td>Apache 2.0</td></tr>
  <tr><td>첨부 검사</td><td>ClamAV (프로세스 분리)</td><td>GPL</td></tr>
  <tr><td>PDF 보기</td><td>PDF.js</td><td>Apache 2.0</td></tr>
</table>
<h2>2. 쓰지 않기로 한 것</h2>
<table>
  <tr><th>이름</th><th>이유</th></tr>
  <tr><td>Elasticsearch</td><td>2021년 허가 변경</td></tr>
  <tr><td>MinIO</td><td>AGPL</td></tr>
  <tr><td>Highcharts</td><td>납품 시 유료</td></tr>
  <tr><td>Rocket.Chat</td><td>동시 100명 · 월 10,000건 제한</td></tr>
</table>
<div class="note">
  그룹웨어 전체를 통째로 주는 오픈소스는 모두 GPL·AGPL 입니다. <b>납품에는 쓸 수 없습니다.</b>
  그래서 부품 단위로 고르고 화면은 직접 만듭니다.
</div>`)}

${page1(3, "진행 현황", `
<h2>1. 만든 것</h2>
<table>
  <tr><th>화면</th><th>상태</th></tr>
  <tr><td>로그인 · 조직도 · 사람 고르기</td><td>됨</td></tr>
  <tr><td>메뉴 · 권한 관리</td><td>됨 (서버에서 차단)</td></tr>
  <tr><td>공통코드 관리</td><td>됨</td></tr>
  <tr><td>전자결재 (합의 · 참조)</td><td>됨</td></tr>
  <tr><td>문서함 (브라우저 편집)</td><td>됨</td></tr>
  <tr><td>게시판 · 통합 검색</td><td>됨</td></tr>
  <tr><td>회의실 · 차량 예약</td><td>됨</td></tr>
  <tr><td>일정</td><td>됨</td></tr>
  <tr><td>쪽지 · 대화</td><td>됨</td></tr>
  <tr><td>실시간 알림</td><td>됨</td></tr>
  <tr><td>첨부 검사 · 엑셀 · 정기 작업</td><td>됨</td></tr>
</table>
<h2>2. 남은 것</h2>
<p>화상회의(도메인 필요), 결재 문서 PDF 출력, 모바일 앱 포장.</p>
<div class="note">
  화면은 <b>React</b> 한 벌로 만들고, PC 앱과 모바일 앱은 그 화면을 감싸는 방식으로 냅니다.
  화면을 두 번 만들지 않습니다.
</div>`)}
`;

const b = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
const p = await b.newPage();
await p.setContent(html, { waitUntil: "load" });
await p.pdf({ path: "그룹웨어_추진계획.pdf", printBackground: true, preferCSSPageSize: true });
await b.close();
console.log("만들었습니다: 그룹웨어_추진계획.pdf");
