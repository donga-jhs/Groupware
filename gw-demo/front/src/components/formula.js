/* 화면에서 수식을 바로 계산한다.
   예전에는 =SUM(...) 을 글자 그대로만 보여 주고 저장해야 값이 나왔다. */

const COL = (s) => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

/** "A1" → "0:0" */
export const refAt = (ref) => {
  const m = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})$/.exec(ref);
  if (!m) return null;
  return (Number(m[2]) - 1) + ":" + COL(m[1]);
};

/** "A1:B3" → ["0:0","0:1",...] */
const rangeAts = (a, b) => {
  const p = refAt(a), q = refAt(b);
  if (!p || !q) return [];
  const [r1, c1] = p.split(":").map(Number), [r2, c2] = q.split(":").map(Number);
  const out = [];
  for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++)
    for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) out.push(r + ":" + c);
  return out;
};

const num = (v) => {
  if (typeof v === "number") return v;
  if (v === true) return 1;
  if (v === false || v == null || v === "") return 0;
  const n = Number(String(v).replace(/,/g, "").replace(/[₩$%]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const isNum = (v) => typeof v === "number"
  || (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v.replace(/,/g, ""))));

const DAY = 86400000;
const serial = (d) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / DAY);
const fromSerial = (n) => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * DAY);

/* ── 함수들 — 들어온 인자는 이미 펼쳐진 값 묶음 ── */
const FN = {
  SUM: (a) => a.flat().filter(isNum).reduce((s, v) => s + num(v), 0),
  AVERAGE: (a) => { const x = a.flat().filter(isNum); return x.length ? x.reduce((s, v) => s + num(v), 0) / x.length : 0; },
  COUNT: (a) => a.flat().filter(isNum).length,
  COUNTA: (a) => a.flat().filter((v) => v !== "" && v != null).length,
  COUNTBLANK: (a) => a.flat().filter((v) => v === "" || v == null).length,
  MAX: (a) => { const x = a.flat().filter(isNum).map(num); return x.length ? Math.max(...x) : 0; },
  MIN: (a) => { const x = a.flat().filter(isNum).map(num); return x.length ? Math.min(...x) : 0; },
  PRODUCT: (a) => a.flat().filter(isNum).reduce((s, v) => s * num(v), 1),
  ROUND: (a) => { const d = a[1] === undefined ? 0 : num(a[1].flat?.()[0] ?? a[1]); const p = 10 ** d;
    return Math.round(num(a[0].flat?.()[0] ?? a[0]) * p) / p; },
  ROUNDUP: (a) => { const d = num(a[1]?.flat?.()[0] ?? a[1] ?? 0); const p = 10 ** d;
    const v = num(a[0].flat?.()[0] ?? a[0]); return (v < 0 ? -1 : 1) * Math.ceil(Math.abs(v) * p) / p; },
  ROUNDDOWN: (a) => { const d = num(a[1]?.flat?.()[0] ?? a[1] ?? 0); const p = 10 ** d;
    const v = num(a[0].flat?.()[0] ?? a[0]); return (v < 0 ? -1 : 1) * Math.floor(Math.abs(v) * p) / p; },
  ABS: (a) => Math.abs(one(a)),
  INT: (a) => Math.floor(one(a)),
  SQRT: (a) => Math.sqrt(one(a)),
  POWER: (a) => Math.pow(one(a), num(a[1]?.flat?.()[0] ?? a[1])),
  MOD: (a) => one(a) % num(a[1]?.flat?.()[0] ?? a[1]),
  IF: (a) => (truthy(a[0]) ? pick(a[1], true) : pick(a[2], false)),
  IFERROR: (a) => { const v = pick(a[0], ""); return String(v).startsWith("#") ? pick(a[1], "") : v; },
  AND: (a) => a.flat().every(truthy),
  OR: (a) => a.flat().some(truthy),
  NOT: (a) => !truthy(a[0]),
  LEN: (a) => String(one(a, true)).length,
  LEFT: (a) => String(one(a, true)).slice(0, num(a[1]?.flat?.()[0] ?? a[1] ?? 1)),
  RIGHT: (a) => { const n = num(a[1]?.flat?.()[0] ?? a[1] ?? 1); const s = String(one(a, true)); return n ? s.slice(-n) : ""; },
  MID: (a) => String(one(a, true)).substr(num(a[1]?.flat?.()[0] ?? a[1]) - 1, num(a[2]?.flat?.()[0] ?? a[2])),
  UPPER: (a) => String(one(a, true)).toUpperCase(),
  LOWER: (a) => String(one(a, true)).toLowerCase(),
  TRIM: (a) => String(one(a, true)).trim(),
  CONCAT: (a) => a.flat().join(""),
  CONCATENATE: (a) => a.flat().join(""),
  TODAY: () => serial(new Date()),
  NOW: () => serial(new Date()),
  YEAR: (a) => fromSerial(one(a)).getUTCFullYear(),
  MONTH: (a) => fromSerial(one(a)).getUTCMonth() + 1,
  DAY: (a) => fromSerial(one(a)).getUTCDate(),
  SUMIF: (a) => { const rng = a[0].flat ? a[0] : [a[0]]; const cond = String(one(a, true, 1));
    const sums = a[2] ? (a[2].flat ? a[2] : [a[2]]) : rng;
    let s = 0; rng.forEach((v, i) => { if (match(v, cond)) s += num(sums[i]); }); return s; },
  COUNTIF: (a) => { const rng = a[0].flat ? a[0] : [a[0]]; const cond = String(one(a, true, 1));
    return rng.filter((v) => match(v, cond)).length; },
  VLOOKUP: (a) => {
    const want = String(a[0].flat ? a[0][0] : a[0]);
    const tbl = a[1]; const col = num(a[2]?.flat?.()[0] ?? a[2]) - 1;
    const rows = tbl.rows || [];
    const hit = rows.find((r) => String(r[0]) === want);
    return hit ? (hit[col] ?? "") : "#N/A";
  },
};

