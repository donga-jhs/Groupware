import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

// 메신저 전용 창(.exe)은 ?bare=1 로 연다. 왼쪽 메뉴 없이 대화만 보인다.
// 화면을 옮겨 다녀도 유지되도록 한 번 적어 둔다.
if (new URLSearchParams(location.search).get("bare") === "1") {
  try {
    sessionStorage.setItem("gw-bare", "1");
  } catch {
    /* 사생활 보호 창에서는 막힐 수 있다 */
  }
}
try {
  if (sessionStorage.getItem("gw-bare") === "1") {
    document.documentElement.dataset.bare = "1";
  }
} catch {
  /* 무시 */
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// 「앱으로 설치」를 쓰려면 서비스 워커가 있어야 한다.
// 망이 끊겼을 때 마지막 화면이라도 뜨게 하는 일도 겸한다.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
