import { useCallback, useEffect, useRef, useState } from "react";
import { api, fmtD } from "../api";
import { PersonField } from "../components/PersonPicker";

/**
 * 업무관리 — 업무일지와 주간보고.
 *
 * 화면은 목록 하나다. 날짜 바에서 날을 고르고, 맨 위 칸에 치면 그날 일지가 된다.
 * 일 하나에 날짜별 기록이 쌓이므로, 사흘 걸린 일도 주간보고엔 한 번만 나온다.
 * 그날 올린 결재 · 일정 · 게시글은 끌어와 고르기만 하면 된다.
 */

const STATES = { T: "할 일", I: "진행", B: "막힘", D: "끝남" };
const STATE_CLASS = { T: "m", I: "b", B: "r", D: "g" };
const DAY = ["일", "월", "화", "수", "목", "금", "토"];

const iso = (d) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
};
const mondayOf = (d) => {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const md = (v) => fmtD(v).slice(5).replace("-", "/");

export default function Work() {
  const [view, setView] = useState("day");
  const [day, setDay] = useState(() => iso(new Date()));
  const [jobs, setJobs] = useState([]);
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState(false);

  const weekStart = iso(mondayOf(day));
  const weekEnd = iso(addDays(mondayOf(day), 6));

  const say = useCallback((text, isBad) => { setBad(!!isBad); setMsg(text); }, []);

  const load = useCallback(() => {
    api.get(`/api/work/log?from=${weekStart}&to=${weekEnd}`)
      .then(setJobs)
      .catch((e) => say(e.message, true));
  }, [weekStart, weekEnd, say]);

  useEffect(() => { load(); }, [load]);

  return (
    <>
      <h2 className="ttl">업무관리</h2>

      <div className="work-top card">
        {view !== "find" ? (
          <WeekBar day={day} setDay={setDay} jobs={jobs} week={view === "week"} />
        ) : <strong className="work-findttl">지난 일지 찾기</strong>}
        <div className="work-seg" role="tablist" aria-label="보기 방식">
          {[["day", "일"], ["week", "주"], ["find", "찾기"]].map(([v, name]) => (
            <button key={v} role="tab" aria-selected={view === v} className={view === v ? "on" : ""}
              onClick={() => { setView(v); setMsg(""); }}>{name}</button>
          ))}
        </div>
      </div>

      {view === "day" && <DayView date={day} jobs={jobs} reload={load} say={say} />}
      {view === "week" && <WeekView weekStart={weekStart} say={say} />}
      {view === "find" && <FindView say={say} />}

      {msg && <p className={"msg" + (bad ? " bad" : "")} role="status">{msg}</p>}
    </>
  );
}

/* ─────────────────────────── 날짜 바 */

function WeekBar({ day, setDay, jobs, week }) {
  const monday = mondayOf(day);
  const days = [0, 1, 2, 3, 4, 5, 6].map((n) => iso(addDays(monday, n)));
  const today = iso(new Date());

  const countOf = (d) =>
    jobs.reduce((n, j) => n + j.memos.filter((m) => fmtD(m.memo_dt) === d).length, 0);

  return (
    <div className="work-bar">
      <button className="b sm" aria-label="지난주" onClick={() => setDay(iso(addDays(monday, -7)))}>◀</button>
      <div className="work-days" role="tablist" aria-label="날짜">
        {days.map((d, i) => {
          const n = countOf(d);
          const weekend = i > 4;
          return (
            <button key={d} role="tab" aria-selected={!week && d === day}
              className={(!week && d === day ? "on " : "") + (weekend ? "wk " : "") + (d === today ? "today" : "")}
              onClick={() => setDay(d)}>
              <b>{md(d)}</b>
              <span>{DAY[new Date(d).getDay()]}</span>
              {n > 0 && <i>{n}</i>}
            </button>
          );
        })}
      </div>
      <button className="b sm" aria-label="다음주" onClick={() => setDay(iso(addDays(monday, 7)))}>▶</button>
      <input type="date" aria-label="날짜 고르기" value={day}
        onChange={(e) => e.target.value && setDay(e.target.value)} />
      {day !== today && <button className="b sm" onClick={() => setDay(today)}>오늘</button>}
    </div>
  );
}

/* ─────────────────────────── 일 보기 */

function DayView({ date, jobs, reload, say }) {
  const isToday = date === iso(new Date());
  const onDay = jobs.filter((j) => j.memos.some((m) => fmtD(m.memo_dt) === date));
  const openJobs = jobs.filter((j) => j.state_cd !== "D");
  const rest = openJobs.filter((j) => !onDay.includes(j));
  const lines = onDay.reduce((n, j) => n + j.memos.filter((m) => fmtD(m.memo_dt) === date).length, 0);

  return (
    <>
      <Quick date={date} jobs={openJobs} reload={reload} say={say} />

      <section className="card work-list">
        <h3>{isToday ? "오늘" : md(date)} 적은 것 <small>{lines}줄 · 일 {onDay.length}건</small></h3>
        {onDay.length === 0 && (
          <p className="empty">아직 없습니다. 위 칸에 치면 들어갑니다.</p>
        )}
        {onDay.map((j) => (
          <JobRow key={j.log_id} job={j} date={date} reload={reload} say={say} />
        ))}
      </section>

      {rest.length > 0 && (
        <section className="card work-list dim">
          <h3>하던 일 <small>{isToday ? "오늘 아직 안 적음" : "이 날 기록 없음"} · {rest.length}건</small></h3>
          {rest.map((j) => (
            <JobRow key={j.log_id} job={j} date={date} reload={reload} say={say} />
          ))}
        </section>
      )}

      <Candidates date={date} jobs={openJobs} reload={reload} say={say} />
    </>
  );
}

/** 맨 위 입력칸 하나. 치고 엔터면 새 일이 된다 */
function Quick({ date, jobs, reload, say }) {
  const box = useRef(null);
  const [text, setText] = useState("");
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState("");
  const [users, setUsers] = useState([]);
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (more && users.length === 0) {
      api.get("/api/auth/users").then(setUsers).catch(() => setUsers([]));
    }
  }, [more, users.length]);

  const add = async () => {
    if (!text.trim()) return;
    try {
      const picked = users.find((u) => u.loginId === owner);
      say((await api.post("/api/work/log/save", {
        title: text, stateCd: "I", startedDt: date, dueDt: due,
        ownerEmpNo: picked ? picked.empNo : "", memo: text,
      })).message);
      setText(""); setOwner(""); setDue(""); setMore(false);
      reload();
      box.current?.focus();
    } catch (e) { say(e.message, true); }
  };

  return (
    <section className="card work-quick">
      <div className="work-quick-row">
        <input ref={box} autoFocus value={text}
          placeholder={`${md(date)} 에 무엇을 했나 — 치고 엔터`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") add(); }} />
        <button className="b sm" onClick={() => setMore(!more)}>{more ? "접기" : "맡기기 · 기한"}</button>
        <button className="b p" onClick={add} disabled={!text.trim()}>넣기</button>
      </div>
      <p className="work-hint">
        하던 일에 이어 적으려면 아래 목록에서 그 일의 <b>＋ 한 줄 더</b> 를 누르세요.
      </p>
      {more && (
        <div className="work-more">
          <div><PersonField label="맡길 사람 (비우면 내 일)" value={owner} onChange={setOwner} users={users} /></div>
          <div>
            <label htmlFor="q-due">기한</label>
            <input id="q-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </div>
        </div>
      )}
    </section>
  );
}

