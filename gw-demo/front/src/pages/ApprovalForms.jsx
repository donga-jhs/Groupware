import { useEffect, useState } from "react";
import { api } from "../api";
import RichEditor from "../components/RichEditor";

const blank = { id: null, name: "", category: "", description: "", body: "<p></p>", featured: false };

export function FormPicker({ renderDraft }) {
  const [forms, setForms] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    api.get("/api/approval/forms").then(setForms).catch(() => setError("기안 양식을 불러오지 못했습니다."));
  }, []);

  if (selected) return renderDraft(selected);

  const categories = [...new Set(forms?.map((form) => form.category))];
  const keyword = query.trim().toLowerCase();
  const visible = forms?.filter((form) => (!category || form.category === category) &&
    [form.category, form.name, form.description].some((value) => value.toLowerCase().includes(keyword)));

  return <>
    <h2 className="ttl approval-picker-title">기안 양식 선택</h2>
    {error && <p role="alert">{error}</p>}
    {!forms && !error && <p role="status">양식을 불러오는 중입니다.</p>}
    {forms && <div className="approval-form-layout approval-picker-layout">
      <aside className="approval-form-categories" aria-label="양식 분류">
        <input type="search" aria-label="기안 양식 검색" placeholder="양식명 또는 분류 검색" value={query} onChange={(event) => setQuery(event.target.value)} />
        {["", ...categories].map((item) => <button key={item} type="button" className="b"
          aria-pressed={category === item} onClick={() => setCategory(item)}>{item || "전체 양식"}</button>)}
      </aside>
      <div className="approval-form-results">
        {!category && !keyword && forms.some((form) => form.featured) && <section>
          <h3>자주 사용하는 양식</h3>
          <div className="approval-featured">{forms.filter((form) => form.featured).map((form) => (
            <button type="button" className="b" key={form.id} onClick={() => setSelected(form)}>{form.name}</button>
          ))}</div>
        </section>}
        <h3>{category || "전체 양식"}</h3>
        <div className="approval-form-options">
          {visible.map((form) => <button type="button" key={form.id} onClick={() => setSelected(form)}>
            <strong>{form.name}</strong><span>{form.description}</span>
          </button>)}
          {!visible.length && <p className="empty">선택할 양식이 없습니다.</p>}
        </div>
      </div>
    </div>}
  </>;
}

export function FormSettings() {
  const [forms, setForms] = useState([]);
  const [editing, setEditing] = useState(blank);
  const [editorKey, setEditorKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const load = async () => setForms(await api.get("/api/approval/forms"));
  useEffect(() => { load().catch(() => setError("양식 목록을 불러오지 못했습니다.")); }, []);

  const select = (form) => {
    setEditing(form);
    setEditorKey((key) => key + 1);
    setMessage("");
    setError("");
  };
  const change = (name, value) => setEditing((form) => ({ ...form, [name]: value }));

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.post("/api/approval/forms", editing);
      await load();
      if (editing.id == null) select(blank);
      setMessage("양식을 저장했습니다.");
    } catch (e) {
      setError(e.message);
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!window.confirm(editing.name + " 양식을 삭제할까요?")) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await api.del("/api/approval/forms/" + editing.id);
      await load();
      select(blank);
      setMessage("양식을 삭제했습니다.");
    } catch (e) {
      setError(e.message);
    } finally { setBusy(false); }
  }

  return <>
    <h2 className="ttl">전자결재 양식 관리</h2>
    <div className="approval-form-layout approval-admin-layout">
      <section className="card approval-list-card">
        <div className="my-head"><h3>양식 목록 ({forms.length})</h3>
          <button type="button" className="b sm" disabled={busy} onClick={() => select(blank)}>＋ 새 양식</button>
        </div>
        <table className="t"><thead><tr><th scope="col">양식명</th><th scope="col">분류</th></tr></thead>
          <tbody>{forms.map((form) => <tr key={form.id}>
            <td><button type="button" className="approval-document-link" aria-pressed={editing.id === form.id}
              disabled={busy} onClick={() => select(form)}>{form.name}</button></td><td>{form.category}</td>
          </tr>)}</tbody>
        </table>
      </section>
      <form className="card" onSubmit={save}>
        <h3>{editing.id == null ? "새 양식" : "양식 수정"}</h3>
        <label htmlFor="approval-form-name">양식명</label>
        <input id="approval-form-name" required maxLength={100} value={editing.name} onChange={(event) => change("name", event.target.value)} />
        <label htmlFor="approval-form-category">분류</label>
        <input id="approval-form-category" required maxLength={60} value={editing.category} onChange={(event) => change("category", event.target.value)} />
        <label htmlFor="approval-form-description">설명</label>
        <input id="approval-form-description" maxLength={300} value={editing.description} onChange={(event) => change("description", event.target.value)} />
        <label className="approval-featured-toggle"><input type="checkbox" checked={editing.featured} onChange={(event) => change("featured", event.target.checked)} /> 자주 사용하는 양식에 표시</label>
        <h4>기본 본문</h4>
        <RichEditor key={editorKey} value={editing.body} onChange={(body) => change("body", body)} minHeight={240} />
        <div className="btns">
          <button className="b p" type="submit" disabled={busy}>저장</button>
          {editing.id != null && <button className="b no" type="button" disabled={busy} onClick={remove}>삭제</button>}
          {message && <span role="status">{message}</span>}
          {error && <span role="alert">{error}</span>}
        </div>
      </form>
    </div>
  </>;
}
