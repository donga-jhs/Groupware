import { useEffect, useMemo, useRef, useState } from "react";
import { api, initial } from "../api";
import { useAuth } from "../App";
import { PersonPicker } from "../components/PersonPicker";
import useChat from "../chat/useChat";

/**
 * 메신저 창 (.exe 가 띄우는 화면).
 *
 * 창이 좁다(440px). 목록과 대화를 양옆에 두면 둘 다 못 쓴다.
 * 그래서 <b>목록을 보다가 방을 누르면 그 자리가 대화로 바뀌는</b> 방식이다 —
 * 텔레그램·카카오톡 PC 가 좁은 창에서 쓰는 구조다.
 *
 * 왼쪽 48px 은 아이콘 레일. 대화 · 사람 · 나.
 */
/** 「김부장 팀장 (전산팀)」 → 「김부장 팀장」. 좁은 창에서 부서까지 넣으면 이름이 잘린다 */
const shortName = (s) => String(s || "").replace(/\s*\([^)]*\)\s*$/, "");

/** 「김부장 팀장 (전산팀)」 에서 「전산팀」만 */
const deptOf = (s) => (String(s || "").match(/\(([^)]*)\)\s*$/) || [])[1] || "";

export default function Messenger() {
  const { me, logout } = useAuth();
  const c = useChat();
  const [tab, setTab] = useState("rooms"); // rooms | people | me
  const [q, setQ] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const sendPending = useRef(false);
  const [pick, setPick] = useState(null); // "new" | "add"
  const [menu, setMenu] = useState(false);
  const [people, setPeople] = useState([]);

  useEffect(() => {
    if (tab === "people") {
      api.get("/api/org/emps").then(setPeople).catch(() => setPeople([]));
    }
  }, [tab]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return c.rooms;
    return c.rooms.filter(
      (r) =>
        r.name.toLowerCase().includes(t) ||
        String(r.last_text || "").toLowerCase().includes(t)
    );
  }, [c.rooms, q]);

  const shownPeople = useMemo(() => {
    const t = q.trim().toLowerCase();
    return people
      .filter((p) => p.login_id !== me.loginId)
      .filter(
        (p) =>
          !t ||
          p.emp_nm.toLowerCase().includes(t) ||
          p.dept_nm.toLowerCase().includes(t) ||
          p.login_id.toLowerCase().includes(t)
      );
  }, [people, q, me.loginId]);

  const totalUnread = c.rooms.reduce((a, r) => a + (r.unread || 0), 0);

  const changeTab = (next) => {
    if (c.room) c.closeRoom();
    setMenu(false);
    setPick(null);
    setQ("");
    setTab(next);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (sendPending.current || !text.trim()) return;
    sendPending.current = true;
    setSending(true);
    try {
      if (await c.send(text)) setText("");
    } finally {
      sendPending.current = false;
      setSending(false);
    }
  };

  /* ───────────── 대화 중 ───────────── */
  if (c.room) {
    let marked = false;
    return (
      <div className="mg">
        <Rail tab={tab} setTab={changeTab} unread={totalUnread} />
        <div className="mg-main">
          <div className="mg-head">
            <button className="ico" title="목록으로" onClick={() => changeTab("rooms")}>
              ‹
            </button>
            <div className="mg-who">
              <b>{c.room.room_tp === "G" ? c.room.name : shortName(c.room.name)}</b>
              <span>
                {c.room.room_tp === "G" ? `${c.room.others.length + 1}명` : deptOf(c.room.name) || "1:1"}
              </span>
            </div>
            <button className="ico" onClick={() => setMenu(!menu)} title="더보기">
              ⋮
            </button>
            {menu && (
              <div className="mg-menu" onMouseLeave={() => setMenu(false)}>
                <button
                  onClick={() => {
                    setMenu(false);
                    setPick("add");
                  }}
                >
                  대화상대 추가
                </button>
                <button
                  onClick={() => {
                    setMenu(false);
                    c.leave();
                  }}
                >
                  방 나가기
                </button>
              </div>
            )}
          </div>

          <div className="mg-flow" ref={c.flow}>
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
                      {!m.mine && <div className="nm">{shortName(m.sender_nm)}</div>}
                      <div className="bub">{m.content}</div>
                    </div>
                    <div className="at">{m.at}</div>
                  </div>
                </div>
              );
            })}
          </div>

          <form className="mg-say" onSubmit={submit}>
            <textarea
              value={text}
              readOnly={sending}
              placeholder="메시지를 입력하세요"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                  submit(e);
                }
              }}
            />
            <button type="submit" disabled={sending || !text.trim()} title="보내기">
              ➤
            </button>
          </form>
          {c.msg && <div className={"mg-msg" + (c.bad ? " bad" : "")}>{c.msg}</div>}
        </div>

        {pick && (
          <PersonPicker
            title="대화상대 추가"
            multi
            dept={me.deptCd}
            value={[]}
            onClose={() => setPick(null)}
            onOk={(ids) => {
              setPick(null);
              c.withPeople("add", ids);
            }}
          />
        )}
      </div>
    );
  }

  /* ───────────── 목록 ───────────── */
  return (
    <div className="mg">
      <Rail tab={tab} setTab={changeTab} unread={totalUnread} />
      <div className="mg-main">
        <div className="mg-head">
          <div className="mg-who">
            <b>{tab === "rooms" ? "대화" : tab === "people" ? "조직도" : "내 정보"}</b>
            {tab === "rooms" && totalUnread > 0 && <span>안 읽음 {totalUnread}</span>}
          </div>
          {tab === "rooms" && (
            <button className="ico" title="새 대화" onClick={() => setPick("new")}>
              ✎
            </button>
          )}
        </div>

        {tab !== "me" && (
          <div className="mg-search">
            <input
              value={q}
              placeholder={tab === "rooms" ? "대화 검색" : "이름 · 부서로 찾기"}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        )}

        <div className="mg-list">
          {tab === "rooms" &&
            (shown.length === 0 ? (
              <div className="mg-empty">
                대화방이 없습니다.
                <br />
                오른쪽 위 ✎ 로 시작하세요.
              </div>
            ) : (
              shown.map((r) => (
                <div className="mg-room" key={r.room_id} onClick={() => c.openRoom(r.room_id)}>
                  <div className={"av" + (r.room_tp === "G" ? " grp" : "")}>
                    {r.room_tp === "G" ? "▣" : initial(r.name)}
                  </div>
                  <div className="mid">
                    <div className="nm">
                      {r.room_tp === "G" ? r.name : shortName(r.name)}
                      {r.room_tp === "G" && <small>{r.member_cnt}</small>}
                    </div>
                    <div className="last">
                      {r.last_by === me.loginId ? "나: " : ""}
                      {r.last_text || "아직 말이 없습니다"}
                    </div>
                  </div>
                  <div className="rt">
                    <span className="at">{r.last_hm || ""}</span>
                    {r.unread > 0 && <span className="un">{r.unread}</span>}
                  </div>
                </div>
              ))
            ))}

          {tab === "people" &&
            shownPeople.map((p) => (
              <div
                className="mg-room"
                key={p.login_id}
                onClick={() => {
                  setTab("rooms");
                  c.withPeople("new", [p.login_id]);
                }}
              >
                <div className="av">{initial(p.emp_nm)}</div>
                <div className="mid">
                  <div className="nm">
                    {p.emp_nm} {p.title_nm}
                  </div>
                  <div className="last">{p.dept_nm}</div>
                </div>
                <div className="rt">
                  <span className="at">대화</span>
                </div>
              </div>
            ))}

          {tab === "me" && (
            <div className="mg-me">
              <div className="av big">{initial(me.empNm)}</div>
              <b>
                {me.empNm} {me.titleNm}
              </b>
              <span>{me.deptNm}</span>
              <span className="id">{me.loginId}</span>
              <button className="b" onClick={() => window.open(location.origin, "_blank")}>
                그룹웨어 전체 열기
              </button>
              <button className="b no" onClick={logout}>
                로그아웃
              </button>
            </div>
          )}
        </div>
      </div>

      {pick && (
        <PersonPicker
          title="조직도"
          multi
          dept={me.deptCd}
          value={[]}
          onClose={() => setPick(null)}
          onOk={(ids) => {
            setPick(null);
            c.withPeople("new", ids);
          }}
        />
      )}
    </div>
  );
}

