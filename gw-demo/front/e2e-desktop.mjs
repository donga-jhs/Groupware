// 떠 있는 데스크톱 앱(.exe) 안을 들여다본다.
import puppeteer from "puppeteer-core";
import fs from "fs";

const b = await puppeteer.connect({
  browserURL: "http://localhost:9333",
  defaultViewport: null,
  protocolTimeout: 180000,
});

const pages = await b.pages();
const page = pages.find((p) => p.url().startsWith("http")) || pages[0];

console.log("=== 앱 창 ===");
console.log("  주소   :", page.url());
console.log("  제목   :", await page.title());

const ua = await page.evaluate(() => navigator.userAgent);
console.log("  정체   :", /Electron\/[\d.]+/.exec(ua)?.[0] || "(모름)");
console.log("  포장    :", /gw-desktop\/[\d.]+/.exec(ua)?.[0] || "(모름)");

fs.writeFileSync("e2e-desktop.png", await page.screenshot());
console.log();
console.log("  화면을 e2e-desktop.png 로 떠냈습니다.");

b.disconnect();
