import { useEffect, useRef, useState } from "react";
import { api, fmtD, initial } from "../api";

/**
 * 내 정보. 오른쪽 위 내 이름에서 연다.
 *
 * 창 크기는 탭을 바꿔도 변하지 않는다 — 높이를 못 박아 두고 안에서 칸만 바뀐다.
 * 고칠 수 있는 것은 사진 · 연락처 · 생년월일 · 주소 · 담당업무 · 비밀번호 · AI 키뿐이다.
 * 이름 · 부서 · 직급 · 직책은 인사 쪽에서 바뀌는 값이라 보여 주기만 한다.
 *
 * 주소 찾기는 「카카오 우편번호 서비스」(= 옛 다음 우편번호) 를 쓴다.
 *   https://postcode.map.kakao.com/
 *   키를 발급받지 않고, 사용량 제한이 없고, 기업용·상업용 모두 무료다.
 *   행정안전부 도로명주소 DB 를 받아 쓰므로 자료는 최신이다.
 *   조건이 하나 있다 — 창 아래쪽 카카오 로고를 가리면 안 된다. 그래서 그대로 둔다.
 *   주소는 t1.kakaocdn.net 이다. 옛 t1.daumcdn.net 은 2026-12-20 까지만 쓸 수 있고
 *   2027년부터는 막힌다 — 검색창이 직접 그렇게 알려 준다.
 */
const POSTCODE_SRC = "//t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";

const AI = [
  ["chatgpt", "ChatGPT", "sk-…"],
  ["gemini", "Gemini", "AIza…"],
  ["claude", "Claude", "sk-ant-…"],
];

let postcodeLoading = null;
function loadPostcode() {
  if (window.daum?.Postcode) return Promise.resolve();
  if (!postcodeLoading) {
    postcodeLoading = new Promise((ok, fail) => {
      const tag = document.createElement("script");
      tag.src = POSTCODE_SRC;
      tag.onload = ok;
      tag.onerror = () => {
        postcodeLoading = null;
        fail(new Error("주소 찾기를 불러오지 못했습니다. 직접 입력해 주세요."));
      };
      document.head.append(tag);
    });
  }
  return postcodeLoading;
}

