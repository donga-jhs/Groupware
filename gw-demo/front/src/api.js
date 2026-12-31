// 서버 호출 한 군데. 401 이면 로그인 화면으로 보내고, 서버가 준 사유를 그대로 띄운다.

export function loginPathFor(location) {
  return location.pathname === "/m" && new URLSearchParams(location.search).get("bare") === "1"
    ? "/login?bare=1"
    : "/login";
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function call(method, url, body, isForm) {
  const opt = { method, credentials: "same-origin" };
  if (body && !isForm) {
    opt.headers = { "Content-Type": "application/json;charset=UTF-8" };
    opt.body = JSON.stringify(body);
  } else if (body) {
    opt.body = body;
  }

  const res = await fetch(url, opt);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    const msg = (data && data.message) || text || `오류 ${res.status}`;
    if (res.status === 401 && !url.startsWith("/api/auth/")) {
      window.location.replace(loginPathFor(window.location));
    }
    throw new ApiError(res.status, msg);
  }
  return data;
}

export const api = {
  get: (url) => call("GET", url),
  post: (url, body) => call("POST", url, body),
  put: (url, body) => call("PUT", url, body),
  form: (url, formData) => call("POST", url, formData, true),
  del: (url) => call("DELETE", url),
};

/** 홍길동 → 홍 (동그라미 안에 넣을 글자) */
export const initial = (name) => (name || "?").trim().slice(0, 1);

export const fmtDt = (v) => (v ? String(v).replace("T", " ").slice(0, 16) : "");
export const fmtD = (v) => (v ? String(v).slice(0, 10) : "");

/** 엑셀 내려받기. 로그인 쿠키를 달고 가야 하므로 fetch 로 받아 저장한다 */
export async function downloadFile(url, fallbackName) {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) {
    let msg = `오류 ${res.status}`;
    try {
      msg = (await res.json()).message || msg;
    } catch {
      /* 본문이 없을 수 있다 */
    }
    throw new ApiError(res.status, msg);
  }

  // 서버가 보낸 파일명을 쓴다 (filename*=UTF-8''… 형식)
  let name = fallbackName;
  const cd = res.headers.get("content-disposition") || "";
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (star) {
    name = decodeURIComponent(star[1]);
  }

  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return name;
}
