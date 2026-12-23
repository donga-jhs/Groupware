import { useEffect, useRef, useState } from "react";
import { Timeline } from "vis-timeline/standalone";
import { DataSet } from "vis-data";
import "vis-timeline/styles/vis-timeline-graph2d.min.css";
import { api, downloadFile } from "../api";
import { useAuth } from "../App";
import Oss from "../components/Oss";

const at = (day, h, m) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, h, m || 0);
};

/** 로컬 시각을 서버가 읽는 모양(2026-11-30T09:00:00)으로 */
const iso = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    "-" + p(d.getMonth() + 1) +
    "-" + p(d.getDate()) +
    "T" + p(d.getHours()) +
    ":" + p(d.getMinutes()) +
    ":00"
  );
};

const COLOR = { R: "bk-a", C: "bk-c" };

export default function Book() {
  const { me } = useAuth();
  const box = useRef(null);
  const tl = useRef(null);
  const items = useRef(null);
  const [msg, setMsg] = useState("막대를 끌어 옮기거나 빈 곳을 두 번 눌러보세요");
  const [bad, setBad] = useState(false);

  const say = (t, isBad) => {
    setMsg(t);
    setBad(!!isBad);
  };

  const toItem = (b) => ({
    id: b.booking_id,
    group: b.resource_cd,
    content: b.title + (b.booker_id === me.loginId ? "" : ` · ${b.booker_nm}`),
    start: new Date(b.start_at),
    end: new Date(b.end_at),
    className: b.booker_id === me.loginId ? "bk-b" : COLOR[b.resource_cd[0]] || "bk-a",
    editable: b.booker_id === me.loginId || me.roleCd === "ADMIN",
  });

  const reload = async () => {
    const list = await api.get("/api/booking/list");
    items.current.clear();
    items.current.add(list.map(toItem));
  };

  useEffect(() => {
    let dead = false;

    (async () => {
      const [res, list] = await Promise.all([
        api.get("/api/booking/resources"),
        api.get("/api/booking/list"),
      ]);
      if (dead) return;

      const groups = new DataSet(res.map((r) => ({ id: r.code_cd, content: r.code_nm })));
      items.current = new DataSet(list.map(toItem));

      const save = async (item, cb, what) => {
        try {
          const out = await api.post("/api/booking/save", {
            booking_id: typeof item.id === "number" ? item.id : "",
            resource_cd: item.group,
            title: String(item.content).split(" · ")[0],
            start_at: iso(new Date(item.start)),
            end_at: iso(new Date(item.end)),
          });
          say(what);
          cb({ ...item, id: out.booking_id });
          reload();
        } catch (e) {
          say(e.message, true);
          cb(null);
        }
      };

      tl.current = new Timeline(box.current, items.current, groups, {
        locale: "ko",
        stack: false,
        orientation: "top",
        margin: { item: 6 },
        editable: { add: true, updateTime: true, updateGroup: true, remove: true },
        zoomMin: 1000 * 60 * 60 * 2,
        zoomMax: 1000 * 60 * 60 * 24 * 14,
        start: at(0, 7),
        end: at(0, 20),
        onAdd: (item, cb) => {
          const name = window.prompt("예약 내용", "새 예약");
          if (!name) return cb(null);
          item.content = name;
          item.end = new Date(new Date(item.start).getTime() + 3600000);
          item.className = "bk-b";
          save(item, cb, `예약했습니다 — ${name}`);
        },
        onMove: (item, cb) => save(item, cb, `${item.content} 옮겼습니다`),
        onRemove: async (item, cb) => {
          try {
            await api.del("/api/booking/" + item.id);
            say(`${item.content} 취소했습니다`);
            cb(item);
          } catch (e) {
            say(e.message, true);
            cb(null);
          }
        },
      });
    })();

    return () => {
      dead = true;
      if (tl.current) tl.current.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <h2 className="ttl">회의실 · 차량 예약</h2>
      <p className="sub">
        막대를 끌어 옮기거나 늘린다. 빈 곳을 두 번 누르면 새 예약. 겹치면 서버가 막는다.
      </p>

      <div className="card">
        <div className="btns" style={{ margin: "0 0 12px" }}>
          <button className="b" onClick={() => tl.current && tl.current.setWindow(at(0, 7), at(0, 20))}>
            오늘
          </button>
          <button className="b" onClick={() => tl.current && tl.current.setWindow(at(0, 7), at(5, 20))}>
            이번 주
          </button>
          <button className="b" onClick={reload}>
            새로고침
          </button>
          <button
            className="b"
            onClick={async () => {
              try {
                say(await downloadFile("/api/booking/excel", "예약목록.xlsx") + " 내려받았습니다.");
              } catch (e) {
                say(e.message, true);
              }
            }}
          >
            엑셀
          </button>
          <span className={"msg" + (bad ? " bad" : "")}>{msg}</span>
        </div>
        <div className="tlbox" ref={box} />
      </div>

      <Oss
        items={[
          ["vis-timeline", "7.7.3", "Apache-2.0 또는 MIT"],
          ["vis-data", "", "Apache-2.0 또는 MIT"],
          ["Apache POI", "5.3.0", "Apache-2.0", "엑셀 내려받기"],
        ]}
        extra="vis-timeline 은 두 라이선스 중 고를 수 있다. 납품 때는 Apache-2.0 쪽을 적으면 된다."
      />
    </>
  );
}
