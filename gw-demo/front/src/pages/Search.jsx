import { useRef, useState } from "react";
import { api } from "../api";
import Oss from "../components/Oss";

const QUICK = ["결산", "회의실", "쪽지", "노트북"];

export default function Search() {
  const requestVersion = useRef(0);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState(null);
  const [msg, setMsg] = useState("");
  const [ai, setAi] = useState(null);
  const [aiMsg, setAiMsg] = useState("");

  // 찾아온 문서를 AI 가 읽고 한 번에 답한다. 검색보다 한참 느려 따로 채운다
  const ask = async (t, version) => {
    setAi(null);
    setAiMsg("AI 가 문서를 읽는 중…");
    try {
      const r = await api.post("/api/ai/ask", { question: t });
      if (version !== requestVersion.current) return;
      setAi(r);
      setAiMsg("");
    } catch (e) {
      if (version === requestVersion.current) setAiMsg(e.message);
    }
  };

  const run = async (word) => {
    const t = (word ?? q).trim();
    if (!t) return;
    const version = ++requestVersion.current;
    setQ(t);
    setHits(null);
    setMsg("찾는 중…");
    setAi(null);
    setAiMsg("");
    try {
      const r = await api.get("/api/doc/search?q=" + encodeURIComponent(t));
      if (version !== requestVersion.current) return;
      if (!r.alive) {
        setMsg("OpenSearch 가 떠 있지 않습니다.");
        setHits([]);
        return;
      }
      setHits(r.hits);
      setMsg(`${r.hits.length}건`);
      if (r.hits.length) ask(t, version);
    } catch (e) {
      if (version !== requestVersion.current) return;
      setMsg(e.message);
      setHits([]);
    }
  };

  return (
    <>
      <h2 className="ttl">통합 검색</h2>
      <p className="sub">
        게시글과 <b>첨부 파일 안의 글자</b>까지 찾는다. 적은 말이 달라도 <b>뜻이 가까우면</b> 찾고,
        찾은 문서를 AI 가 읽어 답한다.
      </p>

      <div className="card">
        <div className="row">
          <div style={{ flex: "3 1 260px" }}>
            <input
              value={q}
              placeholder="예) 결산, 회의실, 쪽지, 노트북"
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && run()}
            />
          </div>
          <div style={{ flex: "0 0 auto" }}>
            <button className="b p" onClick={() => run()}>
              검색
            </button>
          </div>
        </div>
        <div className="btns" style={{ marginTop: 8 }}>
          {QUICK.map((w) => (
            <button className="b" key={w} onClick={() => run(w)}>
              {w}
            </button>
          ))}
          <span className="msg">{msg}</span>
        </div>

        {(ai || aiMsg) && (
          <div className="ai-ans">
            <div className="meta">
              <span className="tag b">AI 답</span>
              <span className="msg">{aiMsg}</span>
            </div>
            {ai && <div className="ai-txt">{ai.answer}</div>}
            {ai && ai.sources.length > 0 && (
              <div className="btns" style={{ marginTop: 6 }}>
                {ai.sources.map((s) => (
                  <a className="b" key={s.no} href={s.link}>
                    [{s.no}] {s.title}
                    {Number(s.same) > 1 && ` (같은 문서 ${s.same}건)`}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: 10 }}>
          {hits && hits.length === 0 && <div className="empty">찾는 내용이 없습니다.</div>}
          {hits &&
            hits.map((h, i) => (
              <div className="hit" key={i}>
                <b>{h.title}</b>
                <div className="meta">
                  <span className="tag b">{h.kind}</span>
                </div>
                <div className="snip">{String(h.snippet ?? "").split(/(<em>.*?<\/em>)/gs).map((piece, index) =>
                  piece.startsWith("<em>") && piece.endsWith("</em>")
                    ? <em key={index}>{piece.slice(4, -5)}</em> : piece)}</div>
              </div>
            ))}
        </div>
      </div>

      <Oss
        items={[
          ["OpenSearch", "", "Apache-2.0", "색인·검색"],
          ["Apache Tika", "", "Apache-2.0", "파일 안 글자 뽑기"],
          ["BGE-M3", "", "MIT", "뜻으로 찾기"],
        ]}
        extra="Elasticsearch 는 7.11 부터 라이선스가 바뀌어 납품에 걸린다. OpenSearch 는 그 직전에서 갈라져 나온 것이라 Apache-2.0 그대로다."
      />
    </>
  );
}
