import { useCallback, useEffect, useRef, useState } from "react";
import MorningBriefing from "../components/MorningBriefing";
import { Link, useNavigate } from "react-router-dom";
import { api, fmtDt } from "../api";
import { useAuth } from "../App";
import DraftAssistant from "../components/DraftAssistant";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import koLocale from "@fullcalendar/core/locales/ko";
import Oss from "../components/Oss";

export default function Home() {
  const { me, menus, implementedPageCount } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [posts, setPosts] = useState([]);
  const [books, setBooks] = useState([]);
  const nav = useNavigate();

  useEffect(() => {
    api.get("/api/approval/tasks/" + me.loginId).then(setTasks).catch(() => {});
    api.get("/api/board/list").then(setPosts).catch(() => {});
    api.get("/api/booking/list").then(setBooks).catch(() => {});
  }, [me.loginId]);

  const todayBooks = books.filter(
    (b) => String(b.start_at).slice(0, 10) === new Date().toISOString().slice(0, 10)
  );

  const content = {
    myBookings: <div className="card"><h3>내 예약</h3>
      {books.filter((item) => item.booker_id === me.loginId).slice(0, 5).map((item) =>
        <p key={item.booking_id}>{item.title} · {fmtDt(item.start_at)}</p>)}
      <Link to="/book">예약 현황 보기</Link>
    </div>,
    people: <div className="card"><h3>구성원 찾기</h3><Link to="/org">조직도 열기</Link></div>,

    calendar: <PortalCalendar />,
    favorites: <div className="card"><h3>즐겨찾기</h3><ul>
      {[["/book", "회의실 예약"], ["/org", "조직도"], ["/docs", "문서함"]]
        .filter(([path]) => menus.some((menu) => menu.url === path))
        .map(([path, name]) => <li key={path}><Link to={path}>{name}</Link></li>)}
    </ul></div>,
    documents: <PortalDocuments loginId={me.loginId} />,
    weather: <PortalWeather loginId={me.loginId} />,
    fortune: <PortalFortune />,
    approval: (<div className="card">
          <h3>
            결재 대기 <small>내가 처리할 문서</small>
          </h3>
          {tasks.length === 0 ? (
            <div className="empty">처리할 결재가 없습니다.</div>
          ) : (
            <div className="portal-table" tabIndex={0} role="region" aria-label="업무 목록"><table className="t">
              <thead>
                <tr>
                  <th>제목</th>
                  <th>단계</th>
                  <th className="r" />
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.taskId}>
                    <td>{t.title}</td>
                    <td>
                      <span className="tag b">{t.step}</span>
                    </td>
                    <td className="r">
                      <button className="b sm" onClick={() => nav("/inbox?view=pending")}>
                        처리
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </div>),
    notice: (<div className="card portal-notices">
          <h3>
            공지 <small>최근 글</small>
          </h3>
          <div className="portal-table" tabIndex={0} role="region" aria-label="최근 공지"><table className="t">
            <thead>
              <tr>
                <th>제목</th>
                <th>작성자</th>
                <th>날짜</th>
              </tr>
            </thead>
            <tbody>
              {posts.slice(0, 5).map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.notice && <span className="tag r">공지</span>}{" "}
                    <Link className="click" to={"/board?id=" + p.id} title={p.title}>
                      {p.title}
                    </Link>
                  </td>
                  <td>{p.writer}</td>
                  <td>{p.writtenAt}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>),
    booking: (<div className="card">
        <h3>
          오늘 예약 <small>회의실 · 차량</small>
        </h3>
        {todayBooks.length === 0 ? (
          <div className="empty">오늘 잡힌 예약이 없습니다.</div>
        ) : (
          <div className="portal-table" tabIndex={0} role="region" aria-label="업무 목록"><table className="t">
            <thead>
              <tr>
                <th>자원</th>
                <th>내용</th>
                <th>시간</th>
                <th>예약자</th>
              </tr>
            </thead>
            <tbody>
              {todayBooks.map((b) => (
                <tr key={b.booking_id}>
                  <td>{b.resource_cd}</td>
                  <td>{b.title}</td>
                  <td>
                    {fmtDt(b.start_at).slice(11)} ~ {fmtDt(b.end_at).slice(11)}
                  </td>
                  <td>{b.booker_nm}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>),
  };
  return (
    <section className="portal-home">
      <h2 className="ttl">메인</h2>
      <MorningBriefing />

      <div className="dash">
        <Link className="kpi kpi-go" to="/inbox?view=pending">
          <div className="n">{tasks.length}</div>
          <div className="l">내 결재 대기</div>
        </Link>
        <Link className="kpi kpi-go" to="/board">
          <div className="n">{posts.length}</div>
          <div className="l">공지 · 게시글</div>
        </Link>
        <Link className="kpi kpi-go" to="/book">
          <div className="n">{todayBooks.length}</div>
          <div className="l">오늘 예약</div>
        </Link>
        <div className="kpi">
          <div className="n">794 / {implementedPageCount}</div>
          <div className="l" title="데모에 등록된 업무 화면을 집계합니다. 명세 ID별 완료 건수는 별도입니다.">전체 명세 / 구현 페이지</div>
        </div>
      </div>

      <PortalWidgets key={me.loginId} loginId={me.loginId} content={content} />

      <Oss
        items={[
          ["React", "18.3.1", "MIT", "화면"],
          ["Vite", "5.x", "MIT", "빌드"],
          ["Spring Boot", "3.3.5", "Apache-2.0", "서버"],
          ["PostgreSQL", "16", "PostgreSQL License", "데이터"],
          ["Flyway Community", "10", "Apache-2.0", "스키마 이력"],
          ["Flowable", "7.0.1", "Apache-2.0", "결재"],
          ["Collabora Online(CODE)", "", "MPL-2.0", "문서 편집"],
          ["OpenSearch + Apache Tika", "", "Apache-2.0", "검색"],
          ["ClamAV", "", "GPL-2.0", "첨부 검사"],
          ["AG Grid Community", "32.3.3", "MIT", "목록"],
          ["TipTap", "2.x", "MIT", "본문"],
          ["Apache ECharts", "5.5.1", "Apache-2.0", "그래프"],
          ["FullCalendar", "6.1.15", "MIT", "일정"],
          ["vis-timeline", "7.7.3", "Apache-2.0 또는 MIT", "예약표"],
          ["PDF.js", "4.10.38", "Apache-2.0", "미리보기"],
          ["Quartz Scheduler", "2.3", "Apache-2.0", "정기 작업"],
          ["Apache POI", "5.3.0", "Apache-2.0", "엑셀"],
        ]}
        extra="모두 납품물에 넣어도 되는 것만 골랐다. GPL 인 ClamAV 는 우리 코드에 넣지 않고 따로 도는 프로그램에 물어보기만 한다. 화면마다 아래에 그 화면이 쓰는 것을 따로 적어 두었다."
      />
    </section>
  );
}

const widgetNames = { approval: "결재 대기", notice: "사내 공지", booking: "오늘 예약",
  calendar: "월간 일정", favorites: "즐겨찾기", documents: "문서함 미리보기", myBookings: "내 예약", people: "구성원 찾기",
  weather: "날씨", fortune: "오늘의 운세" };

function PortalCalendar() {
  const host = useRef(null);
  const calendar = useRef(null);
  useEffect(() => {
    let frame;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => calendar.current?.getApi().updateSize());
    });
    observer.observe(host.current);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  const [error, setError] = useState("");
  return <div className="card portal-calendar" ref={host}><h3>일정</h3>
    <FullCalendar ref={calendar} eventDisplay="block" eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }} eventDidMount={({ el, event }) => { el.title = event.title; }}
      eventContent={({ timeText, event }) => <span className="portal-event-line">
        {timeText && <span className="portal-event-time">{timeText}</span>}
        <span className="portal-event-title">{event.title}</span>
      </span>} plugins={[dayGridPlugin]} locale={koLocale} initialView="dayGridMonth"
      headerToolbar={{ left: "prev,next", center: "title", right: "today" }}
      height="100%" dayMaxEvents={1} fixedWeekCount={false}
      events={({ startStr, endStr }, success, failure) => {
        setError("");
        api.get("/api/schedule/list?" + new URLSearchParams({ from: startStr.slice(0, 10), to: endStr.slice(0, 10) }))
          .then((rows) => success(rows.map((row) => ({
            id: String(row.sched_id), title: row.title, start: row.start_at, end: row.end_at, allDay: row.all_day,
          }))))
          .catch((err) => { setError("일정을 불러오지 못했습니다."); failure(err); });
      }} />
    {error && <p role="status">{error}</p>}
  </div>;
}

function PortalDocuments({ loginId }) {
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api.get("/api/doc/list?user=" + encodeURIComponent(loginId))
      .then((rows) => { if (active) setDocs(rows.slice(0, 5)); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [loginId]);
  return <div className="card"><h3>문서함 미리보기</h3>
    {error ? <p>문서를 불러오지 못했습니다.</p> : docs === null ? <p>불러오는 중…</p>
      : docs.length ? <ul>{docs.map((doc, index) => <li key={doc.name + index}>{doc.name}</li>)}</ul>
      : <p>표시할 문서가 없습니다.</p>}
    <Link to="/docs">문서함 열기</Link>
  </div>;
}
const widgetDescriptions = {
  approval: "내가 처리해야 할 결재 문서를 확인합니다.",
  notice: "최근 사내 공지와 게시글을 확인합니다.",
  booking: "오늘의 회의실·자원 예약을 확인합니다.",
  calendar: "월간 달력에서 등록된 일정을 봅니다.",
  favorites: "자주 사용하는 메뉴로 이동합니다.",
  weather: "기상청 단기예보로 지금 날씨와 사흘 예보를 봅니다.",
  fortune: "띠를 고르면 오늘의 운세를 보여 줍니다.",
  documents: "문서함에 등록된 파일을 확인합니다.",
  myBookings: "내 계정으로 등록한 예약을 확인합니다.",
  people: "부서와 구성원 연락처를 찾습니다.",
};
const portalColumn = 100 / 16;
const portalRow = 24;
const minimumWidgetHeight = (id) => portalRow * (id === "calendar" ? 15 : 6);
const snap = (value, step) => Math.round(value / step) * step;
// 처음 들어온 사람이 보는 메인 화면.
// 저장해 둔 배치가 없는 계정은 모두 이 모양으로 시작한다(아이디가 바뀌어도 빈 화면이 되지 않게).
const initialWidgets = [
  { id: "approval",  x: 0,  y: 0,   width: 50, height: 216 },
  { id: "notice",    x: 0,  y: 234, width: 50, height: 216 },
  { id: "booking",   x: 0,  y: 468, width: 50, height: 216 },
  { id: "calendar",  x: 50, y: 0,   width: 50, height: 450 },
  { id: "weather",   x: 50, y: 468, width: 25, height: 216 },
  { id: "fortune",   x: 75, y: 468, width: 25, height: 216 },
];
const limit = (value, low, high) => Math.min(high, Math.max(low, value));

function initialLayout() {
  return initialWidgets.map((item) => ({ ...item }));
}

function readLayout(loginId) {
  try {
    const value = JSON.parse(localStorage.getItem("gw-portal:" + loginId));
    if (Array.isArray(value?.widgets)) {
      return value.widgets.filter((item) => item && Object.hasOwn(widgetNames, item.id)
        && [item.x, item.y, item.width, item.height].every(Number.isFinite));
    }
    const columns = Array.isArray(value) ? value : value?.columns;
    if (Array.isArray(columns) && columns.every(Array.isArray)) {
      return columns.flatMap((column, index) => {
        let top = 0;
        return column.filter((id) => Object.hasOwn(widgetNames, id)).map((id) => {
          const height = value?.sizes?.[id]?.height ?? 220;
          const item = { id, x: index * 50, y: top, width: (value?.sizes?.[id]?.width ?? 100) / 2, height };
          top += height + 18;
          return item;
        });
      });
    }
  } catch {
    // Invalid or unavailable preferences use the initial layout.
  }
  return initialLayout();
}

function PortalWidgets({ loginId, content }) {
  const [saved, setSaved] = useState(() => readLayout(loginId));
  const [draft, setDraft] = useState(null);
  const [dragged, setDragged] = useState(null);
  const [storageError, setStorageError] = useState(false);
  const board = useRef(null);
  const [measured, setMeasured] = useState({});
  const ordered = [...(draft ?? saved)].sort((a, b) => a.y - b.y || a.x - b.x);
  const widgets = [];
  for (const item of ordered) {
    let top = item.y;
    if (item.id !== dragged) {
      for (const previous of widgets) {
        if (previous.x < item.x + item.width - .01 && previous.x + previous.width > item.x + .01) {
          top = Math.max(top, previous.y + Math.max(previous.height, (measured[previous.id] || 0) + 12));
        }
      }
    }
    widgets.push({ ...item, y: top });
  }
  const bottom = Math.max(0, ...widgets.map((widget) => widget.y + Math.max(widget.height, (measured[widget.id] || 0) + 12)));

  useEffect(() => {
    const open = () => {
      setStorageError(false);
      setDraft((current) => current ?? saved);
    };
    window.addEventListener("gw-home-edit", open);
    return () => window.removeEventListener("gw-home-edit", open);
  }, [saved]);

  useEffect(() => {
    if (!board.current) return;
    const observer = new ResizeObserver((entries) => {
      setMeasured((previous) => {
        const next = { ...previous };
        let changed = false;
        for (const { target } of entries) {
          const id = target.dataset.widget;
          const height = Math.ceil(target.getBoundingClientRect().height);
          if (next[id] !== height) { next[id] = height; changed = true; }
        }
        return changed ? next : previous;
      });
    });
    for (const card of board.current.querySelectorAll("[data-widget]")) observer.observe(card);
    return () => observer.disconnect();
  }, [draft, saved]);

  function update(id, patch) {
    setDraft((current) => current?.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function manipulate(event, widget, resize = false) {
    if (!draft || event.button !== 0 || (!resize && event.target.closest("button,input,select,textarea"))) return;
    event.stopPropagation();
    event.preventDefault();
    const handle = event.currentTarget;
    const pointerId = event.pointerId;
    handle.setPointerCapture(pointerId);
    const start = { x: event.clientX, y: event.clientY, top: board.current.getBoundingClientRect().top };
    const width = board.current.clientWidth + parseFloat(getComputedStyle(board.current).getPropertyValue("--portal-gap"));
    const change = (pointer) => {
      const dx = (pointer.clientX - start.x) / width * 100;
      const dy = pointer.clientY - start.y + start.top - board.current.getBoundingClientRect().top;
      return resize
        ? {
            width: resize === "bottom" ? widget.width : limit(snap(widget.x + widget.width + dx, portalColumn) - widget.x, portalColumn * 2, 100 - widget.x),
            height: resize === "right" ? widget.height : Math.max(minimumWidgetHeight(widget.id), snap(widget.y + Math.max(widget.height, minimumWidgetHeight(widget.id)) + dy, portalRow) - widget.y),
          }
        : { x: limit(snap(widget.x + dx, portalColumn), 0, 100 - widget.width), y: Math.max(0, snap(widget.y + dy, portalRow)) };
    };
    const move = (pointer) => {
      if (pointer.pointerId !== pointerId) return;
      if (!resize && Math.hypot(pointer.clientX - start.x, pointer.clientY - start.y) < 4 && !handle.dataset.moving) return;
      handle.dataset.moving = "true";
      if (!resize) setDragged(widget.id);
      update(widget.id, change(pointer));
    };
    const finish = (pointer) => {
      if (pointer.pointerId !== pointerId) return;
      delete handle.dataset.moving;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("lostpointercapture", finish);
      setDragged(null);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("lostpointercapture", finish);
  }

  function save() {
    try {
      localStorage.setItem("gw-portal:" + loginId, JSON.stringify({ widgets: draft }));
      setSaved(draft);
      setDraft(null);
    } catch {
      setStorageError(true);
    }
  }

  return (
    <>
      {draft && (
        <div className="portal-edit card">
          <strong>홈 편집</strong>
          <button className="b sm" onClick={() => setDraft(initialLayout())}>기본 배치 복원</button>
          <button className="b sm" onClick={() => { setDraft(null); setDragged(null); }}>취소</button>
          <button className="b sm" onClick={save}>저장</button>
          {storageError && <span role="alert">브라우저에 배치를 저장할 수 없습니다.</span>}
        </div>
      )}
      {draft && (
        <aside className="portal-catalog" aria-label="위젯 추가">
          <div className="portal-catalog-head"><h3>위젯 추가</h3></div>
          <p>홈 화면에 표시할 위젯을 선택하세요.</p>
          <div className="portal-catalog-list" tabIndex={0} role="region" aria-label="추가 가능한 위젯">{Object.entries(widgetNames).map(([id, name]) => {
            const added = draft.some((widget) => widget.id === id);
            return <div key={id} className="portal-catalog-item">
              <div><strong>{name}</strong><small>{widgetDescriptions[id]}</small></div>
              {added ? <span>추가됨</span> : (
                <button type="button" aria-label={name + " 추가"} onClick={() => setDraft((current) => [...current, { id, x: 0, y: Math.ceil((bottom + portalRow) / portalRow) * portalRow, width: portalColumn * 8, height: 240 }])}>＋</button>
              )}
            </div>;
          })}</div>
        </aside>
      )}
      <div className="portal-editor-layout">
      <div ref={board} className={"portal-free-board" + (draft ? " editing-board" : "")}
        style={{ "--board-height": Math.max(bottom, draft ? 520 : 0) + (draft ? 110 : 0) + "px" }}>
        {[...widgets].sort((a, b) => a.y - b.y || a.x - b.x).map((widget) => {
          const { id, x, y, width, height } = widget;
          return (
            <div key={id} data-widget={id} className={"portal-widget" + (dragged === id ? " portal-moving" : "")}
              style={{
                left: `calc(${x}% + var(--portal-gap) * ${x / 100})`,
                top: y,
                width: `calc(${width}% - var(--portal-gap) * ${1 - width / 100})`,
                minHeight: "calc(" + height + "px - var(--portal-gap))",
                "--widget-height": Math.max(height, minimumWidgetHeight(id)) - 12 + "px",
                "--notice-width": width + "%",
              }}
              onPointerDown={(event) => manipulate(event, widget)}>
              {draft && <div className="portal-widget-tools">
                <span className="portal-grip">✥ {widgetNames[id]}</span>
                <button className="b sm" onClick={() => setDraft((current) => current.filter((item) => item.id !== id))}>제거</button>
              </div>}
              <div className="portal-widget-body">{content[id]}</div>
              {draft && <>
                <div className="portal-resize-edge right" onPointerDown={(event) => manipulate(event, widget, "right")} />
                <div className="portal-resize-edge bottom" onPointerDown={(event) => manipulate(event, widget, "bottom")} />
                <button type="button" className="portal-resize portal-resize-corner" aria-label={widgetNames[id] + " 크기 조절"}
                onPointerDown={(event) => manipulate(event, widget, true)}
                onKeyDown={(event) => {
                  const step = { ArrowLeft: [-portalColumn, 0], ArrowRight: [portalColumn, 0], ArrowUp: [0, -portalRow], ArrowDown: [0, portalRow] }[event.key];
                  if (!step) return;
                  event.preventDefault();
                  update(id, { width: step[0] ? limit(snap(x + width + step[0], portalColumn) - x, portalColumn * 2, 100 - x) : width, height: step[1] ? Math.max(minimumWidgetHeight(id), snap(y + Math.max(height, minimumWidgetHeight(id)) + step[1], portalRow) - y) : height });
                }} />
              </>}
            </div>
          );
        })}
      </div>

      </div>
      <div className="portal-floating">
        <DraftAssistant />
        <button aria-label="맨 위로" title="맨 위로" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>⤒</button>
      </div>
    </>
  );
}
/* ─────────────────────────── 오늘의 운세 ───────────────────────────
   사람 정보(gw_emp)의 생년월일로 본다. 그래서 사람마다 다르게 나온다.
   풀이는 hjsh200219/fortuneteller (MIT) 가 한다.

   생년월일이 비어 있던 사원은 서버가 뜰 때 임의 값을 채운다 —
   그 경우 화면에 「임의로 넣은 값」이라고 적는다. 지어낸 것을 숨기지 않는다. */
function PortalFortune() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/api/widget/fortune")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  const bars = data &&
    data.mode === "saju" && [
      ["재물", data.wealth],
      ["직업", data.career],
      ["건강", data.health],
      ["애정", data.love],
    ];

  return (
    <div className="card">
      <h3>
        오늘의 운세
        {data && data.who && <small>{data.who} 님 기준</small>}
      </h3>

      {error && <div className="empty">{error}</div>}
      {!data && !error && <div className="empty">불러오는 중…</div>}

      {/* 생년월일이 아직 없는 사람 */}
      {data && !data.picked && (
        <div className="empty">
          생년월일이 없어 운세를 볼 수 없습니다.
          <br />
          시스템 관리 › 사용자 관리에서 넣어 주세요.
        </div>
      )}

      {/* 사주로 본 오늘 */}
      {data && data.picked && data.mode === "saju" && (
        <>
          <div className="fo-head">
            <span className="fo-emoji">☯</span>
            <div>
              <b>오늘 · {data.grade}</b>
              {data.timeKnown === false && (
                <span className="fo-opt"> 시각을 몰라 한낮 기준</span>
              )}
              <div className="fo-bar">
                <span style={{ width: data.score + "%" }} />
              </div>
            </div>
            <span className="fo-score">{data.score}</span>
          </div>

          <p className="fo-main">{data.advice}</p>

          <div className="fo-bars">
            {bars.map(([k, v]) => (
              <div className="fo-row" key={k}>
                <span className="k">{k}</span>
                <span className="g">
                  <i style={{ width: v + "%" }} />
                </span>
                <span className="v">{v}</span>
              </div>
            ))}
          </div>

          <table className="t fo-t">
            <tbody>
              <tr>
                <th>행운</th>
                <td>
                  {data.color} · {data.direction}쪽
                </td>
              </tr>
            </tbody>
          </table>

          <p className="fo-note">
            {data.birthDate} 생
            {data.birthMade && <span className="fo-made"> 임의로 넣은 값</span>} · 사주 풀이{" "}
            <b>fortuneteller</b> (MIT) · {data.notice}
          </p>
        </>
      )}

      {/* 사주 창구가 꺼졌을 때 돌아가는 띠 운세 */}
      {data && data.picked && data.mode !== "saju" && (
        <>
          {data.fallback && <div className="fo-warn">{data.notice}</div>}
          <div className="fo-head">
            <span className="fo-emoji">{data.emoji}</span>
            <div>
              <b>
                {data.zodiacNm} · {data.grade}
              </b>
              <div className="fo-bar">
                <span style={{ width: data.score + "%" }} />
              </div>
            </div>
            <span className="fo-score">{data.score}</span>
          </div>

          <p className="fo-main">{data.overall}</p>

          <table className="t fo-t">
            <tbody>
              <tr>
                <th>일</th>
                <td>{data.work}</td>
              </tr>
              <tr>
                <th>재물</th>
                <td>{data.money}</td>
              </tr>
              <tr>
                <th>건강</th>
                <td>{data.health}</td>
              </tr>
              <tr>
                <th>행운</th>
                <td>
                  {data.color} · {data.number}번
                </td>
              </tr>
            </tbody>
          </table>

          <p className="fo-note">{data.notice}</p>
        </>
      )}
    </div>
  );
}

/* ─────────────────────────── 날씨 위젯 ───────────────────────────
   기상청 단기예보. 공식이고 무료이고 상업적으로 쓸 수 있다(공공누리 제1유형).
   인증키는 시스템 관리 › 환경설정에서 넣는다.

   위치는 「전에 쓴 적이 있으면」 저절로 쓴다. 처음부터 묻지 않는다 —
   화면을 열자마자 위치를 물으면 대부분 거절하고, 한 번 거절하면 다시 물을 수 없다.
   위경도는 쓰고 버린다. 저장하지도 로그에 남기지도 않는다. */
const SKY_ICON = { 맑음: "☀", 구름많음: "⛅", 흐림: "☁" };
const RAIN_ICON = { 비: "🌧", "비/눈": "🌨", 눈: "❄", 소나기: "🌦", 빗방울: "🌧", 눈날림: "❄" };

function PortalWeather({ loginId }) {
  const KEY = "gw-weather:" + loginId;
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || { mode: "city", city: "seoul" };
    } catch {
      return { mode: "city", city: "seoul" };
    }
  })();

  const [city, setCity] = useState(saved.city || "seoul");
  const [here, setHere] = useState(null);
  const [locating, setLocating] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const remember = (v) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(v));
    } catch {
      // 저장이 막힌 브라우저에서도 오늘은 보인다
    }
  };

  /** 브라우저에게 지금 어디인지 묻는다. 안전한 주소(https·localhost)에서만 된다 */
  const locate = useCallback((quiet) => {
    if (!navigator.geolocation) {
      if (!quiet) setError("이 브라우저는 위치를 알려 주지 않습니다.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        setError("");
        setData(null);
        setHere({ lat: p.coords.latitude.toFixed(4), lon: p.coords.longitude.toFixed(4) });
        remember({ mode: "here" });
      },
      (e) => {
        setLocating(false);
        if (quiet) {
          return; // 저절로 해 본 것이라 조용히 접는다. 고른 지역이 그대로 보인다
        }
        setError(
          e.code === 1
            ? "위치 사용을 막아 두셨습니다. 주소창 왼쪽 자물쇠에서 허용해 주세요."
            : "위치를 알아내지 못했습니다. 지역을 골라 주세요."
        );
      },
      { timeout: 8000, maximumAge: 300000 }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 전에 현재 위치를 썼거나, 이미 허락해 둔 상태면 저절로 쓴다
  useEffect(() => {
    if (saved.mode === "here") {
      locate(true);
      return;
    }
    if (navigator.permissions) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((p) => {
          if (p.state === "granted") locate(true);
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let dead = false;
    const where = here ? `lat=${here.lat}&lon=${here.lon}` : "city=" + city;
    const load = () =>
      api
        .get("/api/widget/weather?" + where)
        .then((d) => !dead && setData(d))
        .catch((e) => !dead && setError(e.message));
    load();
    const t = setInterval(load, 600000); // 10분마다. 기상청은 한 시간에 한 번 바뀐다
    return () => {
      dead = true;
      clearInterval(t);
    };
  }, [city, here]);

  const pick = (cd) => {
    setCity(cd);
    setHere(null);
    setData(null);
    setError("");
    remember({ mode: "city", city: cd });
  };

  const icon = (sky, pty) => RAIN_ICON[pty] || SKY_ICON[sky] || "☀";
  const today = data && data.days && data.days[0];

  return (
    <div className="card">
      <h3>
        날씨
        {data && (
          <span className="wx-pick">
            <button
              className={"b sm" + (here ? " p" : "")}
              onClick={() => locate(false)}
              disabled={locating}
              title="지금 있는 곳의 날씨"
            >
              {locating ? "찾는 중…" : "📍 현재 위치"}
            </button>
            <select
              className="wx-city"
              value={here ? "" : city}
              onChange={(e) => pick(e.target.value)}
              aria-label="지역"
            >
              {here && <option value="">현재 위치</option>}
              {data.cities.map((c) => (
                <option key={c.cd} value={c.cd}>
                  {c.nm}
                </option>
              ))}
            </select>
          </span>
        )}
      </h3>

      {error && <div className="empty">{error}</div>}
      {!data && !error && <div className="empty">불러오는 중…</div>}

      {data && data.needKey && (
        <div className="wx-need">
          <b>기상청 인증키가 필요합니다.</b>
          <ol>
            <li>
              공공데이터포털 <b>기상청_단기예보 조회서비스</b> 활용신청 (무료 · 자동승인)
            </li>
            <li>
              시스템 관리 › <b>환경설정</b> 에서 받은 키를 넣기
            </li>
          </ol>
          <p>공식 자료라 그대로 납품해도 됩니다.</p>
        </div>
      )}

      {data && !data.needKey && !data.alive && (
        <div className="empty">{data.message || "날씨를 받지 못했습니다."}</div>
      )}

      {data && data.alive && (
        <>
          <div className="wx-now">
            <span className="wx-ico">{icon(today ? today.sky : "맑음", data.pty)}</span>
            <span className="wx-temp">{Math.round(data.temp)}°</span>
            <div className="wx-sub">
              <div>
                {data.cityNm} · {data.pty || (today ? today.sky : "")}
              </div>
              <div>
                습도 {Math.round(data.humidity)}% · 바람 {data.wind}m/s
                {data.rain1h > 0 && ` · 1시간 ${data.rain1h}mm`}
              </div>
            </div>
          </div>

          <div className="wx-days">
            {(data.days || []).map((d) => (
              <div className="wx-day" key={d.date}>
                <b>{d.label}</b>
                <span className="i">{SKY_ICON[d.sky] || "☀"}</span>
                <span className="t">
                  <i className="lo">{Math.round(d.min)}°</i>
                  <i className="hi">{Math.round(d.max)}°</i>
                </span>
                <span className={"p" + (d.pop >= 60 ? " on" : "")}>☂ {d.pop}%</span>
              </div>
            ))}
          </div>

          {/* 공공누리 제1유형 — 출처표시가 유일한 조건이다 */}
          <p className="fo-note">
            출처 <b>기상청</b> 단기예보 · {data.baseTime} 발표
          </p>
        </>
      )}
    </div>
  );
}
