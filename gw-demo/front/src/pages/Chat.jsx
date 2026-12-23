import { useEffect, useState } from "react";
import { initial } from "../api";
import { PersonPicker } from "../components/PersonPicker";
import useChat from "../chat/useChat";
import Oss from "../components/Oss";

/**
 * 대화 — 넓은 창(브라우저)용. 왼쪽 방 목록 + 오른쪽 대화.
 *
 * 좁은 메신저 창은 Messenger.jsx 가 따로 그린다. 속(방·말·읽은 자리)은
 * useChat 하나를 같이 쓰므로 두 벌로 갈라지지 않는다.
 */
export default function Chat() {
  const c = useChat();
  const [text, setText] = useState("");
  const [pick, setPick] = useState(null); // "new" | "add"

  // 들어오면 맨 위 방을 열어 둔다
  useEffect(() => {
    if (!c.room && c.rooms.length) {
      c.openRoom(c.rooms[0].room_id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.rooms.length]);

  const submit = async (e) => {
    e.preventDefault();
    const t = text;
    setText("");
    const ok = await c.send(t);
    if (!ok) setText(t);
  };

  let marked = false;

  return (
    <>
      <h2 className="ttl">대화</h2>
      <p className="sub">
        왼쪽에서 방을 고른다. 방을 누르면 안 읽은 수가 사라진다. 사람을 고르면 1:1 방이 열린다.
      </p>

      <div className="chat">
        <div className="rooms">
          <div className="head">
            <b>대화방</b>
            <button onClick={() => setPick("new")}>새 대화</button>
          </div>
          <div className="list">
            {c.rooms.length === 0 && (
              <div className="empty" style={{ padding: 16 }}>
                대화방이 없습니다.
              </div>
            )}
            {c.rooms.map((r) => (
              <div
                key={r.room_id}
                className={"room" + (c.room && c.room.room_id === r.room_id ? " on" : "")}
                onClick={() => c.openRoom(r.room_id)}
              >
                <div className={"av" + (r.room_tp === "G" ? " grp" : "")}>
                  {r.room_tp === "G" ? "▣" : initial(r.name)}
                </div>
                <div className="mid">
                  <div className="nm">
                    {r.name}
                    {r.room_tp === "G" && <small>{r.member_cnt}명</small>}
                  </div>
                  <div className="last">
                    {r.last_by === c.me.loginId ? "나: " : ""}
                    {r.last_text || "아직 말이 없습니다"}
                  </div>
                </div>
                <div className="rt">
                  <span className="at">{r.last_hm || ""}</span>
                  {r.unread > 0 && <span className="un">{r.unread}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="talk">
          {c.room ? (
            <>
              <div className="head">
                <b>{c.room.name}</b>
                <span className="people">
                  {c.room.room_tp === "G" ? c.room.others.join(" · ") + " · 나" : "1:1"}
                </span>
                <span className="right">
                  <button onClick={() => setPick("add")}>대화상대 추가</button>
                  <button onClick={c.leave}>나가기</button>
                </span>
              </div>

              <div className="flow" ref={c.flow}>
                <div className="day">
                  <span>오늘</span>
                </div>
                {c.msgs.map((m) => {
                  const sys = m.sender_id === "SYSTEM";
                  const mark = !marked && !m.mine && m.seq > c.readSeq && c.readSeq > 0;
                  if (mark) marked = true;
                  if (sys) {
                    return (
                      <div className="day" key={m.seq}>
                        <span>{m.content}</span>
                      </div>
                    );
                  }
                  return (
                    <div key={m.seq}>
                      {mark && <div className="unread-mark">여기서부터 안 읽음</div>}
                      <div className={"line" + (m.mine ? " me" : "")}>
                        {!m.mine && <div className="av">{initial(m.sender_nm)}</div>}
                        <div className="box">
                          {!m.mine && <div className="nm">{m.sender_nm}</div>}
                          <div className="bub">{m.content}</div>
                        </div>
                        <div className="at">{m.at}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form className="say" onSubmit={submit}>
                <textarea
                  value={text}
                  placeholder="Enter 보내기 · Shift+Enter 줄바꿈"
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      submit(e);
                    }
                  }}
                />
                <button type="submit">보내기</button>
              </form>
            </>
          ) : (
            <div className="empty" style={{ padding: 30 }}>
              왼쪽에서 방을 고르거나 「새 대화」를 누르세요.
            </div>
          )}
        </div>
      </div>

      {c.msg && (
        <div className="btns">
          <span className={"msg" + (c.bad ? " bad" : "")}>{c.msg}</span>
        </div>
      )}

      {pick && (
        <PersonPicker
          title={pick === "new" ? "조직도" : "대화상대 추가"}
          multi
          dept={c.me.deptCd}
          value={[]}
          onClose={() => setPick(null)}
          onOk={(ids) => {
            const mode = pick;
            setPick(null);
            c.withPeople(mode, ids);
          }}
        />
      )}

      <Oss
        items={[
          ["Spring WebSocket", "6.1", "Apache-2.0", "받는 길"],
        ]}
        extra="보내는 길은 평범한 HTTP 다. 따로 메시지 서버(Kafka·RabbitMQ)를 두지 않았다."
      />
    </>
  );
}
