// 화면의 「엑셀」 버튼이 실제로 파일을 떨구는지 본다.
import puppeteer from "puppeteer-core";
import fs from "fs";
import path from "path";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "http://localhost:8912";
const DIR = path.resolve("e2e-downloads");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu"],
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 1440, height: 950 });

const cdp = await page.createCDPSession();
await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: DIR });

await page.goto(BASE + "/login", { waitUntil: "networkidle2" });
await page.type("#id", "admin");
await page.type("#pw", "1234");
await page.click("button.go");
await page.waitForFunction(() => location.pathname === "/home", { timeout: 15000 });
await wait(1200);

const clickText = (p, label) =>
  p.$$eval("button", (bs, t) => {
    const b = bs.find((x) => x.textContent.trim() === t);
    if (!b) throw new Error("못 찾음: " + t);
    b.click();
  }, label);

const screens = [
  ["/org", "조직도"],
  ["/board", "게시판"],
  ["/book", "예약"],
  ["/admin/user", "사용자 관리"],
];

for (const [url, name] of screens) {
  await page.goto(BASE + url, { waitUntil: "networkidle2" });
  await wait(1500);
  await clickText(page, "엑셀");
  await wait(2200);
  const msg = await page
    .$$eval(".msg", (ms) => ms.map((m) => m.textContent.trim()).filter(Boolean).pop())
    .catch(() => "");
  console.log(`  ${name.padEnd(8)} → ${msg || "(안내 없음)"}`);
}

await wait(1500);
console.log();
console.log("=== 실제로 떨어진 파일 ===");
for (const f of fs.readdirSync(DIR)) {
  const s = fs.statSync(path.join(DIR, f));
  console.log(`  ${f.padEnd(24)} ${String(s.size).padStart(6)} 바이트`);
}

console.log();
console.log(errors.length ? "=== 오류 ===\n" + [...new Set(errors)].join("\n") : "=== 오류 없음 ===");
await browser.close();
