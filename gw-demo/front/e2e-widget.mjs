// 메인 화면에 날씨·운세 위젯을 얹어 본다.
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
await page.setViewport({ width: 1440, height: 1100 });

await page.goto(BASE + "/login", { waitUntil: "networkidle2" });
await page.type("#id", "hong");
await page.type("#pw", "1234");
await page.click("button.go");
await page.waitForFunction(() => location.pathname === "/home", { timeout: 15000 });
await wait(2000);

console.log("=== 위젯 보관함 ===");
await page.evaluate(() => window.dispatchEvent(new Event("gw-home-edit")));
await wait(1200);
const catalog = await page.$$eval(".portal-catalog-item strong", (bs) =>
  bs.map((b) => b.textContent.trim())
);
console.log("  " + catalog.join(" / "));

console.log();
console.log("=== 날씨 · 운세 올리기 ===");
for (const name of ["날씨", "오늘의 운세"]) {
  try {
    await page.evaluate((n) => {
      const b = document.querySelector(`.portal-catalog-item button[aria-label="${n} 추가"]`);
      if (!b) throw new Error("보관함에 없음");
      b.click();
    }, name);
    await wait(900);
    console.log("  " + name + " 추가");
  } catch (e) {
    console.log("  !! " + name + " : " + e.message);
  }
}
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "저장");
  b.click();
});
await wait(3000);

console.log();
console.log("=== 날씨 위젯 ===");
if (await page.$(".wx-need")) {
  console.log("  " + flat(await page.$eval(".wx-need", (e) => e.innerText)));
} else {
  console.log("  지금 :", flat(await page.$eval(".wx-now", (e) => e.innerText)));
  const days = await page.$$eval(".wx-day", (ds) => ds.map((d) => d.innerText));
  days.forEach((d) => console.log("  " + flat(d)));
  console.log("  출처 :", await page.$eval(".fo-note", (e) => e.textContent.trim()));
}
const cities = await page.$$eval(".wx-city option", (o) => o.map((x) => x.textContent));
console.log("  지역 :", cities.join(" ") || "(없음)");

console.log();
console.log("=== 운세 위젯 ===");
const zodiacs = await page.$$eval(".fo-pick button", (bs) => bs.map((b) => b.textContent.trim()));
if (zodiacs.length) {
  console.log("  고를 수 있는 띠:", zodiacs.join(" "));
  await page.evaluate(() => {
    const b = [...document.querySelectorAll(".fo-pick button")].find((x) =>
      x.textContent.includes("말띠")
    );
    b.click();
  });
  await wait(2000);
}
console.log("  " + (await page.$eval(".fo-head b", (e) => e.textContent.trim())));
console.log("  점수", await page.$eval(".fo-score", (e) => e.textContent.trim()));
console.log("  " + (await page.$eval(".fo-main", (e) => e.textContent.trim())));

console.log();
console.log("=== 새로고침해도 고른 값이 남나 ===");
await page.reload({ waitUntil: "networkidle2" });
await wait(2500);
console.log(
  "  띠   :",
  await page.$eval(".fo-head b", (e) => e.textContent.trim()).catch(() => "(안 남음)")
);
console.log(
  "  지역 :",
  await page.$eval(".wx-city", (e) => e.value).catch(() => "(없음)")
);

await page.screenshot({ path: "e2e-widget.png" });
console.log();
console.log(errors.length ? "=== 오류 ===\n" + [...new Set(errors)].join("\n") : "=== 오류 없음 ===");
await browser.close();
