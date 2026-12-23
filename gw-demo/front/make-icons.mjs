// 앱 아이콘을 만든다. 크롬으로 그려서 PNG 로 떠낸다.
import puppeteer from "puppeteer-core";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = "public";

// pad: 마스크형은 둥글게 잘려도 글자가 안 잘리도록 안쪽에 여백을 둔다
const html = (size, pad, round) => `
<!doctype html><meta charset="utf-8">
<style>
  html,body{margin:0;width:${size}px;height:${size}px}
  .bg{width:100%;height:100%;background:#1b4ea8;
      border-radius:${round}px;display:flex;align-items:center;justify-content:center}
  .in{width:${100 - pad * 2}%;height:${100 - pad * 2}%;
      display:flex;flex-direction:column;align-items:center;justify-content:center;
      color:#fff;font-family:"Malgun Gothic","맑은 고딕",sans-serif;line-height:1}
  .m{font-size:${size * 0.36}px;font-weight:800;letter-spacing:-${size * 0.012}px}
  .s{font-size:${size * 0.115}px;opacity:.75;margin-top:${size * 0.045}px;letter-spacing:${size * 0.01}px}
</style>
<div class="bg"><div class="in">
  <div class="m">그룹</div><div class="s">GROUPWARE</div>
</div></div>`;

const b = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });

for (const [name, size, pad, round] of [
  ["icon-192.png", 192, 4, 34],
  ["icon-512.png", 512, 4, 92],
  ["icon-maskable-512.png", 512, 14, 0],   // 마스크형은 네모 가득, 안쪽 여백으로 지킨다
  ["apple-touch-icon.png", 180, 4, 0],     // 아이폰은 자기가 모서리를 깎는다
  ["favicon-64.png", 64, 2, 12],
]) {
  const p = await b.newPage();
  await p.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await p.setContent(html(size, pad, round), { waitUntil: "load" });
  await p.screenshot({ path: `${OUT}/${name}`, omitBackground: true });
  await p.close();
  console.log("  만듦:", name, `${size}x${size}`);
}

await b.close();