/**
 * 왼쪽 아이콘 줄.
 *
 * 이모지를 쓰면 글꼴에 따라 색과 모양이 제각각이다. 직접 그린다.
 */
function Rail({ tab, setTab, unread }) {
  const item = (key, icon, label) => (
    <button className={tab === key ? "on" : ""} onClick={() => setTab(key)} title={label}>
      {icon}
      {key === "rooms" && unread > 0 && <span className="dot">{unread > 99 ? "99+" : unread}</span>}
    </button>
  );
  return (
    <div className="mg-rail">
      {item("rooms", <IconChat />, "대화")}
      {item("people", <IconPeople />, "조직도")}
      <div style={{ flex: 1 }} />
      {item("me", <IconGear />, "내 정보")}
    </div>
  );
}

const SVG = (props) => (
  <svg viewBox="0 0 24 24" width="21" height="21" fill="none"
       stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"
       {...props} />
);

const IconChat = () => (
  <SVG>
    <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.6 9.6 0 0 1-2.6-.4L4 21l1.4-4A8.2 8.2 0 0 1 3 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5Z" />
  </SVG>
);

const IconPeople = () => (
  <SVG>
    <path d="M16 20v-1.6a3.6 3.6 0 0 0-3.6-3.6H6.6A3.6 3.6 0 0 0 3 18.4V20" />
    <circle cx="9.5" cy="7.4" r="3.4" />
    <path d="M21 20v-1.6a3.6 3.6 0 0 0-2.7-3.5M15.5 4.2a3.6 3.6 0 0 1 0 6.9" />
  </SVG>
);

