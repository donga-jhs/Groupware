// 「앱으로 설치」 조건이 갖춰졌는지 확인한다.
import puppeteer from "puppeteer-core";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "http://localhost:8912";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const b = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
const p = await b.newPage();
await p.goto(BASE + "/login", { waitUntil: "networkidle2" });
await wait(2500);

const man = await p.evaluate(async () => {
  const link = document.querySelector('link[rel="manifest"]');
  if (!link) return null;
  const r = await fetch(link.href);
  return r.ok ? await r.json() : { error: r.status };
});

const sw = await p.evaluate(async () => {
  if (!("serviceWorker" in navigator)) return "브라우저가 지원 안 함";
  const rs = await navigator.serviceWorker.getRegistrations();
  return rs.length ? rs.map((r) => r.scope).join(", ") : "등록 안 됨";
});

const icons = [];
for (const i of man?.icons || []) {
  const res = await p.evaluate(async (u) => {
    const r = await fetch(u);
    return r.status;
  }, i.src);
  icons.push(`${i.src} (${i.sizes}${i.purpose ? " " + i.purpose : ""}) → HTTP ${res}`);
}

console.log("=== 앱으로 설치 — 조건 ===");
console.log("  이름        :", man?.name, "/ 짧은 이름", man?.short_name);
console.log("  시작 주소   :", man?.start_url);
console.log("  창 모양     :", man?.display, man?.display === "standalone" ? "(주소창 없는 창)" : "");
console.log("  색          :", man?.theme_color);
console.log("  서비스 워커 :", sw);
console.log("  아이콘      :");
icons.forEach((s) => console.log("    " + s));
console.log("  바로가기    :", (man?.shortcuts || []).map((s) => s.name).join(", "));

const ok =
  man && man.name && man.start_url && man.display === "standalone" &&
  (man.icons || []).some((i) => i.sizes === "192x192") &&
  (man.icons || []).some((i) => i.sizes === "512x512") &&
  String(sw).includes("localhost");

console.log();
console.log(ok ? "=== 설치 조건을 모두 갖췄습니다 ===" : "=== 빠진 것이 있습니다 ===");

await b.close();
