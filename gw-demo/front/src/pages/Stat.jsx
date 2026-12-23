import { useEffect, useRef } from "react";
import * as echarts from "echarts";
import Oss from "../components/Oss";

const C = ["#1b4ea8", "#12663a", "#8a6212", "#b1342c"];
const FONT = { fontFamily: '"Malgun Gothic",system-ui,sans-serif' };

function Chart({ option, title }) {
  const box = useRef(null);
  useEffect(() => {
    const inst = echarts.init(box.current);
    inst.setOption(option);
    const onResize = () => inst.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      inst.dispose();
    };
  }, [option]);
  return (
    <div className="card">
      <h3>{title}</h3>
      <div className="chartbox" ref={box} />
    </div>
  );
}

const base = { textStyle: FONT, grid: { left: 48, right: 18, top: 30, bottom: 26 } };

export default function Stat() {
  return (
    <>
      <h2 className="ttl">결재 통계</h2>
      <p className="sub">관리자 통계 화면. 막대와 범례를 눌러 본다.</p>

      <div className="grid2">
        <Chart
          title="부서별 결재 건수"
          option={{
            ...base,
            tooltip: { trigger: "axis" },
            xAxis: { type: "category", data: ["전산팀", "영업1팀", "회계팀", "총무팀", "인사팀"] },
            yAxis: { type: "value" },
            series: [
              {
                type: "bar",
                data: [42, 68, 37, 29, 22],
                itemStyle: { color: C[0] },
                label: { show: true, position: "top", fontSize: 11 },
              },
            ],
          }}
        />
        <Chart
          title="월별 처리 추이"
          option={{
            ...base,
            tooltip: { trigger: "axis" },
            legend: { data: ["상신", "완료", "반려"], top: 0 },
            xAxis: { type: "category", data: ["7월", "8월", "9월", "10월", "11월"] },
            yAxis: { type: "value" },
            series: [
              { name: "상신", type: "line", smooth: true, data: [132, 101, 134, 158, 167], itemStyle: { color: C[0] } },
              { name: "완료", type: "line", smooth: true, data: [125, 96, 128, 149, 155], itemStyle: { color: C[1] } },
              { name: "반려", type: "line", smooth: true, data: [7, 5, 6, 9, 12], itemStyle: { color: C[3] } },
            ],
          }}
        />
        <Chart
          title="결재 상태 비율"
          option={{
            textStyle: FONT,
            tooltip: { trigger: "item", formatter: "{b} {c}건 ({d}%)" },
            legend: { bottom: 0 },
            series: [
              {
                type: "pie",
                radius: ["42%", "66%"],
                center: ["50%", "44%"],
                label: { formatter: "{b}\n{d}%", fontSize: 11 },
                data: [
                  { name: "완료", value: 155, itemStyle: { color: C[1] } },
                  { name: "진행", value: 38, itemStyle: { color: C[2] } },
                  { name: "반려", value: 12, itemStyle: { color: C[3] } },
                ],
              },
            ],
          }}
        />
        <Chart
          title="평균 처리 시간(시간)"
          option={{
            textStyle: FONT,
            tooltip: { trigger: "axis" },
            grid: { left: 78, right: 24, top: 18, bottom: 26 },
            xAxis: { type: "value" },
            yAxis: { type: "category", data: ["총무팀", "인사팀", "회계팀", "영업1팀", "전산팀"] },
            series: [
              {
                type: "bar",
                data: [3.2, 5.1, 7.4, 14.2, 19.6],
                itemStyle: { color: (p) => (p.value > 12 ? C[3] : C[0]) },
                label: { show: true, position: "right", fontSize: 11 },
              },
            ],
          }}
        />
      </div>

      <Oss
        items={[
          ["Apache ECharts", "5.5.1", "Apache-2.0"],
        ]}
      />
    </>
  );
}
