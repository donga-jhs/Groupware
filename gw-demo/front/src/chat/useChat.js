import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useAuth } from "../App";

/**
 * 대화의 속. 화면 두 벌(넓은 창 · 메신저 창)이 같이 쓴다.
 *
 * 말을 보내는 길은 평범한 HTTP, 받는 길만 WebSocket 이다.
 * 받는 쪽은 Notifier 가 띄워 주는 gw-notify 를 듣는다 — 통로를 또 파지 않는다.
 */
export default function useChat() {
  const { me, bumpBadge } = useAuth();
  const [rooms, setRooms] = useState([]);
  const [room, setRoom] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState(false);
  const roomRef = useRef(null);
  const flow = useRef(null);

  const say = (t, isBad) => {
    setMsg(t);
    setBad(!!isBad);
  };

  const toBottom = () =>
    requestAnimationFrame(() => {
      if (flow.current) {
        flow.current.scrollTop = flow.current.scrollHeight;
      }
    });

  const loadRooms = useCallback(async () => {
    setRooms(await api.get("/api/chat/rooms"));
  }, []);

  const openRoom = useCallback(
    async (id) => {
      const d = await api.get(`/api/chat/rooms/${id}/messages`);
      setRoom(d.room);
      setMsgs(d.messages);
      roomRef.current = id;
      window.__gwRoom = id; // 이 방을 보고 있으면 쪽지창을 띄우지 않는다
      await api.post(`/api/chat/rooms/${id}/read`, {});
      loadRooms();
      bumpBadge();
      toBottom();
    },
    [loadRooms, bumpBadge]
  );

  const closeRoom = useCallback(() => {
    setRoom(null);
    setMsgs([]);
    roomRef.current = null;
    window.__gwRoom = null;
    loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    loadRooms();
    return () => {
      window.__gwRoom = null;
      roomRef.current = null;
    };
  }, [loadRooms]);

  // 서버가 밀어 준 말
  useEffect(() => {
    const on = (e) => {
      const m = e.detail;
      if (m.kind !== "대화") {
        return;
      }
      if (String(m.room_id) === String(roomRef.current)) {
        setMsgs((prev) =>
          prev.some((x) => x.seq === m.seq)
            ? prev
            : [
                ...prev,
                {
                  seq: m.seq,
                  sender_id: m.sender_id,
                  sender_nm: m.sender_nm,
                  content: m.content,
                  at: m.at,
                  mine: m.sender_id === me.loginId,
                },
              ]
        );
        api.post(`/api/chat/rooms/${m.room_id}/read`, { seq: m.seq }).catch(() => {});
        toBottom();
      }
      loadRooms();
    };
    window.addEventListener("gw-notify", on);
    return () => window.removeEventListener("gw-notify", on);
  }, [me.loginId, loadRooms]);

  const send = async (text) => {
    const t = (text || "").trim();
    if (!t || !room) {
      return false;
    }
    try {
      await api.post(`/api/chat/rooms/${room.room_id}/send`, { content: t });
      return true;
    } catch (e) {
      say(e.message, true);
      return false;
    }
  };

  /** 사람을 골라 방을 열거나(없으면 만들고) 지금 방에 넣는다 */
  const withPeople = async (mode, ids) => {
    if (!ids || ids.length === 0) {
      return;
    }
    try {
      if (mode === "new") {
        const r = await api.post("/api/chat/rooms", { members: ids });
        await loadRooms();
        await openRoom(r.room_id);
        say(r.created ? "대화방을 만들었습니다." : "이미 있는 방을 열었습니다.");
      } else {
        await api.post(`/api/chat/rooms/${room.room_id}/members`, { members: ids });
        await openRoom(room.room_id);
      }
    } catch (e) {
      say(e.message, true);
    }
  };

  const leave = async () => {
    if (!room || !window.confirm(`[${room.name}] 에서 나갑니다. 계속할까요?`)) {
      return;
    }
    await api.del(`/api/chat/rooms/${room.room_id}`);
    closeRoom();
    bumpBadge();
  };

  /** 어디부터 안 읽었는지 가르는 자리 */
  const readSeq = room ? (rooms.find((r) => r.room_id === room.room_id) || {}).read_seq || 0 : 0;

  return {
    me,
    rooms,
    room,
    msgs,
    msg,
    bad,
    flow,
    readSeq,
    say,
    loadRooms,
    openRoom,
    closeRoom,
    send,
    withPeople,
    leave,
  };
}
