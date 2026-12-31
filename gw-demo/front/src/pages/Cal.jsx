import { useCallback, useEffect, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import koLocale from "@fullcalendar/core/locales/ko";
import { api } from "../api";
import { useAuth } from "../App";
import Oss from "../components/Oss";
import { PersonField } from "../components/PersonPicker";

const pad = (n) => String(n).padStart(2, "0");
const iso = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}:00`;

const EMPTY = {
  sched_id: "",
  title: "",
  kind_cd: "P",
  place: "",
  content: "",
  all_day: false,
  remind_min: 10,
  rep_fg: "",
  rep_until: "",
  attendees: [],
};

// 몇 분 전에 알릴지. 값이 "" 면 알리지 않는다
const REMINDS = [
  ["", "알림 없음"], ["5", "5분 전"], ["10", "10분 전"], ["30", "30분 전"],
  ["60", "1시간 전"], ["1440", "하루 전"],
];
const REPEATS = [["", "반복 없음"], ["D", "매일"], ["W", "매주"], ["M", "매월"]];
const REPLY_NM = { Y: "참석", N: "불참", W: "대기" };

// 「2026-12-02T13:00:00」 을 날짜와 시각으로 나눠 쓴다
const dayOf = (v) => v.slice(0, 10);
const timeOf = (v) => v.slice(11, 16);
const joinAt = (d, t) => d + "T" + t + ":00";
const shiftDay = (d, n) => {
  const x = new Date(d + "T00:00:00");
  x.setDate(x.getDate() + n);
  return iso(x).slice(0, 10);
};
/** 30분 간격 시각 목록. 끌어서 생긴 어중간한 시각(09:17)도 빠지지 않게 끼워 넣는다 */
const timeList = (now) => {
  const out = [];
  for (let m = 0; m < 24 * 60; m += 30) out.push(pad(Math.floor(m / 60)) + ":" + pad(m % 60));
  if (now && !out.includes(now)) out.push(now);
  return out.sort();
};
const timeLabel = (t) => {
  const h = Number(t.slice(0, 2));
  return (h < 12 ? "오전 " : "오후 ") + (h % 12 || 12) + ":" + t.slice(3);
};

export default function Cal() {
  const { me } = useAuth();
  const cal = useRef(null);
  const [kinds, setKinds] = useState([]);
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(null);
  const [groups, setGroups] = useState([]);
  const [groupName, setGroupName] = useState("");
  const [groupColor, setGroupColor] = useState("#8454bd");
  const colorKey = "gw-personal-calendar:" + me.loginId;
  const [personalColor, setPersonalColor] = useState(() => localStorage.getItem(colorKey) || "#1b4ea8");
  const [personalDraft, setPersonalDraft] = useState(personalColor);
  const personalSettings = useRef(null);
  const [groupId, setGroupId] = useState(null);
  const [builtInGroup, setBuiltInGroup] = useState(null);
  const [groupUsers, setGroupUsers] = useState([]);
  const [groupViewers, setGroupViewers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [employeeQuery, setEmployeeQuery] = useState("");
  const [pickRole, setPickRole] = useState(null);
  const settings = useRef(null);

  const [hiddenGroups, setHiddenGroups] = useState([]);
  const [miniMonth, setMiniMonth] = useState(() => new Date());
  const [miniDay, setMiniDay] = useState(() => iso(new Date()).slice(0, 10));
  const [sidebar, setSidebar] = useState(true);
  const [addingGroup, setAddingGroup] = useState(false);
  useEffect(() => { if (addingGroup && !settings.current.open) settings.current.showModal(); }, [addingGroup]);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null);   // null 이면 달력, 배열이면 찾은 결과
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState(false);
  const [said, setSaid] = useState("");       // 말로 적은 일정
  const [reading, setReading] = useState(false);
  const range = useRef({ from: "", to: "" });

  const say = (t, isBad) => {
    setMsg(t);
    setBad(!!isBad);
  };

  useEffect(() => {
    api.get("/api/schedule/kinds").then(setKinds);
    api.get("/api/org/emps").then(setEmployees).catch(() => {});
    api.get("/api/schedule/groups").then(setGroups).catch((error) => say(error.message, true));
  }, []);

  const load = useCallback(async (from, to) => {
    range.current = { from, to };
    const rows = await api.get(`/api/schedule/list?from=${from}&to=${to}`);
    setEvents(
      rows.map((r) => ({
        id: String(r.sched_id),
        title: r.title,
        start: r.start_at,
        end: r.end_at,
        allDay: r.all_day,
        backgroundColor: r.color,
        borderColor: r.color,
        editable: r.mine || me.roleCd === "ADMIN",
        extendedProps: r,
      }))
    );
  }, [me.roleCd]);

  function editGroup(group = null) {
    setBuiltInGroup(null);
    setGroupId(group?.group_id ?? null);
    setGroupName(group?.group_name ?? "");
    setGroupColor(group?.color ?? "#8454bd");
    setGroupUsers(group?.members?.filter((member) => !member.can_view).map((member) => member.login_id) ?? []);
    setGroupViewers(group?.members?.filter((member) => member.can_view).map((member) => member.login_id) ?? []);
    setEmployeeQuery("");
    say("");
  }

  function openGroups() {
    setForm(null);
    editGroup();
    setAddingGroup(true);
    api.get("/api/org/emps").then(setEmployees).catch((error) => say(error.message, true));
  }

  const createGroup = async (event) => {
    event.preventDefault();
    if (!groupName.trim()) return;
    try {
      const result = await api.post("/api/schedule/groups", {
        id: groupId, name: groupName.trim(), color: groupColor, users: groupUsers, viewers: groupViewers,
      });
      const next = await api.get("/api/schedule/groups");
      setGroups(next);
      editGroup(next.find((item) => item.group_id === result.group_id));
      refresh();
      say("일정 그룹을 추가했습니다.");
    } catch (error) { say(error.message, true); }
  };

  const refresh = () => load(range.current.from, range.current.to);

  const save = async (patch) => {
    const body = { ...form, ...patch };
    try {
      if (body.rep_fg && !body.rep_until) {
        say("반복을 끝낼 날을 고르세요.", true);
        return;
      }
      await api.post("/api/schedule/save", body);
      say(body.sched_id ? "고쳤습니다." : "넣었습니다.");
      setForm(null);
      refresh();
    } catch (e) {
      say(e.message, true);
    }
  };

  const drop = async (info) => {
    const e = info.event;
    const { attendees, my_reply, ...rest } = e.extendedProps;
    try {
      await api.post("/api/schedule/save", {
        ...rest,
        sched_id: e.id,
        title: e.title,
        start_at: iso(e.start),
        end_at: iso(e.end || new Date(e.start.getTime() + 3600000)),
        all_day: e.allDay,
      });
      say(`${e.title} 옮겼습니다.`);
    } catch (ex) {
      say(ex.message, true);
      info.revert();
    }
  };

  const remove = async () => {
    if (!form.sched_id) return;
    let scope = "";
    if (form.rep_id) {
      // 확인 → 반복 전체, 취소 → 이번 것만 묻기
      if (window.confirm(`${form.title} 은(는) 반복 일정입니다.\n\n확인 : 반복 전체를 지웁니다\n취소 : 이번 일정만 지울지 다시 묻습니다`)) {
        scope = "?scope=all";
      } else if (!window.confirm(`이번 ${form.start_at.slice(0, 10)} 일정만 지웁니다. 계속할까요?`)) {
        return;
      }
    } else if (!window.confirm(`${form.title} 을(를) 지웁니다. 계속할까요?`)) {
      return;
    }
    try {
      const r = await api.del("/api/schedule/" + form.sched_id + scope);
      say(r.removed > 1 ? r.removed + "건을 지웠습니다." : "지웠습니다.");
      setForm(null);
      refresh();
    } catch (e) {
      say(e.message, true);
    }
  };

  /** 일정 한 건을 오른쪽 입력 칸에 올린다 */
  const openSchedule = (r) => {
    setAddingGroup(false);
    setForm({
      sched_id: r.sched_id,
      title: r.title,
      kind_cd: r.kind_cd,
      group_id: r.group_id ?? "",
      place: r.place || "",
      content: r.content || "",
      all_day: r.all_day,
      start_at: r.start_at.slice(0, 19),
      end_at: (r.end_at || r.start_at).slice(0, 19),
      owner_nm: r.owner_nm,
      mine: r.mine,
      owner_id: r.owner_id,
      remind_min: r.remind_min == null ? "" : String(r.remind_min),
      rep_id: r.rep_id ?? "",
      rep_fg: "",
      rep_until: "",
      attendees: (r.attendees || []).map((a) => a.login_id),
      guests: r.attendees || [],
      my_reply: r.my_reply,
    });
  };

  const doSearch = async (event) => {
    event.preventDefault();
    const word = query.trim();
    if (word.length < 2) { say("두 글자 이상 넣어 주세요.", true); return; }
    try {
      const rows = await api.get("/api/schedule/search?q=" + encodeURIComponent(word));
      setFound(rows);
      setForm(null);
      say(rows.length === 0 ? `「${word}」 로 찾은 일정이 없습니다.` : `「${word}」 ${rows.length}건`);
    } catch (e) { say(e.message, true); }
  };

  const backToCalendar = () => { setFound(null); setQuery(""); say(""); };

  /** 찾은 줄을 누르면 그날로 달력을 옮기고 내용을 연다 */
  const gotoFound = (r) => {
    setFound(null);
    setQuery("");
    const day = new Date(r.start_at.slice(0, 19));
    cal.current.getApi().gotoDate(day);
    setMiniMonth(day);
    setMiniDay(r.start_at.slice(0, 10));
    openSchedule(r);
  };

  useEffect(() => {
    const api = cal.current && cal.current.getApi();
    if (!api) return;
    const t = setTimeout(() => api.updateSize(), 60);   // 칸 너비가 바뀐 뒤에 재어야 한다
    return () => clearTimeout(t);
  }, [form && !addingGroup, sidebar, found]);

  const answer = async (reply_cd) => {
    try {
      await api.post("/api/schedule/reply", { sched_id: form.sched_id, reply_cd });
      setForm({ ...form, my_reply: reply_cd });
      say(reply_cd === "Y" ? "참석으로 알렸습니다." : "불참으로 알렸습니다.");
      refresh();
    } catch (e) { say(e.message, true); }
  };

  function newSchedule() {
    setAddingGroup(false);
    const start = new Date();
    start.setMinutes(0, 0, 0);
    setForm({ ...EMPTY, start_at: iso(start), end_at: iso(new Date(+start + 3600000)) });
  }

  /**
   * 말로 적은 일정을 등록 칸에 채운다.
   *
   * 채우기만 하고 저장하지 않는다 — 잘못 알아들은 일정이 말없이 달력에 박히면
   * 그 뒤로는 아무도 이 칸을 쓰지 않는다. 맞는지 보고 「저장」을 누르는 것은 사람 몫이다.
   */
  async function readSaid() {
    const text = said.trim();
    if (!text || reading) return;
    setReading(true);
    say("일정을 읽는 중입니다…");
    try {
      const got = await api.post("/api/ai/schedule/parse", { text });
      setAddingGroup(false);
      setForm({ ...EMPTY, ...got });
      setSaid("");
      say("읽은 내용을 채웠습니다. 맞는지 보고 저장하세요.");
    } catch (e) {
      say(e.message, true);
    } finally {
      setReading(false);
    }
  }

  function moveMiniMonth(step) {
    setMiniMonth((month) => new Date(month.getFullYear(), month.getMonth() + step, 1));
  }

  const lastDay = form
    ? (form.all_day && timeOf(form.end_at) === "00:00" ? shiftDay(dayOf(form.end_at), -1) : dayOf(form.end_at))
    : "";
  const setAllDay = (on) => setForm(on
    ? { ...form, all_day: true, start_at: joinAt(dayOf(form.start_at), "00:00"),
        end_at: joinAt(shiftDay(lastDay, 1), "00:00") }
    : { ...form, all_day: false, start_at: joinAt(dayOf(form.start_at), "09:00"),
        end_at: joinAt(lastDay < dayOf(form.start_at) ? dayOf(form.start_at) : lastDay, "10:00") });

  const month = miniMonth.getMonth();
  const year = miniMonth.getFullYear();
  const first = new Date(year, month, 1).getDay();
  const dates = Array.from({ length: 42 }, (_, index) => new Date(year, month, index - first + 1));
  const calendarOptions = [
    { id: "kind:P", name: "개인 일정", color: personalColor },
    { id: "kind:D", name: "부서 일정" },
    { id: "kind:C", name: "전사 일정" },
    ...groups.map((group) => ({ id: "group:" + group.group_id, name: group.group_name, color: group.color })),
  ];
  const visibleEvents = events.filter((event) => !hiddenGroups.includes("kind:" + event.extendedProps.kind_cd) && !hiddenGroups.includes("group:" + event.extendedProps.group_id)).map((event) => {
    const item = event.extendedProps;
    // 색은 그룹이 정한다. 그룹이 없는 개인 일정만 '내 캘린더 색' 을 쓴다
    return item.kind_cd === "P" && !item.group_id
      ? { ...event, backgroundColor: personalColor, borderColor: personalColor } : event;
  });

  return (
    <>
      <div className="schedule-head">
        <h2 className="ttl">일정</h2>
        <div className="schedule-head-right">
          <form className="schedule-find" onSubmit={doSearch}>
            <input value={query} placeholder="일정 찾기 — 제목 · 장소 · 내용"
              aria-label="일정 찾기" onChange={(e) => setQuery(e.target.value)} />
            <button className="b sm p" type="submit">찾기</button>
            {found && <button className="b sm" type="button" onClick={backToCalendar}>달력으로</button>}
          </form>
          <span className={"msg" + (bad ? " bad" : "")}>{msg}</span>
        </div>
      </div>

      <div className={"schedule-layout" + (sidebar ? "" : " schedule-layout-collapsed")
        + (form && !addingGroup ? " schedule-layout-open" : "")}>
        <aside className="schedule-sidebar" aria-label="일정 탐색">
          <div className="schedule-sidebar-top">
            {sidebar && <button className="b p" onClick={newSchedule}>새 일정</button>}

            <button className="schedule-icon" type="button" aria-label={sidebar ? "일정 메뉴 접기" : "일정 메뉴 펼치기"}
              aria-expanded={sidebar} onClick={() => setSidebar(!sidebar)}>{sidebar ? "‹" : "›"}</button>
          </div>
          {sidebar && <>
            <div className="schedule-said">
              <label htmlFor="schedule-said">말로 잡기</label>
              <div className="schedule-said-row">
                <input
                  id="schedule-said"
                  value={said}
                  placeholder="다음 주 화요일 오후 2시 개발팀 주간회의"
                  onChange={(e) => setSaid(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") readSaid(); }} />
                <button className="b sm" type="button" disabled={!said.trim() || reading}
                  onClick={readSaid}>{reading ? "읽는 중" : "채우기"}</button>
              </div>
              <small>칸만 채웁니다. 저장은 직접 누르세요.</small>
            </div>
            <div className="schedule-mini">
              <div className="schedule-mini-head"><strong>{year}년 {month + 1}월</strong>
                <button className="schedule-icon" aria-label="미니 달력 이전 달" onClick={() => moveMiniMonth(-1)}>‹</button>
                <button className="schedule-icon" aria-label="미니 달력 다음 달" onClick={() => moveMiniMonth(1)}>›</button>
              </div>
              <div className="schedule-mini-grid">
                {[..."일월화수목금토"].map((day) => <span key={day}>{day}</span>)}
                {dates.map((date) => {
                  const key = iso(date).slice(0, 10);
                  return <button key={key} type="button" aria-label={key} aria-pressed={miniDay === key}
                    className={date.getMonth() !== month ? "outside" : ""}
                    onClick={() => { setMiniDay(key); setMiniMonth(date); cal.current.getApi().gotoDate(date); }}>{date.getDate()}</button>;
                })}
              </div>
            </div>
            <label className="schedule-group-row">
              <input type="checkbox" checked={hiddenGroups.length === 0}
                onChange={(event) => setHiddenGroups(event.target.checked ? [] : calendarOptions.map((item) => item.id))} />
              캘린더 전체 보기
            </label>
            {[
              { name: "내 캘린더", items: calendarOptions.slice(0, 1) },
              { name: "그룹 캘린더", items: calendarOptions.slice(1) },
            ].map(({ name, items }) => (
              <details open className="schedule-group-list" key={name}>
                <summary>{name}</summary>
                {<button type="button" className="schedule-group-add schedule-icon"
                  aria-label={name + " 환경설정"} title={name + " 환경설정"} onClick={name === "그룹 캘린더" ? openGroups : () => {
                    setPersonalDraft(personalColor);
                    personalSettings.current.showModal();
                  }}>⚙</button>}
              {items.map(({ id, name, color: calendarColor }) => {
                const color = calendarColor || kinds.find((kind) => "kind:" + kind.code_cd === id)?.color;
                return <label className="schedule-group-row" key={id}><input type="checkbox"
                  style={color ? { accentColor: color } : undefined} checked={!hiddenGroups.includes(id)} onChange={(event) => setHiddenGroups((items) =>
                    event.target.checked ? items.filter((item) => item !== id) : [...items, id])} />{name}</label>;
              })}
              </details>
            ))}
          </>}
        </aside>
        <div className="card schedule-calendar">
        {found && (
          <div className="schedule-found">
            {found.length === 0 ? (
              <p className="empty">찾은 일정이 없습니다.</p>
            ) : (
              <table className="tbl">
                <thead>
                  <tr><th>날짜</th><th>제목</th><th>장소</th><th>만든 사람</th><th>참여자</th></tr>
                </thead>
                <tbody>
                  {found.map((r) => (
                    <tr key={r.sched_id} onClick={() => gotoFound(r)} tabIndex={0}
                      onKeyDown={(e) => { if (e.key === "Enter") gotoFound(r); }}>
                      <td className="nowrap">
                        <i className="schedule-dot" style={{ background: r.color }} />
                        {r.start_at.slice(0, 10)}
                        {!r.all_day && " " + r.start_at.slice(11, 16)}
                      </td>
                      <td>{r.title}{r.rep_id && <small className="schedule-rep-tag">반복</small>}</td>
                      <td>{r.place || "—"}</td>
                      <td className="nowrap">{r.owner_nm}</td>
                      <td>{(r.attendees || []).length === 0 ? "—" : (r.attendees || []).map((a) => a.emp_nm).join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        <div style={found ? { display: "none" } : undefined}>

        <FullCalendar
          ref={cal}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          locale={koLocale}
          height="68vh"
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: "dayGridMonth,timeGridWeek,timeGridDay",
          }}
          events={visibleEvents}
          selectable
          editable
          eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          datesSet={(a) => { setMiniMonth(a.view.calendar.getDate()); load(a.startStr.slice(0, 10), a.endStr.slice(0, 10)); }}
          select={(info) => {
            const monthView = info.view.type === "dayGridMonth";
            const allDay = info.allDay && !monthView;
            setForm({
              ...EMPTY,
              all_day: allDay,
              start_at: allDay || !monthView ? iso(info.start) : joinAt(iso(info.start).slice(0, 10), "09:00"),
              end_at: allDay || !monthView ? iso(info.end) : joinAt(iso(info.start).slice(0, 10), "10:00"),
            });
          }}
          eventClick={(info) => openSchedule({
            ...info.event.extendedProps,
            title: info.event.title,
            all_day: info.event.allDay,
            start_at: iso(info.event.start),
            end_at: iso(info.event.end || new Date(info.event.start.getTime() + 3600000)),
          })}
          eventDrop={drop}
          eventResize={drop}
        />
        </div>
      </div>

      {form && !addingGroup && (
        <aside className="card schedule-drawer" aria-label="일정 상세 및 입력">
          <h3>
            {form.sched_id ? "일정 보기 · 고치기" : "일정 등록"}
            {form.owner_nm && <small>{form.owner_nm}</small>}
            <button className="b sm" style={{ float: "right" }} onClick={() => setForm(null)}>
              닫기
            </button>
          </h3>

          <div className="row">
            <div style={{ flex: "2 1 260px" }}>
              <label>제목</label>
              <input
                value={form.title}
                autoFocus
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div>
              <label>종류</label>
              <select
                value={form.kind_cd}
                onChange={(e) => setForm({ ...form, kind_cd: e.target.value })}
              >
                {kinds.map((k) => (
                  <option key={k.code_cd} value={k.code_cd}>
                    {k.code_nm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="schedule-when-head">
            <label>일시</label>
            <label className="schedule-allday">
              <input type="checkbox" checked={!!form.all_day} onChange={(e) => setAllDay(e.target.checked)} />
              종일
            </label>
          </div>
          <div className="schedule-when">
            <div className="schedule-dt">
              <input type="date" aria-label="시작 날짜" value={dayOf(form.start_at)}
                onChange={(e) => setForm({ ...form, start_at: joinAt(e.target.value, timeOf(form.start_at)) })} />
              {!form.all_day && (
                <select aria-label="시작 시각" value={timeOf(form.start_at)}
                  onChange={(e) => setForm({ ...form, start_at: joinAt(dayOf(form.start_at), e.target.value) })}>
                  {timeList(timeOf(form.start_at)).map((t) => <option key={t} value={t}>{timeLabel(t)}</option>)}
                </select>
              )}
            </div>
            <div className="schedule-dt">
              <input type="date" aria-label="끝 날짜" value={lastDay} min={dayOf(form.start_at)}
                onChange={(e) => setForm({ ...form, end_at: form.all_day
                  ? joinAt(shiftDay(e.target.value, 1), "00:00")
                  : joinAt(e.target.value, timeOf(form.end_at)) })} />
              {!form.all_day && (
                <select aria-label="끝 시각" value={timeOf(form.end_at)}
                  onChange={(e) => setForm({ ...form, end_at: joinAt(dayOf(form.end_at), e.target.value) })}>
                  {timeList(timeOf(form.end_at)).map((t) => <option key={t} value={t}>{timeLabel(t)}</option>)}
                </select>
              )}
            </div>
          </div>

          <label>장소</label>
          <input value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} />

          <div className="row">
            <div>
              <label htmlFor="schedule-remind">알림</label>
              <select id="schedule-remind" disabled={form.mine === false && !!form.sched_id}
                value={form.remind_min ?? ""}
                onChange={(e) => setForm({ ...form, remind_min: e.target.value })}>
                {REMINDS.map(([v, nm]) => <option key={v} value={v}>{nm}</option>)}
              </select>
            </div>
            {!form.sched_id && (
              <>
                <div>
                  <label htmlFor="schedule-rep">반복</label>
                  <select id="schedule-rep" value={form.rep_fg}
                    onChange={(e) => setForm({ ...form, rep_fg: e.target.value, rep_until: e.target.value ? form.rep_until : "" })}>
                    {REPEATS.map(([v, nm]) => <option key={v} value={v}>{nm}</option>)}
                  </select>
                </div>
                {form.rep_fg && (
                  <div>
                    <label htmlFor="schedule-rep-until">반복 끝</label>
                    <input id="schedule-rep-until" type="date" value={form.rep_until}
                      min={form.start_at.slice(0, 10)}
                      onChange={(e) => setForm({ ...form, rep_until: e.target.value })} />
                  </div>
                )}
              </>
            )}
          </div>
          {form.sched_id && form.rep_id && (
            <p className="schedule-rep-hint">반복 일정의 한 회차입니다. 고치면 이 회차만 바뀝니다.</p>
          )}

          <p className="schedule-owner">만든 사람 <strong>{form.owner_nm || me.empNm}</strong></p>

          {form.mine !== false || !form.sched_id ? (
            <PersonField label="참여자" multi users={employees} dept={me.deptCd}
              value={form.attendees || []}
              onChange={(ids) => setForm({ ...form, attendees: ids })} />
          ) : (
            <label>참여자</label>
          )}

          {form.sched_id && (form.guests || []).length > 0 && (
            <p className="schedule-guests">
              {form.guests.map((g) => (
                <span className={"schedule-reply r" + g.reply_cd} key={g.login_id}>
                  {g.emp_nm} <i>{REPLY_NM[g.reply_cd]}</i>
                </span>
              ))}
            </p>
          )}
          {form.sched_id && form.mine === false && (form.guests || []).length === 0 && (
            <p className="schedule-guests">없음</p>
          )}

          {form.sched_id && form.my_reply && (
            <div className="btns schedule-answer">
              <span>이 일정에 참석하십니까?</span>
              <button className={"b sm" + (form.my_reply === "Y" ? " p" : "")} onClick={() => answer("Y")}>참석</button>
              <button className={"b sm" + (form.my_reply === "N" ? " no" : "")} onClick={() => answer("N")}>불참</button>
            </div>
          )}

          {bad && msg && <p role="alert">{msg}</p>}
          <label>내용</label>
          <textarea
            rows={3}
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
          />

          <div className="btns">
            {(form.mine !== false || !form.sched_id) && (
              <button className="b p" onClick={() => save({})}>
                저장
              </button>
            )}
            {form.sched_id && (form.mine || me.roleCd === "ADMIN") && (
              <button className="b no" onClick={remove}>
                삭제
              </button>
            )}
            <button className="b" onClick={() => setForm(null)}>
              닫기
            </button>
          </div>
        </aside>
      )}
      </div>

      <dialog ref={personalSettings} className="schedule-settings-dialog schedule-personal-dialog" aria-label="내 캘린더 환경설정">
        <header><h3>내 캘린더 환경설정</h3>
          <button className="schedule-icon" aria-label="내 캘린더 설정 닫기" onClick={() => personalSettings.current.close()}>×</button></header>
        <form onSubmit={(event) => {
          event.preventDefault();
          localStorage.setItem(colorKey, personalDraft);
          setPersonalColor(personalDraft);
          personalSettings.current.close();
        }}>
          <div className="schedule-settings-field"><strong>캘린더명</strong><span>개인 일정</span></div>
          <div className="schedule-settings-field"><label htmlFor="personal-cal-color">캘린더 색상</label>
            <input id="personal-cal-color" type="color" value={personalDraft} onChange={(event) => setPersonalDraft(event.target.value)} /></div>
          <div className="btns"><button className="b p" type="submit">저장</button></div>
        </form>
      </dialog>
      <dialog ref={settings} className="schedule-settings-dialog" aria-label="캘린더 환경설정"
        onClose={() => { setAddingGroup(false); setPickRole(null); }}>
        <header><h3>캘린더 환경설정</h3>
          <button className="schedule-icon" aria-label="환경설정 닫기" onClick={() => settings.current.close()}>×</button></header>
        <div className="schedule-settings-grid">
          <section className="schedule-settings-list">
            <div className="schedule-settings-heading"><strong>그룹 캘린더 목록</strong>
              <button className="b sm" onClick={() => { editGroup(); setPickRole(null); }}>추가</button></div>
            {[["D", "부서 일정"], ["C", "전사 일정"]].map(([code, name]) => (
              <button key={code} className="b" aria-pressed={builtInGroup === code}
                onClick={() => { setBuiltInGroup(code); setPickRole(null); say(""); }}>{name}</button>
            ))}
            {groups.filter((group) => !group.managed).map((group) => (
              <button key={group.group_id} className="b" aria-pressed={builtInGroup === group}
                onClick={() => { setBuiltInGroup(group); setPickRole(null); say(""); }}>{group.group_name}</button>
            ))}
            {groups.filter((group) => group.managed).map((group) =>
              <button key={group.group_id} className="b" aria-pressed={groupId === group.group_id}
                onClick={() => { editGroup(group); setPickRole(null); }}>{group.group_name}</button>)}
          </section>
          {builtInGroup ? <section className="schedule-settings-form">
            <div className="schedule-settings-heading"><strong>캘린더 정보</strong></div>
            <div className="schedule-settings-field"><strong>캘린더명</strong>
              <span>{builtInGroup === "D" ? "부서 일정" : builtInGroup === "C" ? "전사 일정" : builtInGroup.group_name}</span></div>
            <div className="schedule-settings-field"><strong>캘린더 색상</strong>
              <input type="color" aria-label="캘린더 색상" disabled
                value={builtInGroup.color || kinds.find((kind) => kind.code_cd === builtInGroup)?.color || "#1b4ea8"} /></div>
            <div className="schedule-settings-field"><strong>공개 범위</strong>
              <span>{builtInGroup === "D" ? "등록자와 같은 부서 구성원" : builtInGroup === "C" ? "전사 구성원" : "등록자 및 그룹의 공개 대상"}</span></div>
          </section> : <form className="schedule-settings-form" onSubmit={createGroup}>
            <div className="schedule-settings-heading"><strong>캘린더 정보</strong>
              <button className="b p sm" type="submit">저장</button></div>
            <div className="schedule-settings-field">
              <label htmlFor="schedule-group-name">캘린더명</label>
              <input id="schedule-group-name" value={groupName} maxLength={40} required
                onChange={(event) => setGroupName(event.target.value)} />
            </div>
            <div className="schedule-settings-field"><label htmlFor="group-cal-color">캘린더 색상</label>
              <input id="group-cal-color" type="color" value={groupColor} onChange={(event) => setGroupColor(event.target.value)} /></div>
            <div className="schedule-settings-field"><strong>소유자</strong><span>{me.empNm}</span></div>
            {[["그룹 사용자", groupUsers, setGroupUsers], ["공개 범위", groupViewers, setGroupViewers]].map(([label, ids, change]) => (
              <div className="schedule-settings-field" key={label}>
                <strong>{label}</strong>
                <div className="schedule-settings-chips">
                  {ids.map((id) => {
                    const name = employees.find((person) => person.login_id === id)?.emp_nm || id;
                    return <button className="b sm" key={id} type="button" aria-label={name + " 제거"}
                      onClick={() => change(ids.filter((item) => item !== id))}>{name} ×</button>;
                  })}
                  <button className="b sm" type="button" onClick={() => { setEmployeeQuery(""); setPickRole(label); }}>＋ 구성원 선택</button>
                </div>
              </div>
            ))}
            {msg && <p role={bad ? "alert" : "status"}>{msg}</p>}
          </form>}
        </div>
        {pickRole && <section className="schedule-person-picker" aria-label={pickRole + " 구성원 선택"}>
          <div className="schedule-settings-heading"><strong>{pickRole} 구성원 선택</strong>
            <button type="button" className="schedule-icon" aria-label="구성원 선택 닫기" onClick={() => setPickRole(null)}>×</button></div>
          <input aria-label="구성원 검색" placeholder="이름 또는 부서 검색" value={employeeQuery}
            onChange={(event) => setEmployeeQuery(event.target.value)} />
          <div className="schedule-settings-people">
            {employees.filter((person) => [person.emp_nm, person.dept_nm, person.login_id].join(" ").includes(employeeQuery.trim()))
              .map((person) => {
                const id = person.login_id;
                const isWriter = pickRole === "그룹 사용자";
                const selected = isWriter ? groupUsers : groupViewers;
                const change = isWriter ? setGroupUsers : setGroupViewers;
                const removeOther = isWriter ? setGroupViewers : setGroupUsers;
                return <label key={id}><input type="checkbox" checked={selected.includes(id)}
                  onChange={(event) => {
                    change((items) => event.target.checked ? [...items, id] : items.filter((item) => item !== id));
                    if (event.target.checked) removeOther((items) => items.filter((item) => item !== id));
                  }} /> {person.emp_nm} · {person.dept_nm}</label>;
              })}
          </div>
          <button type="button" className="b p" onClick={() => setPickRole(null)}>완료</button>
        </section>}
        <footer><button className="b" onClick={() => settings.current.close()}>닫기</button></footer>
      </dialog>
      <Oss
        items={[
          ["FullCalendar", "6.1.15", "MIT"],
          ["@fullcalendar/daygrid · timegrid · interaction", "", "MIT"],
        ]}
        extra="FullCalendar 는 상용 부가기능(스케줄러)만 유료다. 여기서 쓰는 달력·주간·끌어놓기는 MIT 라 그대로 납품할 수 있다."
      />
    </>
  );
}
