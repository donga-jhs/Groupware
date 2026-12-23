// 창 두 개를 띄워 실제로 대화한다.
import puppeteer from "puppeteer-core";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "http://localhost:8912";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu"],
});
const errors = [];

async function login(who) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  await page.goto(BASE + "/login", { waitUntil: "networkidle2" });
  await page.type("#id", who);
  await page.type("#pw", "1234");
  await page.click("button.go");
  await page.waitForFunction(() => location.pathname === "/home", { timeout: 15000 });
  await wait(1500);
  return page;
}

const clickText = (page, label, scope = "button") =>
  page.$$eval(scope, (bs, t) => {
    const b = bs.find((x) => x.textContent.trim() === t);
    if (!b) throw new Error("못 찾음: " + t);
    b.click();
  }, label);

const say = async (page, t) => {
  await page.click(".say textarea");
  await page.keyboard.type(t);
  await page.keyboard.press("Enter");
  await wait(1200);
};

const bubbles = (page) =>
  page.$$eval(".flow .line", (ls) =>
    ls.map((l) => (l.classList.contains("me") ? "나 ▸ " : "◂ ") + l.querySelector(".bub").textContent)
  );

const badge = (page) =>
  page.$$eval("nav a", (as) => {
    const a = as.find((x) => x.getAttribute("href") === "/chat");
    return a?.querySelector(".badge")?.textContent || "없음";
  });

const hong = await login("hong");
const kim = await login("kim");

console.log("=== hong 이 새 대화를 연다 ===");
await hong.goto(BASE + "/chat", { waitUntil: "networkidle2" });
await wait(1200);
await clickText(hong, "새 대화");
await hong.waitForSelector(".modal", { timeout: 8000 });
await wait(700);
await hong.type(".modal .search input", "박차장");
await wait(900);
await hong.$$eval(".modal .people .person", (ps) => ps[0] && ps[0].click());
await clickText(hong, "선택 (1)");
await wait(1500);
console.log("  방 이름:", await hong.$eval(".talk .head b", (e) => e.textContent));

console.log();
console.log("=== hong ↔ kim 1:1 ===");
await clickText(hong, "새 대화");
await hong.waitForSelector(".modal", { timeout: 8000 });
await wait(700);
await hong.type(".modal .search input", "김부장");
await wait(900);
await hong.$$eval(".modal .people .person", (ps) => ps[0] && ps[0].click());
await clickText(hong, "선택 (1)");
await wait(1500);
console.log("  hong 이 연 방:", await hong.$eval(".talk .head b", (e) => e.textContent));
await kim.goto(BASE + "/chat", { waitUntil: "networkidle2" });
await wait(1500);
await kim.$$eval(".room", (rs) => {
  const r = rs.find((x) => x.textContent.includes("홍길동"));
  r.click();
});
await wait(1200);
console.log("  kim 이 연 방:", await kim.$eval(".talk .head b", (e) => e.textContent));

await say(hong, "회의실 예약했습니다. 3시입니다.");
console.log("  kim 화면 (새로고침 안 함):");
(await bubbles(kim)).slice(-2).forEach((b) => console.log("   ", b));

await say(kim, "네, 그때 뵙겠습니다.");
console.log("  hong 화면:");
(await bubbles(hong)).slice(-2).forEach((b) => console.log("   ", b));

console.log();
console.log("=== 다른 화면에 있을 때는 쪽지창이 뜬다 ===");
await kim.goto(BASE + "/home", { waitUntil: "networkidle2" });
await wait(1200);
await say(hong, "자료는 문서함에 올려 뒀습니다.");
await wait(1500);
const t = await kim.$$eval(".toast", (ts) =>
  ts.map((x) => `[${x.querySelector(".tag").textContent}] ${x.querySelector("b").textContent} — ${x.querySelector(".bd").textContent}`)
);
console.log("  kim 쪽지창:", t.join(" / ") || "없음");
console.log("  kim 메뉴 숫자:", await badge(kim));

console.log();
console.log("=== 방을 열면 숫자가 사라진다 ===");
await kim.goto(BASE + "/chat", { waitUntil: "networkidle2" });
await wait(1800);
console.log("  kim 메뉴 숫자:", await badge(kim));
console.log("  kim 이 본 대화:");
(await bubbles(kim)).forEach((b) => console.log("   ", b));

console.log();
console.log("=== 보내는 사람 자기 화면에는 쪽지창이 안 뜬다 ===");
console.log("  hong 쪽지창:", (await hong.$$eval(".toast", (ts) => ts.length)) + "개");

await hong.screenshot({ path: "e2e-chat.png" });
await kim.screenshot({ path: "e2e-chat-kim.png" });

console.log();
console.log(errors.length ? "=== 오류 ===\n" + [...new Set(errors)].join("\n") : "=== 오류 없음 ===");
await browser.close();
