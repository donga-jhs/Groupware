import { useCallback, useEffect, useState } from "react";
import { api, fmtDt } from "../api";
import { useAuth } from "../App";
import { PersonField } from "../components/PersonPicker";
import RichEditor from "../components/RichEditor";
import Oss from "../components/Oss";

export default function Msg() {
  const { users, bumpBadge } = useAuth();
  const [box, setBox] = useState("inbox");
  const [rows, setRows] = useState([]);
  const [one, setOne] = useState(null);
  const [writing, setWriting] = useState(null);
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState(false);

  const say = (t, isBad) => {
    setMsg(t);
    setBad(!!isBad);
  };

  const load = useCallback(async () => {
    setRows(await api.get("/api/message/" + box));
  }, [box]);

  useEffect(() => {
    load();
    setOne(null);
  }, [load]);

  const open = async (id) => {
    setWriting(null);
    setOne(await api.get("/api/message/" + id));
    load();
    bumpBadge();
  };

  const send = async () => {
    try {
      await api.post("/api/message/send", writing);
      say("보냈습니다. 받는 사람 화면에 바로 뜹니다.");
      setWriting(null);
      setBox("sent");
    } catch (e) {
      say(e.message, true);
    }
  };

  const hide = async (id) => {
    if (!window.confirm("이 쪽지를 목록에서 지웁니다. 계속할까요?")) return;
    await api.del(`/api/message/${id}?box=${box}`);
    say("지웠습니다.");
    setOne(null);
    load();
    bumpBadge();
  };

  return (
    <>
      <h2 className="ttl">쪽지</h2>
      <p className="sub">
        한 통을 여러 명에게 보낸다. <b>읽음은 사람마다 따로</b> 남는다.
      </p>

      <div className="tabs">
        <button className={box === "inbox" ? "on" : ""} onClick={() => setBox("inbox")}>
          받은 쪽지
        </button>
        <button className={box === "sent" ? "on" : ""} onClick={() => setBox("sent")}>
          보낸 쪽지
        </button>
      </div>

      <div className="card">
        <div className="btns" style={{ margin: "0 0 12px" }}>
          <button
            className="b p"
            onClick={() => {
              setOne(null);
              setWriting({ title: "", body: "<p></p>", receivers: [] });
              say("");
            }}
          >
            쪽지 쓰기
          </button>
          <button className="b" onClick={load}>
            새로고침
          </button>
          <span className={"msg" + (bad ? " bad" : "")}>{msg}</span>
        </div>

        {rows.length === 0 ? (
          <div className="empty">{box === "inbox" ? "받은 쪽지가 없습니다." : "보낸 쪽지가 없습니다."}</div>
        ) : (
          <table className="t">
            <thead>
              <tr>
                <th style={{ width: 230 }}>{box === "inbox" ? "보낸 사람" : "받는 사람"}</th>
                <th>제목</th>
                <th style={{ width: 150 }}>보낸 때</th>
                <th className="c" style={{ width: 100 }}>
                  읽음
                </th>
                <th className="r" style={{ width: 70 }} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.msg_id}>
                  <td>{r.who}</td>
                  <td>
                    <span
                      className="click"
                      style={box === "inbox" && r.read_yn === "N" ? { fontWeight: 800 } : {}}
                      onClick={() => open(r.msg_id)}
                    >
                      {r.title}
                    </span>
                  </td>
                  <td>{fmtDt(r.sent_at)}</td>
                  <td className="c">
                    {box === "inbox" ? (
                      r.read_yn === "Y" ? (
                        <span className="tag m">읽음</span>
                      ) : (
                        <span className="tag r">새 쪽지</span>
                      )
                    ) : (
                      <span className={"tag " + (r.read_cnt === r.to_cnt ? "g" : "y")}>
                        {r.read_cnt} / {r.to_cnt}
                      </span>
                    )}
                  </td>
                  <td className="r">
                    <button className="b no sm" onClick={() => hide(r.msg_id)}>
                      지우기
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {writing && (
        <div className="card">
          <h3>
            쪽지 쓰기
            <button className="b sm" style={{ float: "right" }} onClick={() => setWriting(null)}>
              닫기
            </button>
          </h3>

          <PersonField
            label="받는 사람"
            multi
            value={writing.receivers}
            onChange={(v) => setWriting({ ...writing, receivers: v })}
            users={users}
          />

          <label>제목</label>
          <input
            value={writing.title}
            onChange={(e) => setWriting({ ...writing, title: e.target.value })}
          />

          <label>내용</label>
          <RichEditor
            value={writing.body}
            onChange={(v) => setWriting((w) => ({ ...w, body: v }))}
          />

          <div className="btns">
            <button className="b p" onClick={send}>
              보내기
            </button>
            <button className="b" onClick={() => setWriting(null)}>
              닫기
            </button>
          </div>
        </div>
      )}

      {one && (
        <div className="card">
          <h3>
            {one.title}
            <button className="b sm" style={{ float: "right" }} onClick={() => setOne(null)}>
              닫기
            </button>
          </h3>
          <p className="sub">
            {one.sender_nm} · {fmtDt(one.sent_at)}
          </p>

          <table className="t" style={{ marginBottom: 12 }}>
            <thead>
              <tr>
                <th style={{ width: 230 }}>받는 사람</th>
                <th style={{ width: 90 }}>읽음</th>
                <th>읽은 때</th>
              </tr>
            </thead>
            <tbody>
              {one.receivers.map((r) => (
                <tr key={r.receiver_id}>
                  <td>{r.name}</td>
                  <td>
                    {r.read_yn === "Y" ? (
                      <span className="tag g">읽음</span>
                    ) : (
                      <span className="tag y">안 읽음</span>
                    )}
                  </td>
                  <td>{fmtDt(r.read_at) || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="view" dangerouslySetInnerHTML={{ __html: one.body }} />
        </div>
      )}

      <Oss
        items={[
          ["TipTap", "2.x", "MIT", "본문 편집"],
        ]}
      />
    </>
  );
}