/* ── 실무에서 쓰는 함수들 — 엑셀 이름 그대로 ── */
const flat1 = (v) => (Array.isArray(v) ? v.flat() : [v]);
const val1 = (v) => (Array.isArray(v) ? v.flat()[0] : v);
const nums = (a) => a.flat().filter(isNum).map(num);
const rowsOf = (v) => (Array.isArray(v) && v.rows ? v.rows : [flat1(v)]);
const NA = "#N/A";
const err = (m) => { throw new Error(m); };
const serialOf = (v) => {
  if (isNum(v)) return num(v);
  const t = String(v ?? "").trim();
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);
  if (m) return Math.floor((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / DAY);
  return num(v);
};
const dtext = (n) => {
  const d = fromSerial(n);
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0")
    + "-" + String(d.getUTCDate()).padStart(2, "0");
};
const grp = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** TEXT 함수 — 자주 쓰는 서식만 */
const textFmt = (n, fmt) => {
  const f = String(fmt);
  if (/y{2,4}/i.test(f) && /m/i.test(f)) {
    const d = fromSerial(num(n));
    const Y = d.getUTCFullYear(), M = d.getUTCMonth() + 1, D = d.getUTCDate();
    return f.replace(/yyyy/gi, String(Y)).replace(/yy/gi, String(Y).slice(2))
      .replace(/mm/g, String(M).padStart(2, "0")).replace(/m/g, String(M))
      .replace(/dd/gi, String(D).padStart(2, "0")).replace(/d/gi, String(D));
  }
  const pct = f.includes("%");
  const v = pct ? num(n) * 100 : num(n);
  const core = f.replace(/[^#0.,]/g, "");
  const dot = core.indexOf(".");
  const digits = dot < 0 ? 0 : (core.slice(dot + 1).match(/0+/) || [""])[0].length;
  const comma = core.slice(0, dot < 0 ? core.length : dot).includes(",");
  const money = (f.match(/[₩$€¥£]/) || [""])[0];
  const neg = v < 0;
  const [i2, fr] = Math.abs(v).toFixed(digits).split(".");
  return (neg ? "-" : "") + money + (comma ? grp(i2) : i2) + (fr ? "." + fr : "") + (pct ? "%" : "");
};
const condOk = (v, cond) => match(v, String(cond));
const ifsPairs = (a, start) => { const out = []; for (let i = start; i + 1 < a.length; i += 2) out.push([flat1(a[i]), val1(a[i + 1])]); return out; };
const keepIdx = (pairs, n) => {
  const idx = [];
  for (let i = 0; i < n; i++) if (pairs.every(([rng, c]) => condOk(rng[i], c))) idx.push(i);
  return idx;
};
const PMTv = (r, n, pv, fv, type) => {
  fv = fv || 0; type = type || 0;
  if (r === 0) return -(pv + fv) / n;
  const p = Math.pow(1 + r, n);
  return -(pv * p + fv) / (((1 + r * type) * (p - 1)) / r);
};
Object.assign(FN, {
  /* 수학·통계 */
  SUMPRODUCT: (a) => { const rs = a.map(flat1); const n = Math.max(...rs.map((x) => x.length));
    let s = 0; for (let i = 0; i < n; i++) s += rs.reduce((p, x) => p * num(x[i]), 1); return s; },
  CEILING: (a) => { const v = num(val1(a[0])), sig = a[1] === undefined ? 1 : num(val1(a[1]));
    return sig === 0 ? 0 : Math.ceil(v / sig) * sig; },
  FLOOR: (a) => { const v = num(val1(a[0])), sig = a[1] === undefined ? 1 : num(val1(a[1]));
    return sig === 0 ? 0 : Math.floor(v / sig) * sig; },
  EXP: (a) => Math.exp(num(val1(a[0]))),
  LN: (a) => Math.log(num(val1(a[0]))),
  LOG: (a) => (a[1] === undefined ? Math.log10(num(val1(a[0]))) : Math.log(num(val1(a[0]))) / Math.log(num(val1(a[1])))),
  LOG10: (a) => Math.log10(num(val1(a[0]))),
  SIGN: (a) => Math.sign(num(val1(a[0]))),
  MEDIAN: (a) => { const x = nums(a).sort((p, q) => p - q); if (!x.length) return 0;
    const m = Math.floor(x.length / 2); return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2; },
  STDEV: (a) => { const x = nums(a); if (x.length < 2) return 0;
    const m = x.reduce((p, q) => p + q, 0) / x.length;
    return Math.sqrt(x.reduce((p, q) => p + (q - m) ** 2, 0) / (x.length - 1)); },
  VAR: (a) => { const x = nums(a); if (x.length < 2) return 0;
    const m = x.reduce((p, q) => p + q, 0) / x.length;
    return x.reduce((p, q) => p + (q - m) ** 2, 0) / (x.length - 1); },
  LARGE: (a) => { const x = nums([a[0]]).sort((p, q) => q - p); return x[num(val1(a[1])) - 1] ?? NA; },
  SMALL: (a) => { const x = nums([a[0]]).sort((p, q) => p - q); return x[num(val1(a[1])) - 1] ?? NA; },
  RANK: (a) => { const v = num(val1(a[0])); const x = nums([a[1]]);
    const asc = a[2] !== undefined && truthy(a[2]);
    const sorted = x.sort((p, q) => (asc ? p - q : q - p));
    const i = sorted.indexOf(v); return i < 0 ? NA : i + 1; },
  SUBTOTAL: (a) => { const f = num(val1(a[0])) % 100;
    const rest = a.slice(1).map((v) => {
      if (!Array.isArray(v) || !v.src) return v;
      const keep = v.filter((_, i) => !/^=\s*SUBTOTAL/i.test(v.src[i]));
      return keep;
    });
    const map = { 1: "AVERAGE", 2: "COUNT", 3: "COUNTA", 4: "MAX", 5: "MIN", 6: "PRODUCT", 9: "SUM" };
    return FN[map[f] || "SUM"](rest); },
  /* 조건 모음 */
  SUMIFS: (a) => { const sum = flat1(a[0]); const pairs = ifsPairs(a, 1);
    return keepIdx(pairs, sum.length).reduce((s, i) => s + num(sum[i]), 0); },
  COUNTIFS: (a) => { const pairs = ifsPairs(a, 0);
    return keepIdx(pairs, flat1(a[0]).length).length; },
  AVERAGEIF: (a) => { const rng = flat1(a[0]); const cond = val1(a[1]);
    const src = a[2] ? flat1(a[2]) : rng;
    const hit = rng.map((v, i) => (condOk(v, cond) ? num(src[i]) : null)).filter((v) => v !== null);
    return hit.length ? hit.reduce((p, q) => p + q, 0) / hit.length : 0; },
  AVERAGEIFS: (a) => { const src = flat1(a[0]); const pairs = ifsPairs(a, 1);
    const idx = keepIdx(pairs, src.length);
    return idx.length ? idx.reduce((s, i) => s + num(src[i]), 0) / idx.length : 0; },
  MAXIFS: (a) => { const src = flat1(a[0]); const idx = keepIdx(ifsPairs(a, 1), src.length);
    return idx.length ? Math.max(...idx.map((i) => num(src[i]))) : 0; },
  MINIFS: (a) => { const src = flat1(a[0]); const idx = keepIdx(ifsPairs(a, 1), src.length);
    return idx.length ? Math.min(...idx.map((i) => num(src[i]))) : 0; },
  /* 찾기 */
  VLOOKUP: (a) => {
    const want = String(val1(a[0]));
    const rows = rowsOf(a[1]);
    const col = num(val1(a[2])) - 1;
    const exact = a[3] !== undefined && !truthy(a[3]);
    if (exact) { const hit = rows.find((r) => String(r[0]) === want); return hit ? (hit[col] ?? "") : NA; }
    let best = null;
    for (const r of rows) if (isNum(r[0]) && num(r[0]) <= num(want)) best = r;
    return best ? (best[col] ?? "") : NA;
  },
  HLOOKUP: (a) => {
    const want = String(val1(a[0]));
    const rows = rowsOf(a[1]);
    const row = num(val1(a[2])) - 1;
    const head = rows[0] || [];
    const i = head.findIndex((v) => String(v) === want);
    return i < 0 ? NA : ((rows[row] || [])[i] ?? "");
  },
  INDEX: (a) => {
    const rows = rowsOf(a[0]);
    const r = num(val1(a[1]));
    if (a[2] === undefined) {
      if (rows.length === 1) return rows[0][r - 1] ?? NA;
      return (rows[r - 1] || [])[0] ?? NA;
    }
    const c = num(val1(a[2]));
    return (rows[r - 1] || [])[c - 1] ?? NA;
  },
  MATCH: (a) => {
    const want = String(val1(a[0]));
    const list = flat1(a[1]);
    const kind = a[2] === undefined ? 1 : num(val1(a[2]));
    if (kind === 0) { const i = list.findIndex((v) => String(v) === want); return i < 0 ? NA : i + 1; }
    let best = -1;
    list.forEach((v, i) => { if (kind === 1 ? num(v) <= num(want) : num(v) >= num(want)) best = i; });
    return best < 0 ? NA : best + 1;
  },
  XLOOKUP: (a) => {
    const want = String(val1(a[0]));
    const from = flat1(a[1]), to = flat1(a[2]);
    const i = from.findIndex((v) => String(v) === want);
    if (i < 0) return a[3] !== undefined ? val1(a[3]) : NA;
    return to[i] ?? "";
  },
  LOOKUP: (a) => FN.XLOOKUP([a[0], a[1], a[2] === undefined ? a[1] : a[2]]),
  CHOOSE: (a) => { const i = num(val1(a[0])); return a[i] === undefined ? NA : val1(a[i]); },
  ROW: (a, ctx) => (ctx && ctx.at ? Number(String(ctx.at).split(":")[0]) + 1 : 1),
  COLUMN: (a, ctx) => (ctx && ctx.at ? Number(String(ctx.at).split(":")[1]) + 1 : 1),
  ROWS: (a) => rowsOf(a[0]).length,
  COLUMNS: (a) => (rowsOf(a[0])[0] || []).length,
  TRANSPOSE: (a) => { const rows = rowsOf(a[0]); return rows[0]?.[0] ?? ""; },
  /* 논리 */
  IFS: (a) => { for (let i = 0; i + 1 < a.length; i += 2) if (truthy(a[i])) return val1(a[i + 1]); return NA; },
  SWITCH: (a) => { const v = String(val1(a[0]));
    for (let i = 1; i + 1 < a.length; i += 2) if (String(val1(a[i])) === v) return val1(a[i + 1]);
    return a.length % 2 === 0 ? val1(a[a.length - 1]) : NA; },
  XOR: (a) => a.flat().filter(truthy).length % 2 === 1,
  IFNA: (a) => { const v = val1(a[0]); return String(v) === NA ? val1(a[1]) : v; },
  ISBLANK: (a) => { const v = val1(a[0]); return v === "" || v == null; },
  ISNUMBER: (a) => isNum(val1(a[0])),
  ISTEXT: (a) => { const v = val1(a[0]); return v !== "" && v != null && !isNum(v); },
  ISERROR: (a) => String(val1(a[0])).startsWith("#"),
  /* 글자 */
  TEXT: (a) => textFmt(serialOf(val1(a[0])), val1(a[1])),
  VALUE: (a) => num(val1(a[0])),
  SUBSTITUTE: (a) => { const s = String(val1(a[0]) ?? ""), from = String(val1(a[1])), to = String(val1(a[2]) ?? "");
    if (a[3] === undefined) return s.split(from).join(to);
    let n = num(val1(a[3])), i = -1;
    while (n-- > 0) { i = s.indexOf(from, i + 1); if (i < 0) return s; }
    return s.slice(0, i) + to + s.slice(i + from.length); },
  REPLACE: (a) => { const s = String(val1(a[0]) ?? ""); const st = num(val1(a[1])) - 1; const n = num(val1(a[2]));
    return s.slice(0, st) + String(val1(a[3]) ?? "") + s.slice(st + n); },
  FIND: (a) => { const i = String(val1(a[1]) ?? "").indexOf(String(val1(a[0])), (a[2] ? num(val1(a[2])) : 1) - 1);
    return i < 0 ? "#VALUE!" : i + 1; },
  SEARCH: (a) => { const i = String(val1(a[1]) ?? "").toLowerCase()
      .indexOf(String(val1(a[0])).toLowerCase(), (a[2] ? num(val1(a[2])) : 1) - 1);
    return i < 0 ? "#VALUE!" : i + 1; },
  REPT: (a) => String(val1(a[0]) ?? "").repeat(Math.max(0, num(val1(a[1])))),
  TEXTJOIN: (a) => { const sep = String(val1(a[0]) ?? ""); const skip = truthy(a[1]);
    return a.slice(2).flat().filter((v) => !skip || (v !== "" && v != null)).join(sep); },
  PROPER: (a) => String(val1(a[0]) ?? "").replace(/\b\w/g, (c) => c.toUpperCase()),
  EXACT: (a) => String(val1(a[0])) === String(val1(a[1])),
  /* 날짜 */
  /* 날짜 함수는 일련번호가 아니라 날짜로 보여 준다 — 엑셀도 칸을 날짜 서식으로 바꿔 준다 */
  DATE: (a) => dtext(Math.floor((Date.UTC(num(val1(a[0])), num(val1(a[1])) - 1, num(val1(a[2]))) - Date.UTC(1899, 11, 30)) / DAY)),
  DATEVALUE: (a) => serialOf(val1(a[0])),
  EDATE: (a) => { const d = fromSerial(serialOf(val1(a[0]))); const n = num(val1(a[1]));
    return dtext(Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate()) - Date.UTC(1899, 11, 30)) / DAY)); },
  EOMONTH: (a) => { const d = fromSerial(serialOf(val1(a[0]))); const n = num(val1(a[1]));
    return dtext(Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0) - Date.UTC(1899, 11, 30)) / DAY)); },
  WEEKDAY: (a) => fromSerial(serialOf(val1(a[0]))).getUTCDay() + 1,
  DAYS: (a) => serialOf(val1(a[0])) - serialOf(val1(a[1])),
  DATEDIF: (a) => { const s = fromSerial(serialOf(val1(a[0]))), e = fromSerial(serialOf(val1(a[1])));
    const u = String(val1(a[2])).toUpperCase();
    if (u === "D") return Math.round((e - s) / DAY);
    let m = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + (e.getUTCMonth() - s.getUTCMonth());
    if (e.getUTCDate() < s.getUTCDate()) m--;
    return u === "Y" ? Math.floor(m / 12) : m; },
  NETWORKDAYS: (a) => { let s = serialOf(val1(a[0])), e = serialOf(val1(a[1])); let n = 0;
    for (let d = s; d <= e; d++) { const w = fromSerial(d).getUTCDay(); if (w !== 0 && w !== 6) n++; } return n; },
  WORKDAY: (a) => { let d = serialOf(val1(a[0])); let n = num(val1(a[1]));
    while (n > 0) { d++; const w = fromSerial(d).getUTCDay(); if (w !== 0 && w !== 6) n--; } return dtext(d); },
  /* 재무 */
  PMT: (a) => PMTv(num(val1(a[0])), num(val1(a[1])), num(val1(a[2])), a[3] ? num(val1(a[3])) : 0, a[4] ? num(val1(a[4])) : 0),
  FV: (a) => { const r = num(val1(a[0])), n = num(val1(a[1])), p = num(val1(a[2])), pv = a[3] ? num(val1(a[3])) : 0;
    if (r === 0) return -(pv + p * n);
    const q = Math.pow(1 + r, n); return -(pv * q + p * (q - 1) / r); },
  PV: (a) => { const r = num(val1(a[0])), n = num(val1(a[1])), p = num(val1(a[2])), fv = a[3] ? num(val1(a[3])) : 0;
    if (r === 0) return -(fv + p * n);
    const q = Math.pow(1 + r, n); return -(fv + p * (q - 1) / r) / q; },
  NPER: (a) => { const r = num(val1(a[0])), p = num(val1(a[1])), pv = num(val1(a[2])), fv = a[3] ? num(val1(a[3])) : 0;
    if (r === 0) return -(pv + fv) / p;
    return Math.log((p - fv * r) / (p + pv * r)) / Math.log(1 + r); },
  NPV: (a) => { const r = num(val1(a[0])); const cs = a.slice(1).flat();
    return cs.reduce((s, v, i) => s + num(v) / Math.pow(1 + r, i + 1), 0); },
  RATE: (a) => { const n = num(val1(a[0])), p = num(val1(a[1])), pv = num(val1(a[2])), fv = a[3] ? num(val1(a[3])) : 0;
    let lo = -0.99, hi = 1, r = 0.05;
    for (let k = 0; k < 120; k++) { r = (lo + hi) / 2;
      const q = Math.pow(1 + r, n);
      const f = pv * q + p * (q - 1) / (r || 1e-9) + fv;
      if (f > 0) lo = r; else hi = r; }
    return r; },
  IRR: (a) => { const cs = flat1(a[0]).map(num);
    let lo = -0.9999, hi = 10, r = 0.1;
    const npv = (x) => cs.reduce((s, v, i) => s + v / Math.pow(1 + x, i), 0);
    for (let k = 0; k < 200; k++) { r = (lo + hi) / 2; if (npv(r) > 0) lo = r; else hi = r; }
    return r; },
});