export default function MyInfo({ tab = "info", onClose }) {
  const dialog = useRef(null);
  const postcodeBox = useRef(null);
  const [me, setMe] = useState(null);
  const [form, setForm] = useState({
    telNo: "", mobile: "", email: "", jobNm: "",
    birthDt: "", calendarCd: "S", zipCd: "", addr1: "", addr2: "",
  });
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [keys, setKeys] = useState([]);
  const [typing, setTyping] = useState({});
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState(false);
  const [on, setOn] = useState(tab);
  const [finding, setFinding] = useState(false);
  const [stamp, setStamp] = useState(Date.now());
  const [noPhoto, setNoPhoto] = useState(false);

  const say = (text, isBad) => { setBad(!!isBad); setMsg(text); };

  const readKeys = () => api.get("/api/my/ai").then(setKeys).catch(() => setKeys([]));

  useEffect(() => {
    dialog.current?.showModal();
    api.get("/api/my")
      .then((row) => {
        setMe(row);
        setForm({
          telNo: row.tel_no, mobile: row.mobile, email: row.email, jobNm: row.job_nm,
          birthDt: fmtD(row.birth_dt), calendarCd: row.calendar_cd || "S",
          zipCd: row.zip_cd, addr1: row.addr1, addr2: row.addr2,
        });
      })
      .catch((e) => say(e.message, true));
    readKeys();
  }, []);

  /* ── 사진 ── */

  const pickPhoto = async (file) => {
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    try {
      say((await api.form("/api/my/photo", body)).message);
      setNoPhoto(false);
      setStamp(Date.now());
    } catch (e) { say(e.message, true); }
  };

  const dropPhoto = async () => {
    try {
      say((await api.post("/api/my/photo/delete")).message);
      setNoPhoto(true);
      setStamp(Date.now());
    } catch (e) { say(e.message, true); }
  };

  /* ── 저장 ── */

  const saveInfo = async () => {
    try {
      say((await api.post("/api/my/save", form)).message);
    } catch (e) { say(e.message, true); }
  };

  const savePassword = async () => {
    if (pw.next !== pw.again) {
      say("새 비밀번호를 다시 입력한 값이 다릅니다.", true);
      return;
    }
    try {
      say((await api.post("/api/my/password", { current: pw.current, next: pw.next })).message);
      setPw({ current: "", next: "", again: "" });
    } catch (e) { say(e.message, true); }
  };

  const saveKey = async (provider) => {
    try {
      say((await api.post("/api/my/ai/save", { provider, apiKey: typing[provider] || "" })).message);
      setTyping((t) => ({ ...t, [provider]: "" }));
      readKeys();
    } catch (e) { say(e.message, true); }
  };

  const dropKey = async (provider) => {
    try {
      say((await api.post(`/api/my/ai/${provider}/delete`)).message);
      readKeys();
    } catch (e) { say(e.message, true); }
  };

  /* ── 주소 찾기 ── */

  const findAddress = async () => {
    if (finding) { setFinding(false); return; }
    setFinding(true);
    try {
      await loadPostcode();
      postcodeBox.current.replaceChildren();
      new window.daum.Postcode({
        width: "100%",
        height: "100%",
        oncomplete: (data) => {
          const base = data.roadAddress || data.jibunAddress;
          const extra = data.buildingName ? " (" + data.buildingName + ")" : "";
          setForm((f) => ({ ...f, zipCd: data.zonecode, addr1: base + extra }));
          setFinding(false);
          say("주소를 넣었습니다. 상세주소를 적고 저장하세요.");
        },
        onclose: () => setFinding(false),
      }).embed(postcodeBox.current);
    } catch (e) {
      setFinding(false);
      say(e.message, true);
    }
  };

  const go = (next) => { setOn(next); setMsg(""); setFinding(false); };

  return (
    <dialog ref={dialog} className="my-dialog" aria-label="내 정보" onClose={onClose}>
      <header className="my-head">
        <b>내 정보</b>
        <button type="button" className="b sm" onClick={() => dialog.current.close()}>닫기</button>
      </header>

      {!me ? (
        <p className="empty">{msg || "불러오는 중…"}</p>
      ) : (
        <>
          <div className="my-who">
            <div className="my-photo">
              {noPhoto
                ? <span className="my-photo-face">{initial(me.emp_nm)}</span>
                : <img className="my-photo-face" alt="프로필 사진"
                    src={`/api/my/photo/${me.emp_no}?v=${stamp}`}
                    onError={() => setNoPhoto(true)} />}
              <label className="my-photo-pick" title="사진 올리기">
                {noPhoto ? "＋" : "✎"}
                <input type="file" accept="image/png,image/jpeg" hidden
                  onChange={(e) => { pickPhoto(e.target.files[0]); e.target.value = ""; }} />
              </label>
            </div>
            <div className="my-who-name">
              <strong>{me.emp_nm} {me.title_nm}{me.duty_nm && " · " + me.duty_nm}</strong>
              <small>{me.dept_nm} · {me.login_id}</small>
              {!noPhoto && (
                <button type="button" className="b sm my-photo-del" onClick={dropPhoto}>사진 지우기</button>
              )}
            </div>
            <dl className="my-fixed">
              <dt>사번</dt><dd>{me.emp_no}</dd>
              <dt>입사일</dt><dd>{fmtD(me.hire_dt) || "—"}</dd>
            </dl>
          </div>

          <div className="tabs">
            <button className={on === "info" ? "on" : ""} onClick={() => go("info")}>기본 정보</button>
            <button className={on === "pw" ? "on" : ""} onClick={() => go("pw")}>비밀번호 변경</button>
            <button className={on === "ai" ? "on" : ""} onClick={() => go("ai")}>AI API 연결</button>
          </div>

          <div className="my-body">
            {on === "info" && (
              <>
                <div className="my-two">
                  <div>
                    <label htmlFor="my-job">담당업무</label>
                    <input id="my-job" value={form.jobNm} placeholder="예: 전산 운영"
                      onChange={(e) => setForm({ ...form, jobNm: e.target.value })} />
                  </div>
                  <div>
                    <label htmlFor="my-birth">생년월일</label>
                    <div className="my-birth">
                      <input id="my-birth" type="date" value={form.birthDt}
                        onChange={(e) => setForm({ ...form, birthDt: e.target.value })} />
                      <select aria-label="양력 · 음력" value={form.calendarCd}
                        onChange={(e) => setForm({ ...form, calendarCd: e.target.value })}>
                        <option value="S">양력</option>
                        <option value="L">음력</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="my-two">
                  <div>
                    <label htmlFor="my-tel">내선</label>
                    <input id="my-tel" value={form.telNo}
                      onChange={(e) => setForm({ ...form, telNo: e.target.value })} />
                  </div>
                  <div>
                    <label htmlFor="my-mobile">휴대폰</label>
                    <input id="my-mobile" value={form.mobile}
                      onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
                  </div>
                </div>

                <label htmlFor="my-email">메일</label>
                <input id="my-email" value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })} />

                <label htmlFor="my-zip">주소</label>
                <div className="my-addr">
                  <input id="my-zip" value={form.zipCd} placeholder="우편번호" inputMode="numeric"
                    onChange={(e) => setForm({ ...form, zipCd: e.target.value })} />
                  <input aria-label="기본주소" value={form.addr1} placeholder="기본주소"
                    onChange={(e) => setForm({ ...form, addr1: e.target.value })} />
                  <button type="button" className="b sm" onClick={findAddress}>
                    {finding ? "닫기" : "찾기"}
                  </button>
                </div>
                <div className="my-postcode" ref={postcodeBox} hidden={!finding} />
                <input aria-label="상세주소" value={form.addr2} placeholder="상세주소"
                  style={{ marginTop: 6 }}
                  onChange={(e) => setForm({ ...form, addr2: e.target.value })} />

                <div className="btns"><button className="b p" onClick={saveInfo}>저장</button></div>
              </>
            )}

            {on === "pw" && (
              <>
                <label htmlFor="my-pw0">지금 비밀번호</label>
                <input id="my-pw0" type="password" autoComplete="current-password" value={pw.current}
                  onChange={(e) => setPw({ ...pw, current: e.target.value })} />
                <label htmlFor="my-pw1">새 비밀번호</label>
                <input id="my-pw1" type="password" autoComplete="new-password" value={pw.next}
                  onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                <label htmlFor="my-pw2">새 비밀번호 다시</label>
                <input id="my-pw2" type="password" autoComplete="new-password" value={pw.again}
                  onChange={(e) => setPw({ ...pw, again: e.target.value })} />
                <div className="btns"><button className="b p" onClick={savePassword}>바꾸기</button></div>
              </>
            )}

            {on === "ai" && (
              <>
                <p className="my-note">
                  내 키를 넣으면 그 업체로 묻습니다. 키는 암호화해 두고 화면으로는 돌려주지 않습니다.
                </p>
                {AI.map(([id, name, hint]) => {
                  const row = keys.find((k) => k.provider === id);
                  return (
                    <div key={id} className="my-ai">
                      <label htmlFor={"ai-" + id}>
                        {name}
                        {row?.saved && <span className="tag g">넣음 ····{row.tail}</span>}
                      </label>
                      <div className="my-ai-row">
                        <input id={"ai-" + id} type="password" autoComplete="off"
                          placeholder={row?.saved ? "바꾸려면 새 키를 넣으세요" : hint}
                          value={typing[id] || ""}
                          onChange={(e) => setTyping((t) => ({ ...t, [id]: e.target.value }))} />
                        <button className="b sm p" disabled={!(typing[id] || "").trim()}
                          onClick={() => saveKey(id)}>저장</button>
                        {row?.saved && (
                          <button className="b sm" onClick={() => dropKey(id)}>지우기</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>

          <p className={"my-msg msg" + (bad ? " bad" : "")} role="status">{msg}</p>
        </>
      )}
    </dialog>
  );
}
