import { useCallback, useEffect, useState } from "react";
import { api, fmtDt } from "../api";

/**
 * 전자결재 문서 — 관리자 자리.
 *
 * 결재 문서는 통합검색에서 당사자에게만 보인다. 관리자도 거기서는 남의 문서를 못 본다.
 * 전체를 보는 길은 여기 하나뿐이다.
 */
const STATES = {
  pending: ["진행중", "y"],
  approved: ["완료", "g"],
  rejected: ["반려", "r"],
  withdrawn: ["회수", ""],
};

export default function AdminApproval() {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState("");
  const [drafter, setDrafter] = useState("");
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setMsg("");
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set("q", q.trim());
      if (drafter.trim()) p.set("drafter", drafter.trim());
      setRows(await api.get("/api/admin/audit/approval/list?" + p));
    } catch (e) {
      setMsg(e.message);
    }
  }, [q, drafter]);

  useEffect(() => {
    load();
    // 조회는 버튼·엔터로만 다시 돈다. 치는 중에 목록이 흔들리면 읽을 수가 없다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const show = async (id) => {
    if (open?.id === id) return setOpen(null);
    try {
      const d = await api.get("/api/admin/audit/approval/" + encodeURIComponent(id));
      setOpen({ id, ...d });
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <>
      <h2 className="ttl">전자결재 문서</h2>
      <p className="sub">
        결재선에 없어도 <b>전부</b> 보인다. 회수된 문서도 뺀 것 없이. 통합검색에서는 안 나온다.
      </p>

      <div className="card">
        <h3>찾기</h3>
        <div className="btns" style={{ flexWrap: "wrap", gap: 8 }}>
          <input
            className="i"
            style={{ flex: "1 1 min(100%, 280px)" }}
            placeholder="제목 또는 서식 이름"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
          />
          <input
            className="i"
            style={{ flex: "0 1 min(100%, 180px)" }}
            placeholder="기안자 아이디"
            value={drafter}
            onChange={(e) => setDrafter(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
          />
          <button className="b ok" onClick={load}>
            조회
          </button>
          <span className="msg bad">{msg}</span>
        </div>
      </div>

      <div className="card">
        <h3>
          문서 <small>{rows.length}건</small>
        </h3>
        <table className="t">
          <thead>
            <tr>
              <th style={{ width: "16%" }}>문서번호</th>
              <th style={{ width: "14%" }}>서식</th>
              <th>제목</th>
              <th style={{ width: "12%" }}>기안자</th>
              <th style={{ width: "14%" }}>기안일</th>
              <th className="c" style={{ width: "8%" }}>
                상태
              </th>
              <th className="r" style={{ width: "8%" }} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const [label, tone] = STATES[r.status] || [r.status, ""];
              return (
                <tr key={r.id}>
                  <td>
                    <small>{r.metadata.number}</small>
                  </td>
                  <td>{r.metadata.formName}</td>
                  <td>
                    <b>{r.metadata.title}</b>
                  </td>
                  <td>{r.metadata.drafterId}</td>
                  <td>{fmtDt(r.metadata.draftedAt)}</td>
                  <td className="c">
                    <span className={"tag " + tone}>{label}</span>
                  </td>
                  <td className="r">
                    <button className="b sm" onClick={() => show(r.id)}>
                      {open?.id === r.id ? "접기" : "열기"}
                    </button>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <div className="empty">문서가 없습니다.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="card">
          <h3>{open.title}</h3>
          <div className="sub" style={{ marginBottom: 10 }}>
            결재선 {open.steps?.map((s) => `${s.role} ${s.userId}`).join(" → ") || "—"}
            {open.references?.length > 0 && ` · 참조 ${open.references.join(", ")}`}
          </div>
          <div
            style={{
              border: "1px solid var(--line)",
              borderRadius: 8,
              padding: "14px 16px",
              maxHeight: "50vh",
              overflow: "auto",
              lineHeight: 1.7,
            }}
          >
            {(open.html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || "(본문 없음)"}
          </div>
        </div>
      )}
    </>
  );
}
