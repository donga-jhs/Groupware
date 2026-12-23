import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../App";
import { api } from "../api";
import Notifier from "./Notifier";
import Org from "../pages/Org";
import MyInfo from "./MyInfo";

/**
 * 공통 틀. 위쪽 띠 + 왼쪽 메뉴 + 본문.
 *
 * 메뉴는 화면에 박혀 있지 않다. 로그인한 사람의 역할로 서버가 골라 준 것만 그린다.
 * 서버는 같은 표(gw_menu_auth)로 API 도 막는다 — 주소를 직접 쳐도 열리지 않는다.
 */
export default function Layout() {
  const { me, menus, logout, badgeTick, bumpBadge } = useAuth();
  window.__gwMe = me.loginId;   // 내가 보낸 말에는 쪽지창을 띄우지 않는다
  const [waiting, setWaiting] = useState(0);
  const [unread, setUnread] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const loc = useLocation();
  const orgDialog = useRef(null);
  const [orgOpen, setOrgOpen] = useState(false);
  const meMenuBox = useRef(null);
  const [meMenu, setMeMenu] = useState(false);
  const [myInfo, setMyInfo] = useState(null);

  // 바깥을 누르거나 Esc 를 누르면 이름 메뉴를 닫는다
  useEffect(() => {
    if (!meMenu) return;
    const close = (e) => {
      if (e.type === "keydown" ? e.key === "Escape" : !meMenuBox.current?.contains(e.target)) {
        setMeMenu(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [meMenu]);

  useEffect(() => {
    api
      .get("/api/approval/tasks/" + me.loginId)
      .then((t) => setWaiting(t.length))
      .catch(() => setWaiting(0));
    api
      .get("/api/message/unread")
      .then((u) => setUnread(u.unread))
      .catch(() => setUnread(0));
    api
      .get("/api/chat/unread")
      .then((u) => setChatUnread(u.unread))
      .catch(() => setChatUnread(0));
  }, [me.loginId, loc.pathname, badgeTick]);

  // 창 제목에 안 읽은 수를 적는다. 데스크톱 앱이 이걸 읽어 아이콘에 숫자를 겹친다
  useEffect(() => {
    const n = chatUnread + unread;
    document.title = n > 0 ? `(${n}) 그룹웨어` : "그룹웨어";
  }, [chatUnread, unread]);

  // /m 은 메신저 창이 쓰는 「대화」의 다른 모습이다. 같은 권한으로 본다
  const forAuth = loc.pathname === "/m" ? "/chat" : loc.pathname;
  const allowed = menus.some((m) => m.url === forAuth);

  const roots = menus.filter((m) => !m.up_menu_cd && m.url);
  const approval = roots.find((m) => m.url === "/inbox") ?? roots.find((m) => m.url === "/draft");
  const board = roots.find((m) => m.url === "/board") ?? roots.find((m) => m.url === "/search");
  const mergedRoots = roots.filter((m) =>
    (!["/draft", "/inbox"].includes(m.url) || m === approval) &&
    (!["/board", "/search"].includes(m.url) || m === board)
  );
  // 관리 화면 다섯은 레일에서 하나(「시스템설정」)로 묶는다. 전자결재 · 게시판과 같은 방식이다.
  // 서버가 주는 메뉴에는 상위메뉴·순서가 없으므로 주소로 가른다.
  const adminKids = menus.filter((m) => m.url && m.url.startsWith("/admin/"));
  const adminGroup = menus.find((m) => m.menu_cd === "M900");
  const adminItem = adminKids.length > 0
    ? { menu_cd: "M900", menu_nm: adminGroup?.menu_nm || "시스템설정", url: adminKids[0].url }
    : null;
  const groups = menus.filter((m) => !m.up_menu_cd && !m.url && m.menu_cd !== "M900");

  // 레일 차례 — 시스템설정은 조직도 바로 위에 선다
  const railItems = mergedRoots.filter((m) => !m.url.startsWith("/admin/"));
  if (adminItem) {
    const at = railItems.findIndex((m) => m.url === "/org");
    railItems.splice(at < 0 ? railItems.length : at, 0, adminItem);
  }

  const item = (m) => (
    <NavLink key={m.menu_cd} to={m === approval && m.url === "/inbox" ? "/inbox?view=submitted" : m.url} className={({ isActive }) => (
      isActive || (m === approval && ["/inbox", "/draft"].includes(loc.pathname)) ||
      (m === board && ["/board", "/search"].includes(loc.pathname)) ||
      (m.menu_cd === "M900" && loc.pathname.startsWith("/admin")) ? "on" : ""
    )}>
      <MenuIcon url={m === approval ? "/inbox" : m === board ? "/board"
        : m.menu_cd === "M900" ? "/admin" : m.url} />
      <span>{m === approval ? "전자결재" : m === board ? "게시판" : m.menu_nm}</span>
      {m === approval && waiting > 0 && <span className="badge">{waiting}</span>}
      {m.url === "/msg" && unread > 0 && <span className="badge">{unread}</span>}
      {m.url === "/chat" && chatUnread > 0 && <span className="badge">{chatUnread}</span>}
    </NavLink>
  );

  return (
    <>
      <div className="top">
        <NavLink to="/home" className="logo" title="메인으로">
          그룹웨어<span>자체 개발</span>
        </NavLink>
        <div className="who">
          <div className="top-me" ref={meMenuBox}>
            <button type="button" className="top-org top-me-btn" aria-haspopup="menu"
              aria-expanded={meMenu} onClick={() => setMeMenu(!meMenu)}>
              <span>{me.empNm} {me.titleNm} ({me.deptNm})</span>
              <span aria-hidden="true">▾</span>
            </button>
            {meMenu && (
              <div className="top-me-list" role="menu">
                <button type="button" role="menuitem"
                  onClick={() => { setMeMenu(false); setMyInfo("info"); }}>내 정보</button>
                <button type="button" role="menuitem"
                  onClick={() => { setMeMenu(false); setMyInfo("pw"); }}>비밀번호 변경</button>
                <hr />
                <button type="button" role="menuitem" onClick={logout}>로그아웃</button>
              </div>
            )}
          </div>
          <span className="role">{me.roleCd === "ADMIN" ? "시스템 관리자" : "일반"}</span>
          <Notifier onNotify={() => bumpBadge()} />
          {menus.some((menu) => menu.url === "/org") && (
            <button type="button" className="top-org" title="조직도" aria-haspopup="dialog" onClick={() => { orgDialog.current.showModal(); setOrgOpen(true); }}>
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <rect x="9" y="3" width="6" height="5" rx="1" />
                <path d="M12 8v5m-7 3v-3h14v3" />
                <rect x="2" y="16" width="6" height="5" rx="1" />
                <rect x="16" y="16" width="6" height="5" rx="1" />
              </svg>
              <span>조직도</span>
            </button>
          )}
          {loc.pathname === "/home" && (
            <button type="button" className="top-org top-home-edit" aria-label="홈 편집" title="홈 편집"
              onClick={() => window.dispatchEvent(new Event("gw-home-edit"))}>⚙</button>
          )}
        </div>
      </div>

      <dialog ref={orgDialog} className="org-dialog" aria-label="조직도" onClose={() => setOrgOpen(false)}>
        <button type="button" className="b org-dialog-close" aria-label="조직도 닫기"
          onClick={() => orgDialog.current.close()}>닫기</button>
        {/* 사람 고르는 창과 같게, 내 팀부터 펴 놓고 연다 */}
        {orgOpen && <Org compact initialDept={me.deptCd || ""} />}
      </dialog>

      {myInfo && <MyInfo tab={myInfo} onClose={() => setMyInfo(null)} />}

      <div className="wrap">
        <nav className="workspace-rail" aria-label="그룹웨어 메뉴">
          {railItems.map(item)}
          {groups.map((g) => {
            const kids = menus.filter((m) => m.up_menu_cd === g.menu_cd && m.url);
            if (kids.length === 0) return null;
            return (
              <div key={g.menu_cd}>
                <div className="grp">{g.menu_nm}</div>
                {kids.map(item)}
              </div>
            );
          })}
        </nav>
        <main className={loc.pathname === "/home" ? "" : "tight"}>
          {allowed ? (
            <Outlet />
          ) : (
            <div className="card">
              <h2 className="ttl">권한이 없습니다</h2>
              <p className="sub">
                이 화면({loc.pathname})은 {me.roleCd === "ADMIN" ? "관리자" : "일반 사용자"} 역할에
                열려 있지 않습니다. 시스템 관리 › 메뉴 · 권한 관리에서 켤 수 있습니다.
              </p>
            </div>
          )}
        </main>
      </div>
    </>
  );
}

const menuPaths = {
  "/home": "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  "/cal": "M3 6h18v15H3z M3 10h18 M7 3v5 M17 3v5 M8 14h3 M14 14h2 M8 17h3",
  "/draft": "M4 20h16 M6 16l1-4L17 2l4 4-10 10z M15 4l4 4",
  "/inbox": "M3 4h18v15H3z M3 13h5l2 3h4l2-3h5",
  "/docs": "M3 6h7l2 2h9v12H3z",
  "/board": "M4 3h16v18H4z M8 8h8 M8 12h8 M8 16h5",
  "/org": "M9 3h6v5H9z M12 8v5 M5 16v-3h14v3 M2 16h6v5H2z M16 16h6v5h-6z",
  "/book": "M4 4h16v12H4z M9 16v4 M15 16v4 M7 20h10 M8 10l2 2 5-5",
  "/search": "M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0z M14 14l6 6",
  "/stat": "M4 4v16h16 M8 16v-5 M12 16V7 M16 16V9",
  "/chat": "M3 5h18v12H9l-5 4v-4H3z M7 10h10 M7 13h7",
  "/msg": "M3 5h18v14H3z M3 6l9 7 9-7",
  "/work": "M4 3h16v18H4z M8 8l2 2 4-4 M8 14l2 2 4-4",
  "/admin": "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.4-2.3 1a7.6 7.6 0 0 0-2.6-1.5L14 2h-4l-.5 2.6a7.6 7.6 0 0 0-2.6 1.5l-2.3-1-2 3.4 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.5 2 3.4 2.3-1a7.6 7.6 0 0 0 2.6 1.5L10 22h4l.5-2.6a7.6 7.6 0 0 0 2.6-1.5l2.3 1 2-3.4z",
};

function MenuIcon({ url }) {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d={menuPaths[url] || "M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h8"} />
  </svg>;
}
