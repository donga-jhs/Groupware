import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import Oss from "../components/Oss";

const EMPTY = { group_cd: "", code_cd: "", code_nm: "", sort_no: 0, use_yn: "Y", etc1: "" };

export default function AdminCode() {
  const [groups, setGroups] = useState([]);
  const [group, setGroup] = useState("");
  const [codes, setCodes] = useState([]);
  const [edit, setEdit] = useState(null);
  const [newGroup, setNewGroup] = useState(null);
  const [msg, setMsg] = useState("");

  const loadGroups = useCallback(async () => {
    const g = await api.get("/api/admin/code/groups");
    setGroups(g);
    if (!group && g.length) setGroup(g[0].group_cd);
  }, [group]);

  const loadCodes = useCallback(async () => {
    if (!group) return;
    setCodes(await api.get("/api/admin/code/list?groupCd=" + group));
  }, [group]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);
  useEffect(() => {
    loadCodes();
  }, [loadCodes]);

  const saveCode = async () => {
    try {
      await api.post("/api/admin/code/save", { ...edit, group_cd: group });
      setMsg(`${edit.code_nm} 저장했습니다.`);
      setEdit(null);
      loadCodes();
      loadGroups();
    } catch (e) {
      setMsg(e.message);
    }
  };

  const delCode = async (c) => {
    if (!window.confirm(`${c.code_nm} 을(를) 지웁니다. 계속할까요?`)) return;
    try {
      await api.del(`/api/admin/code/${c.group_cd}/${c.code_cd}`);
      setMsg(`${c.code_nm} 지웠습니다.`);
      loadCodes();
      loadGroups();
    } catch (e) {
      setMsg(e.message);
    }
  };

  const saveGroup = async () => {
    try {
      await api.post("/api/admin/code/group/save", newGroup);
      setMsg(`${newGroup.group_nm} 저장했습니다.`);
      setNewGroup(null);
      loadGroups();
    } catch (e) {
      setMsg(e.message);
    }
  };

  const cur = groups.find((g) => g.group_cd === group);

  return (
    <>
      <h2 className="ttl">공통코드 관리</h2>
      <p className="sub">
        화면에 박아 두면 값 하나 바꿀 때마다 다시 배포해야 한다. 여기서 고친다.
      </p>

      <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div className="card" style={{ flex: "0 0 300px", minWidth: 250 }}>
          <h3>
            코드 그룹
            <button
              className="b sm"
              style={{ float: "right" }}
              onClick={() => setNewGroup({ group_cd: "", group_nm: "", remark: "", use_yn: "Y" })}
            >
              그룹 추가
            </button>
          </h3>
          <div className="tree">
            {groups.map((g) => (
              <div
                key={g.group_cd}
                className={"node" + (group === g.group_cd ? " on" : "")}
                onClick={() => setGroup(g.group_cd)}
              >
                <span className="caret" />
                {g.group_nm}
                <span className="cnt">{g.code_cnt}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ flex: "1 1 420px", minWidth: 0 }}>
          {newGroup && (
            <div className="card">
              <h3>코드 그룹 추가</h3>
              <div className="row">
                <div>
                  <label>그룹 코드</label>
                  <input
                    value={newGroup.group_cd}
                    placeholder="예) LEAVE_TP"
                    onChange={(e) => setNewGroup({ ...newGroup, group_cd: e.target.value.toUpperCase() })}
                  />
                </div>
                <div>
                  <label>그룹 이름</label>
                  <input
                    value={newGroup.group_nm}
                    onChange={(e) => setNewGroup({ ...newGroup, group_nm: e.target.value })}
                  />
                </div>
              </div>
              <label>설명</label>
              <input
                value={newGroup.remark}
                onChange={(e) => setNewGroup({ ...newGroup, remark: e.target.value })}
              />
              <div className="btns">
                <button className="b p" onClick={saveGroup}>
                  저장
                </button>
                <button className="b" onClick={() => setNewGroup(null)}>
                  닫기
                </button>
              </div>
            </div>
          )}

          <div className="card">
            <h3>
              {cur ? cur.group_nm : "코드"}
              <small>{cur ? cur.remark : ""}</small>
              <button
                className="b sm"
                style={{ float: "right" }}
                onClick={() =>
                  setEdit({ ...EMPTY, group_cd: group, sort_no: (codes.length + 1) * 1 })
                }
              >
                코드 추가
              </button>
            </h3>

            <table className="t">
              <thead>
                <tr>
                  <th style={{ width: 110 }}>코드</th>
                  <th>이름</th>
                  <th className="r" style={{ width: 70 }}>
                    정렬
                  </th>
                  <th className="c" style={{ width: 70 }}>
                    사용
                  </th>
                  <th>비고</th>
                  <th className="r" style={{ width: 120 }} />
                </tr>
              </thead>
              <tbody>
                {codes.map((c) => (
                  <tr key={c.code_cd}>
                    <td>{c.code_cd}</td>
                    <td>{c.code_nm}</td>
                    <td className="r">{c.sort_no}</td>
                    <td className="c">
                      {c.use_yn === "Y" ? (
                        <span className="tag g">사용</span>
                      ) : (
                        <span className="tag m">중지</span>
                      )}
                    </td>
                    <td style={{ color: "#6d7682" }}>{c.etc1}</td>
                    <td className="r">
                      <button className="b sm" onClick={() => setEdit({ ...c })}>
                        수정
                      </button>{" "}
                      <button className="b no sm" onClick={() => delCode(c)}>
                        삭제
                      </button>
                    </td>
                  </tr>
                ))}
                {codes.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <div className="empty">코드가 없습니다.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="btns">
              <span className="msg">{msg}</span>
            </div>
          </div>

          {edit && (
            <div className="card">
              <h3>{edit.code_cd ? `코드 수정 — ${edit.code_cd}` : "코드 추가"}</h3>
              <div className="row">
                <div>
                  <label>코드</label>
                  <input
                    value={edit.code_cd}
                    onChange={(e) => setEdit({ ...edit, code_cd: e.target.value.toUpperCase() })}
                  />
                </div>
                <div>
                  <label>이름</label>
                  <input
                    value={edit.code_nm}
                    onChange={(e) => setEdit({ ...edit, code_nm: e.target.value })}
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
              <label>비고</label>
              <input
                value={edit.etc1}
                onChange={(e) => setEdit({ ...edit, etc1: e.target.value })}
              />
              <div className="btns">
                <button className="b p" onClick={saveCode}>
                  저장
                </button>
                <button className="b" onClick={() => setEdit(null)}>
                  닫기
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Oss
        items={[
          ["PostgreSQL", "16", "PostgreSQL License"],
          ["Flyway Community", "10", "Apache-2.0", "스키마 이력"],
        ]}
      />
    </>
  );
}
