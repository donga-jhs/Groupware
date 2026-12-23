/**
 * 오피스 리본.
 *
 * 탭 → 묶음 → 단추. 오피스와 같은 짜임이다.
 * 좁아지면 오른쪽 묶음부터 접어 단추 하나로 만들고, 누르면 묶음이 통째로 펼쳐진다 — 엑셀과 같다.
 * 화살표가 달린 단추는 눌러 펼치면 속 항목이 나온다.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CaretDown, CaretRight, iconOf } from "./ribbonIcons";

/* ───────── 펼침 자리 ───────── */

/** 화면 어디든 띄우는 작은 창. 바깥을 누르거나 Esc 로 닫는다 */
function Pop({ at, onClose, children, wide }) {
  const box = useRef(null);
  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key); };
  }, [onClose]);
  /* 화면 밖으로 넘치면 안으로 끌어들인다 — 오른쪽이면 왼쪽으로, 아래면 위로 */
  const [nudge, setNudge] = useState({ x: 0, y: 0, cap: null });
  useLayoutEffect(() => {
    if (!box.current) return;
    const r = box.current.getBoundingClientRect();
    const x = Math.min(0, window.innerWidth - 8 - r.right);
    let y = 0, cap = null;
    const room = window.innerHeight - 8 - r.top;
    if (r.height > room) {
      /* 위쪽에 더 넉넉하면 단추 위로 올려 띄운다 */
      const up = (at?.top ?? at?.y ?? 0) - 8;
      if (up > room) { y = -(r.height + (at?.h || 26) + 4); cap = Math.min(r.height, up); }
      else cap = room;
    }
    setNudge({ x, y, cap });
  }, [at]);
  return (
    <div ref={box} className={"rb-pop" + (wide ? " wide" : "")}
      style={{ left: Math.max(8, (at?.x || 0) + nudge.x), top: Math.max(8, (at?.y || 0) + nudge.y),
        maxHeight: nudge.cap ? nudge.cap + "px" : undefined }}>
      {children}
    </div>
  );
}

