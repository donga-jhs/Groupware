// 그룹웨어 메신저 (데스크톱).
//
// 대화 화면 하나만 띄우는 작은 창이다. 안에 든 것은 웹 화면 그대로고,
// 이 파일이 더 해 주는 것은 메신저에 꼭 필요한 네 가지뿐이다.
//   1. 창을 닫아도 트레이(시계 옆)에 남아 계속 받는다
//   2. 윈도를 켤 때 저절로 뜬다
//   3. 안 읽은 수를 작업표시줄 아이콘에 겹쳐 보여 준다
//   4. 새 말이 오면 아이콘이 반짝인다
//
// 서버 주소는 GW_URL 로 바꾼다. 납품 때는 그 값만 바꿔 다시 뽑으면 된다.

const { app, BrowserWindow, Tray, Menu, shell, nativeImage, Notification } = require("electron");
const path = require("path");

const BASE = process.env.GW_URL || "http://localhost:8912";
const START = BASE + "/m?bare=1"; // 메신저 전용 좁은 화면
const ICON = path.join(__dirname, "icon.ico");

let win = null;
let tray = null;
let quitting = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", show);
}

function createWindow() {
  win = new BrowserWindow({
    width: 440,
    height: 760,
    minWidth: 340,
    minHeight: 480,
    title: "메신저",
    icon: ICON,
    backgroundColor: "#1b4ea8",
    autoHideMenuBar: true,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, partition: "gw-desktop" },
  });

  win.loadURL(START);
  win.once("ready-to-show", () => win.show());

  win.webContents.on("did-fail-load", (_e, code, desc) => {
    win.loadURL(
      "data:text/html;charset=utf-8," +
        encodeURIComponent(`
        <meta charset="utf-8">
        <body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;
                     font-family:'Malgun Gothic',sans-serif;background:#eef1f6;color:#1f2430">
          <div style="text-align:center;padding:20px">
            <div style="font-size:17px;font-weight:800;margin-bottom:8px">서버에 닿지 않습니다</div>
            <div style="color:#6d7682;font-size:12.5px;line-height:1.8">
              ${BASE}<br>${desc} (${code})<br><br>
              그룹웨어 서버가 떠 있는지 확인한 뒤 다시 여세요.
            </div>
          </div>
        </body>`)
    );
  });

  // 바깥 링크는 기본 브라우저로. 메신저 창에 남의 사이트가 뜨면 안 된다
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(BASE)) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  // 메신저가 아닌 곳으로 새면(알림을 눌러 결재함 등으로) 그건 브라우저에서 연다
  win.webContents.on("will-navigate", (e, url) => {
    if (url.startsWith(BASE) && !url.includes("/m") && !url.includes("/login")) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });


  // 안 읽은 수 — 화면 제목이 「(3) …」 로 바뀌면 아이콘에 겹친다
  win.webContents.on("page-title-updated", (_e, title) => {
    const m = /\((\d+)\)/.exec(title);
    win.setOverlayIcon(m ? badge(m[1]) : null, m ? m[1] + "건" : "");
    if (m && !win.isFocused()) {
      win.flashFrame(true); // 작업표시줄에서 반짝인다
    }
  });

  win.on("focus", () => win.flashFrame(false));
}

/** 숫자를 그린 작은 동그라미 — 작업표시줄 아이콘 위에 겹친다 */
function badge(n) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">
    <circle cx="16" cy="16" r="15" fill="#b1342c"/>
    <text x="16" y="22" font-size="${n.length > 2 ? 14 : 18}" font-family="Segoe UI,sans-serif"
          font-weight="bold" fill="#fff" text-anchor="middle">${n}</text></svg>`;
  return nativeImage.createFromDataURL(
    "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64")
  );
}

let told = false;
function tellAboutTray() {
  if (told || !Notification.isSupported()) {
    return;
  }
  told = true;
  new Notification({
    title: "메신저는 계속 켜져 있습니다",
    body: "시계 옆 아이콘에서 다시 엽니다. 완전히 끄려면 아이콘 오른쪽 클릭 → 종료.",
    icon: ICON,
  }).show();
}

function show() {
  if (!win) {
    createWindow();
    return;
  }
  if (win.isMinimized()) {
    win.restore();
  }
  win.show();
  win.focus();
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, "tray.png"));
  tray = new Tray(img.isEmpty() ? nativeImage.createFromPath(ICON) : img);
  tray.setToolTip("그룹웨어 메신저");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "메신저 열기", click: show },
      { type: "separator" },
      {
        label: "그룹웨어 전체 열기",
        click: () => shell.openExternal(BASE), // 나머지 업무는 브라우저에서
      },
      { type: "separator" },
      {
        label: "윈도 켤 때 자동 실행",
        type: "checkbox",
        checked: app.getLoginItemSettings().openAtLogin,
        click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked, args: ["--hidden"] }),
      },
      { type: "separator" },
      {
        label: "종료",
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ])
  );
  tray.on("click", show);
  tray.on("double-click", show);
}

app.whenReady().then(() => {
  createWindow();
  createTray();

  // 자동 실행으로 뜬 경우에는 창을 띄우지 않고 트레이에만 둔다
  if (process.argv.includes("--hidden")) {
    win.once("ready-to-show", () => win.hide());
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 창을 다 닫아도 끄지 않는다 — 그게 이 앱의 존재 이유다
app.on("window-all-closed", () => app.quit());

app.on("before-quit", () => {
  quitting = true;
});
