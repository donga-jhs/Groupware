import { useEffect, useState } from "react";
import { api, downloadFile, fmtD, initial } from "../api";
import Grid from "../components/Grid";
import Oss from "../components/Oss";

function Node({ n, picked, onPick }) {
  const [open, setOpen] = useState(true);
  const kids = n.children || [];
  return (
    <div>
      <div className="node org-tree-row">
        {kids.length ? (
          <button type="button" className="org-tree-toggle" aria-label={n.dept_nm + (open ? " 접기" : " 펼치기")}
            aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "▾" : "▸"}</button>
        ) : <span className="org-tree-toggle" aria-hidden="true" />}
        <button type="button" className="org-tree-name" aria-pressed={picked === n.dept_cd}
          onClick={() => onPick(n.dept_cd)}>{n.dept_nm}</button>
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

export default function Org({ compact = false, onPickMember, pickedMembers, initialDept = "" }) {
  const [tree, setTree] = useState([]);
  const [dept, setDept] = useState(initialDept);
  const [q, setQ] = useState("");
  const [emps, setEmps] = useState([]);
  const [one, setOne] = useState(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api.get("/api/org/tree").then(setTree);
  }, []);

  useEffect(() => {
    const p = new URLSearchParams();
    if (dept) p.set("deptCd", dept);
    if (q.trim()) p.set("q", q.trim());
    if (onPickMember) p.set("withSub", "false");
    let active = true;
    api.get("/api/org/emps?" + p.toString()).then((rows) => { if (active) setEmps(rows); });
    return () => { active = false; };
  }, [dept, q, onPickMember]);

  const cols = [
    { field: "emp_nm", headerName: "이름", width: 110 },
    { field: "title_nm", headerName: "직급", width: 90 },
    { field: "duty_nm", headerName: "직책", width: 90 },
    { field: "dept_nm", headerName: "부서", width: 150, filter: true },
    { field: "login_id", headerName: "아이디", width: 110 },
    { field: "email", headerName: "메일", flex: 1 },
    { field: "tel_no", headerName: "내선", width: 140 },
    { field: "mobile", headerName: "휴대폰", width: 140 },
    { field: "hire_dt", headerName: "입사일", width: 120, valueFormatter: (p) => fmtD(p.value) },
  ];

  return (
    <>
      {!onPickMember && <h2 className="ttl">조직도</h2>}

      <div className={"org-layout" + (compact ? "" : " org-layout-full")}>
        <div className="card org-tree">
          {/* 팝업에서는 「부서」 제목과 「전체」를 빼 둔다.
              맨 위 회사를 누르면 아래 부서가 모두 딸려 와 전체와 같다 */}
          {!compact && (
            <h3>
              부서
            </h3>
          )}
          <div className="tree">
            {!compact && (
              <div className="node org-tree-row">
                <span className="org-tree-toggle" aria-hidden="true" />
                <button type="button" className="org-tree-name" aria-pressed={dept === ""}
                  onClick={() => setDept("")}>전체</button>
              </div>
            )}
            {tree.map((n) => (
              <Node key={n.dept_cd} n={n} picked={dept} onPick={setDept} />
            ))}
          </div>
        </div>

        <div className={"org-directory" + (!compact && one ? " with-detail" : "")}>
          <div className="card">
            <div className="row org-search" style={{ marginBottom: 10 }}>
              <div style={{ flex: "3 1 240px" }}>
                <input
                  aria-label="구성원 검색" placeholder="이름 · 아이디 · 부서로 찾기"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              {!compact && <div style={{ flex: "0 0 auto" }}>
                <button
                  className="b"
                  onClick={() => {
                    setQ("");
                    setDept("");
                  }}
                >
                  조건 지우기
                </button>{" "}
                <button
                  className="b"
                  onClick={async () => {
                    const p = new URLSearchParams();
                    if (dept) p.set("deptCd", dept);
                    if (q.trim()) p.set("q", q.trim());
                    try {
                      setMsg("만드는 중…");
                      setMsg(await downloadFile("/api/org/emps/excel?" + p, "조직도.xlsx") + " 내려받았습니다.");
                    } catch (e) {
                      setMsg(e.message);
                    }
                  }}
                >
                  엑셀
                </button>
              </div>}
            </div>
            {compact ? (
              <>
                {!onPickMember && <p className="org-count">구성원 {emps.length}명</p>}
                {emps.length ? <ul className="org-member-list">
                  {emps.map((member) => (
                    <li key={member.emp_no}>
                      {onPickMember ? <label className="org-profile-select">
                        <input type="checkbox" checked={pickedMembers.includes(member.login_id)}
                          onChange={() => onPickMember(member.login_id)} />
                        <span>{member.emp_nm} {member.title_nm || "—"} / {member.duty_nm || "—"}</span>
                      </label> : <article className="org-profile">
                        <header className="org-profile-head">
                          <span className="org-member-avatar" aria-hidden="true">{initial(member.emp_nm)}</span>
                          <div><span className="org-profile-name">{member.emp_nm} {member.title_nm || "—"} / {member.duty_nm || "—"}</span><small>{member.login_id}</small></div>
                        </header>
                        <dl className="org-profile-contact">
                          <dt>부서</dt><dd>{member.dept_nm || "—"}</dd>
                          <dt>이메일</dt><dd>{member.email || "—"}</dd>
                          <dt>내선</dt><dd>{member.tel_no || "—"}</dd>
                          <dt>휴대폰</dt><dd>{member.mobile || "—"}</dd>
                        </dl>
                      </article>}
                    </li>
                  ))}
                </ul> : <p className="empty">표시할 구성원이 없습니다.</p>}
              </>
            ) : <Grid rows={emps} cols={cols} height="100%"
              getRowId={(p) => p.data.emp_no} onRowClick={setOne} />}
            {msg && (
              <div className="btns">
                <span className="msg">{msg}</span>
              </div>
            )}
          </div>

          {one && (
            <div className="card">
              <h3>
                사원 정보
                <button className="b sm" style={{ float: "right" }} onClick={() => setOne(null)}>
                  닫기
                </button>
              </h3>
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <span className="av" style={{ width: 52, height: 52, fontSize: 20, borderRadius: "50%", background: "#1b4ea8", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
                  {initial(one.emp_nm)}
                </span>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 700 }}>
                    {one.emp_nm} {one.title_nm || "—"} / {one.duty_nm || "—"}
                  </div>
                  <div className="sub" style={{ margin: 0 }}>
                    {one.dept_nm} · {one.login_id}
                    {one.role_cd === "ADMIN" && <span className="tag r"> 시스템 관리자</span>}
                  </div>
                </div>
              </div>
              <table className="t org-contact" style={{ marginTop: 12 }}>
                <tbody>
                  <tr>
                    <th style={{ width: 110 }}>사번</th>
                    <td>{one.emp_no}</td>
                    <th style={{ width: 110 }}>입사일</th>
                    <td>{fmtD(one.hire_dt)}</td>
                  </tr>
                  <tr>
                    <th>내선</th>
                    <td>{one.tel_no ? <a href={"tel:" + one.tel_no}>{one.tel_no}</a> : "—"}</td>
                    <th>휴대폰</th>
                    <td>{one.mobile ? <a href={"tel:" + one.mobile}>{one.mobile}</a> : "—"}</td>
                  </tr>
                  <tr>
                    <th>메일</th>
                    <td colSpan={3}>
                      {one.email ? <a href={"mailto:" + one.email}>{one.email}</a> : "—"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {!onPickMember && <Oss
        items={[
          ["AG Grid Community", "32.3.3", "MIT"],
          ["Apache POI", "5.3.0", "Apache-2.0", "엑셀 내려받기"],
        ]}
      />}
    </>
  );
}
