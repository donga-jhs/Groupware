import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, downloadFile } from "../api";
import { useAuth } from "../App";
import Grid from "../components/Grid";
import RichEditor from "../components/RichEditor";
import Oss from "../components/Oss";

export default function Board() {
  const { me } = useAuth();
  const [posts, setPosts] = useState([]);
  const [post, setPost] = useState(null);
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("<p></p>");
  const [notice, setNotice] = useState(false);
  const [msg, setMsg] = useState("");
  const [qs, setQs] = useSearchParams();

  const load = useCallback(async () => {
    setPosts(await api.get("/api/board/list"));
  }, []);

  const openPost = useCallback(
    async (id) => {
      setWriting(false);
      setPost(await api.get("/api/board/" + id));
      load();
    },
    [load]
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const id = qs.get("id");
    if (id) {
      openPost(id);
      setQs({}, { replace: true });
    }
  }, [qs, openPost, setQs]);

  const write = async () => {
    try {
      await api.post("/api/board", {
        title: title.trim() || "무제",
        body,
        writer: me.loginId,
        notice,
      });
      setMsg("올렸습니다. 검색에도 바로 걸립니다.");
      setWriting(false);
      load();
    } catch (e) {
      setMsg(e.message);
    }
  };

  const cols = [
    {
      field: "notice",
      headerName: "",
      width: 70,
      cellRenderer: (p) => (p.value ? <span className="tag r">공지</span> : ""),
    },
    {
      field: "title",
      headerName: "제목",
      flex: 2,
      filter: true,
      cellRenderer: (p) => (
        <span style={{ color: "#1b4ea8", fontWeight: 600, cursor: "pointer" }}>{p.value}</span>
      ),
    },
    { field: "writer", headerName: "작성자", width: 180, filter: true },
    { field: "writtenAt", headerName: "작성일", width: 150 },
    { field: "hits", headerName: "조회", width: 90, type: "rightAligned" },
  ];

  return (
    <>
      <h2 className="ttl">게시판</h2>
      <p className="sub">공지와 일반 글. 글을 올리면 바로 검색에 걸린다.</p>

      <div className="card">
        <Grid
          rows={posts}
          cols={cols}
          height={250}
          getRowId={(p) => String(p.data.id)}
          onRowClick={(d) => openPost(d.id)}
        />
        <div className="btns">
          <button
            className="b"
            onClick={async () => {
              try {
                setMsg(await downloadFile("/api/board/excel", "게시판.xlsx") + " 내려받았습니다.");
              } catch (e) {
                setMsg(e.message);
              }
            }}
          >
            엑셀
          </button>
          <button
            className="b p"
            onClick={() => {
              setWriting(true);
              setPost(null);
              setTitle("");
              setBody("<p></p>");
              setNotice(false);
              setMsg("");
            }}
          >
            글쓰기
          </button>
          <span className="msg">{writing ? "" : msg}</span>
        </div>
      </div>

      {post && (
        <div className="card">
          <h3>{post.title}</h3>
          <p className="sub">
            {post.writer} · {post.writtenAt} · 조회 {post.hits}
          </p>
          <div className="view" dangerouslySetInnerHTML={{ __html: post.body }} />
        </div>
      )}

      {writing && (
        <div className="card">
          <h3>글쓰기</h3>
          <label>제목</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
          <label>본문</label>
          <RichEditor value={body} onChange={setBody} />
          <label style={{ display: "flex", gap: 7, alignItems: "center", marginTop: 10 }}>
            <input type="checkbox" checked={notice} onChange={(e) => setNotice(e.target.checked)} />{" "}
            공지로 올리기
          </label>
          <div className="btns">
            <button className="b p" onClick={write}>
              등록
            </button>
            <button className="b" onClick={() => setWriting(false)}>
              닫기
            </button>
            <span className="msg">{msg}</span>
          </div>
        </div>
      )}
      <Oss
        items={[
          ["TipTap", "2.x", "MIT", "본문 편집"],
          ["AG Grid Community", "32.3.3", "MIT", "목록"],
          ["Apache Tika", "", "Apache-2.0", "첨부 색인"],
          ["Apache POI", "5.3.0", "Apache-2.0", "엑셀 내려받기"],
        ]}
        extra="AG Grid 는 Community 판만 쓴다. Enterprise 기능(피벗·그룹 집계)을 켜면 유료다."
      />
    </>
  );
}
