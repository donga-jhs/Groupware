// 메신저 앱(.exe) 안을 들여다보고 화면을 세 장 떠낸다.
//   1) 대화 목록   2) 대화 중   3) 조직도
import puppeteer from "puppeteer-core";
import fs from "fs";

const b = await puppeteer.connect({
  browserURL: "http://localhost:9333",
  defaultViewport: null,
  protocolTimeout: 180000,
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = (await b.pages()).find((p) => p.url().startsWith("http"));
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("favicon")) errors.push(m.text().slice(0, 160));
});

await page.goto("http://localhost:8912/m", { waitUntil: "networkidle2" });
await wait(1500);

if (page.url().includes("/login")) {
  await page.evaluate(() => {
    document.querySelector("#id").value = "";
    document.querySelector("#pw").value = "";
  });
  await page.click("#id");
  await page.type("#id", "hong");
  await page.click("#pw");
  await page.type("#pw", "1234");
  await page.click("button.go");
  await wait(3500);
}

const vp = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
console.log("=== 메신저 앱 ===");
console.log("  창   :", vp.w + " x " + vp.h);
console.log("  주소 :", page.url());
console.log("  레일 :", (await page.$$eval(".mg-rail button", (bs) => bs.map((x) => x.title))).join(" / "));
console.log("  방    :", (await page.$$eval(".mg-room .nm", (n) => n.map((x) => x.textContent.trim()))).join(" / ") || "(없음)");
fs.writeFileSync("mg-1-rooms.png", await page.screenshot());

console.log();
console.log("=== 방을 누른다 ===");
await page.$$eval(".mg-room", (rs) => rs[0] && rs[0].click());
await wait(1800);
console.log("  제목 :", await page.$eval(".mg-who b", (e) => e.textContent.trim()));
console.log("  밑줄 :", await page.$eval(".mg-who span", (e) => e.textContent.trim()));
console.log("  말    :", (await page.$$eval(".mg-flow .bub", (n) => n.map((x) => x.textContent.trim()))).slice(-3).join(" / ") || "(없음)");

// 한 마디 보내 본다
await page.click(".mg-say textarea");
await page.keyboard.type("메신저 창에서 보냅니다");
await page.keyboard.press("Enter");
await wait(2000);
console.log("  보낸 뒤 마지막 말 :", (await page.$$eval(".mg-flow .bub", (n) => n.map((x) => x.textContent.trim()))).pop());
fs.writeFileSync("mg-2-talk.png", await page.screenshot());

console.log();
console.log("=== 조직도 탭 ===");
await page.$eval(".mg-head .ico", (e) => e.click()); // ‹ 뒤로
await wait(900);
await page.$$eval(".mg-rail button", (bs) => bs[1].click());
await wait(1600);
console.log("  사람 :", (await page.$$eval(".mg-room .nm", (n) => n.map((x) => x.textContent.trim()))).slice(0, 5).join(" / ") || "(없음)");
fs.writeFileSync("mg-3-people.png", await page.screenshot());

console.log();
console.log(errors.length ? "=== 오류 ===\n" + [...new Set(errors)].join("\n") : "=== 오류 없음 ===");
b.disconnect();
