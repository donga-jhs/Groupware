import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../App";

// 시연용 계정은 비즈테크팀 사람들로 둔다.
// 대표이사 · 본부장 · 실장은 남의 계정이라 아이디와 비밀번호가 화면에 박히면 곤란하다.
const DEMO = [
  ["jhjang", "장지희 부장"],
  ["burinake", "김준영 부장"],
  ["reo8082", "조혜린 부장"],
  ["dokkomary", "고정희 차장"],
  ["asas1854", "장현수 대리"],
  ["uoayif", "홍지현 대리"],
  ["admin", "관리자"],
];

export default function Login() {
  const { me, ready, reload } = useAuth();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();
  // 로그인하면 늘 메인으로 간다.
  // 전에는 「막히기 전에 보던 곳」으로 돌려보냈는데, 서버를 다시 띄우면 그때 보던 화면
  // (환경설정 같은 것)으로 바로 떨어져 메인을 못 보게 된다.
  const from = new URLSearchParams(loc.search).get("bare") === "1" ? "/m?bare=1" : "/home";

  if (ready && me) {
    return <Navigate to={from} replace />;
  }

  const signIn = async (loginId, password) => {
    setErr("");
    setBusy(true);
    try {
      await api.post("/api/auth/login", { loginId, password });
      await reload();
      nav(from, { replace: true });
    } catch (ex) {
      setErr(ex.message);
      setPw("");
    } finally {
      setBusy(false);
    }
  };

  const go = (e) => {
    e.preventDefault();
    signIn(id, pw);
  };

  return (
    <div className="loginbg">
      <form className="loginbox" onSubmit={go}>
        <div className="brand">
          <b>그룹웨어</b>
          <span>동아닷컴 자체 개발</span>
        </div>

        <label htmlFor="id">아이디</label>
        <input id="id" autoFocus value={id} onChange={(e) => setId(e.target.value)} />

        <label htmlFor="pw">비밀번호</label>
        <input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} />

        <button className="go" disabled={busy}>
          {busy ? "확인 중…" : "로그인"}
        </button>
        {err && <div className="err">{err}</div>}

        <div className="quick">
          <p>데모용 계정 — 누르면 바로 들어갑니다 (비밀번호 1234)</p>
          <div>
            {DEMO.map(([v, nm]) => (
              <button
                type="button"
                key={v}
                disabled={busy}
                onClick={() => {
                  // 칸을 채워 두고 바로 들어간다. 로그인이 안 되면 채워진 채로 남아 눌러 볼 수 있다
                  setId(v);
                  setPw("1234");
                  signIn(v, "1234");
                }}
              >
                {nm}
              </button>
            ))}
          </div>
          <p className="hint">비밀번호는 BCrypt 로 저장되어 있습니다</p>
        </div>
      </form>
    </div>
  );
}
