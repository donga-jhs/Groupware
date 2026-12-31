import { useEffect, useRef, useState } from "react";
import { api } from "../api";

/**
 * 결재 문서 세 줄 요약.
 *
 * 결재선에 선 사람은 하루에 문서를 여러 건 연다. 긴 기안서를 끝까지 읽어야 무엇을 승인하는지
 * 알 수 있는데, 제목 아래 세 줄이 있으면 열어 볼지부터 가려진다.
 *
 * 만드는 데 몇 분 걸리므로 화면을 붙잡지 않는다. 만드는 동안 본문은 그대로 읽을 수 있고,
 * 다 되면 카드만 바뀐다. 한 문서는 한 번만 만들어 결재선에 선 사람들이 나눠 쓴다.
 */
export default function ApprovalSummary({ taskId }) {
  const [state, setState] = useState({ status: "LOADING" });
  const timer = useRef(null);

  useEffect(() => {
    if (!taskId) return;
    let alive = true;

    const look = async () => {
      try {
        const got = await api.get("/api/ai/summary/approval/" + encodeURIComponent(taskId));
        if (!alive) return;
        setState(got);
        // 만드는 중이면 조금 뒤에 다시 묻는다. 결재자가 본문을 읽는 사이 끝난다.
        if (got.status === "WORKING") timer.current = setTimeout(look, 8000);
      } catch (e) {
        if (alive) setState({ status: "FAIL", message: e.message });
      }
    };
    look();

    return () => {
      alive = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [taskId]);

  if (state.status === "SKIP" || state.status === "FAIL") return null;

  return (
    <section className="ai-summary" aria-label="AI 요약">
      <h3>
        <span className="ai-summary-mark">AI</span> 세 줄 요약
        {state.model && <small>{state.model.replace(/^.*\//, "").replace(/:.*$/, "")}</small>}
      </h3>
      {state.status === "DONE" ? (
        <ul>
          {state.summary.split("\n").filter(Boolean).map((line, at) => (
            <li key={at}>{line}</li>
          ))}
        </ul>
      ) : (
        <p className="ai-summary-wait">
          요약을 만들고 있습니다. 먼저 읽으셔도 되고, 다 되면 여기에 나타납니다.
        </p>
      )}
      <p className="ai-summary-note">
        AI가 만든 요약입니다. 승인 전에 본문을 확인하세요.
      </p>
    </section>
  );
}
