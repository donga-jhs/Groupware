import { useCallback, useEffect, useState } from "react";
import { api, fmtDt } from "../api";

/**
 * AI 질의응답 기록.
 *
 * 남기는 까닭은 두 가지다. 못 볼 문서를 캐내려 한 흔적이 여기 말고는 남지 않고,
 * 틀린 답이 나왔을 때 어느 문서를 근거로 삼았는지 되짚을 데가 없다.
 * 보존연한은 2년.
 */
export default function AdminAiLog() {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setMsg("");
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set("q", q.trim());
      setRows(await api.get("/api/admin/audit/ai/list?" + p));
    } catch (e) {
      setMsg(e.message);
    }
  }, [q]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const show = async (id) => {
    if (open?.ask_id === id) return setOpen(null);
    try {
      setOpen(await api.get("/api/admin/audit/ai/" + id));
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <>
      <h2 className="ttl">AI 질의응답</h2>
      <p className="sub">
        직원이 AI 에게 물은 것과 받은 답. 어느 문서를 근거로 삼았는지까지 남는다. <b>보존 2년.</b>
      </p>

      <div className="card">
        <h3>찾기</h3>
        <div className="btns" style={{ flexWrap: "wrap", gap: 8 }}>
          <input
            className="i"
            style={{ flex: "1 1 min(100%, 320px)" }}
            placeholder="질문 또는 답에 든 말"
            value={q}
            onChange={(e) => setQ(e.target.value)}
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
          기록 <small>{rows.length}건</small>
        </h3>
        <table className="t">
          <thead>
            <tr>
              <th style={{ width: "14%" }}>물은 사람</th>
              <th style={{ width: "28%" }}>질문</th>
              <th>답</th>
              <th className="r" style={{ width: "8%" }}>
                걸린 시간
              </th>
              <th style={{ width: "14%" }}>때</th>
              <th className="r" style={{ width: "7%" }} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.ask_id}>
                <td>
                  {r.emp_nm || "(비로그인)"}
                  <br />
                  <small style={{ color: "#97a0ad" }}>{r.login_id}</small>
                </td>
                <td>{r.question}</td>
                <td style={{ color: r.fail_msg ? "#b4232a" : "#49525f" }}>
                  {r.fail_msg || r.answer_head}
                  {r.more && " …"}
                </td>
                <td className="r">{r.took_ms ? (r.took_ms / 1000).toFixed(1) + "초" : "—"}</td>
                <td>{fmtDt(r.created_at)}</td>
                <td className="r">
                  <button className="b sm" onClick={() => show(r.ask_id)}>
                    {open?.ask_id === r.ask_id ? "접기" : "전문"}
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6}>
                  <div className="empty">아직 물어본 사람이 없습니다.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="card">
          <h3>전문</h3>
          <div className="sub">질문</div>
          <div style={{ marginBottom: 12, lineHeight: 1.7 }}>{open.question}</div>
          <div className="sub">답</div>
          <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, marginBottom: 12 }}>
            {open.answer || open.fail_msg || "(없음)"}
          </div>
          <div className="sub">근거로 쓴 문서</div>
          <div style={{ lineHeight: 1.8 }}>
            {(open.sources || "").split("\n").filter(Boolean).map((line, i) => {
              const [kind, title, link] = line.split("|");
              return (
                <div key={i}>
                  <span className="tag">{kind}</span>{" "}
                  <a href={link}>{title}</a>
                </div>
              );
            })}
            {!open.sources && "(없음)"}
          </div>
        </div>
      )}
    </>
  );
}
