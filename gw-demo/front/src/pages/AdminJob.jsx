import { useCallback, useEffect, useState } from "react";
import { api, fmtDt } from "../api";
import Oss from "../components/Oss";

/**
 * 정기 작업 화면.
 *
 * 「알림이 왜 안 왔지」를 소스를 열어 보지 않고 여기서 확인한다.
 * 기다리지 않고 지금 돌려 볼 수도 있다.
 */
export default function AdminJob() {
  const [jobs, setJobs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [msg, setMsg] = useState("");
  const [bad, setBad] = useState(false);

  const say = (t, isBad) => {
    setMsg(t);
    setBad(!!isBad);
  };

  const load = useCallback(async () => {
    setJobs(await api.get("/api/admin/job/list"));
    setLogs(await api.get("/api/admin/job/log?limit=50"));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000); // 돌아가는 걸 보려면 가만히 둬도 갱신돼야 한다
    return () => clearInterval(t);
  }, [load]);

  const act = async (name, what) => {
    try {
      const r = await api.post(`/api/admin/job/${encodeURIComponent(name)}/${what}`);
      say(r.message);
      setTimeout(load, 700);
    } catch (e) {
      say(e.message, true);
    }
  };

  return (
    <>
      <h2 className="ttl">정기 작업</h2>
      <p className="sub">
        정해진 때에 저절로 도는 일들. 기다리지 않고 <b>지금 돌려</b> 볼 수 있다.
      </p>

      <div className="card">
        <h3>
          일정표
          <button className="b sm" style={{ float: "right" }} onClick={load}>
            새로고침
          </button>
        </h3>
        <table className="t">
          <thead>
            <tr>
              <th style={{ width: 190 }}>작업</th>
              <th>하는 일</th>
              <th style={{ width: 120 }}>언제</th>
              <th style={{ width: 150 }}>지난번</th>
              <th style={{ width: 150 }}>다음</th>
              <th className="c" style={{ width: 80 }}>
                상태
              </th>
              <th className="r" style={{ width: 150 }} />
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.job_nm}>
                <td>
                  <b>{j.job_nm}</b>
                </td>
                <td style={{ color: "#6d7682" }}>{j.job_desc}</td>
                <td>
                  {j.when}
                  <br />
                  <small style={{ color: "#97a0ad" }}>{j.cron}</small>
                </td>
                <td>{fmtDt(j.prev) || "—"}</td>
                <td>{fmtDt(j.next) || "—"}</td>
                <td className="c">
                  {j.state === "PAUSED" ? (
                    <span className="tag y">멈춤</span>
                  ) : (
                    <span className="tag g">돎</span>
                  )}
                </td>
                <td className="r">
                  <button className="b sm" onClick={() => act(j.job_nm, "run")}>
                    지금 돌리기
                  </button>{" "}
                  {j.state === "PAUSED" ? (
                    <button className="b ok sm" onClick={() => act(j.job_nm, "resume")}>
                      다시
                    </button>
                  ) : (
                    <button className="b no sm" onClick={() => act(j.job_nm, "pause")}>
                      멈춤
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {jobs.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <div className="empty">잡힌 작업이 없습니다.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="btns">
          <span className={"msg" + (bad ? " bad" : "")}>{msg}</span>
        </div>
      </div>

      <div className="card">
        <h3>
          실행 이력 <small>최근 50건</small>
        </h3>
        <table className="t">
          <thead>
            <tr>
              <th style={{ width: 190 }}>작업</th>
              <th style={{ width: 160 }}>돈 때</th>
              <th className="r" style={{ width: 90 }}>
                걸린 시간
              </th>
              <th className="c" style={{ width: 80 }}>
                결과
              </th>
              <th>내용</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l, i) => (
              <tr key={i}>
                <td>{l.job_nm}</td>
                <td>{fmtDt(l.started_at)}</td>
                <td className="r">{l.ms} ms</td>
                <td className="c">
                  {l.result_cd === "OK" ? (
                    <span className="tag g">정상</span>
                  ) : (
                    <span className="tag r">실패</span>
                  )}
                </td>
                <td style={{ color: "#49525f" }}>{l.detail}</td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={5}>
                  <div className="empty">아직 돈 적이 없습니다.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Oss
        items={[
          ["Quartz Scheduler", "2.3", "Apache-2.0"],
        ]}
        extra="Spring 의 @Scheduled 로도 되지만, 작업을 화면에서 보고 멈추고 바로 돌리려면 Quartz 가 필요하다."
      />
    </>
  );
}
