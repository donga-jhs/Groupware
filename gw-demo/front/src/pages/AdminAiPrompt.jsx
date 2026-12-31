import { useCallback, useEffect, useState } from "react";
import { api, fmtDt } from "../api";

/**
 * AI 지시문과 설정.
 *
 * AI 에게 주는 지시문과 모델·분량 같은 값을 여기서 고친다. 전에는 코드에 박혀 있어
 * 문구 한 줄 고치는 데 빌드와 재기동이 필요했고, 그 사이 만들던 문서가 날아갔다.
 *
 * 고치면 다음 글부터 바로 반영된다. 돌고 있는 문서는 하던 대로 끝난다.
 */
export default function AdminAiPrompt() {
  const [prompts, setPrompts] = useState([]);
  const [settings, setSettings] = useState([]);
  const [edited, setEdited] = useState({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setMsg("");
    try {
      const [p, s] = await Promise.all([
        api.get("/api/ai/prompt"),
        api.get("/api/ai/prompt/setting"),
      ]);
      setPrompts(p);
      setSettings(s);
      setEdited({});
    } catch (e) {
      setMsg(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const key = (kind, code) => kind + ":" + code;
  const valueOf = (kind, row) => {
    const at = key(kind, row.code);
    return at in edited ? edited[at] : kind === "prompt" ? row.body : row.value;
  };
  const changed = (kind, row) => valueOf(kind, row) !== (kind === "prompt" ? row.body : row.value);

  const save = async (kind, row) => {
    const next = valueOf(kind, row).trim();
    if (!next) return setMsg("비울 수 없습니다.");
    setBusy(key(kind, row.code));
    setMsg("");
    try {
      const url = kind === "prompt"
        ? "/api/ai/prompt/" + row.code
        : "/api/ai/prompt/setting/" + row.code;
      const body = kind === "prompt" ? { body: next } : { value: next };
      const done = await api.put(url, body);
      setMsg(done.message || "저장했습니다.");
      await load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <>
      <h2 className="ttl">AI 지시문과 설정</h2>
      <p className="sub">
        고치면 <b>다음 글부터 바로</b> 반영된다. 돌고 있는 문서는 하던 대로 끝난다.
      </p>
      {msg && <p className="msg">{msg}</p>}

      <div className="card">
        <h3>
          설정 <small>{settings.length}건</small>
        </h3>
        <p className="sub">
          모델과 분량·제한 시간. 장비가 바뀌면 여기서 고친다. 잘못 적어도 서버는 기본값으로 돈다.
        </p>
        <table className="t">
          <thead>
            <tr>
              <th style={{ width: "18%" }}>항목</th>
              <th style={{ width: "32%" }}>값</th>
              <th>뜻</th>
              <th style={{ width: "14%" }}>마지막 수정</th>
              <th style={{ width: "8%" }} />
            </tr>
          </thead>
          <tbody>
            {settings.map((r) => (
              <tr key={r.code}>
                <td>
                  {r.name}
                  <br />
                  <small style={{ color: "#97a0ad" }}>{r.code}</small>
                </td>
                <td>
                  <input
                    className="i"
                    style={{ width: "100%" }}
                    value={valueOf("setting", r)}
                    onChange={(e) =>
                      setEdited({ ...edited, [key("setting", r.code)]: e.target.value })
                    }
                  />
                </td>
                <td>
                  <small>{r.note}</small>
                </td>
                <td>
                  <small>
                    {r.updated_by ? fmtDt(r.updated_at) : ""}
                    {r.updated_by && (
                      <>
                        <br />
                        {r.updated_by}
                      </>
                    )}
                  </small>
                </td>
                <td>
                  <button
                    className="b ok"
                    disabled={!changed("setting", r) || busy === key("setting", r.code)}
                    onClick={() => save("setting", r)}
                  >
                    저장
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {prompts.map((r) => (
        <div className="card" key={r.code}>
          <h3>
            {r.name} <small>{r.code}</small>
          </h3>
          <textarea
            className="i"
            rows={Math.min(16, (valueOf("prompt", r).split("\n").length || 1) + 2)}
            style={{ width: "100%", fontFamily: "inherit", lineHeight: 1.6 }}
            value={valueOf("prompt", r)}
            onChange={(e) => setEdited({ ...edited, [key("prompt", r.code)]: e.target.value })}
          />
          <div className="btns" style={{ marginTop: 8 }}>
            <button
              className="b ok"
              disabled={!changed("prompt", r) || busy === key("prompt", r.code)}
              onClick={() => save("prompt", r)}
            >
              저장
            </button>
            {changed("prompt", r) && (
              <button
                className="b"
                onClick={() => {
                  const next = { ...edited };
                  delete next[key("prompt", r.code)];
                  setEdited(next);
                }}
              >
                되돌리기
              </button>
            )}
            <small style={{ color: "#97a0ad" }}>
              {r.updated_by ? fmtDt(r.updated_at) + " · " + r.updated_by : ""}
            </small>
          </div>
        </div>
      ))}
    </>
  );
}
