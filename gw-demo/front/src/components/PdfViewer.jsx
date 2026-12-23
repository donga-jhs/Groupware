import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = worker;

/**
 * PDF 를 화면 안에서 바로 본다. PDF.js (Apache 2.0).
 *
 * 브라우저 기본 뷰어에 맡기면 내려받기 버튼·인쇄 버튼이 그대로 노출되고
 * 브라우저마다 생김새가 다르다. PDF.js 는 우리가 그리므로 어디서나 같다.
 */
export default function PdfViewer({ url, name }) {
  const box = useRef(null);
  const [doc, setDoc] = useState(null);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1.3);
  const [err, setErr] = useState("");

  useEffect(() => {
    let dead = false;
    setErr("");
    setDoc(null);
    setPage(1);

    pdfjs
      .getDocument({ url, withCredentials: true })
      .promise.then((d) => {
        if (!dead) setDoc(d);
      })
      .catch((e) => {
        if (!dead) setErr("PDF 를 열지 못했습니다: " + e.message);
      });

    return () => {
      dead = true;
    };
  }, [url]);

  useEffect(() => {
    if (!doc || !box.current) return;
    let dead = false;
    let task = null;

    doc.getPage(page).then((p) => {
      if (dead) return;
      const vp = p.getViewport({ scale });
      const canvas = box.current;
      const ctx = canvas.getContext("2d");
      const ratio = window.devicePixelRatio || 1;

      canvas.width = Math.floor(vp.width * ratio);
      canvas.height = Math.floor(vp.height * ratio);
      canvas.style.width = Math.floor(vp.width) + "px";
      canvas.style.height = Math.floor(vp.height) + "px";

      task = p.render({
        canvasContext: ctx,
        viewport: vp,
        transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null,
      });
      task.promise.catch(() => {});
    });

    return () => {
      dead = true;
      if (task) task.cancel();
    };
  }, [doc, page, scale]);

  const last = doc ? doc.numPages : 0;

  return (
    <div>
      <div className="pdfbar">
        <button className="b sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          ◀ 이전
        </button>
        <span className="pg">
          {doc ? `${page} / ${last}` : "여는 중…"}
        </span>
        <button className="b sm" disabled={!doc || page >= last} onClick={() => setPage(page + 1)}>
          다음 ▶
        </button>
        <span style={{ width: 12 }} />
        <button className="b sm" onClick={() => setScale(Math.max(0.5, scale - 0.2))}>
          축소
        </button>
        <span className="pg">{Math.round(scale * 100)}%</span>
        <button className="b sm" onClick={() => setScale(Math.min(3, scale + 0.2))}>
          확대
        </button>
        <span style={{ marginLeft: "auto" }}>
          <a className="b sm" href={url} download={name} style={{ textDecoration: "none" }}>
            내려받기
          </a>
        </span>
      </div>

      {err ? (
        <div className="empty">{err}</div>
      ) : (
        <div className="pdfbox">
          <canvas ref={box} />
        </div>
      )}
    </div>
  );
}
