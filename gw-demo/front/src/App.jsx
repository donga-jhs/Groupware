import { createContext, useContext, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, NavLink, useLocation } from "react-router-dom";
import { api, loginPathFor } from "./api";
import Layout from "./components/Layout";

import Login from "./pages/Login";
import Home from "./pages/Home";
import Approval from "./pages/Approval";
import Docs from "./pages/Docs";
import Board from "./pages/Board";
import Book from "./pages/Book";
import Search from "./pages/Search";
import Stat from "./pages/Stat";
import Org from "./pages/Org";
import Work from "./pages/Work";
import Cal from "./pages/Cal";
import Msg from "./pages/Msg";
import Chat from "./pages/Chat";
import Messenger from "./pages/Messenger";
import AdminMenu from "./pages/AdminMenu";
import AdminCode from "./pages/AdminCode";
import AdminUser from "./pages/AdminUser";
import AdminJob from "./pages/AdminJob";
import AdminSetting from "./pages/AdminSetting";
import AdminApproval from "./pages/AdminApproval";
import AdminAiLog from "./pages/AdminAiLog";
import AdminAiPrompt from "./pages/AdminAiPrompt";
import AdminLogin from "./pages/AdminLogin";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

const approvalViews = ["/inbox", "/draft"];
const boardViews = [
  { url: "/board", name: "게시글", Screen: Board },
  { url: "/search", name: "통합검색", Screen: Search },
];
// 관리 화면은 레일에 따로 서지 않고 「시스템설정」 안에서 왼쪽 분류로 나뉜다.
// 명세의 관리자 화면만 서른이 넘어 탭으로는 한 줄에 안 들어간다 — 전자결재와 같은 모양으로 간다.
const adminGroups = [
  { name: "계정 · 권한", items: [
    { url: "/admin/user", name: "사용자", Screen: AdminUser },
    { url: "/admin/menu", name: "메뉴 · 권한", Screen: AdminMenu },
  ] },
  { name: "공통", items: [
    { url: "/admin/code", name: "공통코드", Screen: AdminCode },
  ] },
  { name: "운영", items: [
    { url: "/admin/job", name: "정기 작업", Screen: AdminJob },
    { url: "/admin/setting", name: "환경설정", Screen: AdminSetting },
    { url: "/admin/ai-prompt", name: "AI 지시문·설정", Screen: AdminAiPrompt },
  ] },
  // 평소에는 당사자만 보는 것들. 전체를 보는 길을 여기 하나로 모은다
  { name: "기록 보기", items: [
    { url: "/admin/approval", name: "전자결재 문서", Screen: AdminApproval },
    { url: "/admin/ai", name: "AI 질의응답", Screen: AdminAiLog },
    { url: "/admin/login", name: "접속 기록", Screen: AdminLogin },
  ] },
];
const adminViews = adminGroups.flatMap((g) => g.items);
const pages = [
  ["/home", Home], ["/docs", Docs], ["/book", Book], ["/stat", Stat], ["/work", Work],
  ["/org", Org], ["/cal", Cal], ["/msg", Msg], ["/chat", Chat], ["/m", Messenger],
];
const implementedPageCount =
  pages.length + approvalViews.length + boardViews.length + adminViews.length;

/** 시스템설정 — 왼쪽에 분류, 오른쪽에 내용 */
function AdminScreen({ Screen }) {
  const { menus } = useAuth();
  const allowed = (url) => menus.some((menu) => menu.url === url);

  return (
    <div className="admin-workspace">
      <aside className="admin-side">
        <h1>시스템설정</h1>
        <nav className="admin-nav" aria-label="시스템설정">
          {adminGroups.map((g) => {
            const items = g.items.filter((i) => allowed(i.url));
            if (items.length === 0) return null;
            return (
              <div key={g.name}>
                <h2>{g.name}</h2>
                {items.map(({ url, name }) => <NavLink key={url} to={url}>{name}</NavLink>)}
              </div>
            );
          })}
        </nav>
      </aside>
      <section className="admin-main"><Screen /></section>
    </div>
  );
}

function ModuleScreen({ title, views, Screen }) {
  const { menus } = useAuth();

  return <>
    <h1 className="ttl">{title}</h1>
    <nav className="tabs module-tabs" aria-label={title}>
      {views.filter(({ url }) => menus.some((menu) => menu.url === url)).map(({ url, name }) => (
        <NavLink key={url} to={url}>{name}</NavLink>
      ))}
    </nav>
    <Screen />
  </>;
}

function Gate({ children }) {
  const { me, ready, authError, reload } = useAuth();
  const loc = useLocation();
  if (authError) {
    return <div style={{ padding: 40 }} role="alert">로그인 상태를 확인하지 못했습니다. <button className="b" onClick={reload}>다시 확인</button></div>;
  }
  if (!ready) {
    return <div style={{ padding: 40, color: "#6d7682" }}>불러오는 중…</div>;
  }
  if (!me) {
    return <Navigate to={loginPathFor(loc)} replace state={{ from: loc.pathname + loc.search }} />;
  }
  return children;
}

export default function App() {
  const [me, setMe] = useState(null);
  const [menus, setMenus] = useState([]);
  const [users, setUsers] = useState([]);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState(false);
  // 왼쪽 메뉴의 숫자(결재 대기·안 읽은 쪽지)를 다시 세게 한다
  const [badgeTick, setBadgeTick] = useState(0);
  const bumpBadge = () => setBadgeTick((t) => t + 1);

  const load = async () => {
    setAuthError(false);
    try {
      const info = await api.get("/api/auth/me");
      if (info && info.user && info.user.loginId) {
        setMe(info.user);
        setMenus(info.menus || []);
        setUsers(await api.get("/api/auth/users").catch(() => []));
      } else {
        setMe(null);
        setMenus([]);
      }
    } catch (error) {
      if (error.status === 401) setMe(null);
      else setAuthError(true);
    } finally {
      setReady(true);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const logout = async () => {
    await api.post("/api/auth/logout");
    setMe(null);
    setMenus([]);
    window.location.replace(loginPathFor(window.location));
  };

  const value = { me, menus, users, ready, authError, reload: load, logout, badgeTick, bumpBadge, implementedPageCount };

  return (
    <Ctx.Provider value={value}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            element={
              <Gate>
                <Layout />
              </Gate>
            }
          >
            <Route path="/" element={<Navigate to="/home" replace />} />
            {pages.map(([url, Screen]) => <Route key={url} path={url} element={<Screen />} />)}
            {approvalViews.map((url) => (
              <Route key={url} path={url} element={<Approval />} />
            ))}
            {boardViews.map(({ url, Screen }) => (
              <Route key={url} path={url} element={<ModuleScreen title="게시판" views={boardViews} Screen={Screen} />} />
            ))}
            {adminViews.map(({ url, Screen }) => (
              <Route key={url} path={url} element={<AdminScreen Screen={Screen} />} />
            ))}
            <Route path="*" element={<Navigate to="/home" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </Ctx.Provider>
  );
}
