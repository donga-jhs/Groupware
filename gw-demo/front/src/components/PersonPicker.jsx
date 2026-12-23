import { useEffect, useMemo, useRef, useState } from "react";
import { api, initial } from "../api";
import { useAuth } from "../App";

/**
 * 공용 사람 고르기.
 *
 * 결재선·합의자·참조자·예약자 — 사람을 고르는 자리는 전부 이 하나를 쓴다.
 * 화면마다 따로 만들면 부서가 바뀔 때 전부 손봐야 한다.
 *
 *   <PersonField label="팀장" value={id}  onChange={setId} />            한 명
 *   <PersonField label="합의자" multi value={ids} onChange={setIds} />   여러 명
 */

function DeptTree({ nodes, picked, onPick }) {
  return (
    <div className="tree">
      {nodes.map((n) => (
        <Node key={n.dept_cd} n={n} picked={picked} onPick={onPick} />
      ))}
    </div>
  );
}

function Node({ n, picked, onPick }) {
  const [open, setOpen] = useState(true);
  const kids = n.children || [];
  return (
    <div>
      <div
        className={"node" + (picked === n.dept_cd ? " on" : "")}
        onClick={() => onPick(n.dept_cd)}
      >
        <span
          className="caret"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(!open);
          }}
        >
          {kids.length ? (open ? "▾" : "▸") : ""}
        </span>
        {n.dept_nm}
      </div>
      {open && kids.length > 0 && (
        <div className="kids">
          {kids.map((k) => (
            <Node key={k.dept_cd} n={k} picked={picked} onPick={onPick} />
          ))}
        </div>
      )}
    </div>
  );
}

export function PersonPicker({ title, multi, value, onClose, onOk, dept: startDept }) {
  const { me } = useAuth();
  const [tree, setTree] = useState([]);
  // 창을 열면 내 팀부터 보인다. 남의 부서를 찾는 일보다 내 팀 사람을 고르는 일이 훨씬 잦다.
  // startDept 를 주면 그 부서로, 빈 문자열을 주면 「전체」로 연다.
  const [dept, setDept] = useState(startDept === undefined ? (me?.deptCd || "") : startDept);
  const body = useRef(null);
  const [q, setQ] = useState("");
  const [emps, setEmps] = useState([]);
  const [sel, setSel] = useState(() => (multi ? [...(value || [])] : value ? [value] : []));

  useEffect(() => {
    api.get("/api/org/tree").then(setTree).catch(() => setTree([]));
  }, []);

  // 내 팀이 나무 아래쪽에 있으면 안 보인다. 그린 뒤에 그 자리로 굴려 준다
  useEffect(() => {
    if (!dept || !body.current) return;
    const on = body.current.querySelector(".node.on");
    if (on) on.scrollIntoView({ block: "center" });
  }, [tree, dept]);

  useEffect(() => {
    const p = new URLSearchParams();
    if (dept) p.set("deptCd", dept);
    if (q.trim()) p.set("q", q.trim());
    api.get("/api/org/emps?" + p.toString()).then(setEmps).catch(() => setEmps([]));
  }, [dept, q]);

  const byId = useMemo(() => {
    const m = {};
    emps.forEach((e) => (m[e.login_id] = e));
    return m;
  }, [emps]);

  const toggle = (id) => {
    if (!multi) {
      setSel([id]);
      return;
    }
    setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  };

  return (
    <div className="dim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <header>
          <b>{title || "사람 고르기"}</b>
          <button type="button" className="x" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="body" ref={body}>
          <div className="left">
            {/* 「전체」는 두지 않는다 — 맨 위 회사를 누르면 아래 부서가 모두 딸려 와 같다 */}
            <DeptTree nodes={tree} picked={dept} onPick={setDept} />
          </div>

          <div className="right">
            <div className="search">
              <input
                autoFocus
                placeholder="이름 · 아이디 · 부서로 찾기"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="people">
              {emps.length === 0 && <div className="empty">해당하는 사람이 없습니다.</div>}
              {emps.map((e) => (
                <div
                  key={e.login_id}
                  className={"person" + (sel.includes(e.login_id) ? " on" : "")}
                  onClick={() => toggle(e.login_id)}
                  onDoubleClick={() => onOk(multi ? [...new Set([...sel, e.login_id])] : e.login_id)}
                >
                  <span className="av">{initial(e.emp_nm)}</span>
                  <span>
                    <span className="nm">
                      {e.emp_nm} <small>{e.title_nm || "—"} / {e.duty_nm || "—"}</small>
                    </span>
                    <br />
                    <span className="dt">
                      {e.dept_nm} · {e.login_id}
                    </span>
                  </span>
                  {sel.includes(e.login_id) && (
                    <span style={{ marginLeft: "auto", color: "#1b4ea8", fontWeight: 700 }}>✓</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <footer>
          <div className="chips" style={{ flex: 1 }}>
            {sel.length === 0 && <span className="msg">고른 사람이 없습니다</span>}
            {sel.map((id) => (
              <span className="chip" key={id}>
                {byId[id] ? byId[id].emp_nm : id}
                <button type="button" onClick={() => setSel(sel.filter((x) => x !== id))}>×</button>
              </span>
            ))}
          </div>
          <button type="button" className="b" onClick={onClose}>
            취소
          </button>
          <button type="button" className="b p" onClick={() => onOk(multi ? sel : sel[0] || "")}>
            선택 ({sel.length})
          </button>
        </footer>
      </div>
    </div>
  );
}

/** 입력칸처럼 쓰는 껍데기. 누르면 위 팝업이 뜬다 */
export function PersonField({ label, multi, value, onChange, users, dept }) {
  const [open, setOpen] = useState(false);
  const ids = multi ? value || [] : value ? [value] : [];
  const name = (id) => {
    const u = (users || []).find((x) => x.loginId === id || x.login_id === id);
    return u ? (u.empNm || u.emp_nm) + " " + (u.titleNm || u.title_nm || "—") + " / " + (u.dutyNm || u.duty_nm || "—") : id;
  };

  return (
    <div>
      {label && <label>{label}</label>}
      <div className="pickbox" onClick={() => setOpen(true)}>
        {ids.length === 0 && <span className="ph">누르면 조직도에서 고릅니다</span>}
        {ids.map((id) => (
          <span className="chip" key={id}>
            {name(id)}
            <button type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(multi ? ids.filter((x) => x !== id) : "");
              }}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      {open && (
        <PersonPicker
          title={label}
          multi={multi}
          dept={dept}
          value={value}
          onClose={() => setOpen(false)}
          onOk={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