const one = (a, asText, i = 0) => {
  const v = a[i];
  const x = Array.isArray(v) ? v[0] : v;
  return asText ? (x ?? "") : num(x);
};
const pick = (v, dflt) => { if (v === undefined) return dflt; const x = Array.isArray(v) ? v[0] : v; return x; };
const truthy = (v) => { const x = Array.isArray(v) ? v[0] : v; return x === true || (x !== false && num(x) !== 0) || String(x) === "TRUE"; };
const match = (v, cond) => {
  const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(cond.trim());
  const op = m[1] || "=", t = m[2];
  if (isNum(t) && isNum(v)) {
    const x = num(v), y = num(t);
    return op === "=" ? x === y : op === "<>" ? x !== y : op === "<" ? x < y
      : op === ">" ? x > y : op === "<=" ? x <= y : x >= y;
  }
  return op === "<>" ? String(v) !== t : String(v) === t;
};

/* ── 식을 읽는다 ── */
function parse(src, get, ctx) {
  let i = 0;
  const ws = () => { while (i < src.length && src[i] === " ") i++; };
  const expr = () => {
    let v = cmp();
    return v;
  };
  const cmp = () => {
    let v = add();
    ws();
    const m = /^(<=|>=|<>|=|<|>)/.exec(src.slice(i));
    if (m) {
      i += m[0].length;
      const r = add();
      const a = Array.isArray(v) ? v[0] : v, b = Array.isArray(r) ? r[0] : r;
      const bothNum = isNum(a) && isNum(b);
      const x = bothNum ? num(a) : String(a), y = bothNum ? num(b) : String(b);
      switch (m[0]) {
        case "=": return x === y; case "<>": return x !== y;
        case "<": return x < y; case ">": return x > y;
        case "<=": return x <= y; default: return x >= y;
      }
    }
    return v;
  };
  const add = () => {
    let v = mul();
    for (;;) {
      ws();
      const ch = src[i];
      if (ch === "+") { i++; v = num(flat(v)) + num(flat(mul())); }
      else if (ch === "-") { i++; v = num(flat(v)) - num(flat(mul())); }
      else if (ch === "&") { i++; v = String(flat(v) ?? "") + String(flat(mul()) ?? ""); }
      else return v;
    }
  };
  const mul = () => {
    let v = pow();
    for (;;) {
      ws();
      const ch = src[i];
      if (ch === "*") { i++; v = num(flat(v)) * num(flat(pow())); }
      else if (ch === "/") { i++; const d = num(flat(pow())); if (d === 0) throw new Error("#DIV/0!"); v = num(flat(v)) / d; }
      else return v;
    }
  };
  const pow = () => {
    let v = unary();
    ws();
    if (src[i] === "^") { i++; v = Math.pow(num(flat(v)), num(flat(unary()))); }
    return v;
  };
  const unary = () => {
    ws();
    if (src[i] === "-") { i++; return -num(flat(unary())); }
    if (src[i] === "+") { i++; return unary(); }
    let v = atom();
    ws();
    while (src[i] === "%") { i++; v = num(flat(v)) / 100; }
    return v;
  };
  const atom = () => {
    ws();
    if (src[i] === "(") { i++; const v = expr(); ws(); if (src[i] === ")") i++; return v; }
    if (src[i] === '"') {
      i++; let s = "";
      while (i < src.length && src[i] !== '"') s += src[i++];
      i++; return s;
    }
    const fn = /^([A-Za-z][A-Za-z0-9._]*)\s*\(/.exec(src.slice(i));
    if (fn) {
      const name = fn[1].toUpperCase();
      i += fn[0].length;
      const args = [];
      ws();
      if (src[i] === ")") i++;
      else {
        const lazy = name === "IFERROR" || name === "IFNA";
        for (;;) {
          if (lazy) {
            const back = i;
            try { args.push(expr()); }
            catch (e) {
              i = back; let d = 0;                 /* 터진 인자는 건너뛴다 */
              while (i < src.length) {
                const ch2 = src[i];
                if (ch2 === "(") d++;
                else if (ch2 === ")") { if (d === 0) break; d--; }
                else if (ch2 === "," && d === 0) break;
                i++;
              }
              args.push(String(e.message || "#VALUE!"));
            }
          } else args.push(expr());
          ws();
          if (src[i] === ",") { i++; continue; }
          if (src[i] === ")") { i++; break; }
          break;
        }
      }
      const f = FN[name];
      if (!f) throw new Error("#NAME?");
      return f(args, ctx);
    }
    const sh = /^(?:'([^']+)'|([A-Za-z0-9가-힣_]+))!(\$?[A-Za-z]{1,3}\$?\d{1,7})(?:\s*:\s*(\$?[A-Za-z]{1,3}\$?\d{1,7}))?/.exec(src.slice(i));
    if (sh && ctx && ctx.sheet) {
      i += sh[0].length;
      const who = sh[1] || sh[2];
      const g2 = ctx.sheet(who);
      if (!g2) throw new Error("#REF!");
      if (sh[4]) {
        const ats = rangeAts(sh[3], sh[4]);
        const vals = ats.map(g2);
        const byRow = new Map();
        ats.forEach((at, k) => { const r = Number(at.split(":")[0]);
          if (!byRow.has(r)) byRow.set(r, []); byRow.get(r).push(vals[k]); });
        vals.rows = [...byRow.keys()].sort((x, y) => x - y).map((r) => byRow.get(r));
        return vals;
      }
      return g2(refAt(sh[3]));
    }
    const rg = /^\$?[A-Za-z]{1,3}\$?\d{1,7}\s*:\s*\$?[A-Za-z]{1,3}\$?\d{1,7}/.exec(src.slice(i));
    if (rg) {
      i += rg[0].length;
      const [a, b] = rg[0].split(":").map((x) => x.trim());
      const ats = rangeAts(a, b);
      const vals = ats.map(get);
      const byRow = new Map();
      ats.forEach((at, i) => {
        const r = Number(at.split(":")[0]);
        if (!byRow.has(r)) byRow.set(r, []);
        byRow.get(r).push(vals[i]);
      });
      vals.rows = [...byRow.keys()].sort((x, y) => x - y).map((r) => byRow.get(r));
      vals.src = ats.map((at) => String((ctx && ctx.raw ? ctx.raw(at) : "") ?? ""));
      return vals;
    }
    const rf = /^\$?[A-Za-z]{1,3}\$?\d{1,7}/.exec(src.slice(i));
    if (rf) { i += rf[0].length; return get(refAt(rf[0])); }
    const nm = /^-?\d+(\.\d+)?([eE][-+]?\d+)?/.exec(src.slice(i));
    if (nm) { i += nm[0].length; return Number(nm[0]); }
    const word = /^(TRUE|FALSE)\b/i.exec(src.slice(i));
    if (word) { i += word[0].length; return word[0].toUpperCase() === "TRUE"; }
    const dn = /^[A-Za-z가-힣_][A-Za-z0-9가-힣_.]*/.exec(src.slice(i));
    if (dn && ctx && ctx.names && ctx.names[dn[0]]) {
      i += dn[0].length;
      return parse(String(ctx.names[dn[0]]).replace(/^=/, ""), get, ctx);
    }
    throw new Error("#VALUE!");
  };
  const flat = (v) => (Array.isArray(v) ? v[0] : v);
  const out = expr();
  return Array.isArray(out) ? out[0] : out;
}

