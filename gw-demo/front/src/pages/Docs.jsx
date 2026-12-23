import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useAuth } from "../App";
import Grid from "../components/Grid";
import PdfViewer from "../components/PdfViewer";
import DocEdit from "../components/DocEdit";
import Oss from "../components/Oss";

export default function Docs() {
  const { me } = useAuth();
  const [docs, setDocs] = useState([]);
  const [open, setOpen] = useState(null);
  const [how, setHow] = useState("own");   // own = 우리 화면에서, office = 오피스 편집기로
  const [msg, setMsg] = useState("");
  const [scan, setScan] = useState(null);
  const fileRef = useRef(null);
  const slot = useRef(null);                 // 아래쪽 보기·고치기 칸
  const [holdH, setHoldH] = useState(0);     // 다른 파일로 바꾸는 동안 지킬 높이

  const load = useCallback(async () => {
    setDocs(await api.get("/api/doc/list?user=" + me.loginId));
  }, [me.loginId]);

  useEffect(() => {
    load();
    api.get("/api/doc/scanner").then((s) => setScan(s.alive)).catch(() => setScan(false));
  }, [load]);

  const upload = async () => {
    const f = fileRef.current.files[0];
    if (!f) {
      setMsg("파일을 고르세요.");
      return;
    }
    const fd = new FormData();
    fd.append("file", f);
    setMsg("올리는 중…");
    try {
      const d = await api.form("/api/doc/upload?user=" + me.loginId, fd);
      setMsg(d.name + " 올렸습니다. 검색 색인도 만들었습니다.");
      fileRef.current.value = "";
      load();
    } catch (e) {
      setMsg(e.message);
    }
  };

  const cols = [
    {
      field: "name",
      headerName: "파일명",
      flex: 2,
      filter: true,
      cellRenderer: (p) =>
        p.data.editable ? (
          <span style={{ color: "#1b4ea8", fontWeight: 600, cursor: "pointer" }}>{p.value}</span>
        ) : (
          p.value
        ),
    },
    { field: "ext", headerName: "종류", width: 100, filter: true },
    {
      field: "size",
      headerName: "크기",
      width: 110,
      type: "rightAligned",
      valueFormatter: (p) => (p.value / 1024).toFixed(0) + " KB",
    },
    {
      field: "editable",
      headerName: "브라우저 편집",
      width: 140,
      valueFormatter: (p) => (p.value ? "가능" : "—"),
    },
  ];

  return (
    <>
      <h2 className="ttl">문서함</h2>
      <p className="sub">Word · Excel 을 브라우저에서 바로 고친다. 파일은 우리 서버에 그대로 있다.</p>

      <div className="card">
        <div className="btns" style={{ margin: "0 0 12px" }}>
          <input type="file" ref={fileRef} style={{ maxWidth: 320 }} />
          <button className="b" onClick={upload}>
            올리기
          </button>
          <button className="b" onClick={load}>
            새로고침
          </button>
          <span className="msg">{msg}</span>
          <span className="msg" style={{ marginLeft: "auto" }}>
            첨부 검사(ClamAV){" "}
            {scan === null ? "확인 중" : scan ? <span className="tag g">켜짐</span> : <span className="tag y">꺼짐</span>}
          </span>
        </div>
        <Grid
          rows={docs}
          cols={cols}
          height={240}
          getRowId={(p) => p.data.id}
          onRowClick={(d) => {
            if (!(d.editable || d.ownEdit || d.ext === "pdf")) {
              setMsg(d.name + " 은 브라우저에서 열 수 없습니다.");
              return;
            }
            /* 아래 칸이 잠깐 비면 쪽이 짧아져 보던 자리가 사라진다 — 높이를 물려준다 */
            setHoldH(slot.current ? slot.current.offsetHeight : 0);
            setOpen(d);
          }}
        />
      </div>

      <div ref={slot}>
      {open && open.ext === "pdf" && (
        <div className="card">
          <h3>
            {open.name}
            <small>PDF.js 로 바로 봅니다 — 내려받지 않습니다</small>
            <button
              className="b sm"
              style={{ float: "right" }}
              onClick={() => setOpen(null)}
            >
              닫기
            </button>
          </h3>
          <PdfViewer url={"/api/doc/" + open.id + "/raw"} name={open.name} />
        </div>
      )}

      {open && open.ext !== "pdf" && open.ownEdit && how === "own" && (
        <>
          {open.editable && (
            <div className="btns" style={{ margin: "0 0 10px" }}>
              <button className="b sm p" type="button">우리 화면에서 고치기</button>
              <button className="b sm" type="button" onClick={() => setHow("office")}>오피스 편집기로 열기</button>
            </div>
          )}
          <DocEdit id={open.id} name={open.name} minH={holdH} files={docs} onClose={() => { setOpen(null); setHow("own"); load(); }} />
        </>
      )}

      {open && open.ext !== "pdf" && (!open.ownEdit || how === "office") && (
        <>
          {open.ownEdit && (
            <div className="btns" style={{ margin: "0 0 10px" }}>
              <button className="b sm" type="button" onClick={() => setHow("own")}>우리 화면에서 고치기</button>
              <button className="b sm p" type="button">오피스 편집기로 열기</button>
            </div>
          )}
        <div className="card">
          <h3>
            {open.name}
            <button
              className="b sm"
              style={{ float: "right" }}
              onClick={() => {
                setOpen(null);
                setHow("own");
                load();
              }}
            >
              닫기
            </button>
          </h3>
          <iframe className="office" title={open.name} src={open.editorUrl} />
        </div>
        </>
      )}
      </div>
      <Oss
        items={[
          ["Apache POI", "5.3.0", "Apache-2.0", "우리 화면에서 고치기 — 엑셀·워드·PPT 읽고 쓰기"],
          ["PDF.js", "4.10.38", "Apache-2.0", "미리보기"],
          ["ClamAV", "", "GPL-2.0", "첨부 검사"],
          ["AG Grid Community", "32.3.3", "MIT", "목록"],
          ["hunspell", "1.7.2", "LGPL-2.1", "맞춤법 검사 — 따로 깔린 프로그램을 부른다"],
          ["hunspell-ko", "0.7.94", "MPL-1.1", "한국어 맞춤법 사전"],
          ["Collabora Online(CODE)", "", "MPL-2.0", "오피스 편집기로 열 때만"],
        ]}
        extra="문서 편집은 두 길이다. 「우리 화면에서 고치기」는 Apache POI 로 원본을 열어 글자만 바꿔 다시 저장한다 — 바깥 프로그램이 필요 없다. 「오피스 편집기로 열기」만 Collabora 를 쓴다. ClamAV 와 hunspell 은 우리 코드에 넣지 않고 따로 도는 프로그램에 물어보기만 하므로 납품물은 GPL 이 되지 않는다."
      />
    </>
  );
}
