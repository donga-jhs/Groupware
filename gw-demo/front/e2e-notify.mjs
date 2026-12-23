// 창 두 개를 띄워 놓고, 한 사람이 올린 결재가 다른 사람 화면에 바로 뜨는지 본다.
import puppeteer from "puppeteer-core";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = "http://localhost:8912";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu"],
});

async function login(who) {
  const ctx = await browser.createBrowserContext();   // 창마다 다른 세션
  const page = await ctx.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  await page.goto(BASE + "/login", { waitUntil: "networkidle2" });
  await page.type("#id", who);
  await page.type("#pw", "1234");
  await page.click("button.go");
  await page.waitForFunction(() => location.pathname === "/home", { timeout: 15000 });
  await wait(1500);                                   // WebSocket 붙을 짬
  return page;
}

// 글자로 버튼을 찾아 누른다. 토스트가 겹쳐도 눌린다
const clickText = (page, label) =>
  page.$$eval(
    "button",
    (bs, t) => {
      const b = bs.find((x) => x.textContent.trim() === t);
      if (!b) throw new Error("버튼 없음: " + t);
      b.click();
    },
    label
  );

const toasts = (page) =>
  page.$$eval(".toast", (t) =>
    t.map((x) => ({
      kind: x.querySelector(".tag")?.textContent,
      title: x.querySelector("b")?.textContent,
      body: x.querySelector(".bd")?.textContent,
    }))
  );

console.log("=== 창 두 개 ===");
const kim = await login("kim");
const hong = await login("hong");
const lee = await login("lee");   // 합의자

const live = async (p, who) => {
  const on = await p.$eval(".live", (e) => e.classList.contains("on"));
  console.log(`  ${who} 알림 연결: ${on ? "붙음" : "안 붙음"}`);
  return on;
};
await live(kim, "kim ");
await live(hong, "hong");
await live(lee, "lee ");

console.log();
console.log("=== 서버가 아는 접속자 ===");
console.log(" ", await kim.evaluate(async () =>
  (await (await fetch("/api/notify/online")).json()).online.join(", ")));

console.log();
console.log("=== hong 이 kim 에게 결재를 올린다 ===");
await hong.goto(BASE + "/draft", { waitUntil: "networkidle2" });
await wait(900);
await clickText(hong, "상신");
await wait(2500);

console.log("  kim 화면에 뜬 알림:");
let got = await toasts(kim);
got.forEach((t) => console.log(`    [${t.kind}] ${t.title} — ${t.body}`));
const badge = await kim.$eval("nav .badge", (e) => e.textContent).catch(() => "없음");
console.log("  kim 결재함 숫자:", badge, "(새로고침 안 했다)");

console.log();
console.log("=== kim 이 승인하면 다음 사람에게 간다 ===");
kim.on("dialog", async (d) => {
  await d.accept("확인했습니다");
});
await kim.goto(BASE + "/inbox", { waitUntil: "networkidle2" });
await wait(900);
const ok = await kim.$("button.b.ok");
if (ok) {
  await ok.click();
  await wait(2500);
  console.log("  합의자 lee 화면에 뜬 알림:");
  (await toasts(lee)).forEach((t) => console.log(`    [${t.kind}] ${t.title} — ${t.body}`));
} else {
  console.log("  !! 결재함이 비어 있다");
}

console.log();
console.log("=== kim 이 공지를 올리면 hong 에게 뜬다 ===");
await kim.goto(BASE + "/board", { waitUntil: "networkidle2" });
await wait(900);
await clickText(kim, "글쓰기");
await wait(600);
await kim.$$eval("input[type=text], .card input:not([type])", (es) => {
  const t = es[es.length - 1];
  t.focus();
});
await kim.keyboard.type("서버 점검 안내");
await kim.$$eval("input[type=checkbox]", (es) => es[es.length - 1].click());
await clickText(kim, "등록");
await wait(2500);
console.log("  hong 화면에 뜬 알림:");
(await toasts(hong)).forEach((t) => console.log(`    [${t.kind}] ${t.title} — ${t.body}`));

console.log();
console.log("=== kim 이 부서 일정을 넣으면 같은 부서 hong 에게 뜬다 ===");
await kim.goto(BASE + "/cal", { waitUntil: "networkidle2" });
await wait(1500);
const evs = await kim.$$eval(".fc-event-title", (e) => e.map((x) => x.textContent));
console.log("  달력에 보이는 일정:", evs.join(" / ") || "(없음)");

await clickText(kim, "일정 넣기");
await wait(600);
await kim.$eval('.card input', (e) => (e.value = ""));
await kim.type(".card input", "전산팀 장비 점검");
await kim.select(".card select", "D");
await clickText(kim, "저장");
await wait(2500);
console.log("  hong 화면에 뜬 알림:");
(await toasts(hong)).forEach((t) => console.log(`    [${t.kind}] ${t.title} — ${t.body}`));

await kim.screenshot({ path: "e2e-cal.png" });
await hong.screenshot({ path: "e2e-toast.png" });
await lee.screenshot({ path: "e2e-lee.png" });

await browser.close();
