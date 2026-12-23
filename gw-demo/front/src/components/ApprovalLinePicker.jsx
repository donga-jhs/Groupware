import { useEffect, useRef, useState } from "react";
import Org from "../pages/Org";

export default function ApprovalLinePicker({ draft, people, drafter, deptCd, onApply, onClose }) {
  const dialog = useRef(null);
  const [picked, setPicked] = useState([]);
  const [line, setLine] = useState(() => ({
    steps: draft.steps,
    refs: draft.refs,
  }));
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  const member = (id) => {
    const p = people.find((person) => person.login_id === id);
    return { name: p?.emp_nm || id, position: [p?.title_nm, p?.duty_nm].filter(Boolean).join(" / ") };
  };
  const label = (id) => {
    const { name, position } = member(id);
    return position ? name + " " + position : name;
  };
  const add = (key) => {
    if (key === "결재" || key === "합의") {
      setLine((previous) => ({ ...previous, steps: [...previous.steps, ...picked.map((userId) => ({ role: key, userId }))] }));
    } else {
      setLine((previous) => ({ ...previous, refs: [...new Set([...previous.refs, ...picked])] }));
    }
    setPicked([]);
  };
  const toggleMember = (id) => setPicked((previous) => previous.includes(id)
    ? previous.filter((member) => member !== id) : [...previous, id]);
  const moveStep = (index, offset) => setLine((previous) => {
    const steps = [...previous.steps];
    const next = index + offset;
    [steps[index], steps[next]] = [steps[next], steps[index]];
    return { ...previous, steps };
  });
  const confirm = () => {
    onApply(line);
    dialog.current.close();
  };
  return <dialog ref={dialog} className="approval-document-dialog approval-line-dialog" aria-label="결재선 설정" onClose={onClose}>
    <header className="my-head approval-line-header"><h2>결재선 설정</h2><button type="button" className="approval-line-icon" aria-label="닫기" onClick={() => dialog.current.close()}>×</button></header>
    <div className="approval-line-picker">
      <section className="approval-line-org" aria-label="조직도">
        <h3>조직도</h3>
        <Org compact onPickMember={toggleMember} pickedMembers={picked} initialDept={deptCd || ""} />
      </section>
      <section className="approval-line-selected" aria-label="선택된 결재선">
        <header>기안자 <strong>{drafter}</strong></header>
        <div className="approval-line-transfer">
          <span aria-live="polite">{picked.length ? picked.length + "명 선택" : "조직도에서 구성원을 선택하세요."}</span>
          <div>
            {[["결재", "결재"], ["합의", "합의"], ["refs", "수신참조"]].map(([key, name]) => (
              <button key={key} type="button" className="b sm"
                disabled={!picked.length || (key === "refs" && picked.every((id) => line.refs.includes(id)))}
                onClick={() => add(key)}>{name} 추가</button>
            ))}
          </div>
        </div>
        <div className="approval-order-groups">
          {[
            { key: "steps", title: "결재순서", entries: line.steps, empty: "지정된 결재자·합의자가 없습니다." },
            { key: "refs", title: "수신참조", entries: line.refs.map((userId) => ({ userId })), empty: "지정된 수신참조가 없습니다." },
          ].map(({ key, title, entries, empty }) => (
            <section className="approval-order-panel" key={key} aria-labelledby={"approval-order-" + key}>
              <h3 id={"approval-order-" + key}>{title}</h3>
              {entries.length ? <ul className="approval-order-list">
                {entries.map(({ userId, role }, index) => {
                  const { name, position } = member(userId);
                  return <li key={index}>
                    <span className="approval-order-role">{role}</span>
                    <span>{name}{position && <span className="approval-order-position">{position}</span>}</span>
                    <div className="approval-order-controls">
                      {key === "steps" && index > 0 && <button type="button" className="approval-line-icon approval-order-up" aria-label={name + " 위로 이동"} onClick={() => moveStep(index, -1)}>↑</button>}
                      {key === "steps" && index < entries.length - 1 && <button type="button" className="approval-line-icon approval-order-down" aria-label={name + " 아래로 이동"} onClick={() => moveStep(index, 1)}>↓</button>}
                      <button type="button" className="approval-line-icon approval-order-remove" aria-label={name + " 제거"}
                        onClick={() => setLine((previous) => ({ ...previous, [key]: previous[key].filter((_, i) => i !== index) }))}>×</button>
                    </div>
                  </li>;
                })}
              </ul> : <p className="approval-order-empty">{empty}</p>}
            </section>
          ))}
        </div>
      </section>
    </div>
    <footer className="btns approval-line-actions">
      <button type="button" className="b" onClick={() => dialog.current.close()}>취소</button>
      <button type="button" className="b p" onClick={confirm}>확인</button>
    </footer>
  </dialog>;
}
