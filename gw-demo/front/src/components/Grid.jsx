import { AgGridReact } from "ag-grid-react";
import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";

/**
 * 목록 한 벌. AG Grid Community (MIT) 를 그대로 쓴다.
 * 화면마다 옵션을 다시 적지 않도록 기본값을 여기에 모은다.
 */
export default function Grid({ rows, cols, height = 260, onRowClick, getRowId }) {
  return (
    <div className="ag-theme-quartz" style={{ height, width: "100%" }}>
      <AgGridReact
        rowData={rows || []}
        columnDefs={cols}
        getRowId={getRowId}
        defaultColDef={{ sortable: true, resizable: true, suppressMovable: false }}
        onRowClicked={(e) => {
          if (!onRowClick) return;
          /* 누른 칸에 키보드 포커스가 남으면, 아래에 열린 편집기를 쓰다가
             방향키를 누를 때 화면이 이 목록으로 되돌아간다 — 포커스를 떼어 둔다 */
          e.api.clearFocusedCell();
          const c = e.event && e.event.target && e.event.target.closest && e.event.target.closest('.ag-cell');
          if (c) c.blur();
          onRowClick(e.data);
        }}
        animateRows
        localeText={{
          noRowsToShow: "내용이 없습니다",
          filterOoo: "찾는 중…",
          equals: "같음",
          contains: "포함",
          blank: "비어 있음",
          notBlank: "비어 있지 않음",
          resetFilter: "되돌리기",
          applyFilter: "적용",
        }}
      />
    </div>
  );
}
