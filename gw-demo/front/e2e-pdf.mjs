// 문서함에서 PDF 가 화면 안에서 열리는지 본다.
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
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 1440, height: 1000 });

await page.goto(BASE + "/login", { waitUntil: "networkidle2" });
await page.type("#id", "hong");
await page.type("#pw", "1234");
await page.click("button.go");
await page.waitForFunction(() => location.pathname === "/home", { timeout: 15000 });

await page.goto(BASE + "/docs", { waitUntil: "networkidle2" });
await wait(1800);

console.log("=== 문서함 ===");
const rows = await page.$$eval(".ag-center-cols-container .ag-row", (rs) =>
  rs.map((r) => [...r.querySelectorAll(".ag-cell")].map((c) => c.textContent.trim()).join("  |  "))
);
rows.forEach((r) => console.log("  " + r));

console.log();
console.log("=== PDF 를 누른다 ===");
await page.$$eval(".ag-center-cols-container .ag-row", (rs) => {
  const r = rs.find((x) => x.textContent.includes(".pdf"));
  if (!r) throw new Error("PDF 가 목록에 없습니다");
  r.querySelector(".ag-cell").click();
});
await page.waitForSelector(".pdfbox canvas", { timeout: 15000 });
await wait(2500);

const info = await page.evaluate(() => {
  const c = document.querySelector(".pdfbox canvas");
  const bar = document.querySelector(".pdfbar");
  return {
    page: bar ? bar.querySelector(".pg").textContent.trim() : "",
    zoom: bar ? [...bar.querySelectorAll(".pg")].pop().textContent.trim() : "",
    canvas: c ? c.width + " x " + c.height : "없음",
    // 흰 종이만 있고 글자가 없으면 그려지지 않은 것이다
    drawn: (() => {
      const cc = c.getContext("2d");
      const d = cc.getImageData(0, 0, c.width, Math.min(400, c.height)).data;
      let dark = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] < 160 && d[i + 3] > 0) dark++;
      }
      return dark;
    })(),
  };
});
console.log("  쪽     :", info.page);
console.log("  배율   :", info.zoom);
console.log("  캔버스 :", info.canvas);
console.log("  글자   :", info.drawn > 500 ? `그려짐 (어두운 점 ${info.drawn}개)` : "안 그려짐");

console.log();
console.log("=== 다음 쪽 ===");
await page.$$eval(".pdfbar button", (bs) => bs.find((b) => b.textContent.includes("다음")).click());
await wait(2000);
console.log("  쪽 :", await page.$eval(".pdfbar .pg", (e) => e.textContent.trim()));

console.log();
console.log("=== 확대 ===");
await page.$$eval(".pdfbar button", (bs) => bs.find((b) => b.textContent.trim() === "확대").click());
await wait(1500);
const z = await page.$$eval(".pdfbar .pg", (ps) => ps.map((p) => p.textContent.trim()));
console.log("  배율 :", z[1]);
console.log("  캔버스 :", await page.$eval(".pdfbox canvas", (c) => c.width + " x " + c.height));

await page.screenshot({ path: "e2e-pdf.png" });

console.log();
console.log(errors.length ? "=== 오류 ===\n" + [...new Set(errors)].join("\n") : "=== 오류 없음 ===");
await browser.close();