function JobRow({ job, date, reload, say }) {
  const [writing, setWriting] = useState(false);
  const [past, setPast] = useState(false);
  const [text, setText] = useState("");

  const dayMemos = job.memos.filter((m) => fmtD(m.memo_dt) === date);
  const pastMemos = job.memos.filter((m) => fmtD(m.memo_dt) !== date);

  const setState = async (stateCd) => {
    try {
      await api.post("/api/work/log/save", {
        logId: job.log_id, title: job.title, stateCd, dueDt: fmtD(job.due_dt),
      });
      reload();
    } catch (e) { say(e.message, true); }
  };

  const addMemo = async () => {
    if (!text.trim()) return;
    try {
      await api.post("/api/work/memo/save", { logId: job.log_id, memoDt: date, content: text });
      setText(""); setWriting(false);
      reload();
    } catch (e) { say(e.message, true); }
  };

  const removeMemo = async (memoId) => {
    try {
      await api.post(`/api/work/memo/${memoId}/delete`);
      reload();
    } catch (e) { say(e.message, true); }
  };

  const remove = async () => {
    if (!window.confirm(`「${job.title}」 를 기록까지 모두 지울까요?`)) return;
    try {
      say((await api.post(`/api/work/log/${job.log_id}/delete`)).message);
      reload();
    } catch (e) { say(e.message, true); }
  };

  return (
    <div className={"work-job" + (job.state_cd === "D" ? " done" : "")}>
      <div className="work-job-head">
        <input type="checkbox" checked={job.state_cd === "D"} aria-label={job.title + " 끝냄"}
          onChange={(e) => setState(e.target.checked ? "D" : "I")} />
        <span className="work-job-title">{job.title}</span>
        <span className="work-job-meta">
          {job.state_cd !== "D" ? (
            <button className={"tag " + STATE_CLASS[job.state_cd]} title="눌러서 막힘 표시"
              onClick={() => setState(job.state_cd === "B" ? "I" : "B")}>
              {STATES[job.state_cd]}
            </button>
          ) : <span className="tag g">끝남</span>}
          {job.from_nm && <span className="work-from">{job.from_nm} 가 검</span>}
          {job.due_dt && <span className="work-due">~{md(job.due_dt)}</span>}
          <button className="work-del" aria-label="지우기" onClick={remove}>×</button>
        </span>
      </div>

      <div className="work-memos">
        {dayMemos.map((m) => (
          <div key={m.memo_id} className="work-memo">
            <span>{m.content}</span>
            {m.src_nm && <span className="work-src">{m.src_nm}</span>}
            <button className="work-del" aria-label="이 줄 지우기"
              onClick={() => removeMemo(m.memo_id)}>×</button>
          </div>
        ))}

        {writing ? (
          <div className="work-memo-write">
            <input autoFocus value={text} placeholder="이 일로 무엇을 했나 — 치고 엔터"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addMemo();
                if (e.key === "Escape") { setWriting(false); setText(""); }
              }} />
            <button className="b sm" onClick={addMemo} disabled={!text.trim()}>넣기</button>
          </div>
        ) : job.state_cd !== "D" && (
          <button className="work-add" onClick={() => setWriting(true)}>＋ 한 줄 더</button>
        )}

        {pastMemos.length > 0 && (
          past
            ? <div className="work-past">
                {pastMemos.map((m) => (
                  <div key={m.memo_id} className="work-memo old">
                    <b>{md(m.memo_dt)}</b><span>{m.content}</span>
                  </div>
                ))}
                <button className="work-add" onClick={() => setPast(false)}>지난 기록 접기</button>
              </div>
            : <button className="work-add" onClick={() => setPast(true)}>
                이번 주 지난 기록 {pastMemos.length}줄 보기
              </button>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── 적을 거리 꺼내 오기 */

function Candidates({ date, jobs, reload, say }) {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState({});

  const read = useCallback(() => {
    setPick({});
    api.get("/api/work/candidates?date=" + date).then(setList).catch(() => setList([]));
  }, [date]);

  useEffect(() => { read(); }, [read]);

  if (list === null) return null;
  const left = list.filter((c) => !c.taken);
  const chosen = Object.keys(pick).length;

  const take = async () => {
    try {
      const items = Object.entries(pick).map(([i, logId]) => ({
        logId: logId ? Number(logId) : null, content: list[i].text, srcNm: list[i].src, memoDt: date,
      }));
      say((await api.post("/api/work/candidates/take", { date, items })).message);
      read(); reload();
    } catch (e) { say(e.message, true); }
  };

  return (
    <section className={"card work-cand" + (left.length > 0 ? " has" : "")}>
      <button className="work-cand-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="caret">{open ? "▾" : "▸"}</span>
        {left.length > 0
          ? <><b>이 날 이런 걸 하셨네요</b> — 결재 · 일정 · 게시글 {left.length}건이 더 있습니다</>
          : list.length > 0
            ? <>끌어올 것 {list.length}건을 모두 넣었습니다</>
            : <>이 날 올린 결재 · 일정 · 게시글이 없습니다</>}
      </button>

      {open && list.length > 0 && (
        <>
          {list.map((c, i) => (
            <div key={i} className={"work-cand-row" + (c.taken ? " taken" : "")}>
              <input type="checkbox" id={"c" + i} disabled={c.taken} checked={pick[i] !== undefined}
                onChange={(e) => setPick((p) => {
                  const next = { ...p };
                  if (e.target.checked) next[i] = ""; else delete next[i];
                  return next;
                })} />
              <label htmlFor={"c" + i}><span className="work-src">{c.src}</span> {c.text}</label>
              {c.taken && <span className="work-taken">넣음</span>}
              {pick[i] !== undefined && (
                <select value={pick[i]} aria-label="어디에 넣을까"
                  onChange={(e) => setPick((p) => ({ ...p, [i]: e.target.value }))}>
                  <option value="">끝난 일로</option>
                  {jobs.map((j) => <option key={j.log_id} value={j.log_id}>{j.title} 에 붙이기</option>)}
                </select>
              )}
            </div>
          ))}
          {left.length > 0 && (
            <div className="btns">
              <button className="b p" disabled={chosen === 0} onClick={take}>고른 {chosen}건 넣기</button>
              <span className="msg">결재 · 게시글 · 일정은 이미 한 일이라 「끝남」으로 들어갑니다.</span>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ─────────────────────────── 찾기 */

function FindView({ say }) {
  const [from, setFrom] = useState(() => iso(addDays(new Date(), -90)));
  const [to, setTo] = useState(() => iso(new Date()));
  const [q, setQ] = useState("");
  const [rows, setRows] = useState(null);

  const find = useCallback(() => {
    api.get(`/api/work/search?from=${from}&to=${to}&q=${encodeURIComponent(q)}`)
      .then(setRows).catch((e) => say(e.message, true));
  }, [from, to, q, say]);

  useEffect(() => { find(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="card">
      <div className="work-find">
        <input type="date" aria-label="시작일" value={from} onChange={(e) => setFrom(e.target.value)} />
        <span>~</span>
        <input type="date" aria-label="종료일" value={to} onChange={(e) => setTo(e.target.value)} />
        <input placeholder="내용으로 찾기" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") find(); }} />
        <button className="b p" onClick={find}>찾기</button>
      </div>

      {rows === null ? <p className="empty">불러오는 중…</p>
        : rows.length === 0 ? <p className="empty">해당하는 일지가 없습니다.</p>
        : (
          <div className="portal-table" tabIndex={0} role="region" aria-label="지난 일지">
            <table className="t">
              <thead><tr><th>기간</th><th>일</th><th>상태</th><th>기록</th><th>내용</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.log_id}>
                    <td className="nowrap">{md(r.first_dt)} ~ {md(r.last_dt)}</td>
                    <td>{r.title}</td>
                    <td><span className={"tag " + STATE_CLASS[r.state_cd]}>{STATES[r.state_cd]}</span></td>
                    <td>{r.memo_cnt}</td>
                    <td className="work-find-memo">{r.memo_txt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}

/* ─────────────────────────── 주 보기 */

function WeekView({ weekStart, say }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ doneTxt: "", noteTxt: "", blockTxt: "", planTxt: "" });

  const read = useCallback((refill) => {
    setData(null);
    api.get(`/api/work/report?week=${weekStart}${refill ? "&refill=true" : ""}`)
      .then((r) => {
        setData(r);
        setForm({ doneTxt: r.doneTxt, noteTxt: r.noteTxt, blockTxt: r.blockTxt, planTxt: r.planTxt });
      })
      .catch((e) => say(e.message, true));
  }, [weekStart, say]);

  useEffect(() => { read(false); }, [read]);

  const save = async (submit) => {
    try {
      say((await api.post("/api/work/report/save", { week: weekStart, ...form, submit })).message);
      read(false);
    } catch (e) { say(e.message, true); }
  };

  if (!data) return <div className="card"><p className="empty">불러오는 중…</p></div>;

  return (
    <div className="card work-report">
      <h3>
        주간보고
        {data.submitYn === "Y" ? <span className="tag g">제출함</span> : <span className="tag m">미제출</span>}
      </h3>

      <div className="work-auto">
        {data.made
          ? <><b>이번 주 일 {data.jobCount}건, 기록 {data.memoCount}줄을 끌어왔습니다.</b> 고칠 데만 고치세요.</>
          : <>저장해 둔 내용입니다. 그 뒤에 적은 일지는 들어 있지 않습니다.</>}
        <button className="b sm" onClick={() => read(true)}>일지에서 다시 채우기</button>
      </div>

      <div className="work-four">
        <div>
          <label htmlFor="w-done">완료한 일</label>
          <textarea id="w-done" rows={7} value={form.doneTxt}
            onChange={(e) => setForm({ ...form, doneTxt: e.target.value })} />
        </div>
        <div>
          <label htmlFor="w-note">진행 중</label>
          <textarea id="w-note" rows={7} value={form.noteTxt}
            onChange={(e) => setForm({ ...form, noteTxt: e.target.value })} />
        </div>
        <div>
          <label htmlFor="w-block">막힌 것 · 도움 필요</label>
          <textarea id="w-block" rows={7} value={form.blockTxt}
            onChange={(e) => setForm({ ...form, blockTxt: e.target.value })} />
        </div>
        <div>
          <label htmlFor="w-plan">다음 주 계획 <small>안 끝난 일이 넘어와 있습니다</small></label>
          <textarea id="w-plan" rows={7} value={form.planTxt}
            onChange={(e) => setForm({ ...form, planTxt: e.target.value })} />
        </div>
      </div>

      <div className="btns">
        <button className="b p" onClick={() => save(true)}>제출</button>
        <button className="b" onClick={() => save(false)}>임시저장</button>
      </div>
    </div>
  );
}