/**
 * 수식을 계산해 보여 줄 글자로 돌려준다.
 * @param text  칸의 글자 (= 로 시작하지 않으면 그대로)
 * @param raw   다른 칸의 글자를 주는 함수 ("행:열" → 글자)
 */
/** 화면에서 함수 이름을 일러 주려고 쓴다 */
export const FN_NAMES = Object.keys(FN).sort();

export const calcCell = (text, raw, ctx0) => {
  const ctx = Object.assign({}, ctx0, { raw });
  const t = String(text ?? "");
  if (!t.startsWith("=")) return t;
  /* 가리키던 칸이 지워진 수식 — 엑셀은 #VALUE! 가 아니라 #REF! 를 보여 준다 */
  if (t.includes("#REF!")) return "#REF!";
  const seen = new Set();
  const get = (at) => {
    if (!at) return "";
    if (seen.has(at)) throw new Error("#순환!");
    const v = String(raw(at) ?? "");
    if (!v.startsWith("=")) return v;
    seen.add(at);
    try { return parse(v.slice(1), get, ctx); } finally { seen.delete(at); }
  };
  try {
    const v = parse(t.slice(1), get, ctx);
    if (v === true) return "TRUE";
    if (v === false) return "FALSE";
    /*
     * 엑셀은 셈을 유효숫자 15자리로 맞춘다 — 1999999999998.0002 같은 끝자리를 없앤다.
     * 다만 0.166666666666667 처럼 길게 보여 주지는 않으니, 보이는 자릿수는 소수 10자리까지로 둔다
     * (파일에서 다시 읽을 때의 일반 서식과도 같아진다).
     */
    if (typeof v === "number") {
      if (!Number.isFinite(v)) return "#NUM!";
      const q = Number(v.toPrecision(15));
      return String(Math.abs(q) < 1e10 ? Math.round(q * 1e10) / 1e10 : q);
    }
    return String(v ?? "");
  } catch (e) {
    return String(e.message || "#VALUE!").startsWith("#") || String(e.message).startsWith("#순환")
      ? e.message : "#VALUE!";
  }
};
