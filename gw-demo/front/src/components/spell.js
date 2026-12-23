/**
 * 한국어 맞춤법 검사.
 *
 * 검사는 서버가 한다. 서버는 따로 깔린 hunspell 을 불러 쓴다 — ClamAV 와 같은 방식이라
 * 납품물이 GPL 에 걸리지 않고, 14MB 짜리 사전을 브라우저가 받을 일도 없다.
 *
 * 앞서 브라우저에서 nspell 과 hunspell-asm 으로도 해 봤다.
 *   nspell        「뷁뷀」까지 맞다고 해서 못 쓴다
 *   hunspell-asm  번들에서 wasm 경로가 꼬여 「u is not a function」
 */

import { api } from "../api";

/** 글에서 한글 낱말만 뽑는다 — 숫자·영문·기호는 맞춤법 대상이 아니다 */
export function wordsOf(text) {
  return String(text ?? "").split(/[^가-힣]+/).filter((w) => w.length >= 2);
}

/**
 * 칸들을 검사한다.
 * cells: [[칸주소, 글자], …]
 * → { ok, message, bad: [{ at, word, suggest: [...] }, …] }
 */
export async function checkCells(cells) {
  const r = await api.post("/api/doc/spell", { texts: cells.map(([, t]) => t) });
  if (r.result !== "ok") return { ok: false, message: r.message || "맞춤법 검사기를 쓸 수 없습니다.", bad: [] };
  const bad = [];
  for (const [at, text] of cells) {
    for (const w of wordsOf(text)) {
      const sug = r.bad[w];
      if (sug) bad.push({ at, word: w, suggest: sug });
    }
  }
  return { ok: true, bad, dict: r.dict, checked: r.checked };
}
