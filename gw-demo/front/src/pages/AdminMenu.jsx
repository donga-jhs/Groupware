import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../App";
import Oss from "../components/Oss";

/** "USER:YN,ADMIN:YY" → { USER: {r:'Y', w:'N'}, ADMIN: {...} } */
function parseAuths(s) {
  const m = {};
  (s || "")
    .split(",")
    .filter(Boolean)
    .forEach((p) => {
      const [role, yn] = p.split(":");
      m[role] = { r: yn[0], w: yn[1] };
    });
  return m;
}

export default function AdminMenu() {
  const { reload } = useAuth();
  const [menus, setMenus] = useState([]);
  const [roles, setRoles] = useState([]);
  const [edit, setEdit] = useState(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setRoles(await api.get("/api/admin/menu/roles"));
    setMenus(await api.get("/api/admin/menu/list"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (menu, role, kind) => {
    const a = parseAuths(menu.auths)[role.role_cd] || { r: "N", w: "N" };
    const next = { ...a, [kind]: a[kind] === "Y" ? "N" : "Y" };
    // 읽기를 끄면 쓰기도 같이 꺼진다 — 못 보는 화면에 쓰기만 남으면 뜻이 없다
    if (kind === "r" && next.r === "N") next.w = "N";
    if (kind === "w" && next.w === "Y") next.r = "Y";

    await api.post("/api/admin/menu/auth", {
      role_cd: role.role_cd,
      menu_cd: menu.menu_cd,
      read_yn: next.r,
      write_yn: next.w,
    });
    setMsg(`${menu.menu_nm} · ${role.role_nm} 권한을 바꿨습니다. 바로 적용됩니다.`);
    await load();
    await reload();
  };

  const save = async () => {
    try {
      await api.post("/api/admin/menu/save", edit);
      setMsg(`${edit.menu_nm} 저장했습니다.`);
      setEdit(null);
      await load();
      await reload();
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <>
      <h2 className="ttl">메뉴 · 권한 관리</h2>
      <p className="sub">
        여기서 켜고 끄면 왼쪽 메뉴가 바뀌고, <b>서버 API 도 같이 막힌다</b>. 주소를 직접 쳐도
        열리지 않는다.
      </p>

      <div className="card">
        <table className="t">
          <thead>
            <tr>
              <th style={{ width: 80 }}>코드</th>
              <th>메뉴</th>
              <th style={{ width: 120 }}>주소</th>
              <th>담당 API 경로</th>
              <th className="c" style={{ width: 60 }}>
                사용
              </th>
              {roles.map((r) => (
                <th key={r.role_cd} className="c" style={{ width: 120 }}>
                  {r.role_nm}
                  <br />
                  <small style={{ fontWeight: 400 }}>읽기 / 쓰기</small>
                </th>
              ))}
              <th className="r" style={{ width: 70 }} />
            </tr>
          </thead>
          <tbody>
            {menus.map((m) => {
              const a = parseAuths(m.auths);
              return (
                <tr key={m.menu_cd}>
                  <td>{m.menu_cd}</td>
                  <td>
                    {m.up_menu_cd && <span style={{ color: "#aab2bd" }}>└ </span>}
                    {m.icon} {m.menu_nm}
                  </td>
                  <td style={{ color: "#6d7682" }}>{m.url || "—"}</td>
                  <td style={{ color: "#6d7682", fontSize: 12.5 }}>{m.api_pattern || "—"}</td>
                  <td className="c">
                    {m.use_yn === "Y" ? (
                      <span className="tag g">사용</span>
                    ) : (
                      <span className="tag m">중지</span>
                    )}
                  </td>
                  {roles.map((r) => {
                    const v = a[r.role_cd] || { r: "N", w: "N" };
                    return (
                      <td key={r.role_cd} className="c">
                        <input
                          type="checkbox"
                          checked={v.r === "Y"}
                          onChange={() => toggle(m, r, "r")}
                          title="읽기"
                        />{" "}
                        <input
                          type="checkbox"
                          checked={v.w === "Y"}
                          onChange={() => toggle(m, r, "w")}
                          title="쓰기"
                        />
                      </td>
                    );
                  })}
                  <td className="r">
                    <button className="b sm" onClick={() => setEdit({ ...m })}>
                      수정
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="btns">
          <span className="msg">{msg}</span>
        </div>
      </div>

      {edit && (
        <div className="card">
          <h3>메뉴 수정 — {edit.menu_cd}</h3>
          <div className="row">
            <div>
              <label>메뉴 이름</label>
              <input
                value={edit.menu_nm}
                onChange={(e) => setEdit({ ...edit, menu_nm: e.target.value })}
              />
            </div>
            <div>
              <label>주소</label>
              <input value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value })} />
            </div>
            <div>
              <label>아이콘</label>
              <input
                value={edit.icon}
                onChange={(e) => setEdit({ ...edit, icon: e.target.value })}
              />
            </div>
          </div>
          <div className="row">
            <div>
              <label>담당 API 경로 (서버 권한 검사 기준)</label>
              <input
                value={edit.api_pattern}
                placeholder="/api/board/**"
                onChange={(e) => setEdit({ ...edit, api_pattern: e.target.value })}
              />
            </div>
            <div>
              <label>정렬</label>
              <input
                type="number"
                value={edit.sort_no}
                onChange={(e) => setEdit({ ...edit, sort_no: e.target.value })}
              />
            </div>
            <div>
              <label>사용</label>
              <select
                value={edit.use_yn}
                onChange={(e) => setEdit({ ...edit, use_yn: e.target.value })}
              >
                <option value="Y">사용</option>
                <option value="N">중지</option>
              </select>
            </div>
          </div>
          <div className="btns">
            <button className="b p" onClick={save}>
              저장
            </button>
            <button className="b" onClick={() => setEdit(null)}>
              닫기
            </button>
          </div>
        </div>
      )}

      <Oss
        items={[
          ["Spring Security", "6.3", "Apache-2.0", "권한 거르기"],
        ]}
      />
    </>
  );
}
