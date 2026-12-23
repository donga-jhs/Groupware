// 메인 화면에서 사주 운세를 눌러 본다.
import puppeteer from "puppeteer-core";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "http://localhost:8912";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const flat = (s) => String(s).split("\n").filter(Boolean).join(" · ");

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu"],
});
const errors = [];
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("favicon")) errors.push(m.text().slice(0, 160));
});
await page.setViewport({ width: 1440, height: 1200 });

await page.goto(BASE + "/login", { waitUntil: "networkidle2" });
await page.type("#id", "hong");
await page.type("#pw", "1234");
await page.click("button.go");
await page.waitForFunction(() => location.pathname === "/home", { timeout: 15000 });
await wait(2000);

// 저장된 선택을 지워 처음 상태로
await page.evaluate(() => {
  Object.keys(localStorage)
    .filter((k) => k.startsWith("gw-fortune:") || k.startsWith("gw-zodiac:"))
    .forEach((k) => localStorage.removeItem(k));
});

// 위젯 올리기
await page.evaluate(() => window.dispatchEvent(new Event("gw-home-edit")));
await wait(1200);
for (const n of ["날씨", "오늘의 운세"]) {
  await page.evaluate((name) => {
    const b = document.querySelector(`.portal-catalog-item button[aria-label="${name} 추가"]`);
    if (b) b.click();
  }, n);
  await wait(700);
}
await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "저장").click();
});
await wait(3000);
await page.reload({ waitUntil: "networkidle2" });
await wait(2500);

console.log("=== 처음 화면 ===");
console.log("  안내 :", await page.$eval(".card p.sub", (e) => e.textContent.trim()).catch(() => "(없음)"));
const inputs = await page.$$eval(".card input", (i) => i.map((x) => x.type));
console.log("  입력칸 :", inputs.join(", "));
console.log("  띠 고르기 :", (await page.$$eval(".fo-pick button", (b) => b.length)) + "개");
console.log("  개인정보 :", await page.$eval(".fo-privacy", (e) => e.textContent.trim()).catch(() => "(없음)"));

console.log();
console.log("=== 생년월일만 넣는다 (1990-03-15 남 양력, 시각 비움) ===");
await page.evaluate(() => {
  const set = (el, v) => {
    const proto = Object.getPrototypeOf(el);
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  set(document.querySelector('.card input[type="date"]'), "1990-03-15");
});
await wait(600);
await page.evaluate(() => {
  [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "사주로 보기").click();
});
await wait(2500);

console.log("  제목 :", await page.$eval(".fo-head b", (e) => e.textContent.trim()));
console.log("  점수 :", await page.$eval(".fo-score", (e) => e.textContent.trim()));
const palja = await page.$$eval(".fo-palja span", (s) => s.map((x) => x.innerText.replace("\n", " ")));
console.log("  풀이 :", (await page.$eval(".fo-main", (e) => e.textContent.trim())).slice(0, 60) + " …");
console.log("  항목 :", (await page.$$eval(".fo-row", (rs) => rs.map((r) => r.innerText.replace(/\n/g, " ")))).join(" / "));
console.log("  행운 :", await page.$eval(".fo-t td", (e) => e.textContent.trim()));
console.log("  출처 :", await page.$eval(".fo-note", (e) => e.textContent.trim()));

console.log();
console.log("=== 새로고침해도 남나 ===");
await page.reload({ waitUntil: "networkidle2" });
await wait(2500);
console.log("  " + (await page.$eval(".fo-head b", (e) => e.textContent.trim()).catch(() => "(안 남음)")));

console.log();
console.log("=== 서버에 생년월일이 저장됐나 (저장되면 안 된다) ===");
const inDb = await page.evaluate(async () => {
  const r = await fetch("/api/auth/me");
  const d = await r.json();
  return JSON.stringify(d.user);
});
console.log("  로그인 정보:", inDb);
console.log("  브라우저 보관:", await page.evaluate(() =>
  Object.keys(localStorage).filter((k) => k.startsWith("gw-fortune:")).join(", ")));

await page.screenshot({ path: "e2e-saju.png" });
console.log();
console.log(errors.length ? "=== 오류 ===\n" + [...new Set(errors)].join("\n") : "=== 오류 없음 ===");
await browser.close();
