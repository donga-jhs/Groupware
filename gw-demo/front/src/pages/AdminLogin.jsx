import { useCallback, useEffect, useState } from "react";
import { api, fmtDt } from "../api";

/**
 * 접속 기록.
 *
 * 비밀번호를 거푸 틀리는 계정이 있으면 여기에 먼저 쌓인다.
 * 머리의 숫자는 최근 하루치다 — 평소와 다른 날을 눈으로 바로 알아보라고 둔다.
 */
export default function AdminLogin() {
  const [rows, setRows] = useState([]);
  const [sum, setSum] = useState(null);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setMsg("");
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set("q", q.trim());
      setRows(await api.get("/api/admin/audit/login/list?" + p));
      setSum(await api.get("/api/admin/audit/login/summary"));
    } catch (e) {
      setMsg(e.message);
    }
  }, [q]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <h2 className="ttl">접속 기록</h2>
      <p className="sub">
        로그인 시도. <b>실패가 몰리면</b> 여기에 먼저 보인다.
      </p>

      {sum && (
        <div className="card">
          <h3>
            최근 하루 <small>24시간</small>
          </h3>
          <div className="btns" style={{ gap: 24, fontSize: 15 }}>
            <span>
              성공 <b>{sum.oks}</b>번
            </span>
            <span style={{ color: Number(sum.fails) > 0 ? "#b4232a" : undefined }}>
              실패 <b>{sum.fails}</b>번
            </span>
            <span style={{ color: Number(sum.fail_ids) > 2 ? "#b4232a" : undefined }}>
              실패한 계정 <b>{sum.fail_ids}</b>개
            </span>
          </div>
        </div>
      )}

      <div className="card">
        <h3>찾기</h3>
        <div className="btns" style={{ flexWrap: "wrap", gap: 8 }}>
          <input
            className="i"
            style={{ flex: "1 1 min(100%, 240px)" }}
            placeholder="로그인 아이디"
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
          이력 <small>{rows.length}건</small>
        </h3>
        <table className="t">
          <thead>
            <tr>
              <th style={{ width: "22%" }}>사람</th>
              <th style={{ width: "22%" }}>아이디</th>
              <th className="c" style={{ width: "12%" }}>
                결과
              </th>
              <th style={{ width: "22%" }}>어디서</th>
              <th style={{ width: "22%" }}>때</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.hist_id}>
                <td>{r.emp_nm || "—"}</td>
                <td>{r.login_id}</td>
                <td className="c">
                  {r.result_cd === "OK" ? (
                    <span className="tag g">성공</span>
                  ) : (
                    <span className="tag r">실패</span>
                  )}
                </td>
                <td>
                  <small>{r.ip}</small>
                </td>
                <td>{fmtDt(r.logged_at)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5}>
                  <div className="empty">기록이 없습니다.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