const IconGear = () => (
  <SVG>
    <circle cx="12" cy="12" r="3.1" />
    <path d="M19.4 14.4a1.5 1.5 0 0 0 .3 1.7l.1.1a1.8 1.8 0 1 1-2.6 2.6l-.1-.1a1.5 1.5 0 0 0-1.7-.3 1.5 1.5 0 0 0-.9 1.4v.2a1.8 1.8 0 1 1-3.6 0v-.1a1.5 1.5 0 0 0-1-1.4 1.5 1.5 0 0 0-1.7.3l-.1.1a1.8 1.8 0 1 1-2.6-2.6l.1-.1a1.5 1.5 0 0 0 .3-1.7 1.5 1.5 0 0 0-1.4-.9h-.2a1.8 1.8 0 1 1 0-3.6h.1a1.5 1.5 0 0 0 1.4-1 1.5 1.5 0 0 0-.3-1.7l-.1-.1a1.8 1.8 0 1 1 2.6-2.6l.1.1a1.5 1.5 0 0 0 1.7.3h.1a1.5 1.5 0 0 0 .9-1.4v-.2a1.8 1.8 0 1 1 3.6 0v.1a1.5 1.5 0 0 0 .9 1.4 1.5 1.5 0 0 0 1.7-.3l.1-.1a1.8 1.8 0 1 1 2.6 2.6l-.1.1a1.5 1.5 0 0 0-.3 1.7v.1a1.5 1.5 0 0 0 1.4.9h.2a1.8 1.8 0 1 1 0 3.6h-.1a1.5 1.5 0 0 0-1.4.9Z" />
  </SVG>
);
