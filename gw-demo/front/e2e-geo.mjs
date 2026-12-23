// 날씨 위젯의 「현재 위치」가 진짜 브라우저에서 되는지.
// 크롬에 위치를 흉내 내어 넣고(부산 → 제주), 자동으로도 되는지 본다.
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
const ctx = browser.defaultBrowserContext();
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push("JS: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("favicon")) errors.push(m.text().slice(0, 200));
});
await page.setViewport({ width: 1440, height: 1100 });

async function login() {
  await page.goto(BASE + "/login", { waitUntil: "networkidle2" });
  await page.type("#id", "hong");
  await page.type("#pw", "1234");
  await page.click("button.go");
  await page.waitForFunction(() => location.pathname === "/home", { timeout: 15000 });
  await wait(2500);
}

/** 날씨 카드 안을 한 줄로 */
const card = () =>
  page
    .$eval('[data-widget="weather"]', (e) => e.innerText.replace(/\s*\n+\s*/g, " · ").trim())
    .catch(() => "(카드 없음)");

const show = async (label) => console.log(`  ${label.padEnd(16)} ${(await card()).slice(0, 130)}`);

const clickHere = () =>
  page.evaluate(() => {
    const b = [...document.querySelectorAll(".wx-pick button")].find((x) =>
      x.textContent.includes("현재 위치")
    );
    if (!b) throw new Error("현재 위치 버튼 없음");
    b.click();
  });

await login();

// 기억한 값을 지워 처음 상태로
await page.evaluate(() =>
  Object.keys(localStorage)
    .filter((k) => k.startsWith("gw-weather:") || k.startsWith("gw-portal:"))
    .forEach((k) => localStorage.removeItem(k))
);
await page.reload({ waitUntil: "networkidle2" });
await wait(2500);

// 날씨 위젯 올리기
await page.evaluate(() => window.dispatchEvent(new Event("gw-home-edit")));
await wait(2000);
console.log(
  "날씨 위젯 추가:",
  await page.evaluate(() => {
    const b = document.querySelector('.portal-catalog-item button[aria-label="날씨 추가"]');
    if (!b) return "보관함에 없음";
    b.click();
    return "눌렀음";
  })
);
await wait(1500);
await page.evaluate(() =>
  [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "저장").click()
);
await wait(4500);

console.log();
console.log("=== 1. 처음 — 위치를 안 묻고 고른 지역이 나와야 한다 ===");
await show("보이는 것");

console.log();
console.log("=== 2. 위치를 허락하고 부산에 있다고 흉내 ===");
await ctx.overridePermissions(BASE, ["geolocation"]);
await page.setGeolocation({ latitude: 35.1796, longitude: 129.0756 });
await clickHere();
await wait(4000);
await show("부산");

console.log();
console.log("=== 3. 제주로 옮기면 따라오나 ===");
await page.setGeolocation({ latitude: 33.4996, longitude: 126.5312 });
await clickHere();
await wait(4000);
await show("제주");

console.log();
console.log("=== 4. 새로고침하면 저절로 현재 위치가 되나 ===");
await page.reload({ waitUntil: "networkidle2" });
await wait(5000);
await show("새로고침 뒤");
console.log("  기억한 것:", await page.evaluate(() => localStorage.getItem("gw-weather:hong")));

console.log();
console.log("=== 5. 지역을 고르면 되돌아가나 ===");
await page.select(".wx-city", "gangneung");
await wait(4000);
await show("강릉");
console.log("  기억한 것:", await page.evaluate(() => localStorage.getItem("gw-weather:hong")));

await page.screenshot({ path: "e2e-geo.png" });
console.log();
console.log(errors.length ? "=== 오류 ===\n" + [...new Set(errors)].join("\n") : "=== 오류 없음 ===");
await browser.close();
