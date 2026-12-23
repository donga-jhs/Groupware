// 사주 운세 어댑터.
//
// hjsh200219/fortuneteller (MIT) 는 MCP 서버라 자바가 바로 부르기 어렵다.
// 그 안의 도구 함수를 그대로 불러 주는 평범한 HTTP 창구를 하나 둔다.
//
// 왜 상주시키나 — CLI 로 한 번 부르면 노드를 새로 띄우느라 560ms 가 걸린다.
// 띄워 두면 수 ms 다.
//
//   GET /health
//   GET /daily?birthDate=1990-03-15&birthTime=09:00&gender=male&calendar=solar&targetDate=2026-12-01
//   GET /saju?birthDate=...&birthTime=...&gender=...&calendar=...
//
// 남의 코드는 /opt/gw/saju 에만 두고 우리 소스와 섞지 않는다.

import http from "node:http";

const PORT = Number(process.env.SAJU_PORT || 3100);
const LIB = process.env.SAJU_LIB || "/opt/gw/saju/dist/core/tool-handler.js";

let handleToolCall = null;
let loadError = null;

try {
  ({ handleToolCall } = await import(LIB));
} catch (e) {
  loadError = e.message;
  console.error("사주 라이브러리를 못 읽었습니다:", e.message);
}

/** 들어온 값 가운데 라이브러리가 아는 것만 추린다 */
function args(q) {
  const out = {};
  for (const k of ["birthDate", "birthTime", "gender", "calendar", "targetDate",
                   "isLeapMonth", "analysisType", "birthCity"]) {
    const v = q.get(k);
    if (v !== null && v !== "") {
      out[k] = v === "true" ? true : v === "false" ? false : v;
    }
  }
  return out;
}

function send(res, code, body) {
  const s = JSON.stringify(body);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(s),
  });
  res.end(s);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (url.pathname === "/health") {
    return send(res, handleToolCall ? 200 : 503, {
      ok: Boolean(handleToolCall),
      lib: LIB,
      error: loadError,
    });
  }

  // 지금 쓰는 건 오늘의 운세 하나뿐이다. 더 필요해지면 여기 줄을 늘리면 된다
  const tool = url.pathname === "/daily" ? "get_daily_fortune" : null;

  if (!tool) {
    return send(res, 404, { message: "없는 주소입니다" });
  }
  if (!handleToolCall) {
    return send(res, 503, { message: "사주 라이브러리가 올라오지 않았습니다: " + loadError });
  }

  const a = args(url.searchParams);

  try {
    const out = await handleToolCall(tool, a);
    // 라이브러리는 글자(JSON 문자열)로 준다. 그대로 흘려 보내지 말고 풀어서 준다
    send(res, 200, typeof out === "string" ? JSON.parse(out) : out);
  } catch (e) {
    send(res, 400, { message: e.message });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  // 바깥에서 들어올 일이 없다. 127.0.0.1 로만 연다
  console.log(`사주 어댑터 ${PORT} 번에서 대기 중 (${LIB})`);
});
