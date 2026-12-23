import { useCallback, useEffect, useState } from "react";
import { api, fmtDt } from "../api";
import Oss from "../components/Oss";

/**
 * 환경설정 — 바깥 API 키처럼 사람이 바꾸는 값.
 *
 * 설정 파일에 키를 적으면 그 파일이 커밋에 섞여 나간다. 그래서 DB 에 두고 여기서 고친다.
 * 비밀값은 <b>뒤 4자리만</b> 내려온다. 통째로 화면에 띄우지 않는다.
 */
export default function AdminSetting() {
  const [rows, setRows] = useState([]);
  const [edit, setEdit] = useState(null); // { setting_cd, value }
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState(false);

  const say = (t, isBad) => {
    setMsg(t);
    setBad(!!isBad);
  };

  const load = useCallback(async () => {
    setRows(await api.get("/api/admin/setting/list"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    try {
      await api.post("/api/admin/setting/save", {
        setting_cd: edit.setting_cd,
        setting_val: edit.value,
      });
      say(edit.setting_nm + " 저장했습니다. 바로 적용됩니다.");
      setEdit(null);
      load();
    } catch (e) {
      say(e.message, true);
    }
  };

  return (
    <>
      <h2 className="ttl">환경설정</h2>
      <p className="sub">
        바깥 서비스에 쓰는 키를 여기서 넣습니다. <b>설정 파일이 아니라 DB 에 저장</b>되고, 서버를
        다시 띄우지 않아도 바로 적용됩니다.
      </p>

      <div className="card">
        <table className="t">
          <thead>
            <tr>
              <th style={{ width: 160 }}>항목</th>
              <th style={{ width: 190 }}>값</th>
              <th>설명</th>
              <th style={{ width: 150 }}>마지막 변경</th>
              <th className="r" style={{ width: 80 }} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.setting_cd}>
                <td>
                  <b>{r.setting_nm}</b>
                  <br />
                  <small style={{ color: "#9aa3b0" }}>{r.setting_cd}</small>
                </td>
                <td>
                  {r.filled ? (
                    <code className="set-val">{r.setting_val}</code>
                  ) : (
                    <span className="tag y">비어 있음</span>
                  )}
                </td>
                <td style={{ color: "#6d7682", fontSize: 12.5 }}>{r.remark}</td>
                <td style={{ fontSize: 12.5 }}>
                  {r.updated_at ? (
                    <>
                      {fmtDt(r.updated_at)}
                      <br />
                      <small style={{ color: "#9aa3b0" }}>{r.updated_by}</small>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="r">
                  <button
                    className="b sm"
                    onClick={() => {
                      setEdit({ ...r, value: "" });
                      say("");
                    }}
                  >
                    바꾸기
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="btns">
          <span className={"msg" + (bad ? " bad" : "")}>{msg}</span>
        </div>
      </div>

      {edit && (
        <div className="card">
          <h3>
            {edit.setting_nm}
            <button className="b sm" style={{ float: "right" }} onClick={() => setEdit(null)}>
              닫기
            </button>
          </h3>
          <p className="sub" style={{ margin: "0 0 10px" }}>
            {edit.remark}
          </p>

          <label>새 값</label>
          <input
            autoFocus
            type={edit.secret_yn === "Y" ? "password" : "text"}
            value={edit.value}
            placeholder={edit.secret_yn === "Y" ? "붙여 넣으세요" : ""}
            onChange={(e) => setEdit({ ...edit, value: e.target.value })}
          />


          <div className="btns">
            <button className="b p" disabled={!edit.value.trim()} onClick={save}>
              저장
            </button>
            <button
              className="b no"
              onClick={() => {
                setEdit({ ...edit, value: "" });
                api
                  .post("/api/admin/setting/save", {
                    setting_cd: edit.setting_cd,
                    setting_val: "",
                  })
                  .then(() => {
                    say(edit.setting_nm + " 을(를) 비웠습니다.");
                    setEdit(null);
                    load();
                  })
                  .catch((e) => say(e.message, true));
              }}
            >
              비우기
            </button>
            <button className="b" onClick={() => setEdit(null)}>
              닫기
            </button>
          </div>
        </div>
      )}

      <Oss
        items={[
          ["기상청 단기예보 조회서비스", "", "공공누리 제1유형", "출처만 밝히면 상업 이용 가능"],
        ]}
        extra="오픈소스가 아니라 공공데이터다. 제1유형이라 그대로 납품물에 넣어도 되고, 날씨 화면에 출처를 적어 두었다."
      />
    </>
  );
}
