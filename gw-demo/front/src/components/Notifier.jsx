import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

/**
 * 서버가 먼저 말을 거는 길. ws://…/ws/notify
 *
 * 누구인지는 로그인 세션으로 정해진다. 주소에 아이디를 붙이지 않는다 —
 * 붙이면 남의 알림을 구독할 수 있다.
 * 끊기면 몇 초 뒤 다시 붙는다 (서버를 다시 띄워도 화면은 그대로 산다).
 */
export default function Notifier({ onNotify }) {
  const [list, setList] = useState([]);
  const [live, setLive] = useState(false);
  const nav = useNavigate();

  useEffect(() => {
    let ws = null;
    let timer = null;
    let dead = false;

    const connect = () => {
      if (dead) return;
      const proto = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${location.host}/ws/notify`);

      ws.onopen = () => setLive(true);
      ws.onclose = () => {
        setLive(false);
        if (!dead) timer = setTimeout(connect, 4000);
      };
      ws.onmessage = (e) => {
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        // 대화 화면이 직접 듣는다. 통로를 또 파지 않는다
        window.dispatchEvent(new CustomEvent("gw-notify", { detail: m }));
        if (onNotify) onNotify(m);

        // 내가 보낸 말과, 지금 보고 있는 방의 말은 쪽지창으로 띄우지 않는다
        if (m.kind === "대화" && String(m.room_id) === String(window.__gwRoom)) return;
        if (m.kind === "대화" && m.sender_id === window.__gwMe) return;

        const id = Date.now() + Math.random();
        setList((prev) => [...prev, { ...m, id }]);
        setTimeout(() => setList((prev) => prev.filter((x) => x.id !== id)), 9000);
      };
    };

    connect();
    return () => {
      dead = true;
      clearTimeout(timer);
      if (ws) ws.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <span className={"live" + (live ? " on" : "")} title={live ? "알림 연결됨" : "알림 끊김"} />
      <div className="toasts">
        {list.map((m) => (
          <div
            className="toast"
            key={m.id}
            onClick={() => {
              if (m.url) nav(m.url);
              setList((prev) => prev.filter((x) => x.id !== m.id));
            }}
          >
            <div className="k">
              <span className="tag b">{m.kind}</span>
              <span className="at">{m.at}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setList((prev) => prev.filter((x) => x.id !== m.id));
                }}
              >
                ×
              </button>
            </div>
            <b>{m.title}</b>
            <div className="bd">{m.body}</div>
          </div>
        ))}
      </div>
    </>
  );
}
