// 그룹웨어 서비스 워커.
//
// 하는 일은 두 가지뿐이다.
//   1. 브라우저가 이 사이트를 「앱으로 설치」할 수 있게 한다 (설치 조건)
//   2. 망이 끊겼을 때 마지막으로 받아 둔 화면이라도 뜨게 한다
//
// 망이 있으면 언제나 서버에서 받아 온다(network-first). 캐시를 먼저 보면
// 화면을 고쳐 올려도 옛날 것이 뜬다.
// /api 와 /ws 는 손대지 않는다 — 데이터를 캐시에 남기면 남의 자료가 남을 수 있다.

const CACHE = "gw-shell-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  if (
    e.request.method !== "GET" ||
    url.origin !== location.origin ||
    url.pathname.startsWith("/api") ||
    url.pathname.startsWith("/ws") ||
    url.pathname.startsWith("/wopi")
  ) {
    return;
  }

  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() =>
        caches.match(e.request).then((hit) => hit || caches.match("/index.html"))
      )
  );
});
