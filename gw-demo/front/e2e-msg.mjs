// 쪽지를 화면에서 실제로 써 보낸다. 받는 사람은 조직도 팝업에서 고른다.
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
  page.$$eval(
    scope,
    (bs, t) => {
      const b = bs.find((x) => x.textContent.trim() === t);
      if (!b) throw new Error("못 찾음: " + t);
      b.click();
    },
    label
  );

const toasts = (page) =>
  page.$$eval(".toast", (t) =>
    t.map((x) => `[${x.querySelector(".tag")?.textContent}] ${x.querySelector("b")?.textContent} — ${x.querySelector(".bd")?.textContent}`)
  );

const badge = (page, url) =>
  page.$$eval("nav a", (as, u) => {
    const a = as.find((x) => x.getAttribute("href") === u);
    return a?.querySelector(".badge")?.textContent || "없음";
  }, url);

const hong = await login("hong");
const kim = await login("kim");
const lee = await login("lee");

console.log("=== hong 이 쪽지를 쓴다 ===");
await hong.goto(BASE + "/msg", { waitUntil: "networkidle2" });
await wait(800);
await clickText(hong, "쪽지 쓰기");
await wait(600);

console.log("  받는 사람 칸을 눌러 조직도 팝업을 연다");
await hong.click(".pickbox");
await hong.waitForSelector(".modal", { timeout: 8000 });
await wait(700);

await hong.type(".modal .search input", "전산");
await wait(900);
let found = await hong.$$eval(".modal .people .person .nm", (n) => n.map((x) => x.textContent.trim()));
console.log("  '전산' 으로 찾은 사람:", found.join(", "));

// 김부장을 고른다
await hong.$$eval(".modal .people .person", (ps) => {
  const p = ps.find((x) => x.textContent.includes("김부장"));
  p.click();
});
await hong.$eval(".modal .search input", (e) => (e.value = ""));
await hong.type(".modal .search input", "이과장");
await wait(900);
await hong.$$eval(".modal .people .person", (ps) => ps[0] && ps[0].click());
const chips = await hong.$$eval(".modal footer .chip", (c) => c.map((x) => x.textContent.replace("×", "").trim()));
console.log("  고른 사람:", chips.join(", "));
await clickText(hong, `선택 (${chips.length})`);
await wait(500);

await hong.$$eval(".card input", (es) => {
  const t = es[es.length - 1];
  t.focus();
});
await hong.keyboard.type("내일 장비 반입 건");
await hong.click(".ed .tiptap");
await hong.keyboard.type("내일 오전에 장비가 들어옵니다. 자리 비우지 말아 주세요.");
await clickText(hong, "보내기");
await wait(2500);

console.log();
console.log("=== 받는 사람 화면 ===");
for (const [p, who] of [[kim, "kim "], [lee, "lee "], [hong, "hong"]]) {
  console.log(`  ${who} 알림 :`, (await toasts(p)).join(" / ") || "없음");
  console.log(`  ${who} 쪽지 메뉴 숫자 :`, await badge(p, "/msg"));
}

console.log();
console.log("=== kim 이 열어 본다 ===");
await kim.goto(BASE + "/msg", { waitUntil: "networkidle2" });
await wait(900);
const before = await kim.$$eval("table.t tbody tr td:nth-child(4)", (t) => t.map((x) => x.textContent.trim()));
console.log("  열기 전 상태:", before.join(", "));
await kim.$$eval("table.t .click", (a) => a[0].click());
await wait(1200);
const rcv = await kim.$$eval(".view ~ *, .card table.t tbody tr", (rs) =>
  rs.map((r) => r.innerText.replace(/\t|\n/g, " ").trim())
);
console.log("  쪽지 안 받는 사람 표:");
rcv.forEach((r) => console.log("    " + r));
console.log("  열고 난 뒤 메뉴 숫자:", await badge(kim, "/msg"));

console.log();
console.log("=== hong 보낸함 ===");
await hong.goto(BASE + "/msg", { waitUntil: "networkidle2" });
await wait(700);
await clickText(hong, "보낸 쪽지", ".tabs button");
await wait(900);
const sent = await hong.$$eval("table.t tbody tr", (rs) =>
  rs.map((r) => r.innerText.replace(/\t|\n/g, " | ").trim())
);
sent.forEach((r) => console.log("  " + r));

await hong.screenshot({ path: "e2e-msg.png" });
await kim.screenshot({ path: "e2e-msg-kim.png" });

console.log();
console.log(errors.length ? "=== 오류 ===\n" + [...new Set(errors)].join("\n") : "=== 오류 없음 ===");
await browser.close();
