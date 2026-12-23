// 앱 아이콘(.ico)과 트레이 아이콘(.png)을 만든다.
// 크롬으로 그려 PNG 로 떠낸 뒤, 여러 크기를 묶어 .ico 로 만든다.
import puppeteer from "puppeteer-core";
import fs from "fs";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const html = (size, round) => `
<!doctype html><meta charset="utf-8">
<style>
  html,body{margin:0;width:${size}px;height:${size}px;background:transparent}
  .bg{width:100%;height:100%;background:#1b4ea8;border-radius:${round}px;
      display:flex;align-items:center;justify-content:center;
      color:#fff;font-family:"Malgun Gothic","맑은 고딕",sans-serif;
      font-size:${size * 0.5}px;font-weight:800;line-height:1;letter-spacing:-${size * 0.02}px}
</style>
<div class="bg">그</div>`;

const b = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });

const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = {};
for (const s of sizes) {
  const p = await b.newPage();
  await p.setViewport({ width: s, height: s, deviceScaleFactor: 1 });
  await p.setContent(html(s, Math.round(s * 0.18)), { waitUntil: "load" });
  pngs[s] = await p.screenshot({ omitBackground: true });
  await p.close();
}
await b.close();

fs.writeFileSync("tray.png", pngs[32]);
fs.writeFileSync("icon-256.png", pngs[256]);

// .ico 는 간단한 묶음 형식이다. 머리말 + 크기별 목록 + PNG 내용.
const n = sizes.length;
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);   // 예약
header.writeUInt16LE(1, 2);   // 1 = 아이콘
header.writeUInt16LE(n, 4);

const entries = [];
const bodies = [];
let offset = 6 + n * 16;
for (const s of sizes) {
  const png = pngs[s];
  const e = Buffer.alloc(16);
  e.writeUInt8(s >= 256 ? 0 : s, 0);   // 0 은 256 을 뜻한다
  e.writeUInt8(s >= 256 ? 0 : s, 1);
  e.writeUInt8(0, 2);                  // 색 수 (0 = 제한 없음)
  e.writeUInt8(0, 3);
  e.writeUInt16LE(1, 4);               // 색 평면
  e.writeUInt16LE(32, 6);              // 비트 수
  e.writeUInt32LE(png.length, 8);
  e.writeUInt32LE(offset, 12);
  entries.push(e);
  bodies.push(png);
  offset += png.length;
}

fs.writeFileSync("icon.ico", Buffer.concat([header, ...entries, ...bodies]));

console.log("만든 것:");
for (const f of ["icon.ico", "tray.png", "icon-256.png"]) {
  console.log(`  ${f.padEnd(14)} ${fs.statSync(f).size} 바이트`);
}