/** 펼친 메뉴 한 줄 */
function Row({ it, onPick }) {
  if (it.sep) return <div className="rb-m-sep" />;
  if (it.head) return <div className="rb-m-head">{it.head}</div>;
  /* 표 스타일 갤러리 */
  if (it.gallery) {
    return (
      <div className="rb-tgal">
        {it.gallery.groups.map((g) => (
          <div key={g.head}>
            <div className="rb-m-head">{g.head}</div>
            <div className="rb-tgal-row">
              {g.rows.map((r) => (
                <button key={r.t} type="button" className="rb-tgal-b" title={r.t}
                  onClick={() => onPick(r)}>
                  <span style={{ background: r.head, height: "6px", display: "block" }} />
                  <span style={{ background: r.band, height: "4px", display: "block" }} />
                  <span style={{ background: "#fff", height: "4px", display: "block" }} />
                  <span style={{ background: r.band, height: "4px", display: "block" }} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }
  /* 색판 — 어디서 색을 고르든 같은 판 */
  if (it.grid) {
    const { pre, theme } = it.grid;
    return <PaletteBody value={null} theme={theme}
      onPick={(c) => onPick({ act: pre + (c || "none"), t: c || "없음" })}
      noneLabel={null} />;
  }
  return (
    <button type="button" className="rb-m" onClick={() => onPick(it)}>
      <span className="rb-m-i">{(it.ic && iconOf(null, it.ic)) || it.i || ""}</span>
      <span className="rb-m-t">{it.t}</span>
      {it.sub && <span className="rb-m-arrow"><CaretRight /></span>}
    </button>
  );
}

/** 메뉴. sub 가 있으면 그 자리에서 한 겹 더 들어간다 */
export function MenuList({ items, onPick }) {
  const [deep, setDeep] = useState(null);
  if (deep) {
    return (
      <>
        <button type="button" className="rb-m rb-m-back" onClick={() => setDeep(null)}>‹ {deep.t}</button>
        <div className="rb-m-sep" />
        {deep.sub.map((s, i) => <Row key={i} it={s} onPick={onPick} />)}
      </>
    );
  }
  return items.map((it, i) => (
    <Row key={i} it={it} onPick={(x) => (x.sub ? setDeep(x) : onPick(x))} />
  ));
}

/* ───────── 리본 ───────── */

export function Ribbon({ tabs, tab, onTab, children }) {
  return (
    <div className="rb">
      <div className="rb-tabs">
        {tabs.map((t) => (
          <button key={t} type="button" className={t === tab ? "on" : ""} onClick={() => onTab(t)}>{t}</button>
        ))}
      </div>
      <Body tab={tab}>{children}</Body>
    </div>
  );
}

/**
 * 묶음이 다 안 들어가면 오른쪽부터 접는다.
 * 접힌 묶음은 「이름 ▾」 단추가 되고, 누르면 묶음 그대로 펼쳐진다.
 */
function Body({ tab, children }) {
  const box = useRef(null);
  const [fold, setFold] = useState(0);      // 오른쪽에서 몇 개를 접었나
  const [open, setOpen] = useState(null);
  const kids = Array.isArray(children) ? children.filter(Boolean) : [children].filter(Boolean);

  /* 묶음 폭을 「전부 펼친 상태」에서 한 번 재 두고, 그 값으로 몇 개를 접을지 한 번에 정한다.
     scrollWidth 로 재면 flex 안에서 넘침이 안 잡혀 한 번 접고 멈춘다 — 그래서 직접 잰다. */
  const [w, setW] = useState(null);

  useLayoutEffect(() => { setW(null); setOpen(null); }, [tab]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (w === null) {
      /* 재기 전에 반드시 전부 펼쳐 둔다 — 접힌 채로 재면 폭이 틀린다 */
      if (fold !== 0) { setFold(0); return; }
      setW([...el.children].map((c) => c.getBoundingClientRect().width));
      return;
    }
    const room = el.clientWidth;
    const FOLD = 72, GAP = 6;
    let sum = w.reduce((t, x) => t + x + GAP, 0);
    let n = 0;
    while (sum > room && n < w.length - 1) { sum -= w[w.length - 1 - n] + GAP; sum += FOLD + GAP; n++; }
    if (n !== fold) setFold(n);
  }, [w, fold, tab]);

  useEffect(() => {
    const on = () => { setW(null); setOpen(null); };
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  const cut = fold > 0 ? kids.length - fold : kids.length;
  const shown = kids.slice(0, cut);
  const hidden = kids.slice(cut);

  return (
    <div className="rb-body" ref={box}>
      {shown}
      {hidden.map((g, i) => (
        <button key={"fold" + i} type="button" className="rb-g rb-fold"
          title={(g.props?.name || "") + " 펼치기"}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setOpen(open?.i === i ? null : { i, x: r.left, y: r.bottom + 2, top: r.top, h: r.height });
          }}>
          {/* 접힌 묶음도 그 묶음의 첫 아이콘을 보여 줘야 구분이 된다 */}
          <span className="rb-fold-i">{g?.props?.icon || "▦"}</span>
          <span className="rb-fold-n">{g.props?.name} <CaretDown /></span>
        </button>
      ))}
      {open && hidden[open.i] && (
        <Pop at={open} wide onClose={() => setOpen(null)}>
          <div className="rb-pop-g">{hidden[open.i]}</div>
        </Pop>
      )}
    </div>
  );
}

export function Group({ name, icon, children }) {
  return (
    <div className="rb-g" data-icon={icon}>
      <div className="rb-g-body">{children}</div>
      <div className="rb-g-name">{name}</div>
    </div>
  );
}

/**
 * 단추. menu 를 주면 화살표가 붙고, 누르면 속 항목이 펼쳐진다.
 * split 이면 윗부분은 바로 실행, 화살표만 펼침 — 엑셀의 「붙여넣기」·「테두리」가 이 꼴이다.
 */
export function B({ icon, label, title, on, big, wide, disabled, onClick, menu, split, onPick }) {
  const [at, setAt] = useState(null);
  const open = (e) => {
    const r = e.currentTarget.closest(".rb-b-wrap").getBoundingClientRect();
    setAt(at ? null : { x: r.left, y: r.bottom + 2, top: r.top, h: r.height });
  };
  const btn = (
    <button type="button" title={title || label}
      className={"rb-b" + (big ? " big" : "") + (wide ? " wide" : "") + (on ? " on" : "")
        + (menu && !split ? " hasmenu" : "")}
      disabled={disabled}
      onClick={menu && !split ? open : onClick}>
      <span className="rb-i">{icon}</span>
      {(big || wide) && <span className="rb-l">{label}</span>}
      {menu && !split && <span className="rb-arrow"><CaretDown /></span>}
    </button>
  );
  if (!menu) return <span className="rb-b-wrap">{btn}</span>;
  return (
    /* 큰 단추는 엑셀처럼 화살표가 글자 아래에 온다 */
    <span className={"rb-b-wrap" + (big && split ? " col" : "")}>
      {btn}
      {split && (
        <button type="button" className={"rb-split" + (big ? " big" : "")} title={(title || label) + " 펼치기"}
          disabled={disabled} onClick={open}><CaretDown /></button>
      )}
      {at && (
        <Pop at={at} onClose={() => setAt(null)}>
          <MenuList items={menu} onPick={(x) => { setAt(null); (onPick || onClick)?.(x); }} />
        </Pop>
      )}
    </span>
  );
}

/** 고르기 칸 */
export function Pick({ value, onChange, options, width, title }) {
  return (
    <select className="rb-s" title={title} value={value ?? ""} style={width ? { width } : undefined}
      onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  );
}

/* ───────── 색 ─────────
 * 엑셀 색 판 그대로. 윗단은 통합 문서 테마에서 나온 10칸과 그 밝게·어둡게 5단,
 * 아랫단은 어느 문서에서나 같은 표준 색이다.
 * 테마 칸을 고르면 RGB 가 아니라 「theme:번호:밝기」로 넘긴다 — 나중에 테마를 바꾸면 같이 바뀐다.
 */
const THEME_COLS = [
  { slot: "lt1", idx: 0, t: "흰색, 배경 1", tints: [0, -0.05, -0.15, -0.25, -0.35, -0.5] },
  { slot: "dk1", idx: 1, t: "검정, 텍스트 1", tints: [0, 0.5, 0.35, 0.25, 0.15, 0.05] },
  { slot: "lt2", idx: 2, t: "흰색, 배경 2", tints: [0, -0.1, -0.25, -0.5, -0.75, -0.9] },
  { slot: "dk2", idx: 3, t: "검정, 텍스트 2", tints: [0, 0.8, 0.6, 0.4, -0.25, -0.5] },
  { slot: "accent1", idx: 4, t: "강조 1", tints: [0, 0.8, 0.6, 0.4, -0.25, -0.5] },
  { slot: "accent2", idx: 5, t: "강조 2", tints: [0, 0.8, 0.6, 0.4, -0.25, -0.5] },
  { slot: "accent3", idx: 6, t: "강조 3", tints: [0, 0.8, 0.6, 0.4, -0.25, -0.5] },
  { slot: "accent4", idx: 7, t: "강조 4", tints: [0, 0.8, 0.6, 0.4, -0.25, -0.5] },
  { slot: "accent5", idx: 8, t: "강조 5", tints: [0, 0.8, 0.6, 0.4, -0.25, -0.5] },
  { slot: "accent6", idx: 9, t: "강조 6", tints: [0, 0.8, 0.6, 0.4, -0.25, -0.5] },
];
const STANDARD = [
  ["#C00000", "진한 빨강"], ["#FF0000", "빨강"], ["#FFC000", "주황"], ["#FFFF00", "노랑"],
  ["#92D050", "연한 녹색"], ["#00B050", "녹색"], ["#00B0F0", "연한 파랑"], ["#0070C0", "파랑"],
  ["#002060", "진한 파랑"], ["#7030A0", "자주"],
];
const TINT_NAME = (t) => (t === 0 ? "" : t > 0 ? ` 밝게 ${Math.round(t * 100)}%` : ` 어둡게 ${Math.round(-t * 100)}%`);

/** 밝기 섞기 — 엑셀이 테마 색에 쓰는 셈법 */
export function tinted(hex, tint) {
  const h = (hex || "#000000").replace("#", "");
  const n = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const q = n.map((c) => (tint >= 0 ? c + (255 - c) * tint : c * (1 + tint)));
  return "#" + q.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0")).join("");
}

/** 「theme:4:0.4」 같은 값을 지금 테마로 풀어 실제 색으로 */
export function realColor(v, theme) {
  if (!v || typeof v !== "string") return v;
  if (!v.startsWith("theme:")) return v;
  const [, i, t] = v.split(":");
  const col = THEME_COLS.find((c) => String(c.idx) === i);
  const base = theme?.colors?.[col?.slot || "dk1"];
  return tinted(base ? "#" + base : "#000000", Number(t) || 0);
}

/**
 * 색판 속. 엑셀의 색 고르기 판 그대로 — 테마 색 · 표준 색 · 다른 색.
 * 색을 묻는 자리는 모두 이것을 쓴다(브라우저 입력창을 띄우지 않는다).
 */
export function PaletteBody({ value, theme, onPick, noneLabel = "채우기 없음" }) {
  const more = useRef(null);
  const shown = realColor(value, theme) || "#1B4EA8";
  return (
    <>
      {noneLabel && (
        <>
          <button type="button" className="rb-m" onClick={() => onPick("")}>
            <span className="rb-m-i">✕</span><span className="rb-m-t">{noneLabel}</span>
          </button>
          <div className="rb-m-sep" />
        </>
      )}
      <div className="rb-m-head">테마 색</div>
      <div className="rb-pal">
        {THEME_COLS.map((col) => (
          <div key={col.slot} className="rb-pal-col">
            {col.tints.map((t, r) => {
              const base = "#" + (theme?.colors?.[col.slot] || (col.slot === "lt1" ? "FFFFFF" : "000000"));
              const show = tinted(base, t);
              const val = "theme:" + col.idx + ":" + t;
              return (
                <button key={r} type="button" className={"rb-c" + (value === val ? " on" : "")}
                  style={{ background: show }} title={col.t + TINT_NAME(t)}
                  onClick={() => onPick(val)} />
              );
            })}
          </div>
        ))}
      </div>
      <div className="rb-m-head">표준 색</div>
      <div className="rb-pal one">
        {STANDARD.map(([c, n]) => (
          <div key={c} className="rb-pal-col">
            <button type="button" className={"rb-c" + (value === c ? " on" : "")}
              style={{ background: c }} title={n} onClick={() => onPick(c)} />
          </div>
        ))}
      </div>
      <div className="rb-m-sep" />
      {/* 엑셀의 「다른 색…」 — 입력창이 아니라 색 고르는 판을 연다 */}
      <button type="button" className="rb-m" onClick={() => more.current?.click()}>
        <span className="rb-m-i">🎨</span><span className="rb-m-t">다른 색…</span>
        <input ref={more} type="color" defaultValue={shown}
          style={{ width: 0, height: 0, opacity: 0, border: 0, padding: 0 }}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onPick(e.target.value)} />
      </button>
    </>
  );
}

/**
 * 색 고르기. 엑셀처럼 단추 하나에 지금 색을 띠로 보이고,
 * 화살표를 누르면 색판이 펼쳐진다.
 */
export function Colors({ list, value, onChange, title, kind, theme }) {
  const [at, setAt] = useState(null);
  const open = (e) => {
    const r = e.currentTarget.closest(".rb-b-wrap").getBoundingClientRect();
    setAt(at ? null : { x: r.left, y: r.bottom + 2, top: r.top, h: r.height });
  };
  const shown = realColor(value, theme);
  const pick = (c) => { setAt(null); onChange(c); };
  return (
    <span className="rb-b-wrap">
      <button type="button" className="rb-b rb-ink" title={title}
        onClick={() => onChange(value || (list && list[1]) || "#C00000")}>
        <span className="rb-i">{iconOf(null, kind === "fill" ? "채우기 색" : "글꼴 색") || (kind === "fill" ? "🪣" : "가")}</span>
        <span className="rb-ink-bar" style={{ background: shown || (kind === "fill" ? "#FFFF00" : "#C00000") }} />
      </button>
      <button type="button" className="rb-split" title={title + " 펼치기"} onClick={open}><CaretDown /></button>
      {at && (
        <Pop at={at} onClose={() => setAt(null)}>
          <PaletteBody value={value} theme={theme} onPick={pick}
            noneLabel={kind === "fill" ? "채우기 없음" : "자동"} />
        </Pop>
      )}
    </span>
  );
}
