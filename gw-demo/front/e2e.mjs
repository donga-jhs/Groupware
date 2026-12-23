// 화면을 실제로 눌러 본다. 설치된 Chrome 을 그대로 쓴다 (puppeteer-core).
//   node e2e.mjs            관리자로 전 화면
//   node e2e.mjs hong       일반 사용자로
import puppeteer from "puppeteer-core";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = "http://localhost:8912";
const WHO = process.argv[2] || "admin";

const PAGES = [
  ["/home", "메인"],
  ["/org", "조직도"],
  ["/draft", "기안 작성"],
  ["/inbox", "결재함"],
  ["/docs", "문서함"],
  ["/board", "게시판"],
  ["/book", "회의실 · 차량 예약"],
  ["/search", "통합 검색"],
  ["/stat", "결재 통계"],
  ["/admin/menu", "메뉴 · 권한 관리"],
  ["/admin/code", "공통코드 관리"],
  ["/admin/user", "사용자 관리"],
];

const errors = [];
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 950 });

page.on("pageerror", (e) => errors.push("  JS 오류: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("favicon")) {
    errors.push("  콘솔: " + m.text().slice(0, 160));
  }
});
page.on("requestfailed", (r) => errors.push("  요청 실패: " + r.url()));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

console.log(`=== ${WHO} 로 로그인 ===`);
await page.goto(BASE + "/login", { waitUntil: "networkidle2" });
await page.type("#id", WHO);
await page.type("#pw", "1234");
await page.click("button.go");
await page.waitForFunction(() => location.pathname === "/home", { timeout: 15000 });
await wait(1200);

const who = await page.$eval(".top .who span", (e) => e.textContent);
console.log("  상단 표시:", who.trim());

const menu = await page.$$eval("nav a", (as) => as.map((a) => a.textContent.trim()));
console.log("  왼쪽 메뉴:", menu.join(", "));

console.log();
console.log("=== 화면마다 열어 본다 ===");
for (const [url, title] of PAGES) {
  const before = errors.length;
  await page.goto(BASE + url, { waitUntil: "networkidle2" });
  await wait(900);
  let shown = "";
  try {
    shown = await page.$eval("h2.ttl", (e) => e.textContent.trim());
  } catch {
    shown = "(제목 없음)";
  }
  const rows = await page.$$eval(".ag-center-cols-container .ag-row, table.t tbody tr", (r) => r.length);
  const bad = errors.length - before;
  const mark = shown === title && bad === 0 ? "OK " : "!! ";
  console.log(`  ${mark} ${url.padEnd(13)} ${shown.padEnd(16)} 줄 ${String(rows).padStart(3)}`);
}

console.log();
console.log("=== 조직도에서 사람 고르기 팝업 ===");
await page.goto(BASE + "/draft", { waitUntil: "networkidle2" });
await wait(800);
await page.$$eval(".pickbox", (b) => b[2].click());   // 합의자 칸
await page.waitForSelector(".modal", { timeout: 8000 });
await wait(700);
const depts = await page.$$eval(".modal .left .node", (n) => n.map((x) => x.textContent.trim()));
const people = await page.$$eval(".modal .people .person .nm", (n) => n.map((x) => x.textContent.trim()));
console.log("  팝업 안 부서:", depts.slice(0, 6).join(" / "), "…");
console.log("  팝업 안 사람:", people.join(", "));
await page.type(".modal .search input", "회계");
await wait(900);
const found = await page.$$eval(".modal .people .person .nm", (n) => n.map((x) => x.textContent.trim()));
console.log("  '회계' 로 찾으면:", found.join(", ") || "(없음)");
await page.click(".modal header .x");

console.log();
console.log("=== TipTap 본문 편집기 ===");
const html = await page.$eval(".ed .tiptap", (e) => e.innerHTML.length);
const hasTable = await page.$(".ed .tiptap table");
console.log("  본문 글자 수:", html, "· 표 들어 있음:", hasTable ? "예" : "아니오");

console.log();
console.log("=== 통계 그래프(ECharts) 가 그려졌나 ===");
await page.goto(BASE + "/stat", { waitUntil: "networkidle2" });
await wait(1500);
const canvases = await page.$$eval(".chartbox canvas", (c) =>
  c.map((x) => x.width + "x" + x.height));
console.log("  캔버스:", canvases.join(", ") || "(없음)");

console.log();
console.log("=== 예약표(vis-timeline) ===");
await page.goto(BASE + "/book", { waitUntil: "networkidle2" });
await wait(1500);
const bars = await page.$$eval(".vis-item.vis-range", (i) => i.map((x) => x.textContent.trim()));
const lanes = await page.$$eval(".vis-labelset .vis-label", (i) => i.map((x) => x.textContent.trim()));
console.log("  자원 줄:", lanes.join(" / "));
console.log("  막대:", bars.join(" / ") || "(없음)");

await page.screenshot({ path: "e2e-book.png" });
await page.goto(BASE + "/org", { waitUntil: "networkidle2" });
await wait(900);
await page.screenshot({ path: "e2e-org.png" });
await page.goto(BASE + "/admin/menu", { waitUntil: "networkidle2" });
await wait(900);
await page.screenshot({ path: "e2e-admin.png", fullPage: true });

console.log();
if (errors.length) {
  console.log("=== 오류 " + errors.length + "건 ===");
  [...new Set(errors)].forEach((e) => console.log(e));
} else {
  console.log("=== 오류 없음 ===");
}

await browser.close();
