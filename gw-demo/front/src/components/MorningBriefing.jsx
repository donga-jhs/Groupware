import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

/**
 * 아침 브리핑.
 *
 * 출근해서 홈을 열면 결재·쪽지·일정이 각각 다른 자리에 흩어져 있다. 그것을 한 줄로 묶어
 * 맨 위에 둔다 — 무엇부터 해야 하는지 보고 움직이라고.
 *
 * 건수는 서버가 세어 바로 주고, 문장은 나중에 채워진다. 만드는 동안에도 숫자는 보이므로
 * 기다릴 일이 없다. 하루 한 번만 만든다.
 */
export default function MorningBriefing() {
  const [state, setState] = useState(null);
  const timer = useRef(null);

  useEffect(() => {
    let alive = true;
    const look = async () => {
      try {
        const got = await api.get("/api/ai/briefing");
        if (!alive) return;
        setState(got);
        if (got.status === "WORKING") timer.current = setTimeout(look, 10000);
      } catch {
        if (alive) setState({ status: "FAIL" });
      }
    };
    look();
    return () => {
      alive = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  if (!state || state.status === "FAIL") return null;

  const quiet = !state.approvals && !state.messages && !state.schedules;
  return (
    <section className="ai-brief" aria-label="오늘 브리핑">
      <div className="ai-brief-head">
        <span className="ai-summary-mark">AI</span>
        <strong>오늘</strong>
        {!quiet && (
          <span className="ai-brief-counts">
            {state.approvals > 0 && <Link to="/inbox?view=pending">결재 {state.approvals}</Link>}
            {state.messages > 0 && <Link to="/msg">쪽지 {state.messages}</Link>}
            {state.schedules > 0 && <Link to="/cal">일정 {state.schedules}</Link>}
          </span>
        )}
      </div>
      <p className="ai-brief-text">
        {state.status === "DONE" ? state.summary : "오늘 할 일을 정리하고 있습니다…"}
      </p>
    </section>
  );
}
