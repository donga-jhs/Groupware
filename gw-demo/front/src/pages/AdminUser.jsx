import { useCallback, useEffect, useState } from "react";
import { api, downloadFile, fmtD, fmtDt } from "../api";
import Grid from "../components/Grid";
import Oss from "../components/Oss";

export default function AdminUser() {
  const [tab, setTab] = useState("user");
  const [users, setUsers] = useState([]);
  const [depts, setDepts] = useState([]);
  const [roles, setRoles] = useState([]);
  const [hist, setHist] = useState([]);
  const [edit, setEdit] = useState(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setUsers(await api.get("/api/admin/user/list"));
    setDepts(await api.get("/api/admin/user/depts"));
    setRoles(await api.get("/api/admin/menu/roles"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (tab === "hist") api.get("/api/admin/user/login-hist?limit=100").then(setHist);
  }, [tab]);

  const save = async () => {
    try {
      await api.post("/api/admin/user/save", edit);
      setMsg(`${edit.emp_nm} 저장했습니다.`);
      setEdit(null);
      load();
    } catch (e) {
      setMsg(e.message);
    }
  };

  const reset = async (u) => {
    if (!window.confirm(`${u.emp_nm} 님의 비밀번호를 1234 로 되돌립니다. 계속할까요?`)) return;
    const r = await api.post(`/api/admin/user/${u.emp_no}/reset-password`);
    setMsg(`${u.emp_nm} — ${r.message}`);
  };

  const cols = [
    { field: "emp_no", headerName: "사번", width: 90 },
    { field: "login_id", headerName: "아이디", width: 110 },
    { field: "emp_nm", headerName: "이름", width: 100 },
    { field: "title_nm", headerName: "직위", width: 90 },
    { field: "dept_nm", headerName: "부서", width: 140, filter: true },
    {
      field: "role_cd",
      headerName: "역할",
      width: 110,
      cellRenderer: (p) =>
        p.value === "ADMIN" ? <span className="tag r">관리자</span> : <span className="tag m">일반</span>,
    },
    {
      field: "retire_yn",
      headerName: "재직",
      width: 90,
      cellRenderer: (p) =>
        p.value === "Y" ? <span className="tag m">퇴사</span> : <span className="tag g">재직</span>,
    },
    { field: "hire_dt", headerName: "입사일", width: 115, valueFormatter: (p) => fmtD(p.value) },
    {
      field: "last_login",
      headerName: "마지막 접속",
      width: 160,
      valueFormatter: (p) => fmtDt(p.value) || "—",
    },
  ];

  return (
    <>
      <h2 className="ttl">사용자 관리</h2>
      <p className="sub">역할을 바꾸면 그 사람이 볼 수 있는 메뉴와 쓸 수 있는 API 가 같이 바뀐다.</p>

      <div className="tabs">
        <button className={tab === "user" ? "on" : ""} onClick={() => setTab("user")}>
          사용자
        </button>
        <button className={tab === "hist" ? "on" : ""} onClick={() => setTab("hist")}>
          접속 이력
        </button>
      </div>

      {tab === "user" && (
        <>
          <div className="card">
            <Grid
              rows={users}
              cols={cols}
              height={330}
              getRowId={(p) => p.data.emp_no}
              onRowClick={(u) => setEdit({ ...u })}
            />
            <div className="btns">
              <button
                className="b"
                onClick={async () => {
                  try {
                    setMsg(await downloadFile("/api/admin/user/excel", "사용자목록.xlsx") + " 내려받았습니다.");
                  } catch (e) {
                    setMsg(e.message);
                  }
                }}
              >
                엑셀
              </button>
              <span className="msg">{msg || "줄을 누르면 고칠 수 있습니다."}</span>
            </div>
          </div>

          {edit && (
            <div className="card">
              <h3>
                {edit.emp_nm} ({edit.login_id})
                <button className="b sm" style={{ float: "right" }} onClick={() => setEdit(null)}>
                  닫기
                </button>
              </h3>
              <div className="row">
                <div>
                  <label>이름</label>
                  <input
                    value={edit.emp_nm}
                    onChange={(e) => setEdit({ ...edit, emp_nm: e.target.value })}
                  />
                </div>
                <div>
                  <label>직위</label>
                  <input
                    value={edit.title_nm}
                    onChange={(e) => setEdit({ ...edit, title_nm: e.target.value })}
                  />
                </div>
                <div>
                  <label>부서</label>
                  <select
                    value={edit.dept_cd || ""}
                    onChange={(e) => setEdit({ ...edit, dept_cd: e.target.value })}
                  >
                    {depts.map((d) => (
                      <option key={d.dept_cd} value={d.dept_cd}>
                        {d.dept_nm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="row">
                <div>
                  <label>역할</label>
                  <select
                    value={edit.role_cd}
                    onChange={(e) => setEdit({ ...edit, role_cd: e.target.value })}
                  >
                    {roles.map((r) => (
                      <option key={r.role_cd} value={r.role_cd}>
                        {r.role_nm}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>재직</label>
                  <select
                    value={edit.retire_yn}
                    onChange={(e) => setEdit({ ...edit, retire_yn: e.target.value })}
                  >
                    <option value="N">재직</option>
                    <option value="Y">퇴사</option>
                  </select>
                </div>
                <div>
                  <label>메일</label>
                  <input
                    value={edit.email}
                    onChange={(e) => setEdit({ ...edit, email: e.target.value })}
                  />
                </div>
              </div>
              <div className="btns">
                <button className="b p" onClick={save}>
                  저장
                </button>
                <button className="b no" onClick={() => reset(edit)}>
                  비밀번호 초기화
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {tab === "hist" && (
        <div className="card">
          <h3>
            접속 이력 <small>최근 100건. 실패도 남는다</small>
            <button
              className="b sm"
              style={{ float: "right" }}
              onClick={async () => {
                try {
                  setMsg(await downloadFile("/api/admin/user/login-hist/excel?limit=1000", "접속이력.xlsx") + " 내려받았습니다.");
                } catch (e) {
                  setMsg(e.message);
                }
              }}
            >
              엑셀
            </button>
          </h3>
          <table className="t">
            <thead>
              <tr>
                <th style={{ width: 120 }}>아이디</th>
                <th style={{ width: 120 }}>이름</th>
                <th style={{ width: 100 }}>결과</th>
                <th style={{ width: 160 }}>IP</th>
                <th>시각</th>
              </tr>
            </thead>
            <tbody>
              {hist.map((h, i) => (
                <tr key={i}>
                  <td>{h.login_id}</td>
                  <td>{h.emp_nm}</td>
                  <td>
                    {h.result_cd === "OK" ? (
                      <span className="tag g">성공</span>
                    ) : (
                      <span className="tag r">실패</span>
                    )}
                  </td>
                  <td>{h.ip}</td>
                  <td>{fmtDt(h.logged_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Oss
        items={[
          ["AG Grid Community", "32.3.3", "MIT"],
          ["Spring Security(BCrypt)", "6.3", "Apache-2.0", "비밀번호"],
          ["Apache POI", "5.3.0", "Apache-2.0", "엑셀 내려받기"],
        ]}
      />
    </>
  );
}
