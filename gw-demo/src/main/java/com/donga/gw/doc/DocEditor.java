package com.donga.gw.doc;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.util.Units;
import org.apache.poi.ss.usermodel.PrintSetup;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.ss.util.CellReference;
import org.apache.poi.xslf.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFCellStyle;
import org.apache.poi.xssf.usermodel.XSSFColor;
import org.apache.poi.xssf.usermodel.XSSFFont;
import org.apache.poi.xwpf.usermodel.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.*;

/**
 * 문서를 우리 화면에서 고치고 다시 원래 형식으로 저장한다.
 *
 * 파일을 새로 만들지 않는다. 원본을 열어 <b>바뀐 칸만</b> 고쳐 그대로 다시 쓴다.
 * 그래야 글꼴·표 설정·그림·슬라이드 배치가 하나도 안 망가진다.
 *
 * 읽고 쓰는 일은 Apache POI 가 한다(Apache-2.0). 우리가 만드는 것은 편집 화면이다.
 */
@Service
public class DocEditor {

    /** 셀 하나 — 자리 · 글자 · 꾸밈 */
    public record Cell(String at, String text, String formula, Style style, int rowSpan, int colSpan, Box box, String link, String note, String ruby,
                       List<Run> runs, String shape, String src) {
        /** 슬라이드 밖에서는 도형 갈래·그림이 없다 */
        public Cell(String at, String text, String formula, Style style, int rowSpan, int colSpan, Box box, String link, String note, String ruby,
                    List<Run> runs) {
            this(at, text, formula, style, rowSpan, colSpan, box, link, note, ruby, runs, null, null);
        }
        public Cell(String at, String text, String formula, Style style, int rowSpan, int colSpan, Box box, String link, String note) {
            this(at, text, formula, style, rowSpan, colSpan, box, link, note, null, null);
        }
        public Cell(String at, String text, String formula, Style style, int rowSpan, int colSpan, Box box, String link, String note, String ruby) {
            this(at, text, formula, style, rowSpan, colSpan, box, link, note, ruby, null);
        }
    }

    /**
     * 문단 안의 글자 조각.
     *
     * 워드는 한 문단을 꾸밈이 같은 토막으로 쪼개 저장한다 —
     * 「기안부서: <b>전산팀</b>」 이면 조각이 둘이다.
     * 문단을 통째로 한 덩어리로 다루면 「전산팀」 만 굵게 할 수가 없다.
     */
    public record Run(String text, Boolean bold, Boolean italic, Boolean underline, Boolean strike,
                      Integer size, String color, String font, String highlight, String vertAlign,
                      Boolean charBorder, String charShade, Integer spacing) {
        /** 문자 테두리·음영이 없던 때의 생성자 */
        public Run(String text, Boolean bold, Boolean italic, Boolean underline, Boolean strike,
                   Integer size, String color, String font, String highlight, String vertAlign) {
            this(text, bold, italic, underline, strike, size, color, font, highlight, vertAlign,
                    null, null, null);
        }
    }

    /** 슬라이드 위 네모 — 왼쪽 · 위 · 너비 · 높이 (슬라이드 크기 대비 %) */
    public record Box(double x, double y, double w, double h) {}

    /**
     * 글자·문단 꾸밈. 없는 값은 null 로 두어 화면이 기본값을 쓰게 한다.
     *
     * 앞의 열다섯은 엑셀에서 시작한 것이라 「칸」 말투가 섞여 있고,
     * 뒤의 여섯은 워드 문단에만 쓰인다 — 형광펜·첨자·줄 간격·문단 간격·스타일·목록.
     * 엑셀에는 이런 것이 없으니 거기서는 늘 null 이다.
     */
    public record Style(Boolean bold, Boolean italic, Boolean underline,
                        Integer size, String color, String fill, String align, String valign,
                        String font, Boolean wrap, String border, String numFmt,
                        Integer indent, Integer rotate, Boolean strike,
                        String highlight, String vertAlign, Double lineSpacing,
                        Integer spaceBefore, Integer spaceAfter, String styleName,
                        String listFmt, String listText, Integer indentRight,
                        Boolean pageBreakBefore, String shade, String paraBorder,
                        Integer spacing, Integer cols, Boolean vert, String edge) {

        /** 윤곽선 색이 없던 때의 생성자 */
        public Style(Boolean bold, Boolean italic, Boolean underline,
                     Integer size, String color, String fill, String align, String valign,
                     String font, Boolean wrap, String border, String numFmt,
                     Integer indent, Integer rotate, Boolean strike,
                     String highlight, String vertAlign, Double lineSpacing,
                     Integer spaceBefore, Integer spaceAfter, String styleName,
                     String listFmt, String listText, Integer indentRight,
                     Boolean pageBreakBefore, String shade, String paraBorder,
                     Integer spacing, Integer cols, Boolean vert) {
            this(bold, italic, underline, size, color, fill, align, valign, font, wrap, border, numFmt,
                    indent, rotate, strike, highlight, vertAlign, lineSpacing, spaceBefore, spaceAfter,
                    styleName, listFmt, listText, indentRight, pageBreakBefore, shade, paraBorder,
                    spacing, cols, vert, null);
        }

        /** 세로쓰기가 없던 때의 생성자 */
        public Style(Boolean bold, Boolean italic, Boolean underline,
                     Integer size, String color, String fill, String align, String valign,
                     String font, Boolean wrap, String border, String numFmt,
                     Integer indent, Integer rotate, Boolean strike,
                     String highlight, String vertAlign, Double lineSpacing,
                     Integer spaceBefore, Integer spaceAfter, String styleName,
                     String listFmt, String listText, Integer indentRight,
                     Boolean pageBreakBefore, String shade, String paraBorder,
                     Integer spacing, Integer cols) {
            this(bold, italic, underline, size, color, fill, align, valign, font, wrap, border, numFmt,
                    indent, rotate, strike, highlight, vertAlign, lineSpacing, spaceBefore, spaceAfter,
                    styleName, listFmt, listText, indentRight, pageBreakBefore, shade, paraBorder,
                    spacing, cols, null);
        }

        /** 문자 간격·단이 없던 때의 생성자 */
        public Style(Boolean bold, Boolean italic, Boolean underline,
                     Integer size, String color, String fill, String align, String valign,
                     String font, Boolean wrap, String border, String numFmt,
                     Integer indent, Integer rotate, Boolean strike,
                     String highlight, String vertAlign, Double lineSpacing,
                     Integer spaceBefore, Integer spaceAfter, String styleName,
                     String listFmt, String listText, Integer indentRight,
                     Boolean pageBreakBefore, String shade, String paraBorder) {
            this(bold, italic, underline, size, color, fill, align, valign, font, wrap, border, numFmt,
                    indent, rotate, strike, highlight, vertAlign, lineSpacing, spaceBefore, spaceAfter,
                    styleName, listFmt, listText, indentRight, pageBreakBefore, shade, paraBorder, null, null);
        }

        /** 엑셀·PPT 가 쓰는 짧은 생성자. 워드 전용 칸은 비워 둔다 */
        public Style(Boolean bold, Boolean italic, Boolean underline,
                     Integer size, String color, String fill, String align, String valign,
                     String font, Boolean wrap, String border, String numFmt,
                     Integer indent, Integer rotate, Boolean strike) {
            this(bold, italic, underline, size, color, fill, align, valign, font, wrap, border, numFmt,
                    indent, rotate, strike, null, null, null, null, null, null, null, null, null, null,
                    null, null);
        }

        /** 목록 칸이 없던 때의 워드 생성자 */
        public Style(Boolean bold, Boolean italic, Boolean underline,
                     Integer size, String color, String fill, String align, String valign,
                     String font, Boolean wrap, String border, String numFmt,
                     Integer indent, Integer rotate, Boolean strike,
                     String highlight, String vertAlign, Double lineSpacing,
                     Integer spaceBefore, Integer spaceAfter, String styleName) {
            this(bold, italic, underline, size, color, fill, align, valign, font, wrap, border, numFmt,
                    indent, rotate, strike, highlight, vertAlign, lineSpacing,
                    spaceBefore, spaceAfter, styleName, null, null, null, null, null, null);
        }
    }

    /** outline 은 행마다의 개요 단계(0 이면 묶이지 않은 행) */
    public record Part(String name, String kind, int rows, int cols,
                       List<Integer> colWidths, List<Cell> cells, List<Integer> outline,
                       List<Obj> objs, List<Spark> sparks, List<Integer> rowHeights,
                       List<Cond> conds, List<Table> tables, Pane pane, String visibility,
                       String notes, String trans, String anims, String bg) {

        /** 슬라이드 바탕색이 없던 때의 생성자 */
        public Part(String name, String kind, int rows, int cols,
                    List<Integer> colWidths, List<Cell> cells, List<Integer> outline,
                    List<Obj> objs, List<Spark> sparks, List<Integer> rowHeights,
                    List<Cond> conds, List<Table> tables, Pane pane, String visibility,
                    String notes, String trans, String anims) {
            this(name, kind, rows, cols, colWidths, cells, outline, objs, sparks, rowHeights, conds, tables, pane, visibility, notes, trans, anims, null);
        }

        /** 글상자 움직임이 없던 때의 생성자 */
        public Part(String name, String kind, int rows, int cols,
                    List<Integer> colWidths, List<Cell> cells, List<Integer> outline,
                    List<Obj> objs, List<Spark> sparks, List<Integer> rowHeights,
                    List<Cond> conds, List<Table> tables, Pane pane, String visibility,
                    String notes, String trans) {
            this(name, kind, rows, cols, colWidths, cells, outline, objs, sparks, rowHeights, conds, tables, pane, visibility, notes, trans, null, null);
        }

        /** 화면 전환이 없던 때의 생성자 */
        public Part(String name, String kind, int rows, int cols,
                    List<Integer> colWidths, List<Cell> cells, List<Integer> outline,
                    List<Obj> objs, List<Spark> sparks, List<Integer> rowHeights,
                    List<Cond> conds, List<Table> tables, Pane pane, String visibility,
                    String notes) {
            this(name, kind, rows, cols, colWidths, cells, outline, objs, sparks, rowHeights, conds, tables, pane, visibility, notes, null, null, null);
        }

        public Part(String name, String kind, int rows, int cols,
                    List<Integer> colWidths, List<Cell> cells, List<Integer> outline,
                    List<Obj> objs, List<Spark> sparks, List<Integer> rowHeights,
                    List<Cond> conds, List<Table> tables, Pane pane) {
            this(name, kind, rows, cols, colWidths, cells, outline, objs, sparks, rowHeights, conds, tables, pane, "VISIBLE", null, null, null, null);
        }
        /** 발표자 노트가 없던 때의 생성자 */
        public Part(String name, String kind, int rows, int cols,
                    List<Integer> colWidths, List<Cell> cells, List<Integer> outline,
                    List<Obj> objs, List<Spark> sparks, List<Integer> rowHeights,
                    List<Cond> conds, List<Table> tables, Pane pane, String visibility) {
            this(name, kind, rows, cols, colWidths, cells, outline, objs, sparks, rowHeights, conds, tables, pane, visibility, null);
        }
    }

    /** 시트 전체에 걸린 것 — 숨긴 행·열, 틀 고정 자리, 보호 여부 */
    public record Pane(List<Integer> hiddenRows, List<Integer> hiddenCols,
                       int freezeRow, int freezeCol, boolean locked, List<Valid> valids,
                       String tabColor) {}

    /** 데이터 유효성 규칙 한 덩이 — kind 는 list · int · dec · date · len */
    public record Valid(int r1, int c1, int r2, int c2, String kind, String text) {}

    /** 조건부 서식 한 덩이 — kind 는 bar · scale · icon */
    public record Cond(String kind, int row, int col, int rows, int cols, String color) {}

    /** 표 하나 — 머리글 줄과 필터 단추가 있는 그 표 */
    public record Table(String name, int row, int col, int rows, int cols) {}

    /** 칸 위에 떠 있는 것 — 그림·도형·차트. 자리는 칸 번호로 준다 */
    public record Obj(String kind, int row, int col, int rows, int cols,
                      String fill, String edge, String text, String src,
                      List<String> labels, List<Double> values) {}

    /** 칸 안의 작은 막대 */
    public record Spark(int row, int col, String kind, List<Double> vals) {}

    public record View(String name, String ext, String type, boolean editable, List<Part> parts, Theme theme,
                       Double ratio, String header, String footer) {
        /** 슬라이드가 아닌 문서는 가로세로비가 없다 */
        public View(String name, String ext, String type, boolean editable, List<Part> parts, Theme theme) {
            this(name, ext, type, editable, parts, theme, null, null, null);
        }
        public View(String name, String ext, String type, boolean editable, List<Part> parts, Theme theme,
                    Double ratio) {
            this(name, ext, type, editable, parts, theme, ratio, null, null);
        }
    }

    /** 통합 문서 테마 — 색 12칸과 글꼴 두 벌. 화면 색 판이 이것으로 그려진다 */
    public record Theme(Map<String, String> colors, String major, String minor) {}

    /* ───────── 테마 (컨트롤러가 쓴다) ───────── */

    /** 올린 .thmx 에서 테마 부품만 꺼낸다 */
    public String themeOf(byte[] file) {
        return DocTheme.fromThmx(file);
    }

    public Map<String, String> themeColors(String xml) {
        return DocTheme.colors(xml);
    }

    public Map<String, String> themeFonts(String xml) {
        String[] f = DocTheme.fonts(xml);
        return Map.of("major", f[0], "minor", f[1]);
    }

    /** 이 문서의 테마를 .thmx 묶음으로 */
    public byte[] themeFile(DocStore.Doc doc) throws IOException {
        try (InputStream in = Files.newInputStream(doc.path()); Workbook wb = WorkbookFactory.create(in)) {
            String xml = wb instanceof org.apache.poi.xssf.usermodel.XSSFWorkbook xw
                    ? DocTheme.read(xw) : DocTheme.read(null);
            return DocTheme.toThmx(xml);
        }
    }

    public static boolean canEdit(String ext) {
        return switch (ext) {
            case "xlsx", "xlsm", "docx", "pptx", "txt", "csv", "md", "json", "xml", "log" -> true;
            default -> false;
        };
    }

    // ───────────────────────────────── 읽기

    public View read(DocStore.Doc doc) {
        try {
            return switch (doc.ext()) {
                case "xlsx", "xlsm" -> excel(doc);
                case "docx" -> word(doc);
                case "pptx" -> slides(doc);
                case "txt", "csv", "md", "json", "xml", "log" -> plain(doc);
                default -> new View(doc.name(), doc.ext(), "none", false, List.of(), null);
            };
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "문서를 읽지 못했습니다: " + e.getMessage());
        }
    }

    private static final int MAX_ROW = 400, MAX_COL = 40;

    /**
     * 들여쓰기 한 단계. 워드 「들여쓰기 늘림」 한 번이 기본 탭 0.5 인치만큼 민다.
     * 워드가 적는 단위는 twip 이고 1 인치가 1440 twip 이다.
     */
    private static final int TWIP_PER_LEVEL = 720;

    private View excel(DocStore.Doc doc) throws IOException {
        List<Part> parts = new ArrayList<>();
        Theme theme = null;
        try (InputStream in = Files.newInputStream(doc.path()); Workbook wb = WorkbookFactory.create(in)) {
            DataFormatter fmt = new DataFormatter();
            /* 수식 칸은 계산 결과를 보여야 한다 — 못 세우면 수식 글자로 떨어진다 */
            org.apache.poi.ss.usermodel.FormulaEvaluator fx;
            try { fx = wb.getCreationHelper().createFormulaEvaluator(); } catch (Exception e) { fx = null; }
            for (int s = 0; s < wb.getNumberOfSheets(); s++) {
                Sheet sheet = wb.getSheetAt(s);
                int lastRow = Math.min(sheet.getLastRowNum(), MAX_ROW);
                int maxCol = 1;
                List<Cell> cells = new ArrayList<>();

                // 합쳐진 칸 — 어느 칸이 몇 칸을 먹는지
                Map<String, int[]> merged = new HashMap<>();
                Set<String> hidden = new HashSet<>();
                for (CellRangeAddress m : sheet.getMergedRegions()) {
                    merged.put(m.getFirstRow() + ":" + m.getFirstColumn(),
                            new int[]{m.getLastRow() - m.getFirstRow() + 1, m.getLastColumn() - m.getFirstColumn() + 1});
                    for (int r = m.getFirstRow(); r <= m.getLastRow(); r++)
                        for (int c = m.getFirstColumn(); c <= m.getLastColumn(); c++)
                            if (r != m.getFirstRow() || c != m.getFirstColumn()) hidden.add(r + ":" + c);
                }

                for (int r = 0; r <= lastRow; r++) {
                    Row row = sheet.getRow(r);
                    if (row == null) continue;
                    int cEnd = Math.min(row.getLastCellNum(), MAX_COL);
                    for (int c = 0; c < cEnd; c++) {
                        String at = r + ":" + c;
                        if (hidden.contains(at)) continue;
                        org.apache.poi.ss.usermodel.Cell cell = row.getCell(c);
                        if (cell == null) continue;
                        String text;
                        try { text = fmt.formatCellValue(cell, fx); }
                        catch (Exception e) { text = fmt.formatCellValue(cell); }
                        text = unExp(cell, text);
                        String formula = cell.getCellType() == CellType.FORMULA ? "=" + cell.getCellFormula() : null;
                        Style st = styleOf(cell);
                        int[] mg = merged.get(at);
                        String link = null;
                        var hl = cell.getHyperlink();
                        if (hl != null) link = hl.getAddress();
                        /* 메모도 함께 읽는다 — 안 읽으면 다시 열 때 메모가 사라진다 */
                        String note = null;
                        var cm = cell.getCellComment();
                        if (cm != null && cm.getString() != null) note = cm.getString().getString();
                        if (text.isEmpty() && formula == null && st == null && mg == null && link == null && note == null) continue;
                        cells.add(new Cell(at, text, formula, st, mg == null ? 1 : mg[0], mg == null ? 1 : mg[1], null, link, note, rubyText(cell)));
                        maxCol = Math.max(maxCol, c + 1);
                    }
                }

                List<Integer> widths = new ArrayList<>();
                for (int c = 0; c < maxCol; c++) {
                    // 엑셀 폭은 1/256 글자. 저장할 때 px/8 글자로 적으므로 되읽기도 32 로 나눈다
                    widths.add(Math.max(48, Math.min(360, sheet.getColumnWidth(c) / 32)));
                }
                List<Integer> outline = new ArrayList<>();
                for (int r = 0; r <= lastRow; r++) {
                    Row row = sheet.getRow(r);
                    outline.add(row == null ? 0 : row.getOutlineLevel());
                }
                List<Obj> objs = new ArrayList<>();
                List<Spark> sparks = new ArrayList<>();
                try { readObjs(sheet, objs); } catch (Exception ignore) { /* 못 읽는 개체는 건너뛴다 */ }
                try { readSparks(sheet, sparks); } catch (Exception ignore) { }
                List<Integer> heights = new ArrayList<>();
                for (int r = 0; r <= lastRow; r++) {
                    Row row = sheet.getRow(r);
                    /* 엑셀 높이는 1/20 포인트 — 화면 픽셀로 바꾼다 */
                    heights.add(row == null ? 0 : Math.max(0, Math.min(400, Math.round(row.getHeight() / 15f))));
                }
                List<Cond> conds = new ArrayList<>();
                List<Table> tbls = new ArrayList<>();
                try { readConds(sheet, conds); } catch (Exception ignore) { }
                try { readTables(sheet, tbls); } catch (Exception ignore) { }
                /* 숨긴 행·열, 틀 고정 자리, 시트 보호 — 안 읽으면 다시 열 때 모두 풀린다 */
                List<Integer> hidRows = new ArrayList<>(), hidCols = new ArrayList<>();
                for (int r = 0; r <= lastRow; r++) {
                    Row row = sheet.getRow(r);
                    if (row != null && row.getZeroHeight()) hidRows.add(r);
                }
                for (int c = 0; c < MAX_COL; c++) if (sheet.isColumnHidden(c)) hidCols.add(c);
                int fzR = 0, fzC = 0;
                try {
                    var pi = sheet.getPaneInformation();
                    if (pi != null && pi.isFreezePane()) { fzR = pi.getHorizontalSplitPosition(); fzC = pi.getVerticalSplitPosition(); }
                } catch (Exception ignore) { }
                /* 데이터 유효성 — 안 읽으면 다시 열 때 목록 단추가 사라진다 */
                List<Valid> valids = new ArrayList<>();
                try {
                    for (var dv : sheet.getDataValidations()) {
                        var cons = dv.getValidationConstraint();
                        String kind, text;
                        String[] list = cons.getExplicitListValues();
                        if (list != null && list.length > 0) { kind = "list"; text = String.join(",", list); }
                        else {
                            int vt = cons.getValidationType();
                            kind = vt == 1 ? "int" : vt == 2 ? "dec" : vt == 4 ? "date" : vt == 6 ? "len" : "any";
                            String f1 = cons.getFormula1() == null ? "" : cons.getFormula1();
                            String f2 = cons.getFormula2() == null ? "" : cons.getFormula2();
                            text = f2.isEmpty() ? f1 : f1 + "~" + f2;
                        }
                        for (var rg : dv.getRegions().getCellRangeAddresses())
                            valids.add(new Valid(rg.getFirstRow(), rg.getFirstColumn(),
                                    rg.getLastRow(), rg.getLastColumn(), kind, text));
                    }
                } catch (Exception ignore) { /* 못 읽는 규칙은 건너뛴다 */ }
                Pane pane = new Pane(hidRows, hidCols, fzR, fzC, sheet.getProtect(), valids, tabColorOf(sheet));
                parts.add(new Part(sheet.getSheetName(), "grid", lastRow + 1, maxCol, widths, cells, outline,
                        objs, sparks, heights, conds, tbls, pane, wb.getSheetVisibility(s).name()));
            }
            if (wb instanceof org.apache.poi.xssf.usermodel.XSSFWorkbook xw) {
                try {
                    String xml = DocTheme.read(xw);
                    String[] ff = DocTheme.fonts(xml);
                    theme = new Theme(DocTheme.colors(xml), ff[0], ff[1]);
                } catch (Exception ignore) { /* 테마가 없으면 화면이 기본 색 판을 쓴다 */ }
            }
        }
        return new View(doc.name(), doc.ext(), "excel", true, parts, theme);
    }

    /** 네 변의 굵기를 화면이 아는 테두리 이름으로 되돌린다 —
        예전에는 무엇을 넣었든 「모든 테두리(얇게)」로 뭉개졌다 */
    private static String borderKind(CellStyle cs) {
        int t = weight(cs.getBorderTop()), b = weight(cs.getBorderBottom());
        int l = weight(cs.getBorderLeft()), r = weight(cs.getBorderRight());
        boolean dbl = cs.getBorderBottom() == BorderStyle.DOUBLE;
        if (t == 0 && b == 0 && l == 0 && r == 0) return null;
        if (t > 0 && b > 0 && l > 0 && r > 0)
            return (t >= 2 && b >= 2 && l >= 2 && r >= 2) ? "thickOutside" : "all";
        if (t == 0 && l == 0 && r == 0) return dbl ? "doubleBottom" : b >= 2 ? "thickBottom" : "bottom";
        if (b == 0 && l == 0 && r == 0) return "top";
        if (t == 0 && b == 0 && r == 0) return "left";
        if (t == 0 && b == 0 && l == 0) return "right";
        if (l == 0 && r == 0 && t > 0 && b > 0)
            return dbl ? "topDoubleBottom" : b >= 2 ? "topThickBottom" : "topBottom";
        return "outside";
    }

    private static int weight(BorderStyle s) {
        return switch (s) {
            case NONE -> 0;
            case MEDIUM, THICK, MEDIUM_DASHED, MEDIUM_DASH_DOT, MEDIUM_DASH_DOT_DOT, DOUBLE -> 2;
            default -> 1;
        };
    }

    private Style styleOf(org.apache.poi.ss.usermodel.Cell cell) {
        CellStyle cs = cell.getCellStyle();
        if (cs == null) return null;
        Boolean bold = null, italic = null, under = null, wrap = null;
        Integer size = null;
        String color = null, font = null;
        try {
            Font f = cell.getSheet().getWorkbook().getFontAt(cs.getFontIndexAsInt());
            if (f != null) {
                if (f.getBold()) bold = true;
                if (f.getItalic()) italic = true;
                if (f.getUnderline() != Font.U_NONE) under = true;
                if (f.getFontHeightInPoints() != 11) size = (int) f.getFontHeightInPoints();
                font = f.getFontName();
                if (f instanceof XSSFFont xf && xf.getXSSFColor() != null) color = rgb(xf.getXSSFColor());
            }
        } catch (RuntimeException ignore) {
            // 글꼴을 못 읽어도 글자는 보여 준다
        }
        if (cs.getWrapText()) wrap = true;
        String fill = null;
        if (cs instanceof XSSFCellStyle xs && xs.getFillForegroundColorColor() != null
                && cs.getFillPattern() == FillPatternType.SOLID_FOREGROUND) {
            fill = rgb(xs.getFillForegroundXSSFColor());
        }
        String align = switch (cs.getAlignment()) {
            case CENTER -> "center"; case RIGHT -> "right"; case JUSTIFY -> "justify"; default -> null;
        };
        String valign = switch (cs.getVerticalAlignment()) {
            case CENTER -> "middle"; case BOTTOM -> "bottom"; default -> null;
        };
        String border = borderKind(cs);
        /* 들여쓰기·글자 방향도 읽는다 — 안 읽으면 다시 열 때 사라진다 */
        Integer indent = cs.getIndention() == 0 ? null : (int) cs.getIndention();
        Integer rot = cs.getRotation() == 0 ? null : (int) cs.getRotation();
        Boolean strike = null;
        try { if (cell.getSheet().getWorkbook().getFontAt(cs.getFontIndexAsInt()).getStrikeout()) strike = true; }
        catch (RuntimeException ignore) { /* 글꼴을 못 읽어도 글은 보여 준다 */ }
        if (bold == null && italic == null && under == null && size == null && color == null && font == null
                && fill == null && align == null && valign == null && wrap == null && border == null
                && indent == null && rot == null && strike == null) return null;
        String numFmt = cs.getDataFormatString();
        if (numFmt != null && numFmt.equals("General")) numFmt = null;
        return new Style(bold, italic, under, size, color, fill, align, valign, font, wrap, border, numFmt, indent, rot, strike);
    }

    private String rgb(XSSFColor c) {
        if (c == null) return null;
        byte[] b = c.getRGB();
        if (b == null || b.length < 3) return null;
        return String.format("#%02X%02X%02X", b[0] & 0xFF, b[1] & 0xFF, b[2] & 0xFF);
    }

    /**
     * 워드 문단 하나의 꾸밈을 읽는다.
     *
     * 글자 꾸밈은 첫 조각(run)만 본다. 워드는 한 문단을 여러 조각으로 쪼개 저장하는데,
     * 조각마다 다른 서식일 수 있어도 우리 화면은 문단을 한 줄로 다루기 때문이다.
     * 쓸 때도 같은 규칙이라({@code setPara}) 읽기와 쓰기가 어긋나지 않는다.
     *
     * 문단 꾸밈(정렬·줄 간격·들여쓰기·스타일)은 문단에서 바로 읽는다.
     */
    /**
     * 표 칸 안의 글자 조각 — 품은 문단을 줄바꿈으로 이어 하나로 준다.
     *
     * 화면은 칸을 조각(runs)으로 그린다. 첫 문단의 조각만 주면 둘째 줄부터는
     * 사람 눈에 아예 없는 것이 되고, 그 상태로 고쳐 저장하면 진짜로 사라진다.
     * {@link #cellText} 가 주는 글자와 한 글자도 어긋나면 안 된다.
     */
    private List<Run> cellRuns(XWPFTableCell c) {
        var out = new ArrayList<Run>();
        var ps = c.getParagraphs();
        for (int i = 0; i < ps.size(); i++) {
            // 빈 문단에는 조각이 하나도 없다 — 조각이 쌓였나로 끊으면 빈 첫 줄이 사라진다
            if (i > 0) out.add(new Run("\n", null, null, null, null, null,
                    null, null, null, null, null, null, null));
            out.addAll(wordRuns(ps.get(i)));
        }
        return out;
    }

    /** 문단 안의 글자 조각을 있는 그대로 읽는다 */
    private List<Run> wordRuns(XWPFParagraph p) {
        List<Run> out = new ArrayList<>();
        for (XWPFRun r : liveRuns(p)) {
            // runText 가 표시(각주·메모)는 빼고 글자만 준다 — paraText 와 똑같다.
            // 조각을 통째로 건너뛰면 표시와 글자가 한 조각에 든 줄의 글자가 사라진다.
            String t = runText(r);
            var hl = r.getTextHighlightColor();
            String highlight = hl == null || "none".equalsIgnoreCase(hl.toString()) ? null : hl.toString();
            var va = r.getVerticalAlignment();
            String vertAlign = va == null ? null
                    : "superscript".equals(va.toString()) ? "sup"
                    : "subscript".equals(va.toString()) ? "sub" : null;
            // 글자 간격. POI 가 1/20 pt 로 주므로 pt 로 돌린다
            Integer spacing = r.getCharacterSpacing() != 0 ? r.getCharacterSpacing() / 20 : null;
            // 문자 테두리·음영은 POI 가 안 읽어 주므로 XML 을 본다
            String rprXml = r.getCTR().getRPr() == null ? "" : r.getCTR().getRPr().toString();
            Boolean charBorder = rprXml.contains("<w:bdr") ? true : null;
            String charShade = null;
            var mShd = java.util.regex.Pattern.compile("<w:shd[^>]*w:fill=\"([0-9A-Fa-f]{6})\"").matcher(rprXml);
            if (mShd.find() && !"FFFFFF".equalsIgnoreCase(mShd.group(1))) charShade = "#" + mShd.group(1).toUpperCase();
            out.add(new Run(t,
                    r.isBold() ? true : null,
                    r.isItalic() ? true : null,
                    r.getUnderline() != UnderlinePatterns.NONE ? true : null,
                    r.isStrikeThrough() ? true : null,
                    r.getFontSize() > 0 ? r.getFontSize() : null,
                    r.getColor() == null || r.getColor().equalsIgnoreCase("auto") ? null : "#" + r.getColor(),
                    r.getFontFamily(),
                    highlight, vertAlign, charBorder, charShade, spacing));
        }
        return out;
    }

    /**
     * 문단에 적힌 글자만.
     *
     * POI 의 {@code getText()} 는 각주·미주가 달린 문단이면 「[footnoteRef:1] [1: 각주]」
     * 같은 표시까지 글자에 섞어 돌려준다. 그것을 화면에 보내면, 사람이 그 줄을
     * 손대지 않고 저장만 해도 표시가 본문 글자로 한 벌 더 박힌다 — 저장할 때마다 쌓인다.
     * 조각(run)에 실제로 적힌 글자만 이어 붙인다.
     */
    /**
     * 사람 눈에 보이는 조각만.
     *
     * 변경 추적을 켜 두고 고친 문서는 지운 글자를 버리지 않고 w:del 안에 담아 둔다.
     * 워드는 그것을 「지워진 말」로 긋고, 받아들이면 사라진다. 본문 글자로 읽어 주면
     * 지운 줄 알았던 말이 되살아나고, 저장하는 순간 진짜 본문이 되어 버린다.
     */
    private List<XWPFRun> liveRuns(XWPFParagraph p) {
        var out = new ArrayList<XWPFRun>();
        gatherRuns(p, p.getCTP(), out);
        return out;
    }

    /**
     * 문단에 적힌 차례대로 조각을 모은다.
     *
     * POI 의 조각 목록은 내용 컨트롤(w:sdt) 안의 조각을 빼놓는다 — 날짜 고르기나
     * 드롭다운이 다 그 모양이라, 빼놓으면 「작성일 2026-12-29 까지」 가
     * 화면에 「작성일  까지」 로 보이고, 사람이 날짜를 다시 치면 두 벌이 된다.
     * 지운 자국(w:del)과 옮겨 간 자리(w:moveFrom)는 글자가 아니므로 뺀다.
     */
    private void gatherRuns(XWPFParagraph p, org.apache.xmlbeans.XmlObject node, List<XWPFRun> out) {
        var c = node.newCursor();
        try {
            if (!c.toFirstChild()) return;
            do {
                var q = c.getName();
                String n = q == null ? "" : q.getLocalPart();
                var o = c.getObject();
                if ("r".equals(n)) {
                    if (o instanceof org.openxmlformats.schemas.wordprocessingml.x2006.main.CTR ctr) {
                        out.add(new XWPFRun(ctr, p));
                    }
                } else if ("del".equals(n) || "moveFrom".equals(n)) {
                    // 지운 글자 — 본문이 아니다
                } else if ("hyperlink".equals(n) || "ins".equals(n) || "moveTo".equals(n)
                        || "smartTag".equals(n) || "sdt".equals(n) || "sdtContent".equals(n)
                        || "fldSimple".equals(n) || "customXml".equals(n)
                        || "bdo".equals(n) || "dir".equals(n)) {
                    gatherRuns(p, o, out);
                }
            } while (c.toNextSibling());
        } finally { c.dispose(); }
    }

    /** 내용 컨트롤 안의 조각인가 — 값은 컨트롤이 들고 있으니 우리가 덮어쓰면 안 된다 */
    private boolean inSdt(XWPFRun r) {
        return "sdtContent".equals(parentName(r));
    }

    /** 글자를 덮어쓰면 안 되는 조각 — 링크 글자와 내용 컨트롤 값 */
    private boolean locked(XWPFRun r) {
        return inHyperlink(r) || inSdt(r);
    }

    /** 이 조각을 품고 있는 요소 이름 — w:p · w:hyperlink · w:del … */
    private String parentName(XWPFRun r) {
        var c = r.getCTR().newCursor();
        try {
            return c.toParent() && c.getName() != null ? c.getName().getLocalPart() : null;
        } finally { c.dispose(); }
    }

    private boolean inHyperlink(XWPFRun r) {
        return "hyperlink".equals(parentName(r));
    }

    /** 필드(쪽 번호·목차·상호참조) 안에 든 조각인가 — 워드가 스스로 채우는 자리다 */
    private boolean inField(XWPFRun r) {
        return "fldSimple".equals(parentName(r));
    }

    /** 메모를 가리키는 조각인가 — 지우면 메모가 고아가 되어 말풍선이 안 보인다 */
    private boolean isCommentRef(XWPFRun r) {
        return r.getCTR().sizeOfCommentReferenceArray() > 0;
    }

    /** 그림·도형·개체가 든 조각인가 — 글자가 아니라 「물건」이다 */
    private boolean hasObject(XWPFRun r) {
        var ctr = r.getCTR();
        return ctr.sizeOfDrawingArray() > 0 || ctr.sizeOfPictArray() > 0
                || ctr.sizeOfObjectArray() > 0 || !r.getEmbeddedPictures().isEmpty();
    }

    /** 각주·미주를 가리키는 조각인가 — 글자가 아니라 「표시」다 */
    private boolean isNoteRef(XWPFRun r) {
        var ctr = r.getCTR();
        return ctr.sizeOfFootnoteReferenceArray() > 0 || ctr.sizeOfEndnoteReferenceArray() > 0
                || ctr.sizeOfFootnoteRefArray() > 0 || ctr.sizeOfEndnoteRefArray() > 0;
    }

    /**
     * 조각에 「적힌 글자」만 — 줄바꿈은 \n, 탭은 \t 로.
     *
     * POI 의 {@code text()} 는 각주 표시를 「[footnoteRef:1]」 같은 글자로 섞어 준다.
     * 그렇다고 그런 조각을 통째로 건너뛰면, 한 조각에 표시와 글자가 같이 든 경우
     * 그 줄의 글자가 통째로 사라진다 — 워드에는 보이는데 우리 화면만 빈 줄이 된다.
     * 그래서 표시는 빼고 글자만 모은다.
     */
    private String runText(XWPFRun r) {
        var sb = new StringBuilder();
        var c = r.getCTR().newCursor();
        try {
            if (c.toFirstChild()) do {
                var qn = c.getName();
                String n = qn == null ? "" : qn.getLocalPart();
                if ("t".equals(n) || "delText".equals(n)) {
                    if ("t".equals(n)) sb.append(((org.openxmlformats.schemas.wordprocessingml.x2006.main.CTText)
                            c.getObject()).getStringValue());
                } else if ("tab".equals(n)) sb.append('\t');
                else if ("br".equals(n)) sb.append('\n');
            } while (c.toNextSibling());
        } finally {
            c.dispose();
        }
        return sb.toString();
    }

    /** 글자가 아니라 「표시·물건」이 든 조각인가 — 글자를 써 넣으면 안 되는 자리 */
    private boolean isMarker(XWPFRun r) {
        return isNoteRef(r) || isCommentRef(r) || hasObject(r) || inField(r) || inSdt(r);
    }

    private String paraText(XWPFParagraph p) {
        StringBuilder sb = new StringBuilder();
        // runText 가 표시(각주·메모)는 빼고 글자만 준다 — 조각을 통째로 건너뛰면
        // 표시와 글자가 한 조각에 든 줄의 글자가 사라진다
        for (XWPFRun r : liveRuns(p)) sb.append(runText(r));
        return sb.toString();
    }

    /**
     * 이 문단에 달린 각주·미주의 내용.
     *
     * 본문 글자에서는 표시를 뺐으니({@link #paraText}), 사람이 각주가 달렸는지
     * 알 길이 있어야 한다. 화면은 이것을 메모처럼 옆에 보여 준다 — 저장에는 안 쓴다.
     */
    /**
     * 머리글(또는 바닥글) 묶음에 적힌 글자.
     *
     * 쪽 번호 같은 필드는 글자가 아니라 표시라 빠진다 — 사람이 적은 글자만 돌려준다.
     */
    private String partText(XWPFHeaderFooter part) {
        if (part == null) return null;
        var sb = new StringBuilder();
        for (XWPFParagraph p : part.getParagraphs()) {
            if (sb.length() > 0) sb.append('\n');
            // 쪽 번호 같은 필드의 자리글자는 사람이 적은 글자가 아니다 —
            // 빼야 머리글을 고칠 때 번호가 글자로 굳지 않는다
            for (XWPFRun r : liveRuns(p)) {
                if (isNoteRef(r) || inField(r)) continue;
                String t = r.text();
                if (t != null) sb.append(t);
            }
        }
        String s = sb.toString().trim();
        /* 공문 양식은 머리글에 표(문서번호·시행일)를 둔다. 안 보여 주면
           사람은 머리글이 비어 있는 줄 안다. 뒤에 붙여 보여 주되,
           고쳐 쓸 때는 이 부분을 떼어 내고 쓴다({@link #partTableText}). */
        String tbl = partTableText(part);
        if (tbl != null) s = s.isEmpty() ? tbl : s + "\n" + tbl;
        return s.isEmpty() ? null : s;
    }

    /**
     * 화면에 보여 줄 머리글(바닥글) 글자 — 보통 것 뒤에 첫 쪽·짝수 쪽 것까지 붙인다.
     *
     * 보통 것만 보여 주면, 첫 쪽 머리글에 적어 둔 「대외비」 같은 말을
     * 사람이 우리 화면에서는 끝내 볼 수 없다.
     * 고쳐 쓸 때는 붙인 부분을 떼어 낸다({@link #extraPartsText}).
     */
    private String shownPart(XWPFDocument d, boolean header) {
        String main = partText(mainPart(d, header));
        String extra = extraPartsText(d, header);
        if (main == null) return extra;
        return extra == null ? main : main + "\n" + extra;
    }

    /** 보통 것 말고 다른 쪽(첫 쪽·짝수 쪽) 머리글·바닥글 글자. 없으면 null */
    private String extraPartsText(XWPFDocument d, boolean header) {
        var main = mainPart(d, header);
        var list = header ? d.getHeaderList() : d.getFooterList();
        if (list == null) return null;
        var sb = new StringBuilder();
        for (XWPFHeaderFooter part : list) {
            if (part == main) continue;
            String t = partText(part);
            if (t == null) continue;
            if (sb.length() > 0) sb.append('\n');
            sb.append(t);
        }
        return sb.length() == 0 ? null : sb.toString();
    }

    /** 머리글·바닥글에 든 표의 글자. 없으면 null */
    private String partTableText(XWPFHeaderFooter part) {
        if (part == null) return null;
        var sb = new StringBuilder();
        for (XWPFTable t : part.getTables()) {
            for (XWPFTableRow row : t.getRows()) {
                var line = new StringBuilder();
                for (XWPFTableCell c : row.getTableCells()) {
                    if (line.length() > 0) line.append('\t');
                    line.append(cellText(c).replace("\n", " ").trim());
                }
                if (sb.length() > 0) sb.append('\n');
                sb.append(line);
            }
        }
        String s = sb.toString().trim();
        return s.isEmpty() ? null : s;
    }

    /**
     * 화면이 보여 주고 또 고쳐 쓰는 머리글(바닥글) 한 자리.
     *
     * 문서에는 머리글이 셋까지 있다 — 첫 쪽용·짝수 쪽용·보통. POI 가 주는 목록의
     * 첫 번째는 그중 아무거나다. 보여 주는 것과 고쳐 쓰는 것이 어긋나면,
     * 사람은 첫 쪽 머리글을 보고 고쳤는데 보통 머리글이 바뀐다.
     * 둘 다 이 자리를 쓴다 — 보통 것, 없으면 있는 것 중 첫 번째.
     */
    private XWPFHeaderFooter mainPart(XWPFDocument d, boolean header) {
        var policy = d.getHeaderFooterPolicy();
        if (policy != null) {
            var def = header ? (XWPFHeaderFooter) policy.getDefaultHeader()
                    : (XWPFHeaderFooter) policy.getDefaultFooter();
            if (def != null) return def;
        }
        var list = header ? d.getHeaderList() : d.getFooterList();
        return list == null || list.isEmpty() ? null : list.get(0);
    }

    /**
     * 이 줄에 달린 각주·미주·메모의 글, 그리고 수식.
     *
     * 각주와 미주를 한 묶음으로 세면, 둘이 같은 줄에 달렸을 때 한쪽을
     * 다른 쪽 목록에서 찾다가 못 찾고 통째로 흘린다 — 적어 둔 각주가 사라진다.
     * 메모 글도 여기서 보여 준다. 저장에는 쓰지 않는다.
     */
    private String noteText(XWPFDocument d, XWPFParagraph p) {
        var foot = new ArrayList<java.math.BigInteger>();
        var end = new ArrayList<java.math.BigInteger>();
        var memo = new ArrayList<java.math.BigInteger>();
        for (XWPFRun r : liveRuns(p)) {
            var ctr = r.getCTR();
            for (var fr : ctr.getFootnoteReferenceList()) foot.add(fr.getId());
            for (var er : ctr.getEndnoteReferenceList()) end.add(er.getId());
            for (var cr : ctr.getCommentReferenceList()) memo.add(cr.getId());
        }
        var sb = new StringBuilder();
        for (var id : foot) add(sb, "각주: " + findNote(d.getFootnotes(), id));
        for (var id : end) add(sb, "미주: " + findNote(d.getEndnotes(), id));
        for (var id : memo) add(sb, "메모: " + findComment(d, id));
        String math = mathText(p);
        if (math != null) add(sb, math);
        return sb.length() == 0 ? null : sb.toString();
    }

    private void add(StringBuilder sb, String s) {
        if (s == null || s.isBlank()) return;
        if (sb.length() > 0) sb.append(" / ");
        sb.append(s.trim());
    }

    /** 번호로 각주(미주)를 찾아 글자로. 속에 든 표까지 읽는다 */
    private String findNote(List<? extends XWPFAbstractFootnoteEndnote> notes,
                            java.math.BigInteger id) {
        if (notes == null) return "";
        for (var note : notes) {
            if (!id.equals(note.getCTFtnEdn().getId())) continue;
            var txt = new StringBuilder();
            for (var el : note.getBodyElements()) {
                if (el instanceof XWPFParagraph np) txt.append(paraText(np)).append(' ');
                else if (el instanceof XWPFTable tb) {
                    for (XWPFTableRow row : tb.getRows())
                        for (XWPFTableCell c : row.getTableCells())
                            txt.append(cellText(c).replace('\n', ' ')).append(' ');
                }
            }
            return txt.toString().trim();
        }
        return "";
    }

    /** 번호로 메모를 찾아 글자로 */
    private String findComment(XWPFDocument d, java.math.BigInteger id) {
        try {
            var list = d.getComments();
            if (list == null) return "";
            for (var cm : list) {
                if (!String.valueOf(id).equals(String.valueOf(cm.getId()))) continue;
                String t = cm.getText();
                return t == null ? "" : t.trim();
            }
        } catch (Exception ignore) {
            // 메모가 없는 문서 — 조용히 넘어간다
        }
        return "";
    }

    /**
     * 문단에 든 수식을 글자로. 없으면 null.
     *
     * 수식은 조각(w:r)이 아니라 문단의 딴 식구(m:oMath)라, 글자만 읽으면
     * 자리가 통째로 빈다 — 사람이 「식  끝」 을 보고 수식이 지워진 줄 안다.
     * 본문 글자에 섞지 않고 따로 보여 준다. 섞으면 그 줄을 고칠 때
     * 수식이 평범한 글자로 한 벌 더 적혀 두 번 나온다.
     */
    private String mathText(XWPFParagraph p) {
        var sb = new StringBuilder();
        var c = p.getCTP().newCursor();
        try {
            c.selectPath("declare namespace m='"
                    + "http://schemas.openxmlformats.org/officeDocument/2006/math"
                    + "' .//m:t");
            while (c.toNextSelection()) {
                String t = c.getTextValue();
                if (t != null) sb.append(t);
            }
        } finally { c.dispose(); }
        return sb.length() == 0 ? null : "수식: " + sb;
    }

    private Style wordStyle(XWPFParagraph p) {
        Boolean bold = null, italic = null, under = null, strike = null;
        Integer size = null;
        String color = null, font = null, highlight = null, vertAlign = null;
        if (!p.getRuns().isEmpty()) {
            XWPFRun r = p.getRuns().get(0);
            if (r.isBold()) bold = true;
            if (r.isItalic()) italic = true;
            if (r.getUnderline() != UnderlinePatterns.NONE) under = true;
            if (r.isStrikeThrough()) strike = true;
            if (r.getFontSize() > 0) size = r.getFontSize();
            if (r.getColor() != null && !r.getColor().equalsIgnoreCase("auto")) color = "#" + r.getColor();
            if (r.getFontFamily() != null) font = r.getFontFamily();
            var hl = r.getTextHighlightColor();
            if (hl != null && !"none".equalsIgnoreCase(hl.toString())) highlight = hl.toString();
            var va = r.getVerticalAlignment();
            if (va != null) {
                if ("superscript".equals(va.toString())) vertAlign = "sup";
                else if ("subscript".equals(va.toString())) vertAlign = "sub";
            }
        }

        String align = p.getAlignment() == null ? null : switch (p.getAlignment()) {
            case CENTER -> "center"; case RIGHT -> "right"; case BOTH -> "justify";
            case DISTRIBUTE -> "distribute"; default -> null;
        };
        Integer indent = p.getIndentationLeft() > 0 ? p.getIndentationLeft() / TWIP_PER_LEVEL : null;
        Integer indentRight = p.getIndentationRight() > 0 ? p.getIndentationRight() / TWIP_PER_LEVEL : null;
        Double lineSpacing = null;
        Integer before = null, after = null;
        try {
            var pr = p.getCTP().getPPr();
            if (pr != null && pr.isSetSpacing()) {
                var sp = pr.getSpacing();
                // line 은 1/240 줄 단위다. 240 이 한 줄, 360 이 1.5 줄
                if (sp.isSetLine()) lineSpacing = Math.round(
                        Double.parseDouble(sp.getLine().toString()) / 240.0 * 100) / 100.0;
                if (sp.isSetBefore()) before = Integer.parseInt(sp.getBefore().toString()) / 20;
                if (sp.isSetAfter()) after = Integer.parseInt(sp.getAfter().toString()) / 20;
            }
        } catch (Exception ignore) {
            // 간격이 안 적힌 문단은 워드 기본값을 쓴다 — 우리가 지어내지 않는다
        }
        String styleName = p.getStyleID();
        Boolean pageBreak = p.isPageBreak() ? true : null;
        String shade = null, paraBorder = null;
        var ppr = p.getCTP().getPPr();
        if (ppr != null) {
            if (ppr.isSetShd() && ppr.getShd().getFill() != null) {
                // 색은 글자로 올 때도 있고 바이트 셋으로 올 때도 있다 — 둘 다 받는다
                Object raw = ppr.getShd().getFill();
                String f = raw instanceof byte[] bs && bs.length >= 3
                        ? String.format("%02X%02X%02X", bs[0] & 0xFF, bs[1] & 0xFF, bs[2] & 0xFF)
                        : String.valueOf(raw);
                if (!"auto".equalsIgnoreCase(f) && !"FFFFFF".equalsIgnoreCase(f)) shade = "#" + f;
            }
            if (ppr.isSetPBdr()) {
                var b = ppr.getPBdr();
                paraBorder = (b.isSetTop() ? "t" : "") + (b.isSetBottom() ? "b" : "")
                        + (b.isSetLeft() ? "l" : "") + (b.isSetRight() ? "r" : "");
                if (paraBorder.isEmpty()) paraBorder = null;
            }
        }

        String listFmt = null, listText = null;
        if (p.getNumID() != null && p.getDocument().getNumbering() != null) {
            var num = p.getDocument().getNumbering().getNum(p.getNumID());
            if (num != null) {
                var abs = p.getDocument().getNumbering()
                        .getAbstractNum(num.getCTNum().getAbstractNumId().getVal());
                if (abs != null && abs.getCTAbstractNum().sizeOfLvlArray() > 0) {
                    var lvl = abs.getCTAbstractNum().getLvlArray(0);
                    if (lvl.isSetNumFmt()) listFmt = lvl.getNumFmt().getVal().toString();
                    if (lvl.isSetLvlText()) listText = lvl.getLvlText().getVal();
                }
            }
        }

        if (bold == null && italic == null && under == null && strike == null && size == null
                && color == null && font == null && highlight == null && vertAlign == null
                && align == null && indent == null && indentRight == null && lineSpacing == null
                && before == null && after == null && styleName == null && listFmt == null
                && pageBreak == null && shade == null && paraBorder == null) {
            return null;
        }
        return new Style(bold, italic, under, size, color, null, align, null, font, null, null, null,
                indent, null, strike, highlight, vertAlign, lineSpacing, before, after, styleName,
                listFmt, listText, indentRight, pageBreak, shade, paraBorder);
    }

    /**
     * 표 칸의 세로 맞춤.
     *
     * POI 의 {@code setVerticalAlignment} 를 쓰지 않는다. 그 메서드는 이미 적힌 값을
     * 바꾸는 대신 하나를 더 붙여서, 원래 「가운데」 이던 칸을 「아래」 로 고쳐도
     * 다시 읽으면 가운데로 나온다. 적힌 것이 있으면 그 값을 고친다.
     */
    private void setCellValign(XWPFTableCell cell, String how) {
        var tcPr = cell.getCTTc().isSetTcPr() ? cell.getCTTc().getTcPr() : cell.getCTTc().addNewTcPr();
        var vj = tcPr.isSetVAlign() ? tcPr.getVAlign() : tcPr.addNewVAlign();
        vj.setVal(switch (how) {
            case "top" -> org.openxmlformats.schemas.wordprocessingml.x2006.main.STVerticalJc.TOP;
            case "bottom" -> org.openxmlformats.schemas.wordprocessingml.x2006.main.STVerticalJc.BOTTOM;
            default -> org.openxmlformats.schemas.wordprocessingml.x2006.main.STVerticalJc.CENTER;
        });
    }

    /** 꾸밈에 세로 맞춤만 끼워 넣는다. 다른 칸은 그대로 둔다 */
    private Style withValign(Style st, String valign) {
        if (st == null) {
            return new Style(null, null, null, null, null, null, null, valign,
                    null, null, null, null, null, null, null);
        }
        return new Style(st.bold(), st.italic(), st.underline(), st.size(), st.color(), st.fill(),
                st.align(), valign, st.font(), st.wrap(), st.border(), st.numFmt(),
                st.indent(), st.rotate(), st.strike(), st.highlight(), st.vertAlign(),
                st.lineSpacing(), st.spaceBefore(), st.spaceAfter(), st.styleName(),
                st.listFmt(), st.listText(), st.indentRight(), st.pageBreakBefore(),
                st.shade(), st.paraBorder());
    }

    private View word(DocStore.Doc doc) throws IOException {
        List<Cell> cells = new ArrayList<>();
        String head = null, foot = null;
        try (InputStream in = Files.newInputStream(doc.path()); XWPFDocument d = new XWPFDocument(in)) {
            // 표 뒤에 빠진 문단을 먼저 채운다 — 워드가 제 손으로 끼워 넣는 줄이라,
            // 안 채우면 화면 줄 수가 워드와 하나씩 어긋난다. 파일은 건드리지 않는다.
            closeTables(d);
            // 본문에 적힌 차례대로 읽는다.
            //
            // 문단을 다 읽고 표를 읽으면 「문단 · 표 · 문단」 인 문서가 화면에서
            // 「문단 · 문단 · 표」 로 뒤바뀐다. 자리(p:0, t:0:1:2)는 그대로 두어
            // 저장할 때 찾아가는 길이 어긋나지 않게 한다.
            int i = 0, t = 0, sd = 0;
            for (var el : d.getBodyElements()) {
                if (el instanceof XWPFParagraph para) {
                    int pi = i++;
                    cells.add(new Cell("p:" + pi, paraText(para), null, wordStyle(para), 1, 1,
                            null, null, noteText(d, para), null, wordRuns(para)));
                    /* 이 줄에 텍스트 상자가 달려 있으면 그 속의 글도 같이 보낸다.
                       안 보내면 상자에 적힌 글이 화면에 아예 없어, 우리가 넣은 상자조차
                       넣은 뒤로는 글을 고칠 수 없다. */
                    var boxes = boxParas(para);
                    for (int b = 0; b < boxes.size(); b++) {
                        XWPFParagraph bp = boxes.get(b);
                        cells.add(new Cell("b:" + pi + ":" + b, paraText(bp), null, wordStyle(bp), 1, 1,
                                null, null, null, null, wordRuns(bp)));
                    }
                } else if (el instanceof XWPFSDT) {
                    /* 내용 컨트롤(제목·날짜·결재란 자리) 안의 문단.
                       POI 의 문단 목록에는 안 들어 있어, 안 담으면 사람 눈에 아예 없는 글이 된다. */
                    var inner = sdtParas(d, sd);
                    for (int j = 0; j < inner.size(); j++) {
                        XWPFParagraph sp = inner.get(j);
                        cells.add(new Cell("d:" + sd + ":" + j, paraText(sp), null, wordStyle(sp), 1, 1,
                                null, null, noteText(d, sp), null, wordRuns(sp)));
                    }
                    sd++;
                } else if (el instanceof XWPFTable tbl) {
                    for (int r = 0; r < tbl.getNumberOfRows(); r++) {
                        XWPFTableRow row = tbl.getRow(r);
                        for (int c = 0; c < row.getTableCells().size(); c++) {
                            addCellTo(cells, row.getCell(c), "t:" + t + ":" + r + ":" + c);
                        }
                    }
                    t++;
                }
            }
            /* 머리글·바닥글에 적힌 글자도 같이 보낸다.
               화면이 지금 뭐라 적혀 있는지 보여 주지 못하면, 사람이 확인하려고 열었다가
               그대로 확인만 눌러도 머리글이 지워진다. */
            head = shownPart(d, true);
            foot = shownPart(d, false);
        }
        return new View(doc.name(), doc.ext(), "word", true,
                List.of(new Part("본문", "lines", cells.size(), 1, List.of(), cells, List.of(), List.of(), List.of(), List.of(), List.of(), List.of(), null)),
                null, null, head, foot);
    }

    /** 노트 슬라이드에서 말 적는 자리 하나 */
    private static XSLFTextShape notesBody(XSLFNotes n) {
        if (n == null) return null;
        for (var ph : n.getPlaceholders())
            if (ph.getTextType() == org.apache.poi.sl.usermodel.Placeholder.BODY) return ph;
        return n.getPlaceholder(1) != null ? n.getPlaceholder(1) : n.getPlaceholder(0);
    }

    /** 발표자 노트 글자. 없으면 null */
    private static String notesOf(XSLFSlide slide) {
        try {
            var body = notesBody(slide.getNotes());
            if (body == null) return null;
            String t = body.getText();
            return t == null || t.isBlank() ? null : t;
        } catch (Exception e) { return null; }
    }

    /** 화면이 쓰는 도형 이름 → POI 의 ShapeType. 모르면 네모 */
    private static final Map<String, org.apache.poi.sl.usermodel.ShapeType> ART = Map.ofEntries(
            Map.entry("rect", org.apache.poi.sl.usermodel.ShapeType.RECT),
            Map.entry("round", org.apache.poi.sl.usermodel.ShapeType.ROUND_RECT),
            Map.entry("oval", org.apache.poi.sl.usermodel.ShapeType.ELLIPSE),
            Map.entry("tri", org.apache.poi.sl.usermodel.ShapeType.TRIANGLE),
            Map.entry("diamond", org.apache.poi.sl.usermodel.ShapeType.DIAMOND),
            Map.entry("hex", org.apache.poi.sl.usermodel.ShapeType.HEXAGON),
            Map.entry("arrow", org.apache.poi.sl.usermodel.ShapeType.RIGHT_ARROW),
            Map.entry("arrowDown", org.apache.poi.sl.usermodel.ShapeType.DOWN_ARROW),
            Map.entry("plus", org.apache.poi.sl.usermodel.ShapeType.MATH_PLUS),
            Map.entry("flowProc", org.apache.poi.sl.usermodel.ShapeType.FLOW_CHART_PROCESS),
            Map.entry("flowDec", org.apache.poi.sl.usermodel.ShapeType.FLOW_CHART_DECISION),
            Map.entry("star5", org.apache.poi.sl.usermodel.ShapeType.STAR_5),
            Map.entry("callout", org.apache.poi.sl.usermodel.ShapeType.WEDGE_RECT_CALLOUT),
            Map.entry("line", org.apache.poi.sl.usermodel.ShapeType.LINE),
            Map.entry("lineArrow", org.apache.poi.sl.usermodel.ShapeType.STRAIGHT_CONNECTOR_1));

    private static org.apache.poi.sl.usermodel.ShapeType poiShape(String name) {
        var hit = name == null ? null : ART.get(name);
        return hit == null ? org.apache.poi.sl.usermodel.ShapeType.RECT : hit;
    }

    /** POI 의 ShapeType → 화면이 쓰는 이름. 네모 글상자면 null(그냥 글상자로 본다) */
    private static String artOf(org.apache.poi.sl.usermodel.ShapeType t) {
        if (t == null) return null;
        for (var e : ART.entrySet()) if (e.getValue() == t) return e.getKey();
        return "rect";
    }

    /** 「#RRGGBB」를 색으로 — 비었거나 「none」이면 null(색 없음) */
    private static java.awt.Color awtOf(String v) {
        if (v == null) return null;
        String hex = v.replace("#", "").trim();
        if (hex.isEmpty() || v.equalsIgnoreCase("none") || hex.length() != 6) return null;
        try { return new java.awt.Color(Integer.parseInt(hex, 16)); } catch (Exception e) { return null; }
    }

    /** java.awt.Color 를 #rrggbb 로 */
    private static String hexOf(java.awt.Color c) {
        if (c == null) return null;
        return String.format("#%02x%02x%02x", c.getRed(), c.getGreen(), c.getBlue());
    }

    /** 글자색을 #rrggbb 로. 단색이 아니거나 못 읽으면 null */
    private static String hexOf(org.apache.poi.sl.usermodel.PaintStyle ps) {
        if (!(ps instanceof org.apache.poi.sl.usermodel.PaintStyle.SolidPaint sp)) return null;
        java.awt.Color c = sp.getSolidColor() == null ? null : sp.getSolidColor().getColor();
        if (c == null) return null;
        return String.format("#%02x%02x%02x", c.getRed(), c.getGreen(), c.getBlue());
    }

    /** 글상자도 그림도 아닌 것의 이름 — 화면에 자리만 보여 줄 때 쓴다 */
    private static String shapeName(XSLFShape sh) {
        if (sh instanceof XSLFTable) return "표";
        if (sh instanceof XSLFGraphicFrame) return "차트·그림 틀";
        if (sh instanceof XSLFGroupShape) return "묶은 도형";
        if (sh instanceof XSLFConnectorShape) return "연결선";
        return "도형";
    }

    private View slides(DocStore.Doc doc) throws IOException {
        List<Part> parts = new ArrayList<>();
        double ratio;
        try (InputStream in = Files.newInputStream(doc.path()); XMLSlideShow ppt = new XMLSlideShow(in)) {
            double pw = Math.max(1, ppt.getPageSize().getWidth());
            double ph = Math.max(1, ppt.getPageSize().getHeight());
            ratio = pw / ph;
            int s = 0;
            var transNm = transNames(ppt);
            for (XSLFSlide slide : ppt.getSlides()) {
                List<Cell> cells = new ArrayList<>();
                int i = 0;
                for (XSLFShape sh : slide.getShapes()) {
                    Box box = null;
                    if (sh instanceof org.apache.poi.sl.usermodel.PlaceableShape<?, ?> ps2) {
                        var r = ps2.getAnchor();
                        if (r != null) box = new Box(r.getX() / pw * 100, r.getY() / ph * 100,
                                r.getWidth() / pw * 100, r.getHeight() / ph * 100);
                    }
                    if (sh instanceof XSLFTextShape ts) {
                        Boolean bold = null, italic = null, under = null, strike = null;
                        Integer size = null, spacing = null; String align = null; String color = null; String font = null;
                        String hilite = null; Integer indent = null; Boolean vert = null; Double lineSp = null;
                        var tps = ts.getTextParagraphs();
                        if (!tps.isEmpty() && !tps.get(0).getTextRuns().isEmpty()) {
                            var tr = tps.get(0).getTextRuns().get(0);
                            if (Boolean.TRUE.equals(tr.isBold())) bold = true;
                            if (Boolean.TRUE.equals(tr.isItalic())) italic = true;
                            if (Boolean.TRUE.equals(tr.isUnderlined())) under = true;
                            if (tr.getFontSize() != null) size = (int) (double) tr.getFontSize();
                            font = tr.getFontFamily();
                            color = hexOf(tr.getFontColor());
                            double sp = tr.getCharacterSpacing();
                            if (sp != 0) spacing = (int) Math.round(sp);
                            if (Boolean.TRUE.equals(tr.isStrikethrough())) strike = true;
                            hilite = readHighlight(tr);
                            if (tps.get(0).getIndentLevel() > 0) indent = tps.get(0).getIndentLevel();
                            /* 줄 간격 — 퍼센트로 들어 있다. 음수는 점(pt) 고정이라 건너뛴다 */
                            Double ls = tps.get(0).getLineSpacing();
                            if (ls != null && ls > 0 && Math.abs(ls - 100) > 0.5) lineSp = ls / 100;
                            if (tps.get(0).getTextAlign() != null) align = switch (tps.get(0).getTextAlign()) {
                                case CENTER -> "center"; case RIGHT -> "right";
                                case JUSTIFY -> "justify"; case DIST -> "dist"; default -> null;
                            };
                        }
                        String fill = null, art = null, edge = null;
                        Integer cols = null;
                        try {
                            var xml = ts.getXmlObject();
                            var tx = xml.getClass().getMethod("getTxBody").invoke(xml);
                            var bp = tx.getClass().getMethod("getBodyPr").invoke(tx);
                            if (bp != null) {
                                Object nc = bp.getClass().getMethod("getNumCol").invoke(bp);
                                if (nc instanceof Integer n2 && n2 > 1) cols = n2;
                            }
                        } catch (Exception ignore) { /* 단을 못 읽는 도형도 있다 */ }
                        if (ts instanceof XSLFAutoShape auto) {
                            fill = hexOf(auto.getFillColor());
                            /* 윤곽선 색 — 선이 없으면 null */
                            try { edge = hexOf(auto.getLineColor()); } catch (Exception ignore) { }
                            var tp2 = auto.getShapeType();
                            /* 네모·글상자는 그냥 글상자로 다룬다 — 그래야 여태 쓰던 자료가 그대로 열린다 */
                            if (tp2 != null && tp2 != org.apache.poi.sl.usermodel.ShapeType.RECT
                                    && tp2 != org.apache.poi.sl.usermodel.ShapeType.TEXT_BOX) art = artOf(tp2);
                        }
                        if (ts.getTextDirection() == org.apache.poi.sl.usermodel.TextShape.TextDirection.VERTICAL
                                || ts.getTextDirection() == org.apache.poi.sl.usermodel.TextShape.TextDirection.VERTICAL_270) vert = true;
                        String valign = switch (ts.getVerticalAlignment()) {
                            case MIDDLE -> "middle"; case BOTTOM -> "bottom"; default -> null;
                        };
                        boolean plain = bold == null && italic == null && under == null && fill == null
                                && size == null && align == null && color == null && font == null && valign == null
                                && spacing == null && strike == null && hilite == null && indent == null && vert == null
                                && edge == null && lineSp == null;
                        cells.add(new Cell("s:" + s + ":" + i, ts.getText(), null,
                                plain ? null
                                        : new Style(bold, italic, under, size, color, fill, align, valign, font,
                                                null, null, null, indent, null, strike, hilite, null, lineSp, null, null, null,
                                                null, null, null, null, null, null, spacing, cols, vert, edge),
                                1, 1, box, null, null, null, null, art == null ? "text" : "art", art));
                    } else if (sh instanceof XSLFTable tbl) {
                        StringBuilder sb = new StringBuilder();
                        for (var row : tbl.getRows()) {
                            if (sb.length() > 0) sb.append("\n");
                            boolean first = true;
                            for (var td : row.getCells()) {
                                if (!first) sb.append("\t");
                                sb.append(td.getText() == null ? "" : td.getText().replace("\n", " "));
                                first = false;
                            }
                        }
                        cells.add(new Cell("s:" + s + ":" + i, sb.toString(), null, null, 1, 1, box,
                                null, null, null, null, "table", null));
                    } else if (sh instanceof XSLFPictureShape ps) {
                        /* 그림은 화면에 그대로 보여 준다. 안 그러면 열었을 때 슬라이드가 텅 빈다 */
                        String src = null;
                        try {
                            var d = ps.getPictureData();
                            src = "data:" + d.getContentType() + ";base64,"
                                    + Base64.getEncoder().encodeToString(d.getData());
                        } catch (Exception ignore) { }
                        cells.add(new Cell("s:" + s + ":" + i, "", null, null, 1, 1, box,
                                null, null, null, null, "pic", src));
                    } else if (box != null) {
                        /* 표·차트·선 같은 것 — 자리만 잡아 둔다 */
                        cells.add(new Cell("s:" + s + ":" + i, shapeName(sh), null, null, 1, 1, box,
                                null, null, null, null, "other", null));
                    }
                    i++;
                }
                parts.add(new Part((s + 1) + "번 슬라이드", "slide", cells.size(), 1, List.of(), cells,
                        List.of(), List.of(), List.of(), List.of(), List.of(), List.of(), null, shownOf(slide), notesOf(slide),
                        withTiming(transNm.containsKey(s) ? transNm.get(s) : transOf(slide), slide),
                        animsOf(ppt, s, slide), bgOf(slide)));
                s++;
            }
        }
        return new View(doc.name(), doc.ext(), "slides", true, parts, null, ratio);
    }

    private View plain(DocStore.Doc doc) throws IOException {
        String body = Files.readString(doc.path(), StandardCharsets.UTF_8);
        return new View(doc.name(), doc.ext(), "text", true,
                List.of(new Part("내용", "text", 1, 1, List.of(), List.of(new Cell("all", body, null, null, 1, 1, null, null, null)), List.of(), List.of(), List.of(), List.of(), List.of(), List.of(), null)), null);
    }

    // ───────────────────────────────── 쓰기

    /** 행·열을 넣고 빼거나 칸을 합치는 지시 */
    public record Op(int sheet, String op, int row, int col, int rows, int cols,
                     String text, Double num, Boolean flag,
                     Double x, Double y, Double w, Double h) {}

    /** 바뀐 것만 받는다. 글자는 changes, 꾸밈은 styles, 행·열은 ops */
    public int write(DocStore.Doc doc, Map<String, String> changes,
                     Map<String, Map<String, Object>> styles, List<Op> ops) {
        return write(doc, changes, styles, ops, null);
    }

    /** runs 는 문단 안의 글자 조각. 워드에서만 쓴다 */
    public int write(DocStore.Doc doc, Map<String, String> changes,
                     Map<String, Map<String, Object>> styles, List<Op> ops,
                     Map<String, List<Map<String, Object>>> runs) {
        int n = (changes == null ? 0 : changes.size()) + (styles == null ? 0 : styles.size())
                + (ops == null ? 0 : ops.size()) + (runs == null ? 0 : runs.size());
        if (n == 0) return 0;
        try {
            switch (doc.ext()) {
                case "xlsx", "xlsm" -> writeExcel(doc.path(), changes, styles, ops);
                case "docx" -> writeWord(doc.path(), changes, styles, ops, runs);
                case "pptx" -> writeSlides(doc.path(), changes, styles, ops);
                case "txt", "csv", "md", "json", "xml", "log" ->
                        Files.writeString(doc.path(), changes == null ? "" : changes.getOrDefault("all", ""), StandardCharsets.UTF_8);
                default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "고칠 수 없는 형식입니다.");
            }
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "저장하지 못했습니다: " + e.getMessage());
        }
        return n;
    }

    /** 칸 내용을 읽어서 일하는 지시 — 글자를 다 넣은 뒤에 돌린다 */
    private static boolean isLateOp(Op o) {
        return switch (o.op()) {
            case "pivot", "autoOutline", "autoFit", "autoFitRow" -> true;
            default -> false;
        };
    }

    private void writeExcel(Path path, Map<String, String> changes,
                            Map<String, Map<String, Object>> styles, List<Op> ops) throws IOException {
        Workbook wb;
        try (InputStream in = Files.newInputStream(path)) {
            wb = WorkbookFactory.create(in);
        }
        try (wb) {
            // 행·열을 먼저 손본다. 그래야 그 뒤의 글자·꾸밈이 옮겨진 자리에 들어간다
            if (ops != null) for (Op o : ops) {
                if (!isSheetAction(o) && !isLateOp(o)) shape(wb, o);
            }
            if (changes != null) {
                for (var e : changes.entrySet()) {
                    org.apache.poi.ss.usermodel.Cell cell = cellAt(wb, e.getKey());
                    if (cell != null) put(cell, e.getValue());
                }
            }
            if (styles != null) {
                // 같은 꾸밈은 하나만 만들어 돌려쓴다. 엑셀은 꾸밈 개수에 한계가 있다
                Map<String, CellStyle> made = new HashMap<>();
                for (var e : styles.entrySet()) {
                    org.apache.poi.ss.usermodel.Cell cell = cellAt(wb, e.getKey());
                    if (cell != null) {
                        if (e.getValue().get("ruby") instanceof String ruby) writeRuby(cell, ruby);
                        if (e.getValue().keySet().stream().anyMatch(key -> !"ruby".equals(key))) dress(wb, cell, e.getValue(), made);
                    }
                }
            }
            /* 칸 내용을 읽어서 일하는 지시는 글자를 다 넣은 뒤에 돌려야 한다.
               먼저 돌리면 아직 안 적힌 표를 읽어 빈 결과가 나온다 */
            if (ops != null) for (Op o : ops) {
                if (isLateOp(o)) shape(wb, o);
            }
            if (ops != null) {
                List<Sheet> originalOrder = new ArrayList<>();
                for (Sheet sheet : wb) originalOrder.add(sheet);
                for (Op op : ops) {
                    if (!isSheetAction(op) || op.sheet() < 0 || op.sheet() >= originalOrder.size()) continue;
                    Sheet source = originalOrder.get(op.sheet());
                    int index = wb.getSheetIndex(source);
                    if (index < 0) continue;
                    if ("deleteSheet".equals(op.op())) {
                        if (canHideSheet(wb, index)) wb.removeSheetAt(index);
                        continue;
                    }
                    if ("hideSheet".equals(op.op())) {
                        if (canHideSheet(wb, index)) {
                            if (wb.getActiveSheetIndex() == index) {
                                for (int i = 0; i < wb.getNumberOfSheets(); i++) {
                                    if (i != index && wb.getSheetVisibility(i) == SheetVisibility.VISIBLE) {
                                        wb.setActiveSheet(i);
                                        break;
                                    }
                                }
                            }
                            wb.setSheetVisibility(index, SheetVisibility.HIDDEN);
                        }
                        continue;
                    }
                    if ("unhideSheet".equals(op.op())) {
                        if (wb.getSheetVisibility(index) == SheetVisibility.HIDDEN)
                            wb.setSheetVisibility(index, SheetVisibility.VISIBLE);
                        continue;
                    }
                    boolean copy = Boolean.TRUE.equals(op.flag());
                    int destination = wb.getNumberOfSheets() - (copy ? 0 : 1);
                    if (op.row() >= 0 && op.row() < originalOrder.size()) {
                        int target = wb.getSheetIndex(originalOrder.get(op.row()));
                        if (target >= 0) destination = target - (index < target && !copy ? 1 : 0);
                    }
                    if (copy) source = wb.cloneSheet(index);
                    wb.setSheetOrder(source.getSheetName(), Math.max(0, destination));
                }
            }
            try {
                wb.getCreationHelper().createFormulaEvaluator().evaluateAll();
            } catch (RuntimeException ignore) {
                // 계산기가 모르는 함수가 섞이면 넘어간다 — 엑셀이 열 때 다시 계산한다
            }
            Path staged = Files.createTempFile(path.toAbsolutePath().getParent(), ".gw-edit-", ".tmp");
            try {
                try (OutputStream out = Files.newOutputStream(staged)) {
                    wb.write(out);
                }
                try {
                    Files.move(staged, path, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
                } catch (AtomicMoveNotSupportedException e) {
                    Files.move(staged, path, StandardCopyOption.REPLACE_EXISTING);
                }
            } finally {
                Files.deleteIfExists(staged);
            }
        }
    }

    /** 행·열 넣고 빼기, 칸 합치고 풀기 */
    /**
     * 엑셀 「테두리」 메뉴의 갈래를 그대로 받는다.
     * 네 변을 따로 세우므로 아래쪽만·위아래·굵은 아래쪽 같은 것이 그대로 저장된다.
     */
    private static void applyBorder(CellStyle cs, String kind) {
        BorderStyle thin = BorderStyle.THIN, thick = BorderStyle.THICK,
                dbl = BorderStyle.DOUBLE, no = BorderStyle.NONE;
        switch (kind) {
            case "none" -> set(cs, no, no, no, no);
            case "bottom" -> cs.setBorderBottom(thin);
            case "top" -> cs.setBorderTop(thin);
            case "left" -> cs.setBorderLeft(thin);
            case "right" -> cs.setBorderRight(thin);
            case "all", "outside" -> set(cs, thin, thin, thin, thin);
            case "thickOutside" -> set(cs, thick, thick, thick, thick);
            case "doubleBottom" -> cs.setBorderBottom(dbl);
            case "thickBottom" -> cs.setBorderBottom(thick);
            case "topBottom" -> { cs.setBorderTop(thin); cs.setBorderBottom(thin); }
            case "topThickBottom" -> { cs.setBorderTop(thin); cs.setBorderBottom(thick); }
            case "topDoubleBottom" -> { cs.setBorderTop(thin); cs.setBorderBottom(dbl); }
            default -> set(cs, thin, thin, thin, thin);
        }
    }

    private static void set(CellStyle cs, BorderStyle t, BorderStyle b, BorderStyle l, BorderStyle r) {
        cs.setBorderTop(t); cs.setBorderBottom(b); cs.setBorderLeft(l); cs.setBorderRight(r);
    }

    /** 0 부터 세는 열 번호를 A · B · AA 로 */
    /* ── 조건부 서식 값 다듬기 ── */
    /** 숫자면 그대로, 글자면 따옴표를 둘러 수식에 넣는다 */
    private static String cfNum(String v) {
        String t = v == null ? "0" : v.trim();
        if (t.isEmpty()) return "0";
        return t.matches("-?\\d+(\\.\\d+)?") ? t : "\"" + t.replace("\"", "") + "\"";
    }
    /** "10,20" 에서 i 번째 */
    private static String cfPart(String v, int i) {
        String[] a = (v == null ? "" : v).split(",");
        return i < a.length ? a[i].trim() : (a.length > 0 ? a[0].trim() : "0");
    }
    private static int cfInt(String v, int fallback) {
        try { return Integer.parseInt(v.trim()); } catch (Exception e) { return fallback; }
    }
    /** 10 이나 "10%" 를 0.1 로 */
    private static String cfPct(String v) {
        try {
            double d = Double.parseDouble(v.replace("%", "").trim());
            if (d > 1) d = d / 100.0;
            return String.valueOf(d);
        } catch (Exception e) { return "0.1"; }
    }

    /** 차트 하위 종류별 제목 — 엑셀 메뉴 이름을 그대로 쓴다 */
    private static final java.util.Map<String, String> CHART_TITLE = java.util.Map.ofEntries(
            java.util.Map.entry("bar", "묶은 세로 막대형"),
            java.util.Map.entry("barStack", "누적 세로 막대형"),
            java.util.Map.entry("barPct", "100% 기준 누적 세로 막대형"),
            java.util.Map.entry("bar3d", "3차원 묶은 세로 막대형"),
            java.util.Map.entry("barH", "묶은 가로 막대형"),
            java.util.Map.entry("barHStack", "누적 가로 막대형"),
            java.util.Map.entry("line", "꺾은선형"),
            java.util.Map.entry("lineStack", "누적 꺾은선형"),
            java.util.Map.entry("lineMark", "표식이 있는 꺾은선형"),
            java.util.Map.entry("area", "영역형"),
            java.util.Map.entry("areaStack", "누적 영역형"),
            java.util.Map.entry("pie", "원형"),
            java.util.Map.entry("pie3d", "3차원 원형"),
            java.util.Map.entry("doughnut", "도넛형"),
            java.util.Map.entry("ofPie", "원형 대 원형"),
            java.util.Map.entry("barOfPie", "원형 대 가로 막대"));


    /** 「연결된 그림」 표시 — 엑셀은 cNvPicPr 안의 a14:cameraTool 을 보고 원본 범위를 따라간다 */
    private static void markCameraTool(org.apache.poi.xssf.usermodel.XSSFPicture pic, String range) {
        try {
            var picPr = pic.getCTPicture().getNvPicPr().getCNvPicPr();
            String esc = range.replace("&", "&amp;").replace("<", "&lt;").replace("\"", "&quot;");
            String frag = "<a:extLst xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\">"
                    + "<a:ext uri=\"{84589F7E-364E-4C9E-8A38-B11213B215E9}\">"
                    + "<a14:cameraTool xmlns:a14=\"http://schemas.microsoft.com/office/drawing/2010/main\""
                    + " cellRange=\"" + esc + "\" spid=\"_x0000_s1025\"/></a:ext></a:extLst>";
            var frg = org.apache.xmlbeans.XmlObject.Factory.parse(frag);
            try (var dst = picPr.newCursor(); var src = frg.newCursor()) {
                dst.toEndToken();
                src.toFirstChild();
                src.copyXml(dst);
            }
        } catch (Exception e) {
            /* 표시를 못 달아도 그림 자체는 들어간다 */
        }
    }

    private static String colLetter(int c) {
        StringBuilder sb = new StringBuilder();
        int n = Math.max(0, c);
        while (true) { sb.insert(0, (char) ('A' + n % 26)); n = n / 26 - 1; if (n < 0) break; }
        return sb.toString();
    }

    /** 그 칸에 이미 걸린 스파크라인을 뺀다. 빈 묶음이 되면 묶음째 뺀다 */
    private static void dropSparklineAt(org.openxmlformats.schemas.spreadsheetml.x2006.main.CTExtension ext,
                                        String here) {
        try (var g = ext.newCursor()) {
            if (!g.toFirstChild()) return;                 // x14:sparklineGroups
            if (!g.toFirstChild()) return;                 // 첫 묶음
            boolean more = true;
            while (more) {
                if (sparklineCount(g, here) == 0) {        // 이 묶음에 남는 선이 없다
                    g.removeXml();
                    more = g.isStart() || g.toNextSibling();
                } else {
                    more = g.toNextSibling();
                }
            }
        } catch (Exception ignore) { /* 못 빼면 그냥 둔다 */ }
    }

    /** 지금 묶음에서 그 칸의 선을 빼고, 남는 선이 몇 개인지 돌려준다 */
    private static int sparklineCount(org.apache.xmlbeans.XmlCursor group, String here) {
        int left = 0;
        try (var s = group.newCursor()) {
            if (!s.toFirstChild()) return 0;
            do {
                if (!"sparklines".equals(s.getName().getLocalPart())) continue;
                try (var one = s.newCursor()) {
                    if (!one.toFirstChild()) continue;
                    boolean go = true;
                    while (go) {
                        if (here != null && here.equals(textOfChild(one, "sqref"))) {
                            one.removeXml();
                            go = one.isStart() || one.toNextSibling();
                        } else {
                            left++;
                            go = one.toNextSibling();
                        }
                    }
                }
            } while (s.toNextSibling());
        }
        return left;
    }

    /** 지금 자리의 자식 가운데 이름이 맞는 것의 글자 */
    private static String textOfChild(org.apache.xmlbeans.XmlCursor at, String name) {
        try (var c = at.newCursor()) {
            if (!c.toFirstChild()) return null;
            do { if (name.equals(c.getName().getLocalPart())) return c.getTextValue(); }
            while (c.toNextSibling());
        }
        return null;
    }

    /**
     * 시트 XML 의 extLst 에 x14 스파크라인을 넣는다.
     * POI 에 스파크라인 API 가 없어 엑셀이 쓰는 확장 규격을 그대로 적어 넣는다.
     */
    /* ───────── 파일에 들어 있는 떠 있는 개체 읽기 ─────────
       저장은 되는데 다시 열면 안 보이던 문제 — 그림·도형·차트를 화면 쪽으로 돌려준다 */

    private static void readObjs(Sheet sheet, List<Obj> out) {
        if (!(sheet instanceof org.apache.poi.xssf.usermodel.XSSFSheet xs)) return;
        for (var rel : xs.getRelations()) {
            if (!(rel instanceof org.apache.poi.xssf.usermodel.XSSFDrawing dr)) continue;
            for (var sh : dr.getShapes()) {
                var an = sh.getAnchor();
                if (!(an instanceof org.apache.poi.xssf.usermodel.XSSFClientAnchor ca)) continue;
                int r1 = ca.getRow1(), c1 = ca.getCol1();
                int rs = Math.max(1, ca.getRow2() - r1), cs = Math.max(1, ca.getCol2() - c1);
                if (sh instanceof org.apache.poi.xssf.usermodel.XSSFPicture pic) {
                    var pd = pic.getPictureData();
                    String src = "data:" + pd.getMimeType() + ";base64,"
                            + java.util.Base64.getEncoder().encodeToString(pd.getData());
                    out.add(new Obj("pic", r1, c1, rs, cs, null, null, null, src, null, null));
                } else if (sh instanceof org.apache.poi.xssf.usermodel.XSSFSimpleShape ss) {
                    String kind = "RECT", fill = null, edge = null, text = null;
                    try {
                        var pr = ss.getCTShape().getSpPr();
                        if (pr.isSetPrstGeom()) kind = pr.getPrstGeom().getPrst().toString();
                        if (pr.isSetSolidFill() && pr.getSolidFill().isSetSrgbClr())
                            fill = "#" + hex(pr.getSolidFill().getSrgbClr().getVal());
                        if (pr.isSetLn() && pr.getLn().isSetSolidFill()
                                && pr.getLn().getSolidFill().isSetSrgbClr())
                            edge = "#" + hex(pr.getLn().getSolidFill().getSrgbClr().getVal());
                    } catch (Exception ignore) { }
                    try { text = ss.getText(); } catch (Exception ignore) { }
                    out.add(new Obj(kind.toUpperCase(java.util.Locale.ROOT), r1, c1, rs, cs,
                            fill, edge, text == null || text.isBlank() ? null : text, null, null, null));
                }
            }
            for (var ch : dr.getCharts()) readChart(xs, ch, out);
        }
    }

    private static String hex(byte[] v) {
        StringBuilder b = new StringBuilder();
        for (byte x : v) b.append(String.format("%02X", x));
        return b.toString();
    }

    /** 차트는 자리와 종류, 그리고 가리키는 범위의 값까지 읽어 화면이 그대로 다시 그린다 */
    /** 시트 탭 색 — 없으면 null */
    private static String tabColorOf(org.apache.poi.ss.usermodel.Sheet sheet) {
        if (!(sheet instanceof org.apache.poi.xssf.usermodel.XSSFSheet xs)) return null;
        try {
            var c = xs.getTabColor();
            if (c == null) return null;
            byte[] rgb = c.getRGB();
            if (rgb == null || rgb.length < 3) return null;
            return String.format("#%02x%02x%02x", rgb[0] & 255, rgb[1] & 255, rgb[2] & 255);
        } catch (Exception e) { return null; }
    }

    private static void readChart(org.apache.poi.xssf.usermodel.XSSFSheet xs,
                                  org.apache.poi.xssf.usermodel.XSSFChart ch, List<Obj> out) {
        int r1 = 0, c1 = 0, rs = 15, cs = 8;
        try {
            var an = ch.getGraphicFrame().getAnchor();
            r1 = an.getRow1(); c1 = an.getCol1();
            rs = Math.max(1, an.getRow2() - r1); cs = Math.max(1, an.getCol2() - c1);
        } catch (Exception ignore) { }
        String kind = "bar";
        List<String> labels = new ArrayList<>();
        List<Double> values = new ArrayList<>();
        try {
            var plot = ch.getCTChart().getPlotArea();
            if (plot.sizeOfLineChartArray() > 0) kind = "line";
            else if (plot.sizeOfPieChartArray() > 0) kind = "pie";
            else if (plot.sizeOfOfPieChartArray() > 0) kind = "ofPie";
            else if (plot.sizeOfDoughnutChartArray() > 0) kind = "doughnut";
            else if (plot.sizeOfAreaChartArray() > 0) kind = "area";
            else if (plot.sizeOfScatterChartArray() > 0) kind = "scatter";
            else if (plot.sizeOfRadarChartArray() > 0) kind = "radar";
            else if (plot.sizeOfBarChartArray() > 0
                    && plot.getBarChartArray(0).getBarDir().getVal()
                       == org.openxmlformats.schemas.drawingml.x2006.chart.STBarDir.BAR) kind = "barh";
            String catRef = null, valRef = null;
            var m = java.util.regex.Pattern
                    .compile("<c:(cat|val)>.*?<c:f>(.*?)</c:f>", java.util.regex.Pattern.DOTALL)
                    .matcher(ch.getCTChart().xmlText());
            while (m.find()) {
                if ("cat".equals(m.group(1)) && catRef == null) catRef = m.group(2);
                if ("val".equals(m.group(1)) && valRef == null) valRef = m.group(2);
            }
            DataFormatter fmt = new DataFormatter();
            for (var a : cellsOf(xs, catRef)) labels.add(fmt.formatCellValue(a));
            for (var a : cellsOf(xs, valRef)) {
                double d = 0;
                try { if (a.getCellType() == CellType.NUMERIC) d = a.getNumericCellValue(); } catch (Exception ignore) { }
                values.add(d);
            }
        } catch (Exception ignore) { }
        if (labels.isEmpty() && values.isEmpty()) return;
        out.add(new Obj("chart", r1, c1, rs, cs, null, null, kind, null, labels, values));
    }

    /** "시트!$A$1:$A$3" 같은 글을 칸들로 */
    private static List<org.apache.poi.ss.usermodel.Cell> cellsOf(Sheet sheet, String ref) {
        List<org.apache.poi.ss.usermodel.Cell> out = new ArrayList<>();
        if (ref == null || ref.isBlank()) return out;
        String r = ref.contains("!") ? ref.substring(ref.indexOf('!') + 1) : ref;
        r = r.replace("$", "");
        try {
            CellRangeAddress a = CellRangeAddress.valueOf(r);
            for (int i = a.getFirstRow(); i <= a.getLastRow(); i++)
                for (int j = a.getFirstColumn(); j <= a.getLastColumn(); j++) {
                    Row row = sheet.getRow(i);
                    if (row == null) continue;
                    var c = row.getCell(j);
                    if (c != null) out.add(c);
                }
        } catch (Exception ignore) { }
        return out;
    }

    /** 칸 안의 작은 막대 — x14 확장에 들어 있다 */
    private static void readSparks(Sheet sheet, List<Spark> out) {
        if (!(sheet instanceof org.apache.poi.xssf.usermodel.XSSFSheet xs)) return;
        var ws = xs.getCTWorksheet();
        if (!ws.isSetExtLst()) return;
        DataFormatter fmt = new DataFormatter();
        for (var e : ws.getExtLst().getExtList()) {
            String xml = e.xmlText();
            if (!xml.contains("sparklineGroup")) continue;
            var g = java.util.regex.Pattern
                    .compile("<x14:sparklineGroup([^>]*)>(.*?)</x14:sparklineGroup>", java.util.regex.Pattern.DOTALL)
                    .matcher(xml);
            while (g.find()) {
                String head = g.group(1);
                String kind = head.contains("\"column\"") ? "bar" : head.contains("\"stacked\"") ? "win" : "line";
                var one = java.util.regex.Pattern
                        .compile("<xm:f>(.*?)</xm:f>\\s*<xm:sqref>(.*?)</xm:sqref>", java.util.regex.Pattern.DOTALL)
                        .matcher(g.group(2));
                while (one.find()) {
                    String from = one.group(1), here = one.group(2);
                    try {
                        CellReference cr = new CellReference(here.replace("$", ""));
                        List<Double> vals = new ArrayList<>();
                        for (var a : cellsOf(xs, from)) {
                            double d = 0;
                            try { if (a.getCellType() == CellType.NUMERIC) d = a.getNumericCellValue();
                                  else d = Double.parseDouble(fmt.formatCellValue(a).replace(",", "")); }
                            catch (Exception ignore) { }
                            vals.add(d);
                        }
                        if (!vals.isEmpty()) out.add(new Spark(cr.getRow(), cr.getCol(), kind, vals));
                    } catch (Exception ignore) { }
                }
            }
        }
    }

    /** 시트에 걸린 조건부 서식 가운데 화면에 그릴 수 있는 것(막대·색조·아이콘)을 꺼낸다 */
    private static void readConds(Sheet sheet, List<Cond> out) {
        var scf = sheet.getSheetConditionalFormatting();
        for (int i = 0; i < scf.getNumConditionalFormattings(); i++) {
            var cf = scf.getConditionalFormattingAt(i);
            for (CellRangeAddress a : cf.getFormattingRanges()) {
                for (int r = 0; r < cf.getNumberOfRules(); r++) {
                    var rule = cf.getRule(r);
                    String kind = null;
                    String color = "638EC6";
                    if (rule.getDataBarFormatting() != null) {
                        kind = "bar";
                        var c = rule.getDataBarFormatting().getColor();
                        if (c instanceof org.apache.poi.xssf.usermodel.XSSFColor xc && xc.getRGB() != null)
                            color = hex(xc.getRGB());
                    } else if (rule.getColorScaleFormatting() != null) {
                        kind = "scale";
                    } else if (rule.getMultiStateFormatting() != null) {
                        kind = "icon";
                    }
                    if (kind == null) continue;
                    out.add(new Cond(kind, a.getFirstRow(), a.getFirstColumn(),
                            a.getLastRow() - a.getFirstRow() + 1,
                            a.getLastColumn() - a.getFirstColumn() + 1, color));
                }
            }
        }
    }

    /** 시트에 든 표(머리글·필터 단추가 있는 그것) */
    private static void readTables(Sheet sheet, List<Table> out) {
        if (!(sheet instanceof org.apache.poi.xssf.usermodel.XSSFSheet xs)) return;
        for (var t : xs.getTables()) {
            var a = t.getCTTable().getRef();
            CellRangeAddress r = CellRangeAddress.valueOf(a);
            out.add(new Table(t.getName(), r.getFirstRow(), r.getFirstColumn(),
                    r.getLastRow() - r.getFirstRow() + 1, r.getLastColumn() - r.getFirstColumn() + 1));
        }
    }

    private static void addSparkline(org.apache.poi.xssf.usermodel.XSSFSheet xs,
                                     String here, String from, String type) {
        final String X14 = "http://schemas.microsoft.com/office/spreadsheetml/2009/9/main";
        final String XM = "http://schemas.microsoft.com/office/excel/2006/main";
        final String URI = "{05C60535-1F16-4fd2-B633-F4F36F0B64E0}";
        String one = "<x14:sparklineGroup displayEmptyCellsAs=\"gap\"" + type + ">"
                + "<x14:colorSeries rgb=\"FF376092\"/><x14:colorNegative rgb=\"FFD00000\"/>"
                + "<x14:colorAxis rgb=\"FF000000\"/><x14:colorMarkers rgb=\"FF376092\"/>"
                + "<x14:colorFirst rgb=\"FFD00000\"/><x14:colorLast rgb=\"FFD00000\"/>"
                + "<x14:colorHigh rgb=\"FFD00000\"/><x14:colorLow rgb=\"FFD00000\"/>"
                + "<x14:sparklines><x14:sparkline>"
                + "<xm:f>" + xs.getSheetName() + "!" + from + "</xm:f>"
                + "<xm:sqref>" + here + "</xm:sqref>"
                + "</x14:sparkline></x14:sparklines></x14:sparklineGroup>";
        try {
            var ws = xs.getCTWorksheet();
            var extLst = ws.isSetExtLst() ? ws.getExtLst() : ws.addNewExtLst();
            for (var e : extLst.getExtList()) {
                if (!URI.equals(e.getUri())) continue;
                // 같은 칸에 이미 있으면 바꿔 낀다 — 엑셀도 겹쳐 쌓지 않는다
                dropSparklineAt(e, here);
                // 이미 있는 묶음에 한 줄 더
                var add = org.apache.xmlbeans.XmlObject.Factory.parse(
                        "<root xmlns:x14=\"" + X14 + "\" xmlns:xm=\"" + XM + "\">" + one + "</root>");
                try (var dst = e.newCursor(); var src = add.newCursor()) {
                    dst.toFirstChild();      // x14:sparklineGroups
                    dst.toEndToken();
                    src.toFirstChild(); src.toFirstChild();
                    src.moveXml(dst);
                }
                return;
            }
            // 처음이면 ext 를 통째로 만들어 붙인다
            var made = org.apache.xmlbeans.XmlObject.Factory.parse(
                    "<root xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">"
                    + "<ext uri=\"" + URI + "\">"
                    + "<x14:sparklineGroups xmlns:x14=\"" + X14 + "\" xmlns:xm=\"" + XM + "\">"
                    + one + "</x14:sparklineGroups></ext></root>");
            try (var dst = extLst.newCursor(); var src = made.newCursor()) {
                dst.toEndToken();
                src.toFirstChild(); src.toFirstChild();
                src.moveXml(dst);
            }
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "스파크라인을 넣지 못했습니다: " + e.getMessage());
        }
    }

    private boolean isSheetAction(Op op) {
        return switch (op.op()) {
            case "hideSheet", "unhideSheet", "moveSheet", "deleteSheet" -> true;
            default -> false;
        };
    }

    private boolean canHideSheet(Workbook book, int index) {
        for (int i = 0; i < book.getNumberOfSheets(); i++) {
            if (i != index && book.getSheetVisibility(i) == SheetVisibility.VISIBLE) return true;
        }
        return false;
    }

    private void shape(Workbook wb, Op o) {
        Sheet sheet = wb.getSheetAt(o.sheet());
        switch (o.op()) {
            case "insertRow" -> {
                int last = sheet.getLastRowNum();
                if (last >= o.row()) sheet.shiftRows(o.row(), last, o.rows(), true, false);
                for (int i = 0; i < o.rows(); i++) if (sheet.getRow(o.row() + i) == null) sheet.createRow(o.row() + i);
            }
            case "deleteRow" -> {
                for (int i = 0; i < o.rows(); i++) {
                    Row r = sheet.getRow(o.row());
                    if (r != null) sheet.removeRow(r);
                    int last = sheet.getLastRowNum();
                    if (last > o.row()) sheet.shiftRows(o.row() + 1, last, -1, true, false);
                }
            }
            case "insertCol" -> shiftCols(sheet, o.col(), o.cols());
            case "deleteCol" -> shiftCols(sheet, o.col(), -o.cols());
            case "merge" -> {
                if (o.rows() > 1 || o.cols() > 1) {
                    sheet.addMergedRegion(new CellRangeAddress(o.row(), o.row() + o.rows() - 1,
                            o.col(), o.col() + o.cols() - 1));
                }
            }
            case "unmerge" -> {
                for (int i = sheet.getNumMergedRegions() - 1; i >= 0; i--) {
                    CellRangeAddress m = sheet.getMergedRegion(i);
                    if (m.getFirstRow() <= o.row() && o.row() <= m.getLastRow()
                            && m.getFirstColumn() <= o.col() && o.col() <= m.getLastColumn()) {
                        sheet.removeMergedRegion(i);
                    }
                }
            }
            // ── 아래부터는 엑셀 리본의 나머지 기능들
            case "colWidth" -> {
                for (int i = 0; i < o.cols(); i++)
                    sheet.setColumnWidth(o.col() + i, (int) Math.max(1, (o.num() == null ? 10 : o.num()) * 256));
            }
            case "rowHeight" -> {
                for (int i = 0; i < o.rows(); i++) {
                    Row r = sheet.getRow(o.row() + i);
                    if (r == null) r = sheet.createRow(o.row() + i);
                    r.setHeightInPoints((float) (o.num() == null ? 15 : o.num()));
                }
            }
            case "autoFit" -> {
                for (int i = 0; i < o.cols(); i++) sheet.autoSizeColumn(o.col() + i);
            }
            case "hideCol" -> { for (int i = 0; i < o.cols(); i++) sheet.setColumnHidden(o.col() + i, true); }
            case "showCol" -> { for (int i = 0; i < o.cols(); i++) sheet.setColumnHidden(o.col() + i, false); }
            case "hideRow" -> {
                for (int i = 0; i < o.rows(); i++) {
                    Row r = sheet.getRow(o.row() + i);
                    if (r != null) r.setZeroHeight(true);
                }
            }
            case "showRow" -> {
                for (int i = 0; i < o.rows(); i++) {
                    Row r = sheet.getRow(o.row() + i);
                    if (r != null) r.setZeroHeight(false);
                }
            }
            // 조건부 서식 — text 는 "연산자|값|색" (예 ">|6000|FFC7CE")
            /**
             * 조건부 서식 — text 는 "갈래|값|색".
             * 갈래: gt lt between eq contains today dup top topPct bottom bottomPct
             *       aboveAvg belowAvg bar scale icon
             * 엑셀의 「셀 강조 규칙」·「상위/하위 규칙」·「데이터 막대」·「색조」·「아이콘 집합」에 하나씩 맞춘다.
             */
            case "condFormat" -> {
                String[] p = (o.text() == null ? "gt|0|FFC7CE" : o.text()).split("\\|", 3);
                String kind = p[0];
                String arg = p.length > 1 ? p[1] : "";
                String color = p.length > 2 && p[2].length() >= 6 ? p[2] : "FFC7CE";
                var scf = sheet.getSheetConditionalFormatting();
                CellRangeAddress[] areas = { new CellRangeAddress(
                        o.row(), o.row() + o.rows() - 1, o.col(), o.col() + o.cols() - 1) };
                String first = colLetter(o.col()) + (o.row() + 1);
                String whole = "$" + colLetter(o.col()) + "$" + (o.row() + 1)
                        + ":$" + colLetter(o.col() + o.cols() - 1) + "$" + (o.row() + o.rows());
                byte[] rgb = {
                        (byte) Integer.parseInt(color.substring(0, 2), 16),
                        (byte) Integer.parseInt(color.substring(2, 4), 16),
                        (byte) Integer.parseInt(color.substring(4, 6), 16) };
                var xc = new org.apache.poi.xssf.usermodel.XSSFColor(rgb, null);

                if (kind.equals("bar")) {
                    scf.addConditionalFormatting(areas, scf.createConditionalFormattingRule(xc));
                } else if (kind.equals("scale")) {
                    scf.addConditionalFormatting(areas, scf.createConditionalFormattingColorScaleRule());
                } else if (kind.equals("icon")) {
                    scf.addConditionalFormatting(areas, scf.createConditionalFormattingRule(
                            org.apache.poi.ss.usermodel.IconMultiStateFormatting.IconSet.GYR_3_TRAFFIC_LIGHTS));
                } else {
                    org.apache.poi.ss.usermodel.ConditionalFormattingRule rule = switch (kind) {
                        case "lt" -> scf.createConditionalFormattingRule(
                                org.apache.poi.ss.usermodel.ComparisonOperator.LT, cfNum(arg));
                        case "eq" -> scf.createConditionalFormattingRule(
                                org.apache.poi.ss.usermodel.ComparisonOperator.EQUAL, cfNum(arg));
                        case "between" -> scf.createConditionalFormattingRule(
                                org.apache.poi.ss.usermodel.ComparisonOperator.BETWEEN,
                                cfNum(cfPart(arg, 0)), cfNum(cfPart(arg, 1)));
                        case "contains" -> scf.createConditionalFormattingRule(
                                "ISNUMBER(SEARCH(\"" + arg.replace("\"", "") + "\"," + first + "))");
                        case "today" -> scf.createConditionalFormattingRule(first + "=TODAY()");
                        case "dup" -> scf.createConditionalFormattingRule(
                                "COUNTIF(" + whole + "," + first + ")>1");
                        case "top" -> scf.createConditionalFormattingRule(
                                first + ">=LARGE(" + whole + "," + cfInt(arg, 10) + ")");
                        case "bottom" -> scf.createConditionalFormattingRule(
                                first + "<=SMALL(" + whole + "," + cfInt(arg, 10) + ")");
                        case "topPct" -> scf.createConditionalFormattingRule(
                                first + ">=PERCENTILE(" + whole + ",1-" + cfPct(arg) + ")");
                        case "bottomPct" -> scf.createConditionalFormattingRule(
                                first + "<=PERCENTILE(" + whole + "," + cfPct(arg) + ")");
                        case "aboveAvg" -> scf.createConditionalFormattingRule(
                                first + ">AVERAGE(" + whole + ")");
                        case "belowAvg" -> scf.createConditionalFormattingRule(
                                first + "<AVERAGE(" + whole + ")");
                        default -> scf.createConditionalFormattingRule(
                                org.apache.poi.ss.usermodel.ComparisonOperator.GT, cfNum(arg));
                    };
                    var fill = rule.createPatternFormatting();
                    fill.setFillBackgroundColor(xc);
                    fill.setFillPattern(org.apache.poi.ss.usermodel.PatternFormatting.SOLID_FOREGROUND);
                    scf.addConditionalFormatting(areas, rule);
                }
            }
            case "table" -> {
                /* 엑셀의 「표」 — 머리글 줄과 필터 단추가 붙는다 */
                if (!(sheet instanceof org.apache.poi.xssf.usermodel.XSSFSheet xs)) break;
                CellRangeAddress area = new CellRangeAddress(
                        o.row(), o.row() + Math.max(1, o.rows()) - 1,
                        o.col(), o.col() + Math.max(1, o.cols()) - 1);
                String ref = area.formatAsString();
                if (xs.getTables().stream().anyMatch(existing -> ref.equals(existing.getCTTable().getRef()))) break;
                var table = xs.createTable(new org.apache.poi.ss.util.AreaReference(
                        area.formatAsString(), org.apache.poi.ss.SpreadsheetVersion.EXCEL2007));
                if (o.text() != null && !o.text().isBlank()) {
                    table.setName(o.text());
                    table.setDisplayName(o.text().replace(" ", "_"));
                }
                var ct = table.getCTTable();
                if (!ct.isSetAutoFilter()) ct.addNewAutoFilter().setRef(area.formatAsString());
                var st = ct.isSetTableStyleInfo() ? ct.getTableStyleInfo() : ct.addNewTableStyleInfo();
                st.setName("TableStyleMedium2");
                st.setShowRowStripes(true);
            }
            case "condClear" -> {
                var scf = sheet.getSheetConditionalFormatting();
                for (int i = scf.getNumConditionalFormattings() - 1; i >= 0; i--)
                    scf.removeConditionalFormatting(i);
            }
            // 전체 병합 — 고른 범위를 줄마다 따로 합친다
            case "mergeAcross" -> {
                for (int i = 0; i < o.rows(); i++) {
                    if (o.cols() > 1)
                        sheet.addMergedRegion(new CellRangeAddress(o.row() + i, o.row() + i,
                                o.col(), o.col() + o.cols() - 1));
                }
            }
            // 행 높이 자동 맞춤 — 기본 높이로 되돌리면 글자에 맞춰진다
            case "autoFitRow" -> {
                for (int i = 0; i < o.rows(); i++) {
                    Row r = sheet.getRow(o.row() + i);
                    if (r != null) r.setHeight((short) -1);
                }
            }
            case "printAreaOff" -> wb.removePrintArea(wb.getSheetIndex(sheet));
            /* ── 테마 ── 색 12칸·글꼴 두 벌·도형 효과를 갈아 끼운다 */
            case "themeColors", "themeFonts", "themeEffect", "themeXml" -> {
                if (!(wb instanceof org.apache.poi.xssf.usermodel.XSSFWorkbook xw)) break;
                String body = o.text() == null ? "" : o.text();
                String xml = DocTheme.read(xw);
                switch (o.op()) {
                    case "themeColors" -> {
                        String[] two = body.split("\\|", 2);
                        xml = DocTheme.withColors(xml, two[0],
                                (two.length > 1 ? two[1] : "").split(","));
                    }
                    case "themeFonts" -> {
                        String[] three = body.split("\\|", 3);
                        xml = DocTheme.withFonts(xml, three[0],
                                three.length > 1 ? three[1] : "맑은 고딕",
                                three.length > 2 ? three[2] : "맑은 고딕");
                    }
                    case "themeEffect" -> xml = DocTheme.withEffect(xml, body);
                    default -> xml = body;    /* 올린 .thmx 에서 꺼낸 테마 통째로 */
                }
                DocTheme.write(xw, xml);
            }
            /* 하이퍼링크 — 주소 생김새를 보고 갈래를 정한다 */
            case "link" -> {
                String addr = o.text() == null ? "" : o.text().trim();
                if (addr.isEmpty()) break;
                var type = addr.startsWith("mailto:") ? org.apache.poi.common.usermodel.HyperlinkType.EMAIL
                         : addr.startsWith("#") ? org.apache.poi.common.usermodel.HyperlinkType.DOCUMENT
                         : addr.matches("(?i)^[a-z]:\\.*|^\\\\.*|^file:.*")
                                 ? org.apache.poi.common.usermodel.HyperlinkType.FILE
                         : org.apache.poi.common.usermodel.HyperlinkType.URL;
                var hl = wb.getCreationHelper().createHyperlink(type);
                hl.setAddress(type == org.apache.poi.common.usermodel.HyperlinkType.DOCUMENT
                        ? addr.substring(1) : addr);
                Row r = sheet.getRow(o.row());
                if (r == null) r = sheet.createRow(o.row());
                var c = r.getCell(o.col());
                if (c == null) c = r.createCell(o.col());
                c.setHyperlink(hl);
            }
            case "unlink" -> {
                for (int i = 0; i < o.rows(); i++) {
                    Row r = sheet.getRow(o.row() + i);
                    if (r == null) continue;
                    for (int j = 0; j < o.cols(); j++) {
                        var c = r.getCell(o.col() + j);
                        if (c != null) c.removeHyperlink();
                    }
                }
            }
            // 자동 개요 — SUM 이 가리키는 줄 묶음을 찾아 묶는다
            case "autoOutline" -> {
                for (Row r : sheet) {
                    for (org.apache.poi.ss.usermodel.Cell c : r) {
                        if (c.getCellType() != CellType.FORMULA) continue;
                        var m = java.util.regex.Pattern
                                .compile("SUM\\([A-Z]+(\\d+):[A-Z]+(\\d+)\\)")
                                .matcher(c.getCellFormula().toUpperCase());
                        if (m.find()) {
                            int a1 = Integer.parseInt(m.group(1)) - 1;
                            int a2 = Integer.parseInt(m.group(2)) - 1;
                            if (a2 > a1) sheet.groupRow(a1, a2);
                        }
                    }
                }
            }
            case "clearOutline" -> {
                int last = sheet.getLastRowNum();
                for (int k = 0; k < 8; k++) sheet.ungroupRow(0, last);
            }
            case "autoFilter" -> sheet.setAutoFilter(new CellRangeAddress(
                    o.row(), o.row() + o.rows() - 1, o.col(), o.col() + o.cols() - 1));
            case "freeze" -> sheet.createFreezePane(o.col(), o.row());
            case "unfreeze" -> sheet.createFreezePane(0, 0);
            case "comment" -> {
                org.apache.poi.ss.usermodel.Cell c = cellAt(wb, o.sheet() + ":" + o.row() + ":" + o.col());
                if (c != null) {
                    if (c.getCellComment() != null) c.removeCellComment();
                    if (o.text() != null && !o.text().isEmpty()) {
                        var helper = wb.getCreationHelper();
                        var anchor = helper.createClientAnchor();
                        anchor.setCol1(o.col()); anchor.setCol2(o.col() + 3);
                        anchor.setRow1(o.row()); anchor.setRow2(o.row() + 3);
                        var cm = sheet.createDrawingPatriarch().createCellComment(anchor);
                        cm.setString(helper.createRichTextString(o.text()));
                        c.setCellComment(cm);
                    }
                }
            }
            case "defineName" -> {
                if (o.text() != null && !o.text().isBlank()) {
                    var n = wb.createName();
                    n.setNameName(o.text().replaceAll("[^0-9A-Za-z가-힣_]", "_"));
                    n.setRefersToFormula("'" + sheet.getSheetName() + "'!"
                            + new CellRangeAddress(o.row(), o.row() + o.rows() - 1,
                                    o.col(), o.col() + o.cols() - 1).formatAsString(null, true));
                }
            }
            case "addSheet" -> wb.createSheet(o.text() == null || o.text().isBlank()
                    ? "Sheet" + (wb.getNumberOfSheets() + 1) : o.text());
            case "renameSheet" -> {
                if (o.text() == null || o.text().isBlank())
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "시트 이름을 입력하세요.");
                try {
                    org.apache.poi.ss.util.WorkbookUtil.validateSheetName(o.text());
                    wb.setSheetName(o.sheet(), o.text());
                } catch (IllegalArgumentException e) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "시트 이름이 올바르지 않거나 이미 사용 중입니다.");
                }
            }

            case "protect" -> sheet.protectSheet(Boolean.TRUE.equals(o.flag()) ? "gw" : null);
            case "printArea" -> wb.setPrintArea(o.sheet(), o.col(), o.col() + o.cols() - 1,
                    o.row(), o.row() + o.rows() - 1);
            case "landscape" -> sheet.getPrintSetup().setLandscape(Boolean.TRUE.equals(o.flag()));
            case "paper" -> sheet.getPrintSetup().setPaperSize(
                    (short) (o.num() == null ? PrintSetup.A4_PAPERSIZE : o.num().intValue()));
            case "margin" -> {
                double v = o.num() == null ? 0.75 : o.num();
                sheet.setMargin(Sheet.TopMargin, v); sheet.setMargin(Sheet.BottomMargin, v);
                sheet.setMargin(Sheet.LeftMargin, v); sheet.setMargin(Sheet.RightMargin, v);
            }
            case "printScale" -> {
                /* 「쪽에 맞춤」이 켜져 있으면 엑셀이 배율을 무시한다 — 먼저 끈다 */
                sheet.setFitToPage(false);
                int n2 = o.num() == null ? 100 : o.num().intValue();
                sheet.getPrintSetup().setScale((short) Math.max(10, Math.min(400, n2)));
            }
            case "zoom" -> sheet.setZoom((int) (o.num() == null ? 100 : o.num().intValue()));
            case "gridPrint" -> sheet.setPrintGridlines(Boolean.TRUE.equals(o.flag()));
            case "repeatRows" -> sheet.setRepeatingRows(new CellRangeAddress(o.row(), o.row() + o.rows() - 1, -1, -1));
            case "header" -> { if (o.text() != null) sheet.getHeader().setCenter(o.text()); }
            case "footer" -> { if (o.text() != null) sheet.getFooter().setCenter(o.text()); }

            // ── 데이터
            case "validate" -> {
                var dvh = sheet.getDataValidationHelper();
                var range = new org.apache.poi.ss.util.CellRangeAddressList(
                        o.row(), o.row() + o.rows() - 1, o.col(), o.col() + o.cols() - 1);
                var txt = o.text() == null ? "" : o.text();
                org.apache.poi.ss.usermodel.DataValidationConstraint cons =
                        txt.startsWith("list:") ? dvh.createExplicitListConstraint(txt.substring(5).split(","))
                        : txt.startsWith("int:") ? dvh.createIntegerConstraint(
                                org.apache.poi.ss.usermodel.DataValidationConstraint.OperatorType.BETWEEN,
                                txt.substring(4).split("~")[0], txt.substring(4).split("~")[1])
                        : dvh.createTextLengthConstraint(
                                org.apache.poi.ss.usermodel.DataValidationConstraint.OperatorType.LESS_OR_EQUAL,
                                "255", null);
                var dv = dvh.createValidation(cons, range);
                dv.setShowErrorBox(true);
                sheet.addValidationData(dv);
            }
            case "groupRow" -> sheet.groupRow(o.row(), o.row() + o.rows() - 1);
            case "ungroupRow" -> sheet.ungroupRow(o.row(), o.row() + o.rows() - 1);
            case "groupCol" -> sheet.groupColumn(o.col(), o.col() + o.cols() - 1);
            case "ungroupCol" -> sheet.ungroupColumn(o.col(), o.col() + o.cols() - 1);
            case "outlineLevel" -> sheet.setRowSumsBelow(Boolean.TRUE.equals(o.flag()));

            // ── 페이지
            case "rowBreak" -> sheet.setRowBreak(o.row());
            case "colBreak" -> sheet.setColumnBreak(o.col());
            case "clearBreaks" -> {
                for (int r : sheet.getRowBreaks()) sheet.removeRowBreak(r);
                for (int c : sheet.getColumnBreaks()) sheet.removeColumnBreak(c);
            }
            case "repeatCols" -> sheet.setRepeatingColumns(
                    new CellRangeAddress(-1, -1, o.col(), o.col() + o.cols() - 1));
            /* 페이지 레이아웃 › 크기 조정 — 너비·높이를 몇 쪽에 맞출지 */
            case "fitWidth" -> {
                int n2 = o.num() == null ? 1 : o.num().intValue();
                sheet.setFitToPage(n2 > 0);
                sheet.setAutobreaks(n2 > 0);
                sheet.getPrintSetup().setFitWidth((short) Math.max(0, n2));
            }
            case "fitHeight" -> {
                int n2 = o.num() == null ? 1 : o.num().intValue();
                sheet.setFitToPage(n2 > 0);
                sheet.setAutobreaks(n2 > 0);
                sheet.getPrintSetup().setFitHeight((short) Math.max(0, n2));
            }
            /* 시트 옵션 › 제목 인쇄 — 행 번호와 열 이름을 같이 찍는다 */
            case "headPrint" -> sheet.setPrintRowAndColumnHeadings(Boolean.TRUE.equals(o.flag()));
            case "tabColor" -> {
                if (sheet instanceof org.apache.poi.xssf.usermodel.XSSFSheet xs && o.text() != null)
                    xs.setTabColor(new org.apache.poi.xssf.usermodel.XSSFColor(hex(o.text()), null));
            }
            case "fitTo" -> {
                /* 한 쪽에 맞춤 — num 1 이면 너비, 2 면 높이, 그 밖이면 둘 다 */
                int mode = o.num() == null ? 1 : o.num().intValue();
                sheet.setFitToPage(true);
                sheet.setAutobreaks(true);
                sheet.getPrintSetup().setFitWidth((short) (mode == 2 ? 0 : 1));
                sheet.getPrintSetup().setFitHeight((short) (mode == 1 ? 0 : 1));
            }

            // ── 검토
            case "protectBook" -> {
                if (wb instanceof org.apache.poi.xssf.usermodel.XSSFWorkbook xw)
                    xw.lockStructure();
            }
            case "unprotectBook" -> {
                if (wb instanceof org.apache.poi.xssf.usermodel.XSSFWorkbook xw)
                    xw.unLock();
            }

            // ── 삽입
            case "picture" -> {
                String t = o.text() == null ? "" : o.text();
                int at = t.indexOf("data:");
                if (at >= 0) {
                    /* 「연결된 그림」이면 데이터 앞에 가리킬 범위가 붙어 온다 */
                    String link = t.substring(0, at).trim();
                    String url = t.substring(at);
                    String b64 = url.substring(url.indexOf(',') + 1);
                    byte[] bytes = java.util.Base64.getDecoder().decode(b64);
                    int type = url.contains("image/png") ? Workbook.PICTURE_TYPE_PNG : Workbook.PICTURE_TYPE_JPEG;
                    int idx = wb.addPicture(bytes, type);
                    var helper = wb.getCreationHelper();
                    var anchor = helper.createClientAnchor();
                    anchor.setCol1(o.col()); anchor.setRow1(o.row());
                    anchor.setCol2(o.col() + Math.max(3, o.cols())); anchor.setRow2(o.row() + Math.max(6, o.rows()));
                    var pic = sheet.createDrawingPatriarch().createPicture(anchor, idx);
                    if (!link.isEmpty() && pic instanceof org.apache.poi.xssf.usermodel.XSSFPicture xp) {
                        xp.getCTPicture().setMacro(link);
                        markCameraTool(xp, link);
                    }
                }
            }
            case "chart" -> {
                if (!(sheet instanceof org.apache.poi.xssf.usermodel.XSSFSheet xs)) break;
                int r1 = o.row(), r2 = o.row() + Math.max(2, o.rows()) - 1;
                int c1 = o.col(), c2 = o.col() + Math.max(2, o.cols()) - 1;
                var drawing = xs.createDrawingPatriarch();
                var anchor = drawing.createAnchor(0, 0, 0, 0, c2 + 2, r1, c2 + 10, r1 + 15);
                var chart = drawing.createChart(anchor);
                String kind = o.text() == null ? "bar" : o.text();
                chart.setTitleText(CHART_TITLE.getOrDefault(kind, "차트"));
                chart.setTitleOverlay(false);

                var cats = org.apache.poi.xddf.usermodel.chart.XDDFDataSourcesFactory
                        .fromStringCellRange(xs, new CellRangeAddress(r1, r2, c1, c1));
                var vals = org.apache.poi.xddf.usermodel.chart.XDDFDataSourcesFactory
                        .fromNumericCellRange(xs, new CellRangeAddress(r1, r2, c1 + 1, Math.max(c1 + 1, c2)));

                var T = org.apache.poi.xddf.usermodel.chart.ChartTypes.valueOf(
                        switch (kind) {
                            case "pie", "ofPie", "barOfPie" -> "PIE";
                            case "pie3d" -> "PIE3D";
                            case "doughnut" -> "DOUGHNUT";
                            case "line", "lineStack", "lineMark" -> "LINE";
                            case "area", "areaStack" -> "AREA";
                            case "bar3d" -> "BAR3D";
                            default -> "BAR";
                        });
                boolean round = T.name().startsWith("PIE") || T.name().equals("DOUGHNUT");
                org.apache.poi.xddf.usermodel.chart.XDDFChartData data;
                if (round) {
                    data = chart.createData(T, null, null);
                } else {
                    var bottom = chart.createCategoryAxis(org.apache.poi.xddf.usermodel.chart.AxisPosition.BOTTOM);
                    var left = chart.createValueAxis(org.apache.poi.xddf.usermodel.chart.AxisPosition.LEFT);
                    left.setCrosses(org.apache.poi.xddf.usermodel.chart.AxisCrosses.AUTO_ZERO);
                    data = chart.createData(T, bottom, left);
                }
                data.setVaryColors(round);
                var ser = data.addSeries(cats, vals);
                if (!round) ser.setTitle("값", null);

                /* 하위 종류 — 쌓기·가로 눕히기·표식·도넛 구멍 */
                if (data instanceof org.apache.poi.xddf.usermodel.chart.XDDFBarChartData bars) {
                    bars.setBarDirection(kind.startsWith("barH")
                            ? org.apache.poi.xddf.usermodel.chart.BarDirection.BAR
                            : org.apache.poi.xddf.usermodel.chart.BarDirection.COL);
                    bars.setBarGrouping(switch (kind) {
                        case "barStack", "barHStack" -> org.apache.poi.xddf.usermodel.chart.BarGrouping.STACKED;
                        case "barPct" -> org.apache.poi.xddf.usermodel.chart.BarGrouping.PERCENT_STACKED;
                        default -> org.apache.poi.xddf.usermodel.chart.BarGrouping.CLUSTERED;
                    });
                } else if (data instanceof org.apache.poi.xddf.usermodel.chart.XDDFBar3DChartData b3) {
                    b3.setBarDirection(org.apache.poi.xddf.usermodel.chart.BarDirection.COL);
                    b3.setBarGrouping(org.apache.poi.xddf.usermodel.chart.BarGrouping.CLUSTERED);
                } else if (data instanceof org.apache.poi.xddf.usermodel.chart.XDDFLineChartData ln) {
                    if (kind.equals("lineStack"))
                        ln.setGrouping(org.apache.poi.xddf.usermodel.chart.Grouping.STACKED);
                    if (ser instanceof org.apache.poi.xddf.usermodel.chart.XDDFLineChartData.Series ls)
                        ls.setMarkerStyle(kind.equals("lineMark")
                                ? org.apache.poi.xddf.usermodel.chart.MarkerStyle.CIRCLE
                                : org.apache.poi.xddf.usermodel.chart.MarkerStyle.NONE);
                } else if (data instanceof org.apache.poi.xddf.usermodel.chart.XDDFDoughnutChartData dn) {
                    dn.setHoleSize(50);   /* 가운데 구멍 50% — 엑셀 기본값 */
                } else if (data instanceof org.apache.poi.xddf.usermodel.chart.XDDFAreaChartData ar) {
                    ar.setGrouping(kind.equals("areaStack")
                            ? org.apache.poi.xddf.usermodel.chart.Grouping.STACKED
                            : org.apache.poi.xddf.usermodel.chart.Grouping.STANDARD);
                }
                chart.plot(data);
                /* 원형 대 원형·원형 대 가로 막대 — POI 에 없는 종류라 원형으로 만든 뒤 XML 을 갈아 끼운다 */
                if (kind.equals("ofPie") || kind.equals("barOfPie")) {
                    var plot = chart.getCTChart().getPlotArea();
                    if (plot.sizeOfPieChartArray() > 0) {
                        var pie = plot.getPieChartArray(0);
                        var of = plot.addNewOfPieChart();
                        of.addNewOfPieType().setVal(kind.equals("ofPie")
                                ? org.openxmlformats.schemas.drawingml.x2006.chart.STOfPieType.PIE
                                : org.openxmlformats.schemas.drawingml.x2006.chart.STOfPieType.BAR);
                        of.addNewVaryColors().setVal(true);
                        if (pie.sizeOfSerArray() > 0) of.addNewSer().set(pie.getSerArray(0));
                        of.addNewGapWidth().setVal(150);
                        /* splitType 은 넣지 않는다 — 엑셀이 파일을 거부한다(엑셀 자신도 안 넣는다) */
                        of.addNewSecondPieSize().setVal(75);
                        of.addNewSerLines();
                        plot.removePieChart(0);
                    }
                }
            }
            /* 도형 — 화면에서 띄운 개체를 엑셀 도형으로 넣는다 */
            case "shapeObj" -> {
                if (!(sheet instanceof org.apache.poi.xssf.usermodel.XSSFSheet xs)) break;
                String[] p2 = (o.text() == null ? "RECT|9BC0EF|1B4EA8" : o.text()).split("[|]", 4);
                int type;
                try { type = org.apache.poi.sl.usermodel.ShapeType.valueOf(p2[0]).ooxmlId; }
                catch (Exception e) { type = org.apache.poi.sl.usermodel.ShapeType.RECT.ooxmlId; }
                String color = p2.length > 1 && p2[1].length() >= 6 ? p2[1] : "9BC0EF";
                String edge = p2.length > 2 && p2[2].length() >= 6 ? p2[2] : "1B4EA8";
                String label = p2.length > 3 ? p2[3] : "";
                var drawing = xs.createDrawingPatriarch();
                var anchor = drawing.createAnchor(0, 0, 0, 0,
                        o.col(), o.row(), o.col() + Math.max(1, o.cols()), o.row() + Math.max(1, o.rows()));
                var sp = drawing.createSimpleShape(anchor);
                sp.setShapeType(type);
                /* 테마 효과가 먹도록 도형에 테마 스타일을 달아 둔다 — 색·선은 아래에서 직접 덮어쓴다 */
                var ctSp = sp.getCTShape();
                var style = ctSp.isSetStyle() ? ctSp.getStyle() : ctSp.addNewStyle();
                var lnRef = style.addNewLnRef();
                lnRef.setIdx(2); lnRef.addNewSchemeClr()
                        .setVal(org.openxmlformats.schemas.drawingml.x2006.main.STSchemeColorVal.ACCENT_1);
                var fillRef = style.addNewFillRef();
                fillRef.setIdx(1); fillRef.addNewSchemeClr()
                        .setVal(org.openxmlformats.schemas.drawingml.x2006.main.STSchemeColorVal.ACCENT_1);
                var effRef = style.addNewEffectRef();
                effRef.setIdx(2); effRef.addNewSchemeClr()
                        .setVal(org.openxmlformats.schemas.drawingml.x2006.main.STSchemeColorVal.ACCENT_1);
                var fontRef = style.addNewFontRef();
                fontRef.setIdx(org.openxmlformats.schemas.drawingml.x2006.main.STFontCollectionIndex.MINOR);
                fontRef.addNewSchemeClr()
                        .setVal(org.openxmlformats.schemas.drawingml.x2006.main.STSchemeColorVal.LT_1);
                sp.setFillColor(Integer.parseInt(color.substring(0, 2), 16),
                        Integer.parseInt(color.substring(2, 4), 16),
                        Integer.parseInt(color.substring(4, 6), 16));
                sp.setLineStyleColor(Integer.parseInt(edge.substring(0, 2), 16),
                        Integer.parseInt(edge.substring(2, 4), 16),
                        Integer.parseInt(edge.substring(4, 6), 16));
                /* 텍스트 상자처럼 글자가 딸려 오면 도형 안에 적는다 */
                if (!label.isEmpty()) sp.setText(label);
                int rot = o.num() == null ? 0 : (int) Math.round(o.num());
                if (rot != 0) {
                    var spPr = sp.getCTShape().getSpPr();
                    if (spPr.getXfrm() == null) spPr.addNewXfrm();
                    spPr.getXfrm().setRot(rot * 60000);   /* 60000 = 1도 */
                }
            }
            case "sparkline" -> {
                if (!(sheet instanceof org.apache.poi.xssf.usermodel.XSSFSheet xs)) break;
                int back = Math.max(1, o.cols());
                int c0 = Math.max(0, o.col() - back);
                String here = colLetter(o.col()) + (o.row() + 1);
                String from = colLetter(c0) + (o.row() + 1) + ":" + colLetter(Math.max(c0, o.col() - 1)) + (o.row() + 1);
                String kind = o.text() == null ? "line" : o.text();
                String type = kind.contains("win") ? " type=\"stacked\""
                            : kind.contains("bar") ? " type=\"column\"" : "";
                addSparkline(xs, here, from, type);
            }
            case "pivot" -> {
                // 고른 범위를 첫 열 기준으로 묶어 합계를 낸 새 시트를 만든다
                Sheet out = wb.createSheet(o.text() == null || o.text().isBlank()
                        ? "피벗" + (wb.getNumberOfSheets() + 1) : o.text());
                java.util.LinkedHashMap<String, double[]> sum = new java.util.LinkedHashMap<>();
                int valCols = Math.max(1, o.cols() - 1);
                DataFormatter fmt = new DataFormatter();
                for (int r = o.row() + 1; r < o.row() + o.rows(); r++) {
                    Row src = sheet.getRow(r);
                    if (src == null) continue;
                    org.apache.poi.ss.usermodel.Cell kc = src.getCell(o.col());
                    String k = kc == null ? "" : fmt.formatCellValue(kc);
                    if (k.isEmpty()) continue;
                    double[] acc = sum.computeIfAbsent(k, x -> new double[valCols]);
                    for (int i = 0; i < valCols; i++) {
                        org.apache.poi.ss.usermodel.Cell vc = src.getCell(o.col() + 1 + i);
                        if (vc != null && vc.getCellType() == CellType.NUMERIC) acc[i] += vc.getNumericCellValue();
                    }
                }
                Row head = out.createRow(0);
                Row srcHead = sheet.getRow(o.row());
                head.createCell(0).setCellValue(srcHead != null && srcHead.getCell(o.col()) != null
                        ? fmt.formatCellValue(srcHead.getCell(o.col())) : "항목");
                for (int i = 0; i < valCols; i++) {
                    org.apache.poi.ss.usermodel.Cell hc = srcHead == null ? null : srcHead.getCell(o.col() + 1 + i);
                    head.createCell(1 + i).setCellValue(hc == null ? "값" + (i + 1) : fmt.formatCellValue(hc));
                }
                int rr = 1;
                for (var e : sum.entrySet()) {
                    Row line = out.createRow(rr++);
                    line.createCell(0).setCellValue(e.getKey());
                    for (int i = 0; i < valCols; i++) line.createCell(1 + i).setCellValue(e.getValue()[i]);
                }
            }
            default -> { }
        }
    }

    /** POI 에는 열을 밀어 주는 기능이 없다. 한 줄씩 직접 옮긴다 */
    private void shiftCols(Sheet sheet, int from, int by) {
        for (int r = 0; r <= sheet.getLastRowNum(); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            int last = row.getLastCellNum();
            if (by > 0) {
                for (int c = last - 1; c >= from; c--) moveCell(row, c, c + by);
            } else {
                for (int c = from; c < last; c++) moveCell(row, c, c + by);
            }
        }
    }

    private void moveCell(Row row, int from, int to) {
        if (to < 0) return;
        org.apache.poi.ss.usermodel.Cell src = row.getCell(from);
        org.apache.poi.ss.usermodel.Cell dst = row.getCell(to);
        if (dst != null) row.removeCell(dst);
        if (src == null) return;
        dst = row.createCell(to);
        dst.setCellStyle(src.getCellStyle());
        switch (src.getCellType()) {
            case STRING -> dst.setCellValue(src.getStringCellValue());
            case NUMERIC -> dst.setCellValue(src.getNumericCellValue());
            case BOOLEAN -> dst.setCellValue(src.getBooleanCellValue());
            case FORMULA -> dst.setCellFormula(src.getCellFormula());
            default -> dst.setBlank();
        }
        row.removeCell(src);
    }

    private org.apache.poi.ss.usermodel.Cell cellAt(Workbook wb, String key) {
        String[] k = key.split(":");                 // 시트번호:행:열
        if (k.length != 3) return null;
        Sheet sheet = wb.getSheetAt(Integer.parseInt(k[0]));
        int r = Integer.parseInt(k[1]), c = Integer.parseInt(k[2]);
        Row row = sheet.getRow(r);
        if (row == null) row = sheet.createRow(r);
        org.apache.poi.ss.usermodel.Cell cell = row.getCell(c);
        return cell == null ? row.createCell(c) : cell;
    }

    /**
     * 일반 서식은 열두 자리를 넘으면 1.23457E+12 로 줄여 쓴다.
     * 사업자번호·계좌번호가 그렇게 깨지면 안 되니 자릿수 그대로 돌려준다.
     */
    private static String unExp(org.apache.poi.ss.usermodel.Cell cell, String text) {
        if (text == null || (text.indexOf('E') < 0 && text.indexOf('e') < 0)) return text;
        CellType t = cell.getCellType() == CellType.FORMULA ? cell.getCachedFormulaResultType() : cell.getCellType();
        if (t != CellType.NUMERIC) return text;
        try {
            double d = cell.getNumericCellValue();
            if (d != Math.rint(d) || Math.abs(d) >= 1e15) return text;
            return java.math.BigDecimal.valueOf(d).toBigInteger().toString();
        } catch (Exception e) { return text; }
    }

    /** 날짜를 돌려주는 함수들 — 엑셀도 이런 수식을 넣으면 칸을 날짜 서식으로 바꾼다 */
    private static final java.util.regex.Pattern DATE_FX =
            java.util.regex.Pattern.compile("(?i)^=\\s*(DATE|EOMONTH|EDATE|TODAY|NOW|WORKDAY|DATEVALUE)\\s*\\(");

    private static boolean isGeneral(org.apache.poi.ss.usermodel.Cell cell) {
        var st = cell.getCellStyle();
        if (st == null) return true;
        String f = st.getDataFormatString();
        return f == null || f.isBlank() || "General".equalsIgnoreCase(f);
    }

    private static void dateFormat(org.apache.poi.ss.usermodel.Cell cell) {
        var wb = cell.getSheet().getWorkbook();
        var st = wb.createCellStyle();
        if (cell.getCellStyle() != null) st.cloneStyleFrom(cell.getCellStyle());
        st.setDataFormat(wb.createDataFormat().getFormat("yyyy-mm-dd"));
        cell.setCellStyle(st);
    }

    /** 숫자처럼 생긴 것은 숫자로, =로 시작하면 수식으로 넣는다 */
    private void put(org.apache.poi.ss.usermodel.Cell cell, String v) {
        if (v == null || v.isEmpty()) { cell.setBlank(); return; }
        if (v.startsWith("=")) {
            /* 날짜를 내놓는 함수는 엑셀처럼 칸에 날짜 서식을 입힌다 — 안 하면 46081 같은 수로 보인다 */
            if (DATE_FX.matcher(v).find() && isGeneral(cell)) dateFormat(cell);
            /* 아직 덜 쓴 수식(=MEDIAN() 처럼)은 엑셀이 거절한다 — 저장 전체를 날리지 말고 글자로 둔다 */
            try { cell.setCellFormula(v.substring(1)); }
            catch (RuntimeException e) {
                if (cell.getCellType() == CellType.FORMULA) cell.removeFormula();
                cell.setCellValue(v);
            }
            return;
        }
        if (cell.getCellType() == CellType.FORMULA) cell.removeFormula();
        String bare = v.replace(",", "");
        /* 00123 처럼 앞에 0 이 붙은 것은 사원번호·계좌번호다 — 숫자로 바꾸면 0 이 날아간다 */
        boolean leadZero = bare.matches("-?0\\d+(\\.\\d+)?");
        if (!leadZero && bare.matches("-?\\d+(\\.\\d+)?")) { cell.setCellValue(Double.parseDouble(bare)); return; }
        cell.setCellValue(v);
    }

    /** 원래 꾸밈 위에 바뀐 것만 얹는다 */
    private String rubyText(org.apache.poi.ss.usermodel.Cell cell) {
        if (!(cell instanceof org.apache.poi.xssf.usermodel.XSSFCell xcell)
                || cell.getCellType() != CellType.STRING) return null;
        var phonetics = xcell.getRichStringCellValue().getCTRst().getRPhList();
        if (phonetics.isEmpty()) return null;
        var text = new StringBuilder();
        for (var run : phonetics) text.append(run.getT());
        return text.toString();
    }

    private void writeRuby(org.apache.poi.ss.usermodel.Cell cell, String ruby) {
        if (!(cell instanceof org.apache.poi.xssf.usermodel.XSSFCell xcell)
                || cell.getCellType() != CellType.STRING) return;
        var value = xcell.getRichStringCellValue();
        if (value.getString().isEmpty()) return;
        var data = (org.openxmlformats.schemas.spreadsheetml.x2006.main.CTRst) value.getCTRst().copy();
        while (data.sizeOfRPhArray() > 0) data.removeRPh(0);
        if (!ruby.isBlank()) {
            var run = data.addNewRPh();
            run.setT(ruby.strip());
            run.setSb(0);
            run.setEb(value.getString().length());
            if (!data.isSetPhoneticPr()) data.addNewPhoneticPr().setFontId(0);
        } else if (data.isSetPhoneticPr()) {
            data.unsetPhoneticPr();
        }
        xcell.setCellValue(new org.apache.poi.xssf.usermodel.XSSFRichTextString(data));
    }

    private void dress(Workbook wb, org.apache.poi.ss.usermodel.Cell cell,
                       Map<String, Object> want, Map<String, CellStyle> made) {
        String memo = cell.getCellStyle().getIndex() + "|" + want;
        CellStyle ready = made.get(memo);
        if (ready != null) { cell.setCellStyle(ready); return; }

        CellStyle cs = wb.createCellStyle();
        cs.cloneStyleFrom(cell.getCellStyle());

        Object b = want.get("bold"), i = want.get("italic"), u = want.get("underline"), sz = want.get("size");
        if (b != null || i != null || u != null || sz != null) {
            Font old = wb.getFontAt(cs.getFontIndexAsInt());
            Font f = wb.createFont();
            f.setFontName(old.getFontName());
            f.setFontHeightInPoints(sz != null ? (short) (int) toInt(sz) : old.getFontHeightInPoints());
            f.setBold(b != null ? Boolean.TRUE.equals(b) : old.getBold());
            f.setItalic(i != null ? Boolean.TRUE.equals(i) : old.getItalic());
            f.setUnderline(u != null ? (Boolean.TRUE.equals(u) ? Font.U_SINGLE : Font.U_NONE) : old.getUnderline());
            f.setColor(old.getColor());
            cs.setFont(f);
        }
        Object al = want.get("align");
        if (al != null) cs.setAlignment(switch (String.valueOf(al)) {
            case "center" -> HorizontalAlignment.CENTER;
            case "right" -> HorizontalAlignment.RIGHT;
            default -> HorizontalAlignment.LEFT;
        });
        Object fill = want.get("fill");
        if (fill != null && cs instanceof XSSFCellStyle xs) {
            String v = String.valueOf(fill);
            if (v.isEmpty() || v.equals("none")) {
                cs.setFillPattern(FillPatternType.NO_FILL);
            } else {
                xs.setFillForegroundColor(paint(v));
                cs.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            }
        }
        Object va = want.get("valign");
        if (va != null) cs.setVerticalAlignment(switch (String.valueOf(va)) {
            case "top" -> VerticalAlignment.TOP;
            case "bottom" -> VerticalAlignment.BOTTOM;
            default -> VerticalAlignment.CENTER;
        });
        Object ind = want.get("indent");
        if (ind != null) cs.setIndention((short) Math.max(0, Math.min(15, toInt(ind))));
        Object rot = want.get("rotate");
        if (rot != null) cs.setRotation((short) Math.max(-90, Math.min(255, toInt(rot))));
        Object strike2 = want.get("strike");
        if (strike2 != null) {
            Font old = wb.getFontAt(cs.getFontIndexAsInt());
            Font nf = wb.createFont();
            nf.setFontName(old.getFontName()); nf.setFontHeightInPoints(old.getFontHeightInPoints());
            nf.setBold(old.getBold()); nf.setItalic(old.getItalic());
            nf.setUnderline(old.getUnderline()); nf.setColor(old.getColor());
            nf.setStrikeout(Boolean.TRUE.equals(strike2));
            cs.setFont(nf);
        }
        Object wrap = want.get("wrap");
        if (wrap != null) cs.setWrapText(Boolean.TRUE.equals(wrap));
        Object bd = want.get("border");
        if (bd != null) applyBorder(cs, String.valueOf(bd));
        Object nf0 = want.get("numFmt");
        if (nf0 != null) {
            String v = String.valueOf(nf0);
            cs.setDataFormat(wb.createDataFormat().getFormat(v.isEmpty() || v.equals("none") ? "General" : v));
        }
        Object fname = want.get("font");
        if (fname != null) {
            Font old = wb.getFontAt(cs.getFontIndexAsInt());
            Font nf = wb.createFont();
            nf.setFontName(String.valueOf(fname));
            nf.setFontHeightInPoints(old.getFontHeightInPoints());
            nf.setBold(old.getBold()); nf.setItalic(old.getItalic());
            nf.setUnderline(old.getUnderline()); nf.setColor(old.getColor());
            cs.setFont(nf);
        }
        Object ink = want.get("color");
        if (ink != null && cs instanceof XSSFCellStyle xs2) {
            Font old = wb.getFontAt(cs.getFontIndexAsInt());
            XSSFFont nf = (XSSFFont) wb.createFont();
            nf.setFontName(old.getFontName());
            nf.setFontHeightInPoints(old.getFontHeightInPoints());
            nf.setBold(old.getBold());
            nf.setItalic(old.getItalic());
            nf.setUnderline(old.getUnderline());
            String v = String.valueOf(ink);
            if (!v.isEmpty() && !v.equals("none")) {
                nf.setColor(paint(v));
                /* 글꼴 색은 POI 가 RGB 만 베껴 간다 — 테마를 가리키는 색은 직접 적어 준다 */
                if (v.startsWith("theme:")) {
                    var ct = nf.getCTFont();
                    var cc = ct.sizeOfColorArray() == 0 ? ct.addNewColor() : ct.getColorArray(0);
                    if (cc.isSetRgb()) cc.unsetRgb();
                    String[] a = v.split(":");
                    cc.setTheme(Long.parseLong(a[1].trim()));
                    double tint = a.length > 2 && !a[2].isBlank() ? Double.parseDouble(a[2].trim()) : 0;
                    if (tint != 0) cc.setTint(tint); else if (cc.isSetTint()) cc.unsetTint();
                }
            }
            xs2.setFont(nf);
        }

        made.put(memo, cs);
        cell.setCellStyle(cs);
    }

    private static int toInt(Object o) {
        return o instanceof Number n ? n.intValue() : Integer.parseInt(String.valueOf(o));
    }

    /**
     * 색 하나 만들기. 「theme:4:0.4」 처럼 오면 RGB 가 아니라 <b>테마를 가리키는 색</b>으로 만든다.
     * 그래야 나중에 테마를 바꿀 때 그 칸 색도 같이 바뀐다 — 엑셀 색 판 윗줄이 그렇게 돈다.
     */
    private static XSSFColor paint(String v) {
        if (v != null && v.startsWith("theme:")) {
            String[] a = v.split(":");
            XSSFColor c = new XSSFColor();
            c.setTheme(Integer.parseInt(a[1].trim()));
            if (a.length > 2 && !a[2].isBlank()) {
                double tint = Double.parseDouble(a[2].trim());
                if (tint != 0) c.setTint(tint);
            }
            return c;
        }
        return new XSSFColor(hex(v), null);
    }

    private static byte[] hex(String s) {
        String h = s.startsWith("#") ? s.substring(1) : s;
        return new byte[]{(byte) Integer.parseInt(h.substring(0, 2), 16),
                (byte) Integer.parseInt(h.substring(2, 4), 16),
                (byte) Integer.parseInt(h.substring(4, 6), 16)};
    }

    /**
     * 한 번 저장하는 동안 만든 목록 모양. 문단마다 새로 만들지 않으려고 둔다.
     * 저장이 끝나면 비운다 — 다음 저장은 다른 문서일 수 있다.
     */
    private final Map<String, java.math.BigInteger> listCache = new HashMap<>();

    private void writeWord(Path path, Map<String, String> changes,
                           Map<String, Map<String, Object>> styles, List<Op> ops,
                           Map<String, List<Map<String, Object>>> runs) throws IOException {
        listCache.clear();
        if (changes == null && styles == null && (ops == null || ops.isEmpty())
                && (runs == null || runs.isEmpty())) return;
        if (changes == null) changes = Map.of();
        XWPFDocument d;
        try (InputStream in = Files.newInputStream(path)) {
            d = new XWPFDocument(in);
        }
        // 읽을 때와 똑같이 먼저 채워야 자리(p:6 같은)가 같은 문단을 가리킨다
        closeTables(d);
        /*
         * 화면이 보고 있던 문서와 파일이 어긋날 수 있다 — 다른 사람이 먼저 저장했거나,
         * 같은 저장 안에서 앞선 지시가 문단을 지웠거나. 그때 없는 자리를 가리키면
         * 서버가 통째로 멎는다. 그 자리만 건너뛰고 나머지는 저장한다.
         */
        for (var e : changes.entrySet()) {
            // 표 칸은 문단을 여럿 품을 수 있다 — 칸째로 맡긴다
            if (e.getKey().startsWith("t:") && !e.getKey().contains(":bx:")) {
                XWPFTableCell c = wordCellAt(d, e.getKey());
                if (c != null) setCell(c, e.getValue());
                continue;
            }
            XWPFParagraph target = wordParaAt(d, e.getKey());
            if (target != null) setPara(target, e.getValue());
        }
        if (styles != null) {
            for (var e : styles.entrySet()) {
                String[] k = e.getKey().split(":");
                XWPFParagraph p = wordParaAt(d, e.getKey());
                if (isCellKey(k)) {
                    XWPFTableCell c = wordCellAt(d, e.getKey());
                    if (c == null) continue;
                    // 세로 맞춤은 문단이 아니라 칸이 들고 있다 — 문단에 걸면 아무 일도 안 일어난다
                    Object va = e.getValue().get("valign");
                    if (va != null) setCellValign(c, String.valueOf(va));
                    // 칸에 건 꾸밈은 칸 안의 모든 줄에 — 첫 줄만 굵어지면 사람이 고장으로 본다
                    for (XWPFParagraph cp : c.getParagraphs()) applyWordStyle(cp, e.getValue());
                    continue;
                }
                if (p == null) continue;
                applyWordStyle(p, e.getValue());
            }
        }
        if (runs != null) for (var e : runs.entrySet()) {
            if (e.getKey().startsWith("t:") && !e.getKey().contains(":bx:")) {
                XWPFTableCell c = wordCellAt(d, e.getKey());
                if (c != null) setCellRuns(c, e.getValue());
                continue;
            }
            XWPFParagraph p = wordParaAt(d, e.getKey());
            if (p != null) setRuns(p, e.getValue());
        }

        if (ops != null) for (Op o : ops) wordPageOp(d, o);

        /* 원본을 바로 덮어쓰면, 쓰다가 멎었을 때 문서가 반쪽으로 남아 되돌릴 길이 없다.
           옆에 다 쓴 뒤 자리를 바꾼다 — 엑셀 저장이 쓰는 것과 같은 방식이다. */
        Path staged = Files.createTempFile(path.toAbsolutePath().getParent(), ".gw-edit-", ".tmp");
        try {
            try (OutputStream out = Files.newOutputStream(staged)) {
                d.write(out);
            }
            try {
                Files.move(staged, path, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(staged, path, StandardCopyOption.REPLACE_EXISTING);
            }
        } finally {
            Files.deleteIfExists(staged);
            d.close();
        }
    }

    /**
     * 쪽 설정과 머리글·바닥글.
     *
     * 엑셀은 시트마다 인쇄 설정을 들고 있지만, 워드는 문서 끝의 「구역」 하나가
     * 쪽 전체를 다스린다. 그래서 거는 자리가 아주 다르다 — 엑셀 코드를 돌려 쓸 수 없다.
     *
     * 길이 단위는 twip 이고 1 인치가 1440 twip 이다.
     */
    private void wordPageOp(XWPFDocument d, Op o) {
        var body = d.getDocument().getBody();
        var sectPr = body.isSetSectPr() ? body.getSectPr() : body.addNewSectPr();
        switch (o.op() == null ? "" : o.op()) {
            case "margin" -> {
                if (o.num() == null) return;
                long tw = Math.round(o.num() * 1440);
                var mar = sectPr.isSetPgMar() ? sectPr.getPgMar() : sectPr.addNewPgMar();
                mar.setTop(java.math.BigInteger.valueOf(tw));
                mar.setBottom(java.math.BigInteger.valueOf(tw));
                mar.setLeft(java.math.BigInteger.valueOf(tw));
                mar.setRight(java.math.BigInteger.valueOf(tw));
            }
            case "landscape" -> {
                var sz = sectPr.isSetPgSz() ? sectPr.getPgSz() : sectPr.addNewPgSz();
                boolean wide = Boolean.TRUE.equals(o.flag());
                // 가로로 눕힐 때는 방향만 바꾸는 것이 아니라 가로·세로 길이를 맞바꿔야 한다
                long w = sz.getW() == null ? 11906 : ((java.math.BigInteger) sz.getW()).longValue();
                long h = sz.getH() == null ? 16838 : ((java.math.BigInteger) sz.getH()).longValue();
                long longer = Math.max(w, h), shorter = Math.min(w, h);
                sz.setOrient(wide
                        ? org.openxmlformats.schemas.wordprocessingml.x2006.main.STPageOrientation.LANDSCAPE
                        : org.openxmlformats.schemas.wordprocessingml.x2006.main.STPageOrientation.PORTRAIT);
                sz.setW(java.math.BigInteger.valueOf(wide ? longer : shorter));
                sz.setH(java.math.BigInteger.valueOf(wide ? shorter : longer));
            }
            case "paper" -> {
                if (o.num() == null) return;
                // 엑셀 용지 번호를 그대로 받는다 — 화면이 같은 번호를 쓴다
                long[] wh = switch (o.num().intValue()) {
                    case 8 -> new long[]{16838, 23811};   // A3
                    case 11 -> new long[]{8391, 11906};   // A5
                    case 12 -> new long[]{14175, 20013};  // B4
                    case 13 -> new long[]{9978, 14175};   // B5
                    default -> new long[]{11906, 16838};  // A4
                };
                var sz = sectPr.isSetPgSz() ? sectPr.getPgSz() : sectPr.addNewPgSz();
                sz.setW(java.math.BigInteger.valueOf(wh[0]));
                sz.setH(java.math.BigInteger.valueOf(wh[1]));
            }
            case "header", "footer" -> {
                if (o.text() == null) return;
                var policy = d.getHeaderFooterPolicy() == null
                        ? d.createHeaderFooterPolicy() : d.getHeaderFooterPolicy();
                var where = org.apache.poi.wp.usermodel.HeaderFooterType.DEFAULT;
                boolean isHead = "header".equals(o.op());
                // 화면이 보여 준 바로 그 자리를 고친다 — 읽기와 어긋나면 안 된다
                XWPFHeaderFooter part = mainPart(d, isHead);
                if (part == null) part = isHead ? d.createHeader(where) : d.createFooter(where);
                var paras = part.getParagraphs();
                XWPFParagraph hp = paras.isEmpty() ? part.createParagraph() : paras.get(0);
                /* 쪽 번호가 이미 있으면 글자와 번호가 맞붙는다 — 「고친 머리글1」.
                   글자 끝에 한 칸을 붙여 넣는다. 뒤에 따로 넣으면 번호 뒤로 가 버린다. */
                String ht = o.text();
                /* 화면에는 머리글 속 표의 글자까지 붙여 보여 준다 — 그 부분은
                   표가 들고 있으니 떼어 내고 쓴다. 안 떼면 표와 같은 글이 두 벌이 된다. */
                // 붙여 보여 준 것은 붙인 차례의 거꾸로 — 다른 쪽 머리글부터, 그다음 표
                String extra = extraPartsText(d, isHead);
                if (extra != null && ht != null && ht.endsWith(extra)) {
                    ht = ht.substring(0, ht.length() - extra.length()).replaceAll("\\n+$", "");
                }
                String tbl = partTableText(part);
                if (tbl != null && ht != null) {
                    if (ht.endsWith(tbl)) ht = ht.substring(0, ht.length() - tbl.length());
                    ht = ht.replaceAll("\\n+$", "");
                }
                if (hp.getCTP().sizeOfFldSimpleArray() > 0
                        && ht != null && !ht.isBlank() && !ht.endsWith(" ")) ht = ht + " ";
                setPara(hp, ht);
            }
            /* 엔터를 쳤을 때 — 고른 문단 바로 뒤에 새 문단을 끼운다.
               문단을 끝에 붙이면 표 뒤로 밀려나므로 자리를 지켜 넣는다. */
            case "insertPara" -> {
                var paras = d.getParagraphs();
                int idx = Math.max(0, Math.min(o.row(), paras.size() - 1));
                if (paras.isEmpty()) {
                    XWPFParagraph np = d.createParagraph();
                    np.createRun().setText(o.text() == null ? "" : o.text(), 0);
                    return;
                }
                XWPFParagraph after = paras.get(idx);
                /* flag 가 참이면 그 줄 「앞에」 넣는다.
                   표지처럼 문서 맨 앞에 와야 하는 것은 뒤에만 넣을 수 있으면 둘째 줄로 밀린다. */
                boolean before = Boolean.TRUE.equals(o.flag());
                var cursor = after.getCTP().newCursor();
                if (!before) {
                    cursor.toEndToken();
                    while (cursor.hasNextToken() && !cursor.isStart()) cursor.toNextToken();
                }
                XWPFParagraph np = d.insertNewParagraph(cursor);
                cursor.dispose();
                if (np == null) np = d.createParagraph();
                // 새 문단은 앞 문단의 모양을 물려받는다 — 워드도 그렇게 한다
                np.setAlignment(after.getAlignment());
                if (after.getStyleID() != null) np.setStyle(after.getStyleID());
                np.createRun().setText(o.text() == null ? "" : o.text(), 0);
            }
            case "deletePara" -> {
                var paras = d.getParagraphs();
                if (o.row() >= 0 && o.row() < paras.size()) {
                    int pos = d.getPosOfParagraph(paras.get(o.row()));
                    if (pos >= 0) d.removeBodyElement(pos);
                }
            }
            /* 표 넣기 — 고른 문단 뒤에 */
            case "insertTable" -> {
                int rows = Math.max(1, o.rows()), cols = Math.max(1, o.cols());
                var paras = d.getParagraphs();
                XWPFTable tbl;
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) {
                    tbl = d.createTable(rows, cols);
                } else {
                    var cursor = paras.get(o.row()).getCTP().newCursor();
                    cursor.toEndToken();
                    while (cursor.hasNextToken() && !cursor.isStart()) cursor.toNextToken();
                    tbl = d.insertNewTbl(cursor);
                    cursor.dispose();
                    if (tbl == null) tbl = d.createTable(rows, cols);
                    else {
                        while (tbl.getNumberOfRows() < rows) tbl.createRow();
                        for (int r = 0; r < tbl.getNumberOfRows(); r++) {
                            while (tbl.getRow(r).getTableCells().size() < cols) tbl.getRow(r).createCell();
                        }
                    }
                }
                // 워드가 표를 넣을 때 주는 기본 테두리
                tbl.setInsideHBorder(XWPFTable.XWPFBorderType.SINGLE, 4, 0, "000000");
                tbl.setInsideVBorder(XWPFTable.XWPFBorderType.SINGLE, 4, 0, "000000");
            }
            /* 각주·미주 — 쪽 아래(또는 문서 끝)에 따로 적히는 진짜 각주다.
               본문에 「[각주1: …]」 같은 글자를 붙이는 것과는 전혀 다르다. */
            case "footnote", "endnote" -> {
                var paras = d.getParagraphs();
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) return;
                XWPFParagraph host = paras.get(o.row());
                String noteText = o.text() == null ? "" : o.text();
                if ("footnote".equals(o.op())) {
                    var notes = d.getFootnotes().isEmpty() ? d.createFootnotes() : d.createFootnotes();
                    XWPFFootnote fn = notes.createFootnote();
                    noteBody(fn, noteText);
                    host.addFootnoteReference(fn);
                } else {
                    var notes = d.createEndnotes();
                    XWPFEndnote en = notes.createEndnote();
                    noteBody(en, noteText);
                    host.addFootnoteReference(en);
                }
            }
            /* 목차 — 워드가 쪽 번호를 따라가고 F9 로 갱신하는 「필드」로 넣는다.
               글자로 적어 두면 쪽이 바뀌어도 그대로라 쓸모가 없다. */
            case "toc" -> {
                var paras = d.getParagraphs();
                XWPFParagraph host;
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) {
                    host = d.createParagraph();
                } else {
                    var cursor = paras.get(o.row()).getCTP().newCursor();
                    cursor.toEndToken();
                    while (cursor.hasNextToken() && !cursor.isStart()) cursor.toNextToken();
                    host = d.insertNewParagraph(cursor);
                    cursor.dispose();
                    if (host == null) host = d.createParagraph();
                }
                var f = host.getCTP().addNewFldSimple();
                f.setInstr(" TOC \\o \"1-3\" \\h \\z \\u ");
                var r = f.addNewR();
                r.addNewT().setStringValue(o.text() == null ? "목차 — 워드에서 F9 를 누르면 채워집니다" : o.text());
            }
            /* ── 표 고치기 ──
               자리는 sheet=표 번호, row=줄, col=칸 으로 온다.
               워드 표는 줄마다 칸 수가 다를 수 있어(병합) 칸을 다룰 때마다 길이를 다시 본다. */
            case "tblRowAbove", "tblRowBelow" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null) return;
                int at = Math.max(0, Math.min(o.row() + ("tblRowBelow".equals(o.op()) ? 1 : 0),
                        t.getNumberOfRows()));
                int cols = t.getRow(Math.min(o.row(), t.getNumberOfRows() - 1)).getTableCells().size();
                XWPFTableRow nr = at >= t.getNumberOfRows() ? t.createRow() : t.insertNewTableRow(at);
                while (nr.getTableCells().size() < cols) nr.createCell();
            }
            case "tblColLeft", "tblColRight" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null) return;
                int at = o.col() + ("tblColRight".equals(o.op()) ? 1 : 0);
                for (int r = 0; r < t.getNumberOfRows(); r++) {
                    var row = t.getRow(r);
                    int n2 = row.getTableCells().size();
                    if (at >= n2) { row.createCell(); continue; }
                    // 가운데에 넣으려면 XML 자리에 바로 끼운다 — 래퍼에는 그 길이 없다
                    row.getCtRow().insertNewTc(at).addNewP();
                }
            }
            case "tblRowDel" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t != null && o.row() >= 0 && o.row() < t.getNumberOfRows()) t.removeRow(o.row());
            }
            case "tblColDel" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null) return;
                for (int r = 0; r < t.getNumberOfRows(); r++) {
                    var row = t.getRow(r);
                    if (o.col() >= 0 && o.col() < row.getTableCells().size()) row.removeCell(o.col());
                }
            }
            case "tblDel" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null) return;
                int pos = d.getPosOfTable(t);
                if (pos >= 0) d.removeBodyElement(pos);
            }
            /* 칸 합치기 — 가로로 몇 칸을 하나로. 워드가 쓰는 방식(gridSpan)과 같다 */
            case "tblMerge" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || o.row() < 0 || o.row() >= t.getNumberOfRows()) return;
                var row = t.getRow(o.row());
                int from = o.col(), many = Math.max(2, o.cols());
                if (from < 0 || from >= row.getTableCells().size()) return;
                int to = Math.min(from + many - 1, row.getTableCells().size() - 1);
                int span = 0;
                StringBuilder joined = new StringBuilder();
                for (int c = from; c <= to; c++) {
                    var cell = row.getCell(c);
                    span += spanOf(cell);
                    if (c > from && !cell.getText().isBlank()) joined.append(" ").append(cell.getText());
                }
                var head = row.getCell(from);
                if (!joined.isEmpty()) setPara(head.getParagraphs().get(0), head.getText() + joined);
                var tcPr = head.getCTTc().isSetTcPr() ? head.getCTTc().getTcPr() : head.getCTTc().addNewTcPr();
                (tcPr.isSetGridSpan() ? tcPr.getGridSpan() : tcPr.addNewGridSpan())
                        .setVal(java.math.BigInteger.valueOf(span));
                for (int c = to; c > from; c--) row.removeCell(c);
            }
            /* 칸 나누기 — 합쳐 둔 것을 도로 풀거나, 한 칸을 둘로 */
            case "tblSplit" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || o.row() < 0 || o.row() >= t.getNumberOfRows()) return;
                var row = t.getRow(o.row());
                if (o.col() < 0 || o.col() >= row.getTableCells().size()) return;
                var cell = row.getCell(o.col());
                int many = Math.max(2, o.cols());
                var tcPr = cell.getCTTc().getTcPr();
                if (tcPr != null && tcPr.isSetGridSpan()) tcPr.unsetGridSpan();
                for (int i = 1; i < many; i++) row.getCtRow().insertNewTc(o.col() + i).addNewP();
            }
            case "tblRowHeight" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || o.num() == null || o.row() < 0 || o.row() >= t.getNumberOfRows()) return;
                t.getRow(o.row()).setHeight((int) Math.round(o.num() * 20));   // pt → twip
            }
            case "tblCellMargin" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || o.num() == null) return;
                int m = (int) Math.round(o.num() * 20);      // pt → twip
                /* POI 의 setCellMargins 는 0 을 적어 주지 않는다 — 여백을 0 으로
                   되돌리려 해도 전에 넣은 값이 그대로 남는다. XML 에 바로 적는다. */
                var tblPr = t.getCTTbl().getTblPr() == null
                        ? t.getCTTbl().addNewTblPr() : t.getCTTbl().getTblPr();
                var mar = tblPr.isSetTblCellMar() ? tblPr.getTblCellMar() : tblPr.addNewTblCellMar();
                var four = new org.openxmlformats.schemas.wordprocessingml.x2006.main.CTTblWidth[]{
                        mar.isSetTop() ? mar.getTop() : mar.addNewTop(),
                        mar.isSetLeft() ? mar.getLeft() : mar.addNewLeft(),
                        mar.isSetBottom() ? mar.getBottom() : mar.addNewBottom(),
                        mar.isSetRight() ? mar.getRight() : mar.addNewRight()};
                for (var w : four) {
                    w.setType(org.openxmlformats.schemas.wordprocessingml.x2006.main.STTblWidth.DXA);
                    w.setW(java.math.BigInteger.valueOf(m));
                }
            }
            /* 단 — 쪽을 세로로 몇 칸으로 나눈다. 보고서에서 자주 쓴다 */
            case "columns" -> {
                int many = o.num() == null ? 1 : Math.max(1, Math.min(6, o.num().intValue()));
                var cols = sectPr.isSetCols() ? sectPr.getCols() : sectPr.addNewCols();
                cols.setNum(java.math.BigInteger.valueOf(many));
                cols.setSpace(java.math.BigInteger.valueOf(425));   // 칸 사이 0.3cm
                cols.setEqualWidth(true);
            }
            /* 줄 번호 — 왼쪽 여백에 줄마다 번호를 매긴다 */
            case "lineNumbers" -> {
                String how = o.text() == null ? "none" : o.text();
                if ("none".equals(how)) { if (sectPr.isSetLnNumType()) sectPr.unsetLnNumType(); return; }
                var ln = sectPr.isSetLnNumType() ? sectPr.getLnNumType() : sectPr.addNewLnNumType();
                ln.setCountBy(java.math.BigInteger.ONE);
                ln.setRestart(switch (how) {
                    case "page" -> org.openxmlformats.schemas.wordprocessingml.x2006.main.STLineNumberRestart.NEW_PAGE;
                    case "section" -> org.openxmlformats.schemas.wordprocessingml.x2006.main.STLineNumberRestart.NEW_SECTION;
                    default -> org.openxmlformats.schemas.wordprocessingml.x2006.main.STLineNumberRestart.CONTINUOUS;
                });
            }
            /* 하이픈 넣기 — 줄 끝에서 단어를 잘라 붙인다 */
            case "hyphenation" -> {
                var settings = d.getDocument();
                boolean on = Boolean.TRUE.equals(o.flag());
                // 문서 설정은 sectPr 이 아니라 settings 에 있다 — 없으면 만든다
                setAutoHyphen(d, on);
            }
            /* 워터마크 — 쪽 바탕에 비치는 글자. 머리글에 넣는 것이 워드 방식이다 */
            case "watermark" -> {
                var policy = d.getHeaderFooterPolicy() == null
                        ? d.createHeaderFooterPolicy() : d.getHeaderFooterPolicy();
                String text = o.text() == null ? "" : o.text();
                if (text.isBlank()) return;
                policy.createWatermark(text);
            }
            /* 페이지 색 — 쪽 바탕색 */
            case "pageColor" -> {
                String c = hex6(o.text());
                var bg = d.getDocument().isSetBackground()
                        ? d.getDocument().getBackground() : d.getDocument().addNewBackground();
                bg.setColor(c.isBlank() ? "FFFFFF" : c);
            }
            /* 페이지 테두리 — 쪽 가장자리를 두르는 선 */
            case "pageBorder" -> {
                var pgBorders = sectPr.isSetPgBorders() ? sectPr.getPgBorders() : sectPr.addNewPgBorders();
                if (!Boolean.TRUE.equals(o.flag())) {
                    if (sectPr.isSetPgBorders()) sectPr.unsetPgBorders();
                    return;
                }
                line(pgBorders.isSetTop() ? pgBorders.getTop() : pgBorders.addNewTop());
                line(pgBorders.isSetBottom() ? pgBorders.getBottom() : pgBorders.addNewBottom());
                line(pgBorders.isSetLeft() ? pgBorders.getLeft() : pgBorders.addNewLeft());
                line(pgBorders.isSetRight() ? pgBorders.getRight() : pgBorders.addNewRight());
            }
            /* 표 — 머리글 줄을 쪽마다 되풀이 */
            case "tblHeaderRepeat" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || t.getNumberOfRows() == 0) return;
                var row = t.getRow(0);
                var trPr = row.getCtRow().isSetTrPr() ? row.getCtRow().getTrPr() : row.getCtRow().addNewTrPr();
                /* 워드에서 이 단추는 토글이다 — 켤 길만 있으면 한 번 누른 뒤로는
                   되돌릴 수 없다. flag 를 안 주면 지금 상태를 뒤집는다. */
                boolean on = o.flag() != null ? o.flag() : trPr.sizeOfTblHeaderArray() == 0;
                while (trPr.sizeOfTblHeaderArray() > 0) trPr.removeTblHeader(0);
                if (on) trPr.addNewTblHeader();
            }
            /* 표 — 내용·창에 맞추거나 고정 너비로 */
            case "tblAutoFit" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null) return;
                String how = o.text() == null ? "window" : o.text();
                var tblPr = t.getCTTbl().getTblPr();
                if (tblPr == null) tblPr = t.getCTTbl().addNewTblPr();
                var w = tblPr.isSetTblW() ? tblPr.getTblW() : tblPr.addNewTblW();
                if ("window".equals(how)) {
                    w.setType(org.openxmlformats.schemas.wordprocessingml.x2006.main.STTblWidth.PCT);
                    w.setW(java.math.BigInteger.valueOf(5000));      // 100%
                } else if ("content".equals(how)) {
                    w.setType(org.openxmlformats.schemas.wordprocessingml.x2006.main.STTblWidth.AUTO);
                    w.setW(java.math.BigInteger.ZERO);
                } else {
                    w.setType(org.openxmlformats.schemas.wordprocessingml.x2006.main.STTblWidth.DXA);
                    w.setW(java.math.BigInteger.valueOf(9000));
                }
            }
            /* 표 칸 — 글자를 세로로 */
            case "tblTextDir" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || o.row() < 0 || o.row() >= t.getNumberOfRows()) return;
                var row = t.getRow(o.row());
                if (o.col() < 0 || o.col() >= row.getTableCells().size()) return;
                var tcPr = row.getCell(o.col()).getCTTc().isSetTcPr()
                        ? row.getCell(o.col()).getCTTc().getTcPr()
                        : row.getCell(o.col()).getCTTc().addNewTcPr();
                // 워드에서는 누를 때마다 가로·세로가 번갈아 바뀐다
                boolean up = o.flag() != null ? o.flag() : !tcPr.isSetTextDirection();
                if (up) {
                    (tcPr.isSetTextDirection() ? tcPr.getTextDirection() : tcPr.addNewTextDirection())
                            .setVal(org.openxmlformats.schemas.wordprocessingml.x2006.main.STTextDirection.TB_RL);
                } else if (tcPr.isSetTextDirection()) {
                    tcPr.unsetTextDirection();
                }
            }
            /* 책갈피 — 나중에 그 자리로 건너뛸 수 있는 이름표 */
            case "bookmark" -> {
                var paras = d.getParagraphs();
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) return;
                var ctp = paras.get(o.row()).getCTP();
                long id = System.currentTimeMillis() % 100000;
                var start = ctp.addNewBookmarkStart();
                start.setId(java.math.BigInteger.valueOf(id));
                start.setName(o.text() == null ? "책갈피" : o.text());
                ctp.addNewBookmarkEnd().setId(java.math.BigInteger.valueOf(id));
            }
            /* 캡션 — 그림·표 아래에 붙이는 설명. 「캡션」 스타일을 건 문단으로 넣는다 */
            case "caption" -> {
                var paras = d.getParagraphs();
                int idx = Math.max(0, Math.min(o.row(), paras.size() - 1));
                XWPFParagraph np;
                if (paras.isEmpty()) np = d.createParagraph();
                else {
                    var cur = paras.get(idx).getCTP().newCursor();
                    cur.toEndToken();
                    while (cur.hasNextToken() && !cur.isStart()) cur.toNextToken();
                    np = d.insertNewParagraph(cur);
                    cur.dispose();
                    if (np == null) np = d.createParagraph();
                }
                np.setStyle("Caption");
                np.createRun().setText(o.text() == null ? "" : o.text(), 0);
            }
            /* 색인 항목 — 본문에는 안 보이고 색인에만 잡히는 표시(XE 필드) */
            case "indexMark" -> {
                var paras = d.getParagraphs();
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) return;
                /* 색인 표시(XE)는 fldSimple 로 적으면 워드가 그 줄의 글자를 뒤섞어 읽는다.
                   워드가 쓰는 대로 「시작–지시–끝」 세 조각으로 적는다. */
                var ctp2 = paras.get(o.row()).getCTP();
                var r1 = ctp2.addNewR();
                r1.addNewRPr().addNewVanish();
                r1.addNewFldChar().setFldCharType(
                        org.openxmlformats.schemas.wordprocessingml.x2006.main.STFldCharType.BEGIN);
                var r2 = ctp2.addNewR();
                r2.addNewRPr().addNewVanish();
                var it = r2.addNewInstrText();
                it.setStringValue(" XE \"" + (o.text() == null ? "" : o.text()) + "\" ");
                // 앞뒤 공백이 잘리면 필드 지시가 깨진다
                var sp2 = it.newCursor();
                try {
                    sp2.toNextToken();
                    sp2.insertAttributeWithValue(new javax.xml.namespace.QName(
                            "http://www.w3.org/XML/1998/namespace", "space"), "preserve");
                } finally {
                    sp2.dispose();
                }
                var r3 = ctp2.addNewR();
                r3.addNewRPr().addNewVanish();
                r3.addNewFldChar().setFldCharType(
                        org.openxmlformats.schemas.wordprocessingml.x2006.main.STFldCharType.END);
            }
            /* 색인 — 표시해 둔 항목을 모아 보여 주는 필드 */
            case "indexInsert" -> {
                var paras = d.getParagraphs();
                XWPFParagraph host = paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()
                        ? d.createParagraph() : null;
                if (host == null) {
                    var cur = paras.get(o.row()).getCTP().newCursor();
                    cur.toEndToken();
                    while (cur.hasNextToken() && !cur.isStart()) cur.toNextToken();
                    host = d.insertNewParagraph(cur);
                    cur.dispose();
                    if (host == null) host = d.createParagraph();
                }
                var f = host.getCTP().addNewFldSimple();
                f.setInstr(" INDEX \\h \"A\" \\c \"1\" ");
                f.addNewR().addNewT().setStringValue("색인 — 워드에서 F9 를 누르면 채워집니다");
            }
            /* 상호 참조 — 책갈피로 건너뛰는 링크(REF 필드) */
            case "crossRef" -> {
                var paras = d.getParagraphs();
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) return;
                var f = paras.get(o.row()).getCTP().addNewFldSimple();
                f.setInstr(" REF " + (o.text() == null ? "책갈피1" : o.text()) + " \\h ");
                f.addNewR().addNewT().setStringValue(o.text() == null ? "책갈피1" : o.text());
            }
            /* 다단계 목록 — 단계마다 모양이 다른 목록 */
            case "multilevel" -> {
                var paras = d.getParagraphs();
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) return;
                XWPFParagraph p2 = paras.get(o.row());
                int level = Math.max(0, Math.min(2, o.cols()));
                applyMultilevel(d, p2, level);
            }
            /* 표 스타일 — 줄무늬·머리글 강조 같은 미리 만든 모양 */
            case "tblStyle" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null) return;
                String name = o.text() == null ? "TableGrid" : o.text();
                t.setStyleID(name);
            }
            /* 그림 넣기 — 화면이 파일을 읽어 base64 로 보내 준다.
               서버가 파일을 따로 받아 두는 자리가 없어 지시에 실어 보내는 쪽이 간단하다. */
            case "insertPicture" -> {
                if (o.text() == null || o.text().isBlank()) return;
                int comma = o.text().indexOf(',');
                String b64 = comma >= 0 ? o.text().substring(comma + 1) : o.text();
                String head = comma >= 0 ? o.text().substring(0, comma) : "";
                int kind = head.contains("png") ? XWPFDocument.PICTURE_TYPE_PNG
                        : head.contains("gif") ? XWPFDocument.PICTURE_TYPE_GIF
                        : head.contains("bmp") ? XWPFDocument.PICTURE_TYPE_BMP
                        : XWPFDocument.PICTURE_TYPE_JPEG;
                byte[] bytes;
                try {
                    bytes = java.util.Base64.getDecoder().decode(b64.replaceAll("\\s", ""));
                } catch (IllegalArgumentException bad) {
                    return;                      // 깨진 그림은 그냥 넘긴다
                }
                var paras = d.getParagraphs();
                XWPFParagraph host;
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) {
                    host = d.createParagraph();
                } else {
                    var cur = paras.get(o.row()).getCTP().newCursor();
                    cur.toEndToken();
                    while (cur.hasNextToken() && !cur.isStart()) cur.toNextToken();
                    host = d.insertNewParagraph(cur);
                    cur.dispose();
                    if (host == null) host = d.createParagraph();
                }
                int w = o.rows() > 0 ? o.rows() : 300;
                int h = o.cols() > 0 ? o.cols() : 200;
                try (var in = new java.io.ByteArrayInputStream(bytes)) {
                    host.createRun().addPicture(in, kind, "그림", Units.toEMU(w), Units.toEMU(h));
                } catch (Exception e) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "그림을 넣지 못했습니다.");
                }
            }
            /* 편지 병합 — 명단 수만큼 본문을 되풀이하고 «이름» 자리를 바꿔 넣는다.
               워드는 따로 문서를 만들지만, 우리는 한 문서 안에 쪽을 나눠 이어 붙인다. */
            case "mailMerge" -> {
                if (o.text() == null || o.text().isBlank()) return;
                String[] people = o.text().split("\n");
                var origin = new ArrayList<String>();
                var styles2 = new ArrayList<XWPFParagraph>();
                for (XWPFParagraph q : d.getParagraphs()) { origin.add(paraText(q)); styles2.add(q); }
                if (origin.isEmpty()) return;

                // 첫 사람은 있는 본문에 그대로 채운다
                for (int i = 0; i < styles2.size(); i++) {
                    setPara(styles2.get(i), fillFields(origin.get(i), people[0]));
                }
                // 둘째 사람부터는 쪽을 나누고 본문을 복사해 붙인다
                for (int n2 = 1; n2 < people.length; n2++) {
                    XWPFParagraph brk = d.createParagraph();
                    brk.setPageBreak(true);
                    for (String line2 : origin) {
                        XWPFParagraph np = d.createParagraph();
                        np.createRun().setText(fillFields(line2, people[n2]), 0);
                    }
                }
            }
            /* 변경 내용 추적 켜기·끄기 — 문서 설정에 적힌다.
               켜 두면 워드에서 열었을 때부터 고친 자국이 남는다. */
            case "trackChanges" -> setTrackChanges(d, Boolean.TRUE.equals(o.flag()));
            /* 고친 자국 남기기 — 지운 글자는 취소선으로, 넣은 글자는 밑줄로 보이게 */
            case "markChange" -> {
                var paras = d.getParagraphs();
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) return;
                XWPFParagraph p2 = paras.get(o.row());
                String was = o.text() == null ? "" : o.text();
                String now = paraText(p2);
                if (was.equals(now)) return;
                markEdit(p2, was, now);
            }
            /* 인용 — 본문에 「(지은이, 해)」 로 보이는 CITATION 필드 */
            case "citation" -> {
                var paras = d.getParagraphs();
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) return;
                String tag = o.text() == null ? "" : o.text();
                var f = paras.get(o.row()).getCTP().addNewFldSimple();
                f.setInstr(" CITATION " + tag.replace(" ", "") + " \\l 1042 ");
                f.addNewR().addNewT().setStringValue("(" + tag + ")");
            }
            /* 참고 문헌 — 모아 둔 출처를 늘어놓는 BIBLIOGRAPHY 필드 */
            case "bibliography" -> {
                var paras = d.getParagraphs();
                XWPFParagraph host;
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) host = d.createParagraph();
                else {
                    var cur = paras.get(o.row()).getCTP().newCursor();
                    cur.toEndToken();
                    while (cur.hasNextToken() && !cur.isStart()) cur.toNextToken();
                    host = d.insertNewParagraph(cur);
                    cur.dispose();
                    if (host == null) host = d.createParagraph();
                }
                host.setStyle("Heading1");
                host.createRun().setText("참고 문헌", 0);
                XWPFParagraph body2 = d.createParagraph();
                var f = body2.getCTP().addNewFldSimple();
                f.setInstr(" BIBLIOGRAPHY \\l 1042 ");
                f.addNewR().addNewT().setStringValue(
                        o.text() == null ? "워드에서 F9 를 누르면 채워집니다" : o.text());
            }
            /* 도형·텍스트 상자 — 워드 본문에 떠 있는 네모.
               VML 로 적는다. 워드가 오래전부터 읽어 온 방식이라 호환이 넓다. */
            case "insertShape" -> {
                var paras = d.getParagraphs();
                XWPFParagraph host;
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) host = d.createParagraph();
                else {
                    var cur = paras.get(o.row()).getCTP().newCursor();
                    cur.toEndToken();
                    while (cur.hasNextToken() && !cur.isStart()) cur.toNextToken();
                    host = d.insertNewParagraph(cur);
                    cur.dispose();
                    if (host == null) host = d.createParagraph();
                }
                int w = o.rows() > 0 ? o.rows() : 160;
                int h = o.cols() > 0 ? o.cols() : 60;
                String[] parts = (o.text() == null ? "" : o.text()).split("\\|", -1);
                String kind = parts.length > 0 && !parts[0].isBlank() ? parts[0] : "rect";
                // 네 번째 칸은 상자에 적을 글 — 「텍스트 상자」 가 이 자리를 쓴다
                String label = parts.length > 3 ? parts[3] : null;
                addVmlShape(host, kind, w, h, o.text() == null ? null : posOf(o.text()),
                        wrapOf(o.text()), label);
            }
            /* 하이퍼링크 — 누르면 열리는 주소. text 는 「보일 글자|주소」 */
            case "hyperlink" -> {
                var paras = d.getParagraphs();
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) return;
                String[] two = (o.text() == null ? "" : o.text()).split("\\|", 2);
                String label = two.length > 0 ? two[0] : "";
                String url = two.length > 1 ? two[1] : label;
                if (url.isBlank()) return;
                var link = paras.get(o.row()).createHyperlinkRun(url);
                link.setText(label.isBlank() ? url : label);
                link.setColor("0563C1");
                link.setUnderline(UnderlinePatterns.SINGLE);
            }
            /* 링크 해제 — 글자는 남기고 링크만 뗀다.
               「unlink」 는 엑셀 쪽에만 있어서 워드에서는 눌러도 아무 일이 없었다. */
            case "unlink" -> {
                var paras = d.getParagraphs();
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) return;
                var ctp = paras.get(o.row()).getCTP();
                for (int i = ctp.sizeOfHyperlinkArray() - 1; i >= 0; i--) {
                    var hl = ctp.getHyperlinkArray(i);
                    StringBuilder keep = new StringBuilder();
                    for (var cr : hl.getRArray())
                        for (var t : cr.getTArray()) keep.append(t.getStringValue());
                    ctp.removeHyperlink(i);
                    if (keep.length() > 0) {
                        // 뗀 자리에 글자를 도로 넣는다 — 링크를 풀었다고 글이 사라지면 안 된다
                        var nr = ctp.addNewR();
                        nr.addNewT().setStringValue(keep.toString());
                    }
                }
            }
            /* 쪽 번호 — 머리글이나 바닥글에 PAGE 필드를 넣는다 */
            case "pageNumber" -> {
                var policy = d.getHeaderFooterPolicy() == null
                        ? d.createHeaderFooterPolicy() : d.getHeaderFooterPolicy();
                boolean top = "top".equals(o.text());
                XWPFHeaderFooter part = top
                        ? (policy.getDefaultHeader() != null ? policy.getDefaultHeader()
                            : d.createHeader(org.apache.poi.wp.usermodel.HeaderFooterType.DEFAULT))
                        : (policy.getDefaultFooter() != null ? policy.getDefaultFooter()
                            : d.createFooter(org.apache.poi.wp.usermodel.HeaderFooterType.DEFAULT));
                var ps = part.getParagraphs();
                XWPFParagraph hp = ps.isEmpty() ? part.createParagraph() : ps.get(0);
                /* 적어 둔 머리글 글자는 그대로 둔다 — 워드도 쪽 번호를 글자 옆에 붙인다.
                   지우는 것은 전에 넣은 쪽 번호뿐이다.
                   글자가 있었는지는 「지우기 전에」 본다 — 지운 뒤에 getText() 를 부르면
                   POI 가 들고 있던 옛 조각이 끊겨 터진다(두 번째로 누를 때마다). */
                var ctp = hp.getCTP();
                StringBuilder had = new StringBuilder();
                for (var cr : ctp.getRArray())
                    for (var t : cr.getTArray()) had.append(t.getStringValue());
                for (int i = ctp.sizeOfFldSimpleArray() - 1; i >= 0; i--) {
                    if (ctp.getFldSimpleArray(i).getInstr().contains("PAGE"))
                        ctp.removeFldSimple(i);
                }
                boolean hadText = !had.toString().isBlank();
                if (hadText) {
                    // 글자와 번호 사이를 띄운다. 이미 띄어 두었으면 더 넣지 않는다
                    if (!had.toString().endsWith(" ")) hp.createRun().setText(" ", 0);
                }
                else hp.setAlignment(ParagraphAlignment.CENTER);
                var f = hp.getCTP().addNewFldSimple();
                f.setInstr(" PAGE \\* MERGEFORMAT ");
                f.addNewR().addNewT().setStringValue("1");
            }
            case "pageNumberOff" -> {
                var policy = d.getHeaderFooterPolicy();
                if (policy == null) return;
                for (XWPFHeaderFooter part : new XWPFHeaderFooter[]{
                        policy.getDefaultHeader(), policy.getDefaultFooter()}) {
                    if (part == null) continue;
                    for (XWPFParagraph hp : part.getParagraphs()) {
                        // 쪽 번호만 뺀다 — 머리글에 둔 다른 필드까지 지우면 안 된다
                        for (int i = hp.getCTP().sizeOfFldSimpleArray() - 1; i >= 0; i--) {
                            if (hp.getCTP().getFldSimpleArray(i).getInstr().contains("PAGE"))
                                hp.getCTP().removeFldSimple(i);
                        }
                    }
                }
            }
            /* 텍스트를 표로 — 고른 문단들을 쉼표나 탭으로 끊어 표로 만든다 */
            case "textToTable" -> {
                var paras = d.getParagraphs();
                int from = Math.max(0, o.row()), many = Math.max(1, o.rows());
                int to = Math.min(from + many - 1, paras.size() - 1);
                if (from > to) return;
                var lines = new ArrayList<String[]>();
                for (int i = from; i <= to; i++) lines.add(paraText(paras.get(i)).split("[\t,]"));
                int cols = lines.stream().mapToInt(x -> x.length).max().orElse(1);

                var cur = paras.get(to).getCTP().newCursor();
                cur.toEndToken();
                while (cur.hasNextToken() && !cur.isStart()) cur.toNextToken();
                XWPFTable t = d.insertNewTbl(cur);
                cur.dispose();
                if (t == null) t = d.createTable(lines.size(), cols);
                while (t.getNumberOfRows() < lines.size()) t.createRow();
                for (int r = 0; r < lines.size(); r++) {
                    var row = t.getRow(r);
                    while (row.getTableCells().size() < cols) row.createCell();
                    // 글자만 옮기면 링크·각주 표시·그림이 버려진다 — 있던 조각째로 옮긴다
                    for (int c = 0; c < cols; c++) {
                        var cell = row.getCell(c);
                        var cp = cell.getParagraphs().isEmpty()
                                ? cell.addParagraph() : cell.getParagraphs().get(0);
                        for (int i2 = cp.getRuns().size() - 1; i2 >= 0; i2--) cp.removeRun(i2);
                    }
                    pourIntoRow(paras.get(from + r), row, cols);
                }
                t.setInsideHBorder(XWPFTable.XWPFBorderType.SINGLE, 4, 0, "000000");
                t.setInsideVBorder(XWPFTable.XWPFBorderType.SINGLE, 4, 0, "000000");
                // 표로 옮긴 문단은 지운다 (뒤에서부터)
                for (int i = to; i >= from; i--) {
                    int pos = d.getPosOfParagraph(d.getParagraphs().get(i));
                    if (pos >= 0) d.removeBodyElement(pos);
                }
            }
            /* 메모 — 워드 오른쪽에 말풍선으로 뜨는 주석. 본문에는 자리 표시만 남는다 */
            case "comment" -> {
                var paras = d.getParagraphs();
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) return;
                var comments = d.getDocComments() == null ? d.createComments() : d.getDocComments();
                java.math.BigInteger id = java.math.BigInteger.valueOf(
                        Math.abs(System.nanoTime() % 100000));
                var c = comments.createComment(id);
                c.setAuthor("그룹웨어");
                var cp = c.createParagraph();
                cp.createRun().setText(o.text() == null ? "" : o.text(), 0);

                /* 메모가 가리키는 자리는 「글 앞에서 글 뒤까지」여야 한다.
                   둘 다 끝에 붙이면 범위가 비어, 워드에서 무엇에 단 메모인지 알 수 없다. */
                var ctp = paras.get(o.row()).getCTP();
                var crs = ctp.addNewCommentRangeStart();
                crs.setId(id);
                var from = crs.newCursor();
                var to = ctp.newCursor();
                try {
                    if (to.toFirstChild()) {
                        var qn = to.getName();
                        if (qn != null && "pPr".equals(qn.getLocalPart())) to.toNextSibling();
                        from.moveXml(to);        // 만든 뒤 맨 앞으로 옮긴다
                    }
                } catch (Exception ignore) {
                    // 못 옮겨도 메모는 달린다 — 가리키는 범위만 비어 있을 뿐
                } finally {
                    from.dispose();
                    to.dispose();
                }
                ctp.addNewCommentRangeEnd().setId(id);
                var r = ctp.addNewR();
                r.addNewRPr().addNewRStyle().setVal("CommentReference");
                r.addNewCommentReference().setId(id);
            }
            /* 글자 방향 — 쪽 전체를 세로쓰기로 */
            case "textDirection" -> {
                var td = sectPr.isSetTextDirection() ? sectPr.getTextDirection() : sectPr.addNewTextDirection();
                td.setVal(Boolean.TRUE.equals(o.flag())
                        ? org.openxmlformats.schemas.wordprocessingml.x2006.main.STTextDirection.TB_RL
                        : org.openxmlformats.schemas.wordprocessingml.x2006.main.STTextDirection.LR_TB);
            }
            /* 단을 한쪽만 넓게 — 왼쪽·오른쪽 배치 */
            case "columnsSide" -> {
                var cols = sectPr.isSetCols() ? sectPr.getCols() : sectPr.addNewCols();
                cols.setNum(java.math.BigInteger.valueOf(2));
                cols.setEqualWidth(false);
                while (cols.sizeOfColArray() > 0) cols.removeCol(0);
                boolean leftNarrow = "left".equals(o.text());
                var c1 = cols.addNewCol();
                c1.setW(java.math.BigInteger.valueOf(leftNarrow ? 2880 : 6480));
                c1.setSpace(java.math.BigInteger.valueOf(425));
                var c2 = cols.addNewCol();
                c2.setW(java.math.BigInteger.valueOf(leftNarrow ? 6480 : 2880));
            }
            /* 표 스타일 옵션 — 머리글 행·줄무늬 같은 켜고 끄는 칸 */
            case "tblLook" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null) return;
                var tblPr = t.getCTTbl().getTblPr() == null ? t.getCTTbl().addNewTblPr() : t.getCTTbl().getTblPr();
                var look = tblPr.isSetTblLook() ? tblPr.getTblLook() : tblPr.addNewTblLook();
                boolean on = Boolean.TRUE.equals(o.flag());
                switch (o.text() == null ? "" : o.text()) {
                    case "headerRow" -> look.setFirstRow(on);
                    case "totalRow" -> look.setLastRow(on);
                    case "firstCol" -> look.setFirstColumn(on);
                    case "lastCol" -> look.setLastColumn(on);
                    case "bandRow" -> look.setNoHBand(!on);
                    case "bandCol" -> look.setNoVBand(!on);
                    default -> { }
                }
            }
            /* 표 테두리 — 선 종류와 굵기를 한꺼번에 */
            case "tblBorder" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null) return;
                var kind = switch (o.text() == null ? "single" : o.text()) {
                    case "dotted" -> XWPFTable.XWPFBorderType.DOTTED;
                    case "dashed" -> XWPFTable.XWPFBorderType.DASHED;
                    case "double" -> XWPFTable.XWPFBorderType.DOUBLE;
                    case "none" -> XWPFTable.XWPFBorderType.NONE;
                    default -> XWPFTable.XWPFBorderType.SINGLE;
                };
                int sz = o.num() == null ? 4 : (int) Math.round(o.num() * 8);   // pt → 1/8 pt
                String color = "000000";
                t.setInsideHBorder(kind, sz, 0, color);
                t.setInsideVBorder(kind, sz, 0, color);
                t.setTopBorder(kind, sz, 0, color);
                t.setBottomBorder(kind, sz, 0, color);
                t.setLeftBorder(kind, sz, 0, color);
                t.setRightBorder(kind, sz, 0, color);
            }
            /* 문서 기본 글꼴 — 문서 전체의 글꼴을 한 번에 바꾼다.
               테마 파일을 고치는 대신 「기본 서식」에 적는다. 워드가 읽는 결과는 같다. */
            case "docFont" -> {
                if (o.text() == null || o.text().isBlank()) return;
                var styles = d.getStyles() == null ? d.createStyles() : d.getStyles();
                styles.setDefaultFonts(fontOf(o.text()));
                // 이미 글꼴이 박힌 조각은 기본값을 따르지 않으므로 같이 지운다
                for (XWPFParagraph q : d.getParagraphs()) {
                    for (XWPFRun r : q.getRuns()) {
                        var rpr = r.getCTR().getRPr();
                        if (rpr != null && rpr.sizeOfRFontsArray() > 0) rpr.removeRFonts(0);
                    }
                }
            }
            /* 문서 기본 글자 크기 */
            case "docSize" -> {
                if (o.num() == null) return;
                for (XWPFParagraph q : d.getParagraphs()) {
                    for (XWPFRun r : q.getRuns()) r.setFontSize(o.num().intValue());
                }
            }
            /* 표 분할 — 고른 줄부터 아래를 새 표로 떼어낸다 */
            case "tblSplitTable" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || o.row() <= 0 || o.row() >= t.getNumberOfRows()) return;
                var lines = new ArrayList<String[]>();
                for (int r = o.row(); r < t.getNumberOfRows(); r++) {
                    var row = t.getRow(r);
                    String[] cells2 = new String[row.getTableCells().size()];
                    for (int c = 0; c < cells2.length; c++) cells2[c] = row.getCell(c).getText();
                    lines.add(cells2);
                }
                for (int r = t.getNumberOfRows() - 1; r >= o.row(); r--) t.removeRow(r);
                /* 워드는 표 둘 사이에 문단을 하나 둔다 — 없으면 두 표가 도로 붙는다.
                   떼어낸 표도 그 문단 바로 뒤에 놓아야 한다. 끝에 만들면 문서 맨 아래로 날아간다. */
                XWPFParagraph gap = null;
                var cur = t.getCTTbl().newCursor();
                try {
                    if (cur.toNextSibling()) gap = d.insertNewParagraph(cur);
                } catch (Exception ignore) {
                    // 표가 문서 맨 끝이면 아래에서 끝에 붙인다
                } finally {
                    cur.dispose();
                }
                if (gap == null) gap = d.createParagraph();

                XWPFTable t2 = null;
                var cur2 = gap.getCTP().newCursor();
                try {
                    if (cur2.toNextSibling()) t2 = d.insertNewTbl(cur2);
                } catch (Exception ignore) {
                    // 마찬가지
                } finally {
                    cur2.dispose();
                }
                if (t2 == null) {
                    t2 = d.createTable(lines.size(), lines.get(0).length);
                } else {
                    // insertNewTbl 은 한 칸짜리 표를 준다 — 필요한 만큼 늘린다
                    while (t2.getNumberOfRows() < lines.size()) t2.createRow();
                    for (int r = 0; r < t2.getNumberOfRows(); r++) {
                        while (t2.getRow(r).getTableCells().size() < lines.get(0).length)
                            t2.getRow(r).createCell();
                    }
                }
                for (int r = 0; r < lines.size(); r++)
                    for (int c = 0; c < lines.get(r).length; c++)
                        t2.getRow(r).getCell(c).setText(lines.get(r)[c]);
                t2.setInsideHBorder(XWPFTable.XWPFBorderType.SINGLE, 4, 0, "000000");
                t2.setInsideVBorder(XWPFTable.XWPFBorderType.SINGLE, 4, 0, "000000");
            }
            /* 칸 너비 · 줄 높이를 고르게 */
            case "tblColWidth" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || o.num() == null) return;
                int tw = (int) Math.round(o.num() * 20);
                for (int r = 0; r < t.getNumberOfRows(); r++) {
                    var row = t.getRow(r);
                    if (o.col() >= 0 && o.col() < row.getTableCells().size()) {
                        row.getCell(o.col()).setWidth(String.valueOf(tw));
                    }
                }
            }
            case "tblEvenRows" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || t.getNumberOfRows() == 0) return;
                int h = Math.max(1, t.getRow(0).getHeight());
                for (int r = 0; r < t.getNumberOfRows(); r++) t.getRow(r).setHeight(h);
            }
            case "tblEvenCols" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || t.getNumberOfRows() == 0) return;
                int cols = t.getRow(0).getTableCells().size();
                if (cols == 0) return;
                int each = 9000 / cols;
                for (int r = 0; r < t.getNumberOfRows(); r++) {
                    var row = t.getRow(r);
                    for (int c = 0; c < row.getTableCells().size(); c++) {
                        row.getCell(c).setWidth(String.valueOf(each));
                    }
                }
            }
            /* 표 정렬 — 고른 칸을 기준으로 줄을 다시 늘어놓는다 */
            case "tblSort" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || t.getNumberOfRows() < 2) return;
                int key = Math.max(0, o.col());
                boolean desc = Boolean.TRUE.equals(o.flag());
                int from = Boolean.TRUE.equals(o.flag()) && o.rows() == 1 ? 1 : (o.rows() == 1 ? 1 : 0);
                var rows = new ArrayList<String[]>();
                for (int r = from; r < t.getNumberOfRows(); r++) {
                    var row = t.getRow(r);
                    String[] one = new String[row.getTableCells().size()];
                    for (int c = 0; c < one.length; c++) one[c] = row.getCell(c).getText();
                    rows.add(one);
                }
                rows.sort((a2, b2) -> {
                    String x = key < a2.length ? a2[key] : "";
                    String y = key < b2.length ? b2[key] : "";
                    return java.text.Collator.getInstance(java.util.Locale.KOREAN).compare(x, y);
                });
                if (desc) java.util.Collections.reverse(rows);
                for (int r = 0; r < rows.size(); r++) {
                    var row = t.getRow(from + r);
                    for (int c = 0; c < row.getTableCells().size() && c < rows.get(r).length; c++) {
                        row.getCell(c).setText(rows.get(r)[c]);
                    }
                }
            }
            /* 표를 글자로 — 칸을 탭으로 이어 문단으로 되돌린다 */
            case "tblToText" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null) return;
                int rows2 = t.getNumberOfRows();
                /* 표 뒤에 문단을 끼우려면 커서가 「다음 조각이 시작하는 자리」에 서 있어야 한다.
                   표가 문서 맨 끝이면 그런 자리가 없으므로 그때는 끝에 붙인다. */
                /* 넣을 때마다 커서를 새로 잡는다. 한 커서를 이어 쓰면 두 번째 문단이
                   첫 문단 「안」으로 들어가 문서가 깨진다 — POI 가 넣은 뒤 커서를
                   새 문단의 끝 토큰에 두기 때문이다. */
                org.apache.xmlbeans.XmlObject anchor = t.getCTTbl();
                for (int r = 0; r < rows2; r++) {
                    XWPFParagraph np = null;
                    var cur = anchor.newCursor();
                    try {
                        if (cur.toNextSibling()) np = d.insertNewParagraph(cur);
                    } catch (Exception ignore) {
                        // 자리를 못 잡으면 끝에 붙인다
                    } finally {
                        cur.dispose();
                    }
                    if (np == null) np = d.createParagraph();   // 표가 문서 맨 끝일 때
                    /* 글자만 옮기면 칸 안의 링크·각주 표시·그림이 버려진다 — 조각째로 옮긴다.
                       칸 사이는 탭으로, 칸 안에 줄이 여럿이면 줄바꿈으로 잇는다. */
                    var row = t.getRow(r);
                    for (int c = 0; c < row.getTableCells().size(); c++) {
                        if (c > 0) np.createRun().addTab();
                        var cps = row.getCell(c).getParagraphs();
                        for (int k = 0; k < cps.size(); k++) {
                            if (k > 0) np.createRun().addBreak();
                            pourParaInto(cps.get(k), np);
                        }
                    }
                    anchor = np.getCTP();
                }
                int pos = d.getPosOfTable(t);
                if (pos >= 0) d.removeBodyElement(pos);
            }
            /* 표 수식 — 세로로 더한 값을 그 칸에 적는다 */
            case "tblSum" -> {
                XWPFTable t = tableAt(d, o.sheet());
                if (t == null || o.row() < 0 || o.row() >= t.getNumberOfRows()) return;
                int col = Math.max(0, o.col());
                double sum = 0;
                for (int r = 0; r < o.row(); r++) {
                    var row = t.getRow(r);
                    if (col >= row.getTableCells().size()) continue;
                    String v = row.getCell(col).getText().replaceAll("[^0-9.-]", "");
                    try { sum += Double.parseDouble(v); } catch (NumberFormatException ignore) { }
                }
                var cell = t.getRow(o.row()).getCell(col);
                if (cell != null) {
                    String out = sum == Math.floor(sum)
                            ? String.format("%,d", (long) sum) : String.format("%,.2f", sum);
                    cell.setText(out);
                }
            }
            /* 차트 — 워드 안에 진짜 차트로 들어간다. 그림이 아니라 고칠 수 있는 차트다.
               보낼 자료는 「이름,값」 을 줄마다 적어 보낸다. */
            case "insertChart" -> {
                var paras = d.getParagraphs();
                XWPFParagraph host;
                if (paras.isEmpty() || o.row() < 0 || o.row() >= paras.size()) host = d.createParagraph();
                else {
                    var cur = paras.get(o.row()).getCTP().newCursor();
                    cur.toEndToken();
                    while (cur.hasNextToken() && !cur.isStart()) cur.toNextToken();
                    host = d.insertNewParagraph(cur);
                    cur.dispose();
                    if (host == null) host = d.createParagraph();
                }
                var names = new ArrayList<String>();
                var values = new ArrayList<Double>();
                for (String line2 : (o.text() == null ? "" : o.text()).split("\n")) {
                    String[] two = line2.split(",", 2);
                    if (two.length < 2) continue;
                    try {
                        values.add(Double.parseDouble(two[1].replaceAll("[^0-9.-]", "")));
                        names.add(two[0].trim());
                    } catch (NumberFormatException ignore) { }
                }
                if (names.isEmpty()) { names.add("항목"); values.add(1.0); }
                try {
                    var chart = d.createChart(host.createRun(),
                            Units.toEMU(o.rows() > 0 ? o.rows() : 400),
                            Units.toEMU(o.cols() > 0 ? o.cols() : 250));
                    var cats = org.apache.poi.xddf.usermodel.chart.XDDFDataSourcesFactory
                            .fromArray(names.toArray(new String[0]));
                    var vals = org.apache.poi.xddf.usermodel.chart.XDDFDataSourcesFactory
                            .fromArray(values.toArray(new Double[0]));
                    String kind = o.text() == null ? "bar" : "bar";
                    var bottom = chart.createCategoryAxis(org.apache.poi.xddf.usermodel.chart.AxisPosition.BOTTOM);
                    var left = chart.createValueAxis(org.apache.poi.xddf.usermodel.chart.AxisPosition.LEFT);
                    left.setCrosses(org.apache.poi.xddf.usermodel.chart.AxisCrosses.AUTO_ZERO);
                    var data = chart.createData(
                            "line".equals(kind) ? org.apache.poi.xddf.usermodel.chart.ChartTypes.LINE
                                                : org.apache.poi.xddf.usermodel.chart.ChartTypes.BAR,
                            bottom, left);
                    var series = data.addSeries(cats, vals);
                    series.setTitle("값", null);
                    chart.plot(data);
                } catch (Exception e) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "차트를 넣지 못했습니다.");
                }
            }
            default -> { /* 워드가 받지 않는 지시는 그냥 넘긴다 */ }
        }
    }

    /**
     * 문단을 목록으로 만든다. 글머리 기호도 번호 매기기도 워드에서는 같은 장치다.
     *
     * 같은 모양의 목록은 한 번만 만들어 두고 돌려 쓴다. 문단마다 새로 만들면
     * 줄마다 번호가 1 부터 다시 시작한다 — 워드에서 열어 보면 바로 티가 난다.
     *
     * {@code fmt} 가 "none" 이면 목록을 푼다.
     */
    private void applyList(XWPFParagraph p, String fmt, String text) {
        if ("none".equals(fmt) || fmt.isBlank()) {
            if (p.getCTP().isSetPPr() && p.getCTP().getPPr().isSetNumPr()) {
                p.getCTP().getPPr().unsetNumPr();
            }
            return;
        }
        XWPFDocument d = p.getDocument();
        XWPFNumbering numbering = d.getNumbering() == null ? d.createNumbering() : d.getNumbering();

        // 이미 같은 모양이 문서에 있으면 그것을 쓴다.
        // 새로 만들어 붙이면 번호가 1 부터 다시 시작하고, 저장할 때마다 목록 정의가 쌓인다.
        String want = fmt + "\u0000" + text;
        java.math.BigInteger numId = listCache.get(want);
        if (numId == null) numId = findList(numbering, fmt, text);
        if (numId == null) {
            var want2 = org.openxmlformats.schemas.wordprocessingml.x2006.main.STNumberFormat.Enum.forString(fmt);
            if (want2 == null) return;                       // 모르는 모양이면 그냥 둔다

            var ctAbs = org.openxmlformats.schemas.wordprocessingml.x2006.main.CTAbstractNum.Factory.newInstance();
            // 문서에 이미 있는 번호와 겹치면 그 목록을 덮어써, 다른 문단의 모양까지 바뀐다
            ctAbs.setAbstractNumId(java.math.BigInteger.valueOf(nextAbstractId(numbering)));
            var lvl = ctAbs.addNewLvl();
            lvl.setIlvl(java.math.BigInteger.ZERO);
            lvl.addNewNumFmt().setVal(want2);
            lvl.addNewLvlText().setVal(text);
            lvl.addNewStart().setVal(java.math.BigInteger.ONE);
            // 목록은 한 칸 들여쓰고 글자는 그보다 조금 더 들어간다 — 워드 기본값과 같게
            var ppr = lvl.addNewPPr();
            var ind = ppr.addNewInd();
            ind.setLeft(java.math.BigInteger.valueOf(TWIP_PER_LEVEL));
            ind.setHanging(java.math.BigInteger.valueOf(360));

            var absId = numbering.addAbstractNum(new XWPFAbstractNum(ctAbs, numbering));
            numId = numbering.addNum(absId);
            listCache.put(want, numId);
        }
        p.setNumID(numId);
    }

    /**
     * 각주·미주 본문을 적는다.
     *
     * POI 가 새로 만든 각주는 겉껍데기뿐이라 글자를 담을 문단이 없고,
     * 래퍼에는 문단을 더하는 길도 없다. 그래서 XML 에 바로 적는다.
     * 앞에 「각주 번호 자리」(footnoteRef)를 두어야 워드가 번호를 매겨 준다.
     */
    private void noteBody(XWPFAbstractFootnoteEndnote note, String text) {
        var ct = note.getCTFtnEdn();
        while (ct.sizeOfPArray() > 0) ct.removeP(0);
        var ctp = ct.addNewP();
        ctp.addNewPPr().addNewPStyle().setVal("FootnoteText");

        var mark = ctp.addNewR();
        mark.addNewRPr().addNewRStyle().setVal("FootnoteReference");
        mark.addNewFootnoteRef();

        ctp.addNewR().addNewT().setStringValue(" " + text);
    }

    /**
     * 다단계 목록 — 1. / 1.1 / 1.1.1 처럼 단계마다 모양이 다른 목록.
     * 세 단계를 한 번에 만들어 두고 문단이 몇 단계인지만 정해 준다.
     */
    private void applyMultilevel(XWPFDocument d, XWPFParagraph p, int level) {
        XWPFNumbering numbering = d.getNumbering() == null ? d.createNumbering() : d.getNumbering();
        java.math.BigInteger numId = listCache.get("multi");
        if (numId == null) {
            var ctAbs = org.openxmlformats.schemas.wordprocessingml.x2006.main.CTAbstractNum.Factory.newInstance();
            ctAbs.setAbstractNumId(java.math.BigInteger.valueOf(nextAbstractId(numbering)));
            String[] texts = { "%1.", "%1.%2.", "%1.%2.%3." };
            for (int i = 0; i < 3; i++) {
                var lvl = ctAbs.addNewLvl();
                lvl.setIlvl(java.math.BigInteger.valueOf(i));
                lvl.addNewNumFmt().setVal(org.openxmlformats.schemas.wordprocessingml.x2006.main.STNumberFormat.DECIMAL);
                lvl.addNewLvlText().setVal(texts[i]);
                lvl.addNewStart().setVal(java.math.BigInteger.ONE);
                var ind = lvl.addNewPPr().addNewInd();
                ind.setLeft(java.math.BigInteger.valueOf(TWIP_PER_LEVEL * (i + 1L)));
                ind.setHanging(java.math.BigInteger.valueOf(360));
            }
            var absId = numbering.addAbstractNum(new XWPFAbstractNum(ctAbs, numbering));
            numId = numbering.addNum(absId);
            listCache.put("multi", numId);
        }
        p.setNumID(numId);
        var pr = p.getCTP().isSetPPr() ? p.getCTP().getPPr() : p.getCTP().addNewPPr();
        var numPr = pr.isSetNumPr() ? pr.getNumPr() : pr.addNewNumPr();
        (numPr.isSetIlvl() ? numPr.getIlvl() : numPr.addNewIlvl())
                .setVal(java.math.BigInteger.valueOf(level));
    }

    /** 하이픈 자동 넣기. 문서 전체 설정이라 settings 에 적는다 */
    private void setAutoHyphen(XWPFDocument d, boolean on) {
        try {
            var settings = d.getPackage().getPartsByName(
                    java.util.regex.Pattern.compile("/word/settings.xml"));
            // POI 에 바로 되는 자리가 없다 — 설정 파일이 없으면 그냥 넘어간다
            if (settings.isEmpty()) return;
            var part = settings.get(0);
            String xml;
            try (var in = part.getInputStream()) {
                xml = new String(in.readAllBytes(), StandardCharsets.UTF_8);
            }
            xml = xml.replaceAll("<w:autoHyphenation[^/]*/>", "");
            if (on) xml = xml.replace("</w:settings>", "<w:autoHyphenation w:val=\"true\"/></w:settings>");
            try (var out = part.getOutputStream()) {
                out.write(xml.getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignore) {
            // 설정을 못 고쳐도 문서 자체는 멀쩡하다
        }
    }

    /** 문단 테두리 한 변 — 워드 기본과 같은 가는 실선 */
    private void line(org.openxmlformats.schemas.wordprocessingml.x2006.main.CTBorder b) {
        b.setVal(org.openxmlformats.schemas.wordprocessingml.x2006.main.STBorder.SINGLE);
        b.setSz(java.math.BigInteger.valueOf(4));
        b.setSpace(java.math.BigInteger.ZERO);
        b.setColor("auto");
    }

    /**
     * 편지 병합 자리 채우기.
     *
     * 명단 한 줄은 「이름,주소」 처럼 쉼표로 나뉜다.
     * 본문의 «이름»·«주소» 를 그 값으로 바꾼다 — 워드가 쓰는 겹화살괄호 그대로다.
     */
    private String fillFields(String line, String person) {
        if (line == null) return "";
        String[] parts = person.split(",");
        String name = parts.length > 0 ? parts[0].trim() : "";
        String addr = parts.length > 1 ? parts[1].trim() : "";
        return line.replace("\u00ab이름\u00bb", name)
                   .replace("\u00ab주소\u00bb", addr)
                   .replace("\u00ab받는사람\u00bb", name);
    }

    /** 변경 내용 추적을 켜고 끈다. 문서 전체 설정이라 settings 에 적는다 */
    private void setTrackChanges(XWPFDocument d, boolean on) {
        try {
            var parts = d.getPackage().getPartsByName(
                    java.util.regex.Pattern.compile("/word/settings.xml"));
            if (parts.isEmpty()) return;
            var part = parts.get(0);
            String xml;
            try (var in = part.getInputStream()) {
                xml = new String(in.readAllBytes(), StandardCharsets.UTF_8);
            }
            xml = xml.replaceAll("<w:trackChanges[^/]*/>", "");
            if (on) xml = xml.replace("</w:settings>", "<w:trackChanges/></w:settings>");
            try (var out = part.getOutputStream()) {
                out.write(xml.getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignore) {
            // 설정을 못 고쳐도 문서 자체는 멀쩡하다
        }
    }

    /**
     * 고친 자국을 문단에 남긴다.
     *
     * 옛 글자는 「지움」(w:del), 새 글자는 「넣음」(w:ins)으로 적는다.
     * 워드에서 열면 지운 쪽은 취소선, 넣은 쪽은 밑줄로 보이고 적용·거부를 누를 수 있다.
     */
    private void markEdit(XWPFParagraph p, String was, String now) {
        var ctp = p.getCTP();
        /*
         * 글자를 내는 것은 다 걷어 낸다 — 링크 안의 글자와, 앞서 남긴 「넣은 자국」까지.
         * 안 걷어 내면 was·now 에 이미 든 그 글자가 한 벌 더 남아, 고칠 때마다 두 배가 된다.
         * 그림과 각주 표시는 글자가 아니므로 그대로 둔다 — 걷어 내면 사라져 버린다.
         * 지운 자국(w:del)은 둔다. 고친 내력이라 워드도 쌓아 둔다.
         */
        for (int i = ctp.sizeOfRArray() - 1; i >= 0; i--) {
            var ctr = ctp.getRArray(i);
            boolean keep = ctr.sizeOfDrawingArray() > 0 || ctr.sizeOfPictArray() > 0
                    || ctr.sizeOfObjectArray() > 0
                    || ctr.sizeOfFootnoteReferenceArray() > 0 || ctr.sizeOfEndnoteReferenceArray() > 0
                    || ctr.sizeOfCommentReferenceArray() > 0;
            if (!keep) ctp.removeR(i);
        }
        for (int i = ctp.sizeOfInsArray() - 1; i >= 0; i--) ctp.removeIns(i);
        for (int i = ctp.sizeOfHyperlinkArray() - 1; i >= 0; i--) ctp.removeHyperlink(i);
        long id = Math.abs(System.nanoTime() % 100000);
        var when = java.util.Calendar.getInstance();

        if (!was.isBlank()) {
            var del = ctp.addNewDel();
            del.setId(java.math.BigInteger.valueOf(id));
            del.setAuthor("그룹웨어");
            del.setDate(when);
            var r = del.addNewR();
            r.addNewDelText().setStringValue(was);
        }
        if (!now.isBlank()) {
            var ins = ctp.addNewIns();
            ins.setId(java.math.BigInteger.valueOf(id + 1));
            ins.setAuthor("그룹웨어");
            ins.setDate(when);
            ins.addNewR().addNewT().setStringValue(now);
        }
    }

    /**
     * 도형 하나를 문단에 붙인다.
     *
     * 문단 XML 을 통째로 만들어 갈아 끼운다. 조각조각 붙이면 네임스페이스가 꼬여
     * 워드가 도형을 못 알아본다.
     *
     * VML 로 적는 것은 워드가 오래전부터 읽어 온 방식이라 호환이 넓기 때문이다.
     * 글자를 칠 수 있는 네모(텍스트 상자)까지 한 벌로 넣는다.
     */
    private void addVmlShape(XWPFParagraph host, String kind, int w, int h,
                             String where, String wrap) {
        addVmlShape(host, kind, w, h, where, wrap, null);
    }

    private void addVmlShape(XWPFParagraph host, String kind, int w, int h,
                             String where, String wrap, String label) {
        String type = switch (kind) {
            case "oval" -> "oval";
            case "roundrect" -> "roundrect";
            case "line" -> "line";
            default -> "rect";
        };
        String W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        // 텍스트 상자에 적을 글. 꺾쇠·앰퍼샌드는 XML 을 깨뜨리니 먼저 막는다
        String inner = label == null || label.isBlank() ? "<w:p/>"
                : "<w:p><w:r><w:t xml:space=\"preserve\">"
                  + label.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                  + "</w:t></w:r></w:p>";
        String box = "line".equals(type) ? ""
                : "<v:textbox><w:txbxContent>" + inner + "</w:txbxContent></v:textbox>";
        /*
         * 자리와 글 감싸기.
         *
         * 「텍스트 줄 안」이면 글 사이에 글자처럼 끼고, 그 밖에는 쪽 위에 떠서
         * 글이 도형을 비켜 간다. 워드가 VML 에 적는 방식 그대로다.
         */
        String place = "", wrapXml = "";
        if (!"inline".equals(where) && where != null && !where.isBlank()) {
            String side = switch (where) {
                case "left" -> "left";
                case "right" -> "right";
                default -> "center";
            };
            /* 「글 뒤」는 z-index 가 음수여야 글 밑에 깔린다. 양수면 글을 덮어
               가려 버린다 — 워드에서도 이 숫자 하나로 앞뒤가 갈린다. */
            String z = "behind".equals(wrap) ? "-1" : "1";
            place = ";position:absolute;mso-position-horizontal:" + side
                  + ";mso-position-horizontal-relative:margin;z-index:" + z;
            String wt = switch (wrap == null ? "square" : wrap) {
                case "tight" -> "<w10:wrap type=\"tight\"/>";
                case "through" -> "<w10:wrap type=\"through\"/>";
                case "topBottom" -> "<w10:wrap type=\"topAndBottom\"/>";
                case "behind" -> "<w10:wrap type=\"none\"/>";
                case "front" -> "<w10:wrap type=\"none\"/>";
                default -> "<w10:wrap type=\"square\"/>";
            };
            if ("behind".equals(wrap)) place += ";mso-position-vertical-relative:text;v-text-anchor:top";
            wrapXml = wt;
        }
        /* 문단이 아니라 「조각」 하나를 만들어 지금 문단 안에 넣는다.
           문단째로 만들어 set 하면 문단 안에 문단이 한 겹 더 생겨
           (<w:p><w:p>…</w:p></w:p>) 진짜 워드가 문서를 아예 열지 못한다. */
        /* 선은 폭·높이로 그리지 않는다. 어디서 어디까지인지(from·to)를 적어야 하고,
           채우기도 없다. width/height 로 적으면 워드가 도형으로 못 알아보고
           「SHAPE 필드」라는 빈 자리로 떨어뜨린다. */
        String shape = "line".equals(type)
                // 띄운 선은 position:absolute 가 이미 place 에 들어 있다 — 두 번 적으면 안 된다
                ? "<v:line style=\"" + (place.isEmpty() ? "position:relative"
                        : "width:" + w + "pt;height:1pt" + place) + "\""
                  + " from=\"0,0\" to=\"" + w + "pt,0\""
                  + " strokecolor=\"#1f2430\" strokeweight=\"1pt\">" + wrapXml + "</v:line>"
                : "<v:" + type + " style=\"width:" + w + "pt;height:" + h + "pt" + place + "\""
                  + " fillcolor=\"#ffffff\" strokecolor=\"#1f2430\" strokeweight=\"1pt\">"
                  + box + wrapXml + "</v:" + type + ">";
        String xml = "<w:r xmlns:w=\"" + W + "\" xmlns:v=\"urn:schemas-microsoft-com:vml\""
                + " xmlns:w10=\"urn:schemas-microsoft-com:office:word\">"
                + "<w:pict>" + shape + "</w:pict></w:r>";
        try {
            var parsed = org.apache.xmlbeans.XmlObject.Factory.parse(xml);
            var src = parsed.newCursor();
            var dst = host.getCTP().newCursor();
            try {
                src.toFirstChild();        // 만든 <w:r>
                dst.toEndToken();          // 문단 끝
                src.copyXml(dst);
            } finally {
                src.dispose();
                dst.dispose();
            }
        } catch (Exception e) {
            // 도형을 못 넣어도 문서 자체는 멀쩡하다 — 빈 문단으로 남는다
        }
    }

    /** 이름으로 글꼴 꾸러미를 만든다 — 한글·영문 모두 같은 글꼴로 */
    private org.openxmlformats.schemas.wordprocessingml.x2006.main.CTFonts fontOf(String name) {
        var f = org.openxmlformats.schemas.wordprocessingml.x2006.main.CTFonts.Factory.newInstance();
        f.setAscii(name);
        f.setHAnsi(name);
        f.setEastAsia(name);
        f.setCs(name);
        return f;
    }

    /**
     * 글자 꾸밈(rPr) 안에 요소 하나를 넣거나 뺀다.
     *
     * POI 가 자리를 내주지 않는 것들(문자 테두리·음영)을 위해 XML 을 바로 만진다.
     * xml 이 null 이면 그 요소를 뺀다.
     */
    private void setRunXml(XWPFRun r, String tag, String xml) {
        try {
            var rpr = r.getCTR().isSetRPr() ? r.getCTR().getRPr() : r.getCTR().addNewRPr();
            // 이미 있으면 먼저 뺀다 — 두 번 들어가면 워드가 문서를 못 읽는다
            var cur = rpr.newCursor();
            cur.toFirstChild();
            boolean more = true;
            while (more) {
                var nm = cur.getName();
                if (nm != null && tag.equals(nm.getLocalPart())) { cur.removeXml(); more = cur.isStart(); }
                else more = cur.toNextSibling();
            }
            cur.dispose();
            if (xml == null) return;
            String full = "<w:rPr xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\">"
                    + xml + "</w:rPr>";
            var parsed = org.apache.xmlbeans.XmlObject.Factory.parse(full);
            var from = parsed.newCursor();
            from.toFirstChild();      // w:rPr
            from.toFirstChild();      // 넣을 요소
            var to = rpr.newCursor();
            to.toEndToken();
            from.copyXml(to);
            from.dispose();
            to.dispose();
        } catch (Exception e) {
            // 못 넣어도 글자 자체는 멀쩡하다
        }
    }

    /** 도형 지시는 「모양|자리|감싸기」로 온다 */
    private String posOf(String spec) {
        String[] k = spec.split("\\|");
        return k.length > 1 ? k[1] : "inline";
    }
    private String wrapOf(String spec) {
        String[] k = spec.split("\\|");
        return k.length > 2 ? k[2] : "square";
    }

    /** 표 번호로 표 찾기 */
    private XWPFTable tableAt(XWPFDocument d, int no) {
        var list = d.getTables();
        return no >= 0 && no < list.size() ? list.get(no) : null;
    }

    /** 이 칸이 가로로 몇 칸을 먹고 있나 */
    private int spanOf(XWPFTableCell cell) {
        var tcPr = cell.getCTTc().getTcPr();
        if (tcPr == null || !tcPr.isSetGridSpan() || tcPr.getGridSpan().getVal() == null) return 1;
        return Math.max(1, ((java.math.BigInteger) tcPr.getGridSpan().getVal()).intValue());
    }

    /**
     * 색을 RRGGBB 여섯 자리로. 「파랑」 같은 말이나 깨진 값이 오면 빈 글자를 준다.
     * 그냥 넘기면 문서 규격이 거부해 저장이 통째로 멎는다.
     */
    private String hex6(Object raw) {
        if (raw == null) return "";
        String c = String.valueOf(raw).trim().replace("#", "");
        if (c.isBlank() || "none".equalsIgnoreCase(c) || "auto".equalsIgnoreCase(c)) return "";
        return c.matches("[0-9A-Fa-f]{6}") ? c.toUpperCase() : "";
    }

    /** "t:0:1:2" 가 가리키는 표 칸. 없으면 null */
    private XWPFTableCell wordCellAt(XWPFDocument d, String at) {
        String[] k = at.split(":");
        if (!isCellKey(k)) return null;
        try {
            List<XWPFTable> tables = d.getTables();
            XWPFTableCell cell = null;
            /* 자리 이름은 세 칸씩 늘어난다 — t:0:1:2 는 겉 표의 칸,
               t:0:1:2:0:0:0 은 그 칸이 품은 속 표의 칸이다.
               속 표를 못 찾아가면 사람이 화면에서 고친 글자가 조용히 버려진다. */
            for (int i = 1; i + 2 < k.length; i += 3) {
                int ti = Integer.parseInt(k[i]);
                if (ti < 0 || ti >= tables.size()) return null;
                XWPFTable t = tables.get(ti);
                int ri = Integer.parseInt(k[i + 1]);
                if (ri < 0 || ri >= t.getNumberOfRows()) return null;
                XWPFTableRow row = t.getRow(ri);
                int ci = Integer.parseInt(k[i + 2]);
                if (ci < 0 || ci >= row.getTableCells().size()) return null;
                cell = row.getCell(ci);
                tables = cell.getTables();
            }
            return cell;
        } catch (NumberFormatException bad) {
            return null;
        }
    }

    /**
     * 표 뒤에는 문단이 와야 한다 — 본문 끝도, 칸 끝도.
     *
     * 규격이 그렇고, 워드는 빠져 있으면 제 손으로 빈 문단을 하나 끼워 넣어 보여 준다.
     * 우리가 안 채우면 사람이 워드에서 보는 줄과 우리 화면의 줄이 하나씩 어긋난다.
     */
    private void closeTables(XWPFDocument d) {
        var body = d.getDocument().getBody();
        String last = null;
        boolean atSect = false;
        var cur = body.newCursor();
        try {
            if (cur.toFirstChild()) {
                do {
                    var q = cur.getName();
                    String nm = q == null ? "" : q.getLocalPart();
                    if ("sectPr".equals(nm)) { atSect = true; break; }
                    last = nm;
                } while (cur.toNextSibling());
            }
        } finally { cur.dispose(); }
        if ("tbl".equals(last)) {
            /* POI 가 들고 있는 문단 목록까지 같이 늘어나야 한다 —
               XML 에만 넣으면 바로 뒤에서 읽을 때 그 문단이 없는 것이 된다. */
            if (atSect) {
                var at = body.newCursor();
                boolean put = false;
                if (at.toFirstChild()) {
                    do {
                        var q = at.getName();
                        if (q != null && "sectPr".equals(q.getLocalPart())) {
                            d.insertNewParagraph(at);
                            put = true;
                            break;
                        }
                    } while (at.toNextSibling());
                }
                if (!put) { at.dispose(); d.createParagraph(); }
            } else {
                d.createParagraph();
            }
        }
        for (XWPFTable t : d.getTables()) closeCells(t);
    }

    /** 칸이 표로 끝나면 빈 문단을 하나 붙인다. 속 표도 같이 본다 */
    private void closeCells(XWPFTable t) {
        for (XWPFTableRow row : t.getRows()) {
            for (XWPFTableCell c : row.getTableCells()) {
                String last = null;
                var cc = c.getCTTc().newCursor();
                try {
                    if (cc.toFirstChild()) {
                        do {
                            var q = cc.getName();
                            String nm = q == null ? "" : q.getLocalPart();
                            if (!"tcPr".equals(nm)) last = nm;
                        } while (cc.toNextSibling());
                    }
                } finally { cc.dispose(); }
                if ("tbl".equals(last)) c.addParagraph();
                for (XWPFTable inner : c.getTables()) closeCells(inner);
            }
        }
    }

    /** 표 칸에 달린 텍스트 상자 속 문단들 — 칸이 품은 문단을 차례로 훑는다 */
    private List<XWPFParagraph> cellBoxParas(XWPFTableCell c) {
        var out = new ArrayList<XWPFParagraph>();
        for (XWPFParagraph p : c.getParagraphs()) out.addAll(boxParas(p));
        return out;
    }

    /** "t:0:0:1:bx:0" 이 가리키는, 표 칸 속 상자의 문단. 없으면 null */
    private XWPFParagraph cellBoxParaAt(XWPFDocument d, String at) {
        int cut = at.indexOf(":bx:");
        if (cut < 0) return null;
        try {
            var c = wordCellAt(d, at.substring(0, cut));
            if (c == null) return null;
            var boxes = cellBoxParas(c);
            int j = Integer.parseInt(at.substring(cut + 4));
            return j < 0 || j >= boxes.size() ? null : boxes.get(j);
        } catch (NumberFormatException bad) {
            return null;
        }
    }

    /**
     * 본문에서 n 번째 내용 컨트롤(w:sdt)이 품은 문단들.
     *
     * POI 는 내용 컨트롤을 글자만 읽어 주고 문단으로는 안 준다. 회사 양식은
     * 제목·날짜·결재란을 거의 다 이것으로 만들어 두므로, 못 집어 주면
     * 그 자리의 글은 화면에 보이지도 고쳐지지도 않는다.
     */
    private List<XWPFParagraph> sdtParas(XWPFDocument d, int no) {
        var out = new ArrayList<XWPFParagraph>();
        var body = d.getDocument().getBody().newCursor();
        try {
            int seen = -1;
            if (body.toFirstChild()) {
                do {
                    var q = body.getName();
                    if (q == null || !"sdt".equals(q.getLocalPart())) continue;
                    if (++seen != no) continue;
                    var in = body.newCursor();
                    try {
                        // 컨트롤 속 어디에 있든 문단은 문단이다
                        in.selectPath("declare namespace w='"
                                + "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                                + "' .//w:p");
                        while (in.toNextSelection()) {
                            var o = in.getObject();
                            if (o instanceof org.openxmlformats.schemas.wordprocessingml.x2006.main.CTP ctp) {
                                out.add(new XWPFParagraph(ctp, d));
                            }
                        }
                    } finally { in.dispose(); }
                    break;
                } while (body.toNextSibling());
            }
        } finally { body.dispose(); }
        return out;
    }

    /**
     * 이 줄에 달린 텍스트 상자 속 문단들.
     *
     * 상자 속 글은 문단의 딴 식구(w:pict · w:drawing) 깊숙이 들어 있어
     * 문단 글자로는 안 잡힌다. 안 집어 주면 상자는 보이는데 글은 없는 셈이 된다.
     */
    private List<XWPFParagraph> boxParas(XWPFParagraph host) {
        var out = new ArrayList<XWPFParagraph>();
        var c = host.getCTP().newCursor();
        try {
            c.selectPath("declare namespace w='"
                    + "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                    + "' .//w:txbxContent//w:p");
            while (c.toNextSelection()) {
                var o = c.getObject();
                if (o instanceof org.openxmlformats.schemas.wordprocessingml.x2006.main.CTP ctp) {
                    out.add(new XWPFParagraph(ctp, host.getBody()));
                }
            }
        } finally { c.dispose(); }
        return out;
    }

    /** "b:1:0" 이 가리키는, 텍스트 상자 속 문단. 없으면 null */
    private XWPFParagraph boxParaAt(XWPFDocument d, String at) {
        String[] k = at.split(":");
        if (k.length != 3 || !"b".equals(k[0])) return null;
        try {
            var paras = d.getParagraphs();
            int i = Integer.parseInt(k[1]);
            if (i < 0 || i >= paras.size()) return null;
            var boxes = boxParas(paras.get(i));
            int j = Integer.parseInt(k[2]);
            return j < 0 || j >= boxes.size() ? null : boxes.get(j);
        } catch (NumberFormatException bad) {
            return null;
        }
    }

    /** "d:0:1" 이 가리키는, 내용 컨트롤 속 문단. 없으면 null */
    private XWPFParagraph sdtParaAt(XWPFDocument d, String at) {
        String[] k = at.split(":");
        if (k.length != 3 || !"d".equals(k[0])) return null;
        try {
            var ps = sdtParas(d, Integer.parseInt(k[1]));
            int j = Integer.parseInt(k[2]);
            return j < 0 || j >= ps.size() ? null : ps.get(j);
        } catch (NumberFormatException bad) {
            return null;
        }
    }

    /** 표 칸 자리 이름인가 — t:0:1:2, 속 표면 t:0:1:2:0:0:0 처럼 세 칸씩 늘어난다 */
    private boolean isCellKey(String[] k) {
        return k.length >= 4 && "t".equals(k[0]) && (k.length - 4) % 3 == 0;
    }

    /** 칸 하나와, 그 칸이 품은 속 표의 칸까지 차례로 담는다.
     *  속 표를 빼면 워드에는 글자가 보이는데 우리 화면만 빈 칸이 된다. */
    private void addCellTo(List<Cell> cells, XWPFTableCell cell, String at) {
        XWPFDocument own = cell.getTableRow().getTable().getBody() instanceof XWPFDocument wd
                ? wd : null;
        var cps = cell.getParagraphs();
        Style st = cps.isEmpty() ? null : wordStyle(cps.get(0));
        String va = cell.getVerticalAlignment() == null ? null
                : switch (cell.getVerticalAlignment()) {
                    case TOP -> "top"; case BOTTOM -> "bottom"; default -> "middle";
                };
        if (va != null) st = withValign(st, va);
        // 가로로 합쳐진 칸은 몇 칸을 먹는지 같이 보낸다
        /* 칸에 달린 각주·메모도 보여 준다 — 본문 줄만 챙기면 표 안에 적어 둔
           각주는 사람 눈에 아예 없는 것이 된다. */
        var note = new StringBuilder();
        if (own != null) for (XWPFParagraph cp : cell.getParagraphs()) add(note, noteText(own, cp));
        cells.add(new Cell(at, cellText(cell), null, st, 1, spanOf(cell), null, null,
                note.length() == 0 ? null : note.toString(), null, cellRuns(cell)));
        // 칸에 달린 텍스트 상자 속 글도 같이 — 안 보내면 칸은 비어 보이는데 글은 있다
        var boxes = cellBoxParas(cell);
        for (int b = 0; b < boxes.size(); b++) {
            XWPFParagraph bp = boxes.get(b);
            cells.add(new Cell(at + ":bx:" + b, paraText(bp), null, wordStyle(bp), 1, 1,
                    null, null, null, null, wordRuns(bp)));
        }
        var inner = cell.getTables();
        for (int n = 0; n < inner.size(); n++) {
            XWPFTable it = inner.get(n);
            for (int r = 0; r < it.getNumberOfRows(); r++) {
                XWPFTableRow row = it.getRow(r);
                for (int c = 0; c < row.getTableCells().size(); c++) {
                    addCellTo(cells, row.getCell(c), at + ":" + n + ":" + r + ":" + c);
                }
            }
        }
    }

    /**
     * 표 칸에 적힌 글자. 칸이 품은 문단을 줄바꿈으로 잇는다.
     *
     * POI 의 {@code getText()} 는 문단을 사이 없이 붙여 「첫째 줄둘째 줄」 처럼 준다.
     * 사람이 보기에도 틀렸고, 저장할 때 그 글자를 첫 문단에만 넣으면
     * 둘째 문단이 그대로 남아 저장할 때마다 글자가 한 벌씩 불어난다.
     */
    private String cellText(XWPFTableCell c) {
        var sb = new StringBuilder();
        var ps = c.getParagraphs();
        for (int i = 0; i < ps.size(); i++) {
            // 담긴 글자가 있나가 아니라 「몇 번째 줄인가」로 끊는다 —
            // 첫 줄이 비어 있으면 그 빈 줄이 통째로 사라져 글자가 한 줄씩 위로 올라붙는다
            if (i > 0) sb.append('\n');
            sb.append(paraText(ps.get(i)));
        }
        return sb.toString();
    }

    /**
     * 표 칸의 글자 조각을 새로 짠다.
     *
     * 화면은 칸 하나를 조각 한 줄로 보낸다({@link #cellRuns} 가 준 그대로).
     * 줄바꿈 조각에서 끊어 문단마다 나눠 넣어야, 읽은 것과 쓴 것이 맞는다.
     */
    private void setCellRuns(XWPFTableCell c, List<Map<String, Object>> pieces) {
        var lines = new ArrayList<List<Map<String, Object>>>();
        lines.add(new ArrayList<>());
        for (var piece : pieces == null ? List.<Map<String, Object>>of() : pieces) {
            String t = piece.get("text") == null ? "" : String.valueOf(piece.get("text"));
            String[] parts = t.split("\n", -1);
            for (int i = 0; i < parts.length; i++) {
                if (i > 0) lines.add(new ArrayList<>());
                if (!parts[i].isEmpty()) {
                    var copy = new LinkedHashMap<>(piece);
                    copy.put("text", parts[i]);
                    lines.get(lines.size() - 1).add(copy);
                }
            }
        }
        var ps = c.getParagraphs();
        while (ps.size() < lines.size()) { c.addParagraph(); ps = c.getParagraphs(); }
        for (int i = ps.size() - 1; i >= lines.size(); i--) c.removeParagraph(i);
        ps = c.getParagraphs();
        for (int i = 0; i < lines.size() && i < ps.size(); i++) setRuns(ps.get(i), lines.get(i));
    }

    /**
     * 표 칸에 글자를 넣는다. 줄 수에 맞춰 문단을 늘리고 줄인다 —
     * {@link #cellText} 가 읽는 것과 짝을 맞춰야 읽고 쓴 것이 같아진다.
     */
    private void setCell(XWPFTableCell c, String text) {
        String[] lines = (text == null ? "" : text).split("\n", -1);
        var ps = c.getParagraphs();
        while (ps.size() < lines.length) { c.addParagraph(); ps = c.getParagraphs(); }
        for (int i = ps.size() - 1; i >= lines.length; i--) {
            c.removeParagraph(i);
        }
        ps = c.getParagraphs();
        for (int i = 0; i < lines.length && i < ps.size(); i++) setPara(ps.get(i), lines[i]);
    }

    /** "p:3" · "t:0:1:2" 가 가리키는 문단. 없으면 null */
    private XWPFParagraph wordParaAt(XWPFDocument d, String at) {
        String[] k = at.split(":");
        try {
            if (k[0].equals("p") && k.length == 2) {
                var paras = d.getParagraphs();
                int i = Integer.parseInt(k[1]);
                return i < 0 || i >= paras.size() ? null : paras.get(i);
            }
            if (isCellKey(k)) {
                var c = wordCellAt(d, at);
                return c == null || c.getParagraphs().isEmpty() ? null : c.getParagraphs().get(0);
            }
            if (k[0].equals("d")) return sdtParaAt(d, at);
            if (k[0].equals("b")) return boxParaAt(d, at);
            if (at.contains(":bx:")) return cellBoxParaAt(d, at);
        } catch (IndexOutOfBoundsException | NumberFormatException ignore) {
            // 화면이 보고 있던 문서와 파일이 어긋난 경우 — 그 자리는 건너뛴다
        }
        return null;
    }

    /**
     * 문단의 글자 조각을 통째로 새로 짠다.
     *
     * 조각마다 꾸밈이 다를 수 있어 하나씩 다시 만든다. 문단 자체의 꾸밈
     * (정렬·줄 간격·스타일)은 건드리지 않는다 — 그쪽은 styles 가 맡는다.
     */
    private void setRuns(XWPFParagraph p, List<Map<String, Object>> pieces) {
        /* 링크·각주 표시·지운 자국은 글자가 아니라 「장치」다.
           통째로 새로 짜면 같이 쓸려 나가, 저장만 해도 각주와 링크가 사라진다.
           그 조각들은 그대로 두고 그 사이에 새 글자를 끼운다. */
        if (keepAnchors(p, pieces)) return;
        for (int i = p.getRuns().size() - 1; i >= 0; i--) p.removeRun(i);
        if (pieces == null || pieces.isEmpty()) { p.createRun(); return; }
        fillRuns(p, pieces);
    }

    /**
     * 문단의 내용을 칸 나눔(탭·쉼표)을 따라 표 한 줄에 부어 넣는다.
     *
     * 글자만 뽑아 옮기면 링크·각주 표시·그림이 버려진다 — 글→표 로 바꾸는 순간
     * 각주가 고아가 되고 링크가 사라진다. 그래서 있던 조각을 그대로 떠 옮긴다.
     *
     * XmlBeans 의 copy() 는 조각의 이름을 잃어버려(xml-fragment) 쓸 수 없다.
     * 커서에서 커서로 바로 떠 옮겨야 w:r·w:hyperlink 가 이름을 지킨다.
     */
    private void pourIntoRow(XWPFParagraph src, XWPFTableRow row, int cols) {
        int col = 0;
        var c = src.getCTP().newCursor();
        try {
            if (!c.toFirstChild()) return;
            do {
                var qn = c.getName();
                String local = qn == null ? "" : qn.getLocalPart();
                if ("pPr".equals(local)) continue;

                if (!"r".equals(local)) {                 // 링크·책갈피·고침 자국 — 통째로
                    copyTo(c, row, Math.min(col, cols - 1));
                    continue;
                }
                var run = (org.openxmlformats.schemas.wordprocessingml.x2006.main.CTR) c.getObject();
                boolean hasText = run.sizeOfTArray() > 0 || run.sizeOfTabArray() > 0;
                if (!hasText) {                           // 그림·각주 표시만 든 조각
                    copyTo(c, row, Math.min(col, cols - 1));
                    continue;
                }
                col = pourRun(run, row, cols, col);
            } while (c.toNextSibling());
        } finally {
            c.dispose();
        }
    }

    /** 문단 하나의 내용을 다른 문단 끝에 떠 옮긴다 — 글자·링크·각주 표시·그림까지 그대로 */
    private void pourParaInto(XWPFParagraph src, XWPFParagraph dst) {
        var c = src.getCTP().newCursor();
        try {
            if (!c.toFirstChild()) return;
            do {
                var qn = c.getName();
                if (qn != null && "pPr".equals(qn.getLocalPart())) continue;
                var to = dst.getCTP().newCursor();
                try {
                    to.toEndToken();
                    c.copyXml(to);
                } finally {
                    to.dispose();
                }
            } while (c.toNextSibling());
        } finally {
            c.dispose();
        }
    }

    /** 커서가 가리키는 조각을 그 칸의 첫 문단 끝에 떠 옮긴다 */
    private void copyTo(org.apache.xmlbeans.XmlCursor from, XWPFTableRow row, int col) {
        var cell = row.getCell(Math.max(0, col));
        if (cell == null) return;
        var cp = cell.getParagraphs().isEmpty() ? cell.addParagraph() : cell.getParagraphs().get(0);
        var dst = cp.getCTP().newCursor();
        try {
            dst.toEndToken();
            from.copyXml(dst);
        } finally {
            dst.dispose();
        }
    }

    /** 글자가 든 조각을 탭·쉼표에서 끊어 칸마다 나눠 넣는다. 다음 칸 번호를 돌려준다 */
    private int pourRun(org.openxmlformats.schemas.wordprocessingml.x2006.main.CTR run,
                        XWPFTableRow row, int cols, int col) {
        var segs = new ArrayList<String>();
        var buf = new StringBuilder();
        var rc = run.newCursor();
        try {
            if (rc.toFirstChild()) do {
                var rn = rc.getName();
                String rl = rn == null ? "" : rn.getLocalPart();
                if ("t".equals(rl)) {
                    buf.append(((org.openxmlformats.schemas.wordprocessingml.x2006.main.CTText)
                            rc.getObject()).getStringValue());
                } else if ("tab".equals(rl)) {
                    segs.add(buf.toString());
                    buf.setLength(0);
                }
            } while (rc.toNextSibling());
        } finally {
            rc.dispose();
        }
        segs.add(buf.toString());

        int at = col;
        for (int s = 0; s < segs.size(); s++) {
            if (s > 0) at++;
            // 탭은 w:tab 으로도, 글자 속 \t 로도 들어온다 — 둘 다 칸 나눔으로 본다
            String[] byComma = segs.get(s).split("[\t,]", -1);
            for (int i = 0; i < byComma.length; i++) {
                if (i > 0) at++;
                if (byComma[i].isEmpty()) continue;
                var cell = row.getCell(Math.min(at, cols - 1));
                if (cell == null) continue;
                var cp = cell.getParagraphs().isEmpty() ? cell.addParagraph() : cell.getParagraphs().get(0);
                var nr = cp.createRun();
                if (run.isSetRPr()) nr.getCTR().setRPr(run.getRPr());   // 꾸밈을 그대로
                nr.setText(byComma[i], 0);
            }
        }
        return at;
    }

    /** 조각 목록의 글자를 다 이어 붙인다 */
    private String piecesText(List<Map<String, Object>> pieces) {
        var sb = new StringBuilder();
        for (var piece : pieces == null ? List.<Map<String, Object>>of() : pieces)
            sb.append(piece.get("text") == null ? "" : String.valueOf(piece.get("text")));
        return sb.toString();
    }

    /** 조각 목록에서 글자 자리 [from, to) 만큼만 잘라 낸다 — 꾸밈은 그대로 따라간다 */
    private List<Map<String, Object>> slice(List<Map<String, Object>> pieces, int from, int to) {
        var out = new ArrayList<Map<String, Object>>();
        int at = 0;
        for (var piece : pieces) {
            String t = piece.get("text") == null ? "" : String.valueOf(piece.get("text"));
            int a = Math.max(from, at), b = Math.min(to, at + t.length());
            if (b > a) {
                var copy = new LinkedHashMap<>(piece);
                copy.put("text", t.substring(a - at, b - at));
                out.add(copy);
            }
            at += t.length();
            if (at >= to) break;
        }
        return out;
    }

    /**
     * 링크·각주 표시를 그 자리에 두고 새 글자를 그 사이에 끼운다.
     *
     * 화면은 문단을 글자 한 줄로 보낸다 — 링크 글자도 그 안에 들어 있다.
     * 링크 글자를 길잡이 삼아 새 글을 토막 내면, 어디까지가 링크 앞이고 뒤인지 알 수 있다.
     *
     * @return 끼워 넣었으면 true. 길잡이를 못 찾으면 false — 그때는 통째로 새로 짠다.
     */
    private boolean keepAnchors(XWPFParagraph p, List<Map<String, Object>> pieces) {
        var anchors = new ArrayList<XWPFRun>();
        for (XWPFRun r : liveRuns(p)) if (locked(r) || isNoteRef(r) || inField(r) || hasObject(r) || isCommentRef(r)) anchors.add(r);
        if (anchors.isEmpty()) return false;
        if (pieces == null) pieces = List.of();
        String want = piecesText(pieces);

        // 길잡이를 쓸 수 있는지 먼저 본다 — 하나라도 못 찾으면 손대지 않는다
        int pos = 0;
        var cuts = new ArrayList<int[]>();           // [글자 시작, 글자 끝] — 길잡이 앞 토막
        for (XWPFRun a : anchors) {
            // 링크 글자와 컨트롤 값은 새 글 안에도 그대로 들어 있다 — 그걸 길잡이로 삼는다
            String label = locked(a) ? runText(a) : "";
            int at = label.isEmpty() ? pos : want.indexOf(label, pos);
            if (at < 0) return false;
            cuts.add(new int[]{pos, at});
            pos = at + label.length();
        }
        cuts.add(new int[]{pos, want.length()});     // 마지막 길잡이 뒤 토막

        /* 길잡이가 아닌 조각은 다 걷어 낸다(뒤에서부터 — 번호가 밀리지 않게).
           같은 조각인지는 속 알맹이(w:r)로 가린다 — 겉 껍데기는 읽을 때마다 새로 만들어진다. */
        var keep = new ArrayList<Object>();
        for (XWPFRun a : anchors) keep.add(a.getCTR());
        var all = p.getRuns();
        for (int i = all.size() - 1; i >= 0; i--) {
            boolean isAnchor = false;
            for (Object k : keep) if (k == all.get(i).getCTR()) { isAnchor = true; break; }
            if (!isAnchor) p.removeRun(i);
        }

        // 길잡이 앞에 하나씩 끼워 넣고, 마지막 토막은 끝에 붙인다
        for (int k = anchors.size() - 1; k >= 0; k--) {
            var part = slice(pieces, cuts.get(k)[0], cuts.get(k)[1]);
            int spot = runIndexOf(p, anchors.get(k));
            if (spot >= 0) {
                for (int j = part.size() - 1; j >= 0; j--) fillOneRun(p.insertNewRun(spot), part.get(j));
                continue;
            }
            // 내용 컨트롤 안의 조각은 POI 의 조각 목록에 없다 — 컨트롤 통째 앞에 놓는다
            for (int j = part.size() - 1; j >= 0; j--) {
                XWPFRun nr = newRunBeforeSdt(p, anchors.get(k));
                if (nr != null) fillOneRun(nr, part.get(j));
            }
        }
        var tail = slice(pieces, cuts.get(anchors.size())[0], cuts.get(anchors.size())[1]);
        fillRuns(p, tail);
        return true;
    }

    /** POI 의 조각 목록에서 이 조각이 몇 번째인가. 속 알맹이로 가린다. 없으면 -1 */
    private int runIndexOf(XWPFParagraph p, XWPFRun a) {
        var all = p.getRuns();
        for (int i = 0; i < all.size(); i++) if (all.get(i).getCTR() == a.getCTR()) return i;
        return -1;
    }

    /** 내용 컨트롤 통째 앞에 빈 조각 하나를 놓는다. 컨트롤을 못 찾으면 null */
    private XWPFRun newRunBeforeSdt(XWPFParagraph p, XWPFRun a) {
        final String NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        var c = a.getCTR().newCursor();
        try {
            while (c.toParent()) {
                var q = c.getName();
                if (q == null) return null;
                if ("sdt".equals(q.getLocalPart())) break;
                if ("p".equals(q.getLocalPart())) return null;
            }
            var q = c.getName();
            if (q == null || !"sdt".equals(q.getLocalPart())) return null;
            c.insertElement("r", NS);
            if (!c.toPrevSibling()) return null;
            var o = c.getObject();
            return o instanceof org.openxmlformats.schemas.wordprocessingml.x2006.main.CTR ctr
                    ? new XWPFRun(ctr, p) : null;
        } finally { c.dispose(); }
    }

    /** 조각 목록을 문단 끝에 이어 붙인다 */
    private void fillRuns(XWPFParagraph p, List<Map<String, Object>> pieces) {
        for (var piece : pieces) fillOneRun(p.createRun(), piece);
    }

    /** 조각 하나를 글자와 꾸밈까지 채운다 */
    private void fillOneRun(XWPFRun r, Map<String, Object> piece) {
        {
            /*
             * 줄바꿈(Shift+Enter)은 글자가 아니라 「줄 바꿈 표시」로 넣어야 한다.
             * 그냥 \n 을 적으면 워드에서 한 줄로 붙어 버린다.
             */
            String t = piece.get("text") == null ? "" : String.valueOf(piece.get("text"));
            String[] lines = t.split("\n", -1);
            r.setText(lines[0], 0);
            for (int i = 1; i < lines.length; i++) {
                r.addBreak();
                r.setText(lines[i]);
            }
            if (Boolean.TRUE.equals(piece.get("bold"))) r.setBold(true);
            if (Boolean.TRUE.equals(piece.get("italic"))) r.setItalic(true);
            if (Boolean.TRUE.equals(piece.get("underline"))) r.setUnderline(UnderlinePatterns.SINGLE);
            if (Boolean.TRUE.equals(piece.get("strike"))) r.setStrikeThrough(true);
            if (piece.get("size") != null) r.setFontSize(toInt(piece.get("size")));
            if (piece.get("font") != null) r.setFontFamily(String.valueOf(piece.get("font")));
            if (piece.get("color") != null) {
                String c = String.valueOf(piece.get("color")).replace("#", "");
                r.setColor(c.length() == 6 ? c.toUpperCase() : "auto");
            }
            if (piece.get("highlight") != null) {
                String hl = String.valueOf(piece.get("highlight"));
                if (!hl.isBlank() && !"none".equals(hl)) r.setTextHighlightColor(hl);
            }
            /* 글자 간격 — 글자 사이를 벌리거나 좁힌다. POI 는 1/20 pt 로 받는다 */
            if (piece.get("spacing") != null) r.setCharacterSpacing(toInt(piece.get("spacing")) * 20);
            /* 문자 테두리·음영 — 글자 하나하나를 두르거나 뒤에 색을 깐다(한국어판 홈 탭).
               POI 에 거는 자리가 없어 글자 꾸밈 XML 에 바로 적는다. */
            if (piece.get("charBorder") != null) {
                setRunXml(r, "bdr", Boolean.TRUE.equals(piece.get("charBorder"))
                        ? "<w:bdr w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"auto\"/>" : null);
            }
            if (piece.get("charShade") != null) {
                String c = hex6(piece.get("charShade"));
                setRunXml(r, "shd", c.isBlank() || "none".equals(c) ? null
                        : "<w:shd w:val=\"clear\" w:color=\"auto\" w:fill=\"" + c.toUpperCase() + "\"/>");
            }
            if (piece.get("vertAlign") != null) {
                String v = String.valueOf(piece.get("vertAlign"));
                r.setSubscript("sup".equals(v) ? VerticalAlign.SUPERSCRIPT
                        : "sub".equals(v) ? VerticalAlign.SUBSCRIPT : VerticalAlign.BASELINE);
            }
        }
    }

    /** 문서에 이미 있는 목록 중 모양이 같은 것. 없으면 null */
    private java.math.BigInteger findList(XWPFNumbering numbering, String fmt, String text) {
        for (XWPFNum num : numbering.getNums()) {
            var abs = numbering.getAbstractNum(num.getCTNum().getAbstractNumId().getVal());
            if (abs == null || abs.getCTAbstractNum().sizeOfLvlArray() == 0) continue;
            var lvl = abs.getCTAbstractNum().getLvlArray(0);
            if (!lvl.isSetNumFmt() || !lvl.isSetLvlText()) continue;
            if (fmt.equals(lvl.getNumFmt().getVal().toString()) && text.equals(lvl.getLvlText().getVal())) {
                return num.getCTNum().getNumId();
            }
        }
        return null;
    }

    /** 아직 안 쓴 목록 정의 번호 */
    private long nextAbstractId(XWPFNumbering numbering) {
        long max = 0;
        for (XWPFAbstractNum a : numbering.getAbstractNums()) {
            max = Math.max(max, a.getCTAbstractNum().getAbstractNumId().longValue());
        }
        return max + 1;
    }

    /**
     * 워드 문단 하나에 꾸밈을 쓴다. {@code wordStyle} 이 읽는 것과 짝을 맞춘다.
     *
     * 글자 꾸밈은 문단의 조각 전부에 같이 건다. 화면이 문단을 한 줄로 다루니
     * 첫 조각만 바꾸면 나머지 조각은 옛 서식인 채로 남아 반만 굵은 글이 된다.
     *
     * 넘어오지 않은 칸은 건드리지 않는다 — 글자색만 바꿨는데 굵기가 풀리면 안 된다.
     */
    private void applyWordStyle(XWPFParagraph p, Map<String, Object> w) {
        if (w.get("align") != null) p.setAlignment(switch (String.valueOf(w.get("align"))) {
            case "center" -> ParagraphAlignment.CENTER;
            case "right" -> ParagraphAlignment.RIGHT;
            case "justify" -> ParagraphAlignment.BOTH;
            // 균등 분할은 마지막 줄까지 폭을 채운다 — 양쪽 맞춤과 다르다
            case "distribute" -> ParagraphAlignment.DISTRIBUTE;
            default -> ParagraphAlignment.LEFT;
        });
        if (w.get("indent") != null) p.setIndentationLeft(toInt(w.get("indent")) * TWIP_PER_LEVEL);
        if (w.get("indentRight") != null) p.setIndentationRight(toInt(w.get("indentRight")) * TWIP_PER_LEVEL);
        // 쪽 나누기는 「이 문단을 새 쪽에서 시작」 으로 적는다. 워드가 쓰는 방식 그대로다
        if (w.get("pageBreakBefore") != null) p.setPageBreak(Boolean.TRUE.equals(w.get("pageBreakBefore")));
        /* 문단 음영 — 문단 뒤에 깔리는 색. 글자 형광펜과는 다른 것이다 */
        if (w.get("shade") != null) {
            String c = hex6(w.get("shade"));
            var pr = p.getCTP().isSetPPr() ? p.getCTP().getPPr() : p.getCTP().addNewPPr();
            if (c.isBlank() || "none".equals(c)) { if (pr.isSetShd()) pr.unsetShd(); }
            else {
                var shd = pr.isSetShd() ? pr.getShd() : pr.addNewShd();
                shd.setVal(org.openxmlformats.schemas.wordprocessingml.x2006.main.STShd.CLEAR);
                shd.setColor("auto");
                shd.setFill(c.toUpperCase());
            }
        }
        /* 문단 테두리 — t·b·l·r 을 담은 글자로 온다. 빈 글자면 지운다 */
        if (w.get("paraBorder") != null) {
            String sides = String.valueOf(w.get("paraBorder"));
            var pr = p.getCTP().isSetPPr() ? p.getCTP().getPPr() : p.getCTP().addNewPPr();
            if (pr.isSetPBdr()) pr.unsetPBdr();
            if (!sides.isBlank() && !"none".equals(sides)) {
                var b = pr.addNewPBdr();
                if (sides.contains("t")) line(b.addNewTop());
                if (sides.contains("b")) line(b.addNewBottom());
                if (sides.contains("l")) line(b.addNewLeft());
                if (sides.contains("r")) line(b.addNewRight());
            }
        }
        if (w.get("styleName") != null) {
            String name = String.valueOf(w.get("styleName"));
            p.setStyle(name.isBlank() || "none".equals(name) ? null : name);
        }
        if (w.get("lineSpacing") != null || w.get("spaceBefore") != null || w.get("spaceAfter") != null) {
            var pr = p.getCTP().isSetPPr() ? p.getCTP().getPPr() : p.getCTP().addNewPPr();
            var sp = pr.isSetSpacing() ? pr.getSpacing() : pr.addNewSpacing();
            if (w.get("lineSpacing") != null) {
                double lines = Double.parseDouble(String.valueOf(w.get("lineSpacing")));
                sp.setLine(java.math.BigInteger.valueOf(Math.round(lines * 240)));
                sp.setLineRule(org.openxmlformats.schemas.wordprocessingml.x2006.main.STLineSpacingRule.AUTO);
            }
            // 워드가 적는 단위는 twip(1pt = 20twip)이다
            if (w.get("spaceBefore") != null) sp.setBefore(java.math.BigInteger.valueOf(toInt(w.get("spaceBefore")) * 20L));
            if (w.get("spaceAfter") != null) sp.setAfter(java.math.BigInteger.valueOf(toInt(w.get("spaceAfter")) * 20L));
        }

        if (w.get("listFmt") != null) {
            applyList(p, String.valueOf(w.get("listFmt")),
                    w.get("listText") == null ? "•" : String.valueOf(w.get("listText")));
        }

        if (p.getRuns().isEmpty()) p.createRun();
        for (XWPFRun r : p.getRuns()) {
            if (w.get("bold") != null) r.setBold(Boolean.TRUE.equals(w.get("bold")));
            if (w.get("italic") != null) r.setItalic(Boolean.TRUE.equals(w.get("italic")));
            if (w.get("underline") != null)
                r.setUnderline(Boolean.TRUE.equals(w.get("underline")) ? UnderlinePatterns.SINGLE : UnderlinePatterns.NONE);
            if (w.get("strike") != null) r.setStrikeThrough(Boolean.TRUE.equals(w.get("strike")));
            if (w.get("size") != null) r.setFontSize(toInt(w.get("size")));
            if (w.get("font") != null) r.setFontFamily(String.valueOf(w.get("font")));
            if (w.get("color") != null) {
                String c = String.valueOf(w.get("color")).replace("#", "");
                // "none" 은 「색을 지운다」 는 뜻이라 자동(검정)으로 돌린다
                r.setColor(c.length() == 6 ? c.toUpperCase() : "auto");
            }
            if (w.get("vertAlign") != null) {
                String v = String.valueOf(w.get("vertAlign"));
                r.setSubscript("sup".equals(v) ? VerticalAlign.SUPERSCRIPT
                        : "sub".equals(v) ? VerticalAlign.SUBSCRIPT : VerticalAlign.BASELINE);
            }
            if (w.get("highlight") != null) {
                // 워드가 받는 색 이름은 정해져 있다(yellow·green·cyan …). "none" 이면 지운다
                String hl = String.valueOf(w.get("highlight"));
                r.setTextHighlightColor(hl.isBlank() ? "none" : hl);
            }
            /* 글자 간격 — 글자를 고르지 않고 단추만 눌렀을 때도 문단 전체에 걸려야 한다.
               이 줄이 없으면 「좁게·넓게」 가 저장에서 조용히 사라진다. 단위는 twip. */
            if (w.get("spacing") != null) r.setCharacterSpacing(toInt(w.get("spacing")) * 20);
            /* 문자 테두리·음영 — 조각 단위(runs)에만 있고 문단 단위에는 없었다.
               글자를 고르지 않고 단추만 누르면 여기로 온다. */
            if (w.get("charBorder") != null) {
                setRunXml(r, "bdr", Boolean.TRUE.equals(w.get("charBorder"))
                        ? "<w:bdr w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"auto\"/>" : null);
            }
            if (w.get("charShade") != null) {
                String cs = hex6(w.get("charShade"));
                setRunXml(r, "shd", cs.isBlank() ? null
                        : "<w:shd w:val=\"clear\" w:color=\"auto\" w:fill=\"" + cs.toUpperCase() + "\"/>");
            }
        }
    }

    /**
     * 워드는 한 단어를 여러 조각으로 쪼개 저장한다(「노트북 구매」가 「노트북」+「 구매」).
     * 첫 조각에 새 글자를 몰아 넣고 나머지는 비운다 — 첫 조각의 서식이 그대로 남는다.
     */
    private void setPara(XWPFParagraph p, String text) {
        // 지운 자국(w:del)은 건드리지 않는다 — paraText 가 읽는 조각만 손본다
        List<XWPFRun> runs = liveRuns(p);
        String want = text == null ? "" : text;
        if (runs.isEmpty()) { fillRun(p.createRun(), want); return; }
        // 바뀐 것이 없으면 아예 손대지 않는다 — 저장만 했는데 문서가 달라지면 안 된다
        if (want.equals(paraText(p))) return;
        if (runs.stream().anyMatch(this::locked) && keepLinks(p, runs, want)) return;
        /* 표시·물건이 든 조각에는 글자를 써 넣지 않는다.
           거기에 쓰면 표시와 글자가 한 조각에 섞여, 읽을 때 그 줄이 빈 줄로 보인다. */
        XWPFRun target = null;
        for (XWPFRun r : runs) if (!isMarker(r)) { target = r; break; }
        if (target == null) target = p.createRun();
        // 표시 조각도 글자만 비운다 — 표시 자체(각주·메모·그림)는 clearRun 이 건드리지 않는다
        for (XWPFRun r : runs) if (r != target) clearRun(r);
        fillRun(target, want);
    }

    /**
     * 링크를 살려 두고 글자를 넣는다.
     *
     * 링크도 조각이라, 첫 조각에 글을 몰아 넣고 나머지를 비우면 링크 글자가 지워진다.
     * 본문은 멀쩡해 보이지만 문서 안에는 누를 것이 없는 빈 링크만 남는다.
     * 그래서 링크 글자를 기준으로 새 글을 토막 내어, 링크 사이사이에 나눠 넣는다.
     *
     * @return 나눠 넣었으면 true. 링크 글자가 새 글에 없으면 false — 그때는 통째로 덮어쓴다.
     */
    private boolean keepLinks(XWPFParagraph p, List<XWPFRun> runs, String want) {
        var plain = new ArrayList<XWPFRun>();      // 아직 글자를 못 받은 보통 조각
        int pos = 0;
        for (XWPFRun r : runs) {
            if (!locked(r)) { plain.add(r); continue; }
            String label = runText(r);
            int at = label.isEmpty() ? pos : want.indexOf(label, pos);
            if (at < 0) return false;              // 사람이 링크 글자까지 고쳤다
            if (plain.isEmpty() && at > pos) return false;   // 넣을 자리가 없다
            share(plain, want.substring(pos, at));
            plain.clear();
            pos = at + label.length();
        }
        String tail = want.substring(pos);
        if (plain.isEmpty() && !tail.isEmpty()) fillRun(p.createRun(), tail);
        else share(plain, tail);
        return true;
    }

    /** 토막 하나를 보통 조각들에 넣는다 — 첫 조각이 받고 나머지는 비운다 */
    private void share(List<XWPFRun> plain, String part) {
        if (plain.isEmpty()) return;
        fillRun(plain.get(0), part);
        for (int i = 1; i < plain.size(); i++) clearRun(plain.get(i));
    }

    /**
     * 조각 하나에 글자를 넣는다. 줄바꿈과 탭은 글자가 아니라 따로 적는 표식이다.
     *
     * 사람이 쓴 워드 문서는 줄바꿈(w:br)과 탭(w:tab)으로 칸을 맞춘다.
     * 읽을 때 그것을 「\n」·「\t」 로 돌려주면서 저장할 때 글자로만 적으면,
     * 원래 표식은 그대로 남아 저장할 때마다 줄과 탭이 한 벌씩 불어난다.
     * 그래서 먼저 옛 표식을 지우고, 글자를 끊어 가며 표식을 다시 적는다.
     */
    private void fillRun(XWPFRun r, String text) {
        clearRun(r);
        if (text == null || text.isEmpty()) return;
        var ctr = r.getCTR();
        StringBuilder buf = new StringBuilder();
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '\r') continue;                       // \r\n 은 줄바꿈 하나로
            if (c != '\n' && c != '\t') { buf.append(c); continue; }
            // setText 는 앞뒤 공백이 잘리지 않게 xml:space 까지 붙여 준다
            if (buf.length() > 0) { r.setText(buf.toString(), ctr.sizeOfTArray()); buf.setLength(0); }
            if (c == '\n') ctr.addNewBr(); else ctr.addNewTab();
        }
        if (buf.length() > 0) r.setText(buf.toString(), ctr.sizeOfTArray());
    }

    /** 조각에서 글자·줄바꿈·탭을 모두 뺀다. 꾸밈(rPr)은 그대로 둔다 */
    private void clearRun(XWPFRun r) {
        var ctr = r.getCTR();
        for (int i = ctr.sizeOfTArray() - 1; i >= 0; i--) ctr.removeT(i);
        for (int i = ctr.sizeOfBrArray() - 1; i >= 0; i--) ctr.removeBr(i);
        for (int i = ctr.sizeOfTabArray() - 1; i >= 0; i--) ctr.removeTab(i);
    }

    /** 슬라이드를 넣고 빼고 옮기는 지시인가 */
    private static boolean isSlideOp(String op) {
        return switch (op) {
            case "addSlide", "delSlide", "dupSlide", "moveSlide" -> true;
            default -> false;
        };
    }

    /** 레이아웃 이름 → 슬라이드 마스터가 들고 있는 배치 */
    private static XSLFSlideLayout layoutOf(XMLSlideShow ppt, String name) {
        var master = ppt.getSlideMasters().isEmpty() ? null : ppt.getSlideMasters().get(0);
        if (master == null) return null;
        SlideLayout want = switch (name == null ? "" : name) {
            case "title" -> SlideLayout.TITLE;
            case "titleOnly" -> SlideLayout.TITLE_ONLY;
            case "twoContent" -> SlideLayout.TWO_OBJ;
            case "section" -> SlideLayout.SECTION_HEADER;
            case "blank" -> SlideLayout.BLANK;
            default -> SlideLayout.TITLE_AND_CONTENT;
        };
        XSLFSlideLayout hit = master.getLayout(want);
        if (hit != null) return hit;
        var all = master.getSlideLayouts();
        return all.length > 0 ? all[0] : null;
    }

    private static double nz(Double v) { return v == null ? 0 : v; }

    private void writeSlides(Path path, Map<String, String> changes,
                             Map<String, Map<String, Object>> styles, List<Op> ops) throws IOException {
        if (changes == null && styles == null && (ops == null || ops.isEmpty())) return;
        if (changes == null) changes = Map.of();
        XMLSlideShow ppt;
        try (InputStream in = Files.newInputStream(path)) {
            ppt = new XMLSlideShow(in);
        }
        double pw = Math.max(1, ppt.getPageSize().getWidth());
        double ph = Math.max(1, ppt.getPageSize().getHeight());

        /* 슬라이드·글상자를 먼저 손본다. 그래야 뒤따르는 글자·꾸밈이 옮겨진 자리에 들어간다.
           화면이 보낸 차례 그대로 하나씩 적용한다 — 화면도 같은 차례로 제 안에서 번호를 다시 매긴다. */
        /* 걸린 전환의 본디 이름 — 다 적용한 뒤 파일 속성에 한 번에 적는다 */
        java.util.Map<Integer, String> transWant = new java.util.HashMap<>(transNames(ppt));
        boolean transTouched = false;
        /* 걸린 움직임의 본디 이름 — 슬라이드별로 모아 둔다 */
        java.util.Map<Integer, java.util.Map<Integer, String>> animWant = new java.util.HashMap<>();
        animNames(ppt).forEach((k, v) -> animWant.put(k, new java.util.HashMap<>(v)));
        boolean animTouched = false;
        if (ops != null) for (Op o : ops) {
            String op = o.op();
            if (op.equals("setTrans")) transTouched = true;
            if (op.equals("setAnim")) animTouched = true;
            if (!isSlideOp(op) && !op.equals("setAnim") && !op.equals("boxMove") && !op.equals("addBox")
                    && !op.equals("delBox") && !op.equals("addPic") && !op.equals("addTable")
                    && !op.equals("zOrder") && !op.equals("addShape") && !op.equals("setTrans")
                    && !op.equals("slideBg") && !op.equals("sldSize")
                    && !op.equals("sldFoot") && !op.equals("sldHide")) continue;
            var slides = ppt.getSlides();
            int si = o.sheet();
            switch (op) {
                case "addSlide" -> {
                    XSLFSlideLayout lay = layoutOf(ppt, o.text());
                    XSLFSlide made = lay == null ? ppt.createSlide() : ppt.createSlide(lay);
                    for (XSLFShape q : made.getShapes().toArray(new XSLFShape[0])) made.removeShape(q);
                    int want = Math.max(0, Math.min(ppt.getSlides().size() - 1, si));
                    ppt.setSlideOrder(made, want);
                }
                case "dupSlide" -> {
                    if (si < 0 || si >= slides.size()) break;
                    XSLFSlide src = slides.get(si);
                    XSLFSlide made = ppt.createSlide(src.getSlideLayout());
                    made.importContent(src);
                    ppt.setSlideOrder(made, Math.min(ppt.getSlides().size() - 1, si + 1));
                }
                case "delSlide" -> {
                    if (si >= 0 && si < slides.size() && slides.size() > 1) ppt.removeSlide(si);
                }
                case "moveSlide" -> {
                    if (si < 0 || si >= slides.size()) break;
                    int want = Math.max(0, Math.min(slides.size() - 1, o.row()));
                    ppt.setSlideOrder(slides.get(si), want);
                }
                case "sldFoot" -> {
                    if (si < 0 || si >= slides.size()) break;
                    setFooter(slides.get(si), o.text(), Boolean.TRUE.equals(o.flag()),
                            o.num() != null && o.num().doubleValue() > 0);
                }
                case "sldHide" -> {
                    if (si < 0 || si >= slides.size()) break;
                    slides.get(si).getXmlObject().setShow(!Boolean.TRUE.equals(o.flag()));
                }
                case "slideBg" -> {
                    if (si < 0 || si >= slides.size()) break;
                    setBg(slides.get(si), o.text());
                }
                case "sldSize" -> {
                    /* 파워포인트가 쓰는 치수 — 와이드스크린 960×540, 표준 720×540(점) */
                    boolean wide = o.num() == null || o.num().doubleValue() >= 1.6;
                    ppt.setPageSize(new java.awt.Dimension(wide ? 960 : 720, 540));
                }
                case "setTrans" -> {
                    if (si < 0 || si >= slides.size()) break;
                    setTrans(slides.get(si), o.text(),
                            o.num() == null ? null : (int) Math.round(o.num()),
                            o.flag(),
                            o.x() == null ? null : (int) Math.round(o.x() * 1000),
                            o.y() == null ? null : TDIR_NAME.get((int) Math.round(o.y())));
                    transWant.put(si, o.text());
                }
                case "setAnim" -> {
                    if (si < 0 || si >= slides.size()) break;
                    var byShape = animWant.computeIfAbsent(si, k -> new java.util.HashMap<>());
                    if (o.text() == null || o.text().isBlank() || "none".equals(o.text())) byShape.remove(o.row());
                    else byShape.put(o.row(), o.text());
                    setAnims(slides.get(si), byShape);
                }

                case "boxMove" -> {
                    if (si < 0 || si >= slides.size()) break;
                    var shapes = slides.get(si).getShapes();
                    if (o.row() < 0 || o.row() >= shapes.size()) break;
                    if (!(shapes.get(o.row()) instanceof XSLFSimpleShape ss)) break;
                    ss.setAnchor(new java.awt.geom.Rectangle2D.Double(
                            nz(o.x()) / 100 * pw, nz(o.y()) / 100 * ph,
                            Math.max(0.01, nz(o.w())) / 100 * pw, Math.max(0.01, nz(o.h())) / 100 * ph));
                }
                case "addBox" -> {
                    if (si < 0 || si >= slides.size()) break;
                    XSLFTextBox tb = slides.get(si).createTextBox();
                    tb.setAnchor(new java.awt.geom.Rectangle2D.Double(
                            nz(o.x()) / 100 * pw, nz(o.y()) / 100 * ph,
                            Math.max(0.01, nz(o.w())) / 100 * pw, Math.max(0.01, nz(o.h())) / 100 * ph));
                    tb.setText(o.text() == null ? "" : o.text());
                    /* 글상자를 비워 두면 문단이 하나도 없어 나중에 꾸밈을 못 건다 */
                    if (tb.getTextParagraphs().isEmpty()) tb.setText("");
                }
                case "addPic" -> {
                    if (si < 0 || si >= slides.size()) break;
                    String data = o.text() == null ? "" : o.text();
                    int comma = data.indexOf(',');
                    if (comma < 0) break;
                    String head = data.substring(0, comma);
                    byte[] raw = Base64.getDecoder().decode(data.substring(comma + 1));
                    var type = head.contains("png") ? org.apache.poi.sl.usermodel.PictureData.PictureType.PNG
                            : head.contains("gif") ? org.apache.poi.sl.usermodel.PictureData.PictureType.GIF
                            : org.apache.poi.sl.usermodel.PictureData.PictureType.JPEG;
                    XSLFPictureData pd = ppt.addPicture(raw, type);
                    XSLFPictureShape pic = slides.get(si).createPicture(pd);
                    pic.setAnchor(new java.awt.geom.Rectangle2D.Double(
                            nz(o.x()) / 100 * pw, nz(o.y()) / 100 * ph,
                            Math.max(0.01, nz(o.w())) / 100 * pw, Math.max(0.01, nz(o.h())) / 100 * ph));
                }
                case "addTable" -> {
                    if (si < 0 || si >= slides.size()) break;
                    int nr = Math.max(1, o.rows()), nc = Math.max(1, o.cols());
                    XSLFTable tb = slides.get(si).createTable(nr, nc);
                    tb.setAnchor(new java.awt.geom.Rectangle2D.Double(
                            nz(o.x()) / 100 * pw, nz(o.y()) / 100 * ph,
                            Math.max(0.01, nz(o.w())) / 100 * pw, Math.max(0.01, nz(o.h())) / 100 * ph));
                    for (int r = 0; r < nr; r++) for (int c = 0; c < nc; c++) tb.getCell(r, c).setText("");
                }
                case "addShape" -> {
                    if (si < 0 || si >= slides.size()) break;
                    XSLFAutoShape sp = slides.get(si).createAutoShape();
                    sp.setShapeType(poiShape(o.text()));
                    sp.setAnchor(new java.awt.geom.Rectangle2D.Double(
                            nz(o.x()) / 100 * pw, nz(o.y()) / 100 * ph,
                            Math.max(0.01, nz(o.w())) / 100 * pw, Math.max(0.01, nz(o.h())) / 100 * ph));
                    sp.setFillColor(new java.awt.Color(0xDC, 0xE8, 0xF8));
                    sp.setLineColor(new java.awt.Color(0x1B, 0x4E, 0xA8));
                    sp.setText("");
                }
                case "zOrder" -> {
                    if (si < 0 || si >= slides.size()) break;
                    XSLFSlide sl = slides.get(si);
                    var shapes = sl.getShapes();
                    int from = o.row(), to = o.col();
                    if (from < 0 || from >= shapes.size() || to < 0 || to >= shapes.size() || from == to) break;
                    /* 도형 차례는 XML 에 적힌 차례 그대로다 — 그 마디를 옮긴다 */
                    var tree = ((org.openxmlformats.schemas.presentationml.x2006.main.CTSlide)
                            sl.getXmlObject()).getCSld().getSpTree();
                    var cur = tree.getDomNode();
                    var kids = new java.util.ArrayList<org.w3c.dom.Node>();
                    for (int k2 = 0; k2 < cur.getChildNodes().getLength(); k2++) {
                        var nd = cur.getChildNodes().item(k2);
                        String ln = nd.getLocalName();
                        if (ln != null && !ln.equals("nvGrpSpPr") && !ln.equals("grpSpPr")) kids.add(nd);
                    }
                    if (from >= kids.size() || to >= kids.size()) break;
                    var moving = kids.get(from);
                    cur.removeChild(moving);
                    if (to >= kids.size() - 1) cur.appendChild(moving);
                    else {
                        var before = kids.get(to >= from ? to + 1 : to);
                        cur.insertBefore(moving, before);
                    }
                }
                case "delBox" -> {
                    if (si < 0 || si >= slides.size()) break;
                    var shapes = slides.get(si).getShapes();
                    if (o.row() < 0 || o.row() >= shapes.size()) break;
                    slides.get(si).removeShape(shapes.get(o.row()));
                }
                default -> { }
            }
        }

        for (var e : changes.entrySet()) {
            String[] k = e.getKey().split(":");           // s:슬라이드:도형 · n:슬라이드(발표자 노트)
            if (k.length == 2 && k[0].equals("n")) {
                int ni = Integer.parseInt(k[1]);
                if (ni < 0 || ni >= ppt.getSlides().size()) continue;
                XSLFSlide sl = ppt.getSlides().get(ni);
                var body = notesBody(ppt.getNotesSlide(sl));
                if (body != null) body.setText(e.getValue());
                continue;
            }
            if (k.length != 3 || !k[0].equals("s")) continue;
            int si = Integer.parseInt(k[1]), shapeAt = Integer.parseInt(k[2]);
            if (si < 0 || si >= ppt.getSlides().size()) continue;
            XSLFSlide slide = ppt.getSlides().get(si);
            if (shapeAt < 0 || shapeAt >= slide.getShapes().size()) continue;
            XSLFShape sh = slide.getShapes().get(shapeAt);
            if (sh instanceof XSLFTable tbl) {
                String[] rows = e.getValue().split("\n", -1);
                var tr = tbl.getRows();
                for (int r = 0; r < tr.size() && r < rows.length; r++) {
                    String[] tds = rows[r].split("\t", -1);
                    var cs = tr.get(r).getCells();
                    for (int c = 0; c < cs.size() && c < tds.length; c++) cs.get(c).setText(tds[c]);
                }
                continue;
            }
            if (sh instanceof XSLFTextShape ts) {
                List<XSLFTextParagraph> ps = ts.getTextParagraphs();
                if (ps.isEmpty() || ps.get(0).getTextRuns().isEmpty()) { ts.setText(e.getValue()); continue; }
                ps.get(0).getTextRuns().get(0).setText(e.getValue());
                for (int i = 1; i < ps.get(0).getTextRuns().size(); i++) ps.get(0).getTextRuns().get(i).setText("");
                for (int i = 1; i < ps.size(); i++) for (XSLFTextRun r : ps.get(i).getTextRuns()) r.setText("");
            }
        }
        if (styles != null) {
            for (var e : styles.entrySet()) {
                String[] k = e.getKey().split(":");
                if (k.length != 3 || !k[0].equals("s")) continue;
                int si = Integer.parseInt(k[1]), shapeAt = Integer.parseInt(k[2]);
                if (si < 0 || si >= ppt.getSlides().size()) continue;
                var slide2 = ppt.getSlides().get(si);
                if (shapeAt < 0 || shapeAt >= slide2.getShapes().size()) continue;
                var sh = slide2.getShapes().get(shapeAt);
                if (!(sh instanceof XSLFTextShape ts)) continue;
                var w = e.getValue();
                if (w.get("cols") != null) {
                    int nc = Math.max(1, Math.min(4, toInt(w.get("cols"))));
                    try {
                        var xml = ts.getXmlObject();
                        var m = xml.getClass().getMethod("getTxBody");
                        var tx = m.invoke(xml);
                        var bp = tx.getClass().getMethod("getBodyPr").invoke(tx);
                        if (bp == null) bp = tx.getClass().getMethod("addNewBodyPr").invoke(tx);
                        bp.getClass().getMethod("setNumCol", int.class).invoke(bp, nc);
                    } catch (Exception ignore) { /* 단을 못 쓰는 도형도 있다 */ }
                }
                /* 도형 채우기·윤곽선 — 글상자도 자동도형이라 색을 가진다 */
                if (sh instanceof XSLFAutoShape au) {
                    if (w.get("fill") != null) au.setFillColor(awtOf(String.valueOf(w.get("fill"))));
                    if (w.get("edge") != null) {
                        java.awt.Color lc = awtOf(String.valueOf(w.get("edge")));
                        if (lc == null) au.setLineColor(null); else au.setLineColor(lc);
                    }
                }

                if (w.get("vert") != null) ts.setTextDirection(Boolean.TRUE.equals(w.get("vert"))
                        ? org.apache.poi.sl.usermodel.TextShape.TextDirection.VERTICAL
                        : org.apache.poi.sl.usermodel.TextShape.TextDirection.HORIZONTAL);
                if (w.get("valign") != null) ts.setVerticalAlignment(switch (String.valueOf(w.get("valign"))) {
                    case "middle" -> org.apache.poi.sl.usermodel.VerticalAlignment.MIDDLE;
                    case "bottom" -> org.apache.poi.sl.usermodel.VerticalAlignment.BOTTOM;
                    default -> org.apache.poi.sl.usermodel.VerticalAlignment.TOP;
                });
                for (XSLFTextParagraph tp : ts.getTextParagraphs()) {
                    if (w.get("align") != null) tp.setTextAlign(switch (String.valueOf(w.get("align"))) {
                        case "center" -> org.apache.poi.sl.usermodel.TextParagraph.TextAlign.CENTER;
                        case "right" -> org.apache.poi.sl.usermodel.TextParagraph.TextAlign.RIGHT;
                        case "justify" -> org.apache.poi.sl.usermodel.TextParagraph.TextAlign.JUSTIFY;
                        case "dist" -> org.apache.poi.sl.usermodel.TextParagraph.TextAlign.DIST;
                        default -> org.apache.poi.sl.usermodel.TextParagraph.TextAlign.LEFT;
                    });
                    if (w.get("lineSpacing") != null)
                        tp.setLineSpacing(Double.parseDouble(String.valueOf(w.get("lineSpacing"))) * 100);
                    if (w.get("indent") != null) tp.setIndentLevel(Math.max(0, Math.min(8, toInt(w.get("indent")))));
                    for (XSLFTextRun tr : tp.getTextRuns()) {
                        if (w.get("bold") != null) tr.setBold(Boolean.TRUE.equals(w.get("bold")));
                        if (w.get("italic") != null) tr.setItalic(Boolean.TRUE.equals(w.get("italic")));
                        if (w.get("underline") != null) tr.setUnderlined(Boolean.TRUE.equals(w.get("underline")));
                        if (w.get("strike") != null) tr.setStrikethrough(Boolean.TRUE.equals(w.get("strike")));
                        if (w.get("size") != null) tr.setFontSize((double) toInt(w.get("size")));
                        if (w.get("spacing") != null) tr.setCharacterSpacing(toInt(w.get("spacing")));
                        if (w.get("font") != null) tr.setFontFamily(String.valueOf(w.get("font")));
                        if (w.get("color") != null) {
                            String hex = String.valueOf(w.get("color")).replace("#", "");
                            if (hex.length() == 6) tr.setFontColor(new java.awt.Color(Integer.parseInt(hex, 16)));
                        }
                        /* 형광펜 — POI 에 설정 메서드가 없어 XML 로 직접 넣는다 */
                        if (w.get("highlight") != null) setHighlight(tr, String.valueOf(w.get("highlight")));
                    }
                }
            }
        }
        if (transTouched) putTransNames(ppt, transWant);
        if (animTouched) putAnimNames(ppt, animWant);
        try (OutputStream out = Files.newOutputStream(path)) {
            ppt.write(out);
        }
        ppt.close();
    }

    /** 워드가 쓰는 형광펜 이름 → 색 */
    private static final java.util.Map<String, String> HL_HEX = java.util.Map.of(
            "yellow", "FFFF00", "green", "00FF00", "cyan", "00FFFF",
            "magenta", "FF00FF", "lightGray", "C0C0C0");

    /** 슬라이드 글자의 형광펜 색을 이름으로 읽는다 — 없으면 null */
    private static String readHighlight(XSLFTextRun tr) {
        try {
            if (!(tr.getXmlObject() instanceof org.openxmlformats.schemas.drawingml.x2006.main.CTRegularTextRun rt)) return null;
            var rPr = rt.getRPr();
            if (rPr == null || !rPr.isSetHighlight()) return null;
            var h = rPr.getHighlight();
            if (!h.isSetSrgbClr()) return null;
            byte[] v = h.getSrgbClr().getVal();
            if (v == null || v.length != 3) return null;
            String hex = String.format("%02X%02X%02X", v[0] & 0xFF, v[1] & 0xFF, v[2] & 0xFF);
            for (var e : HL_HEX.entrySet()) if (e.getValue().equals(hex)) return e.getKey();
            return null;
        } catch (Exception e) { return null; }
    }

    /** 우리 전환 이름 → 파워포인트가 파일에 적는 전환 이름.
     *  파워포인트 2010 이후에만 있는 전환(큐브·갤러리 등)은 표준에 없어 가장 가까운 것으로 적는다.
     *  우리 편집기에서는 TRANS_PROP 에 적어 둔 본디 이름으로 되살린다. */
    /** 슬라이드에 바닥글·슬라이드 번호·날짜 자리를 넣거나 빼다.
     *  파워포인트는 이 셋을 「자리 표시자」로 두어, 슬라이드를 옮기면 번호가 따라 바뀜다.
     *  그래서 그냥 글상자가 아니라 진짜 자리 표시자로 넣는다. */
    private static void setFooter(XSLFSlide slide, String text, boolean num, boolean date) {
        /* 먼저 전에 넣었던 자리를 걷어낸다 */
        for (XSLFShape sh : slide.getShapes().toArray(new XSLFShape[0])) {
            if (!(sh.getXmlObject() instanceof org.openxmlformats.schemas.presentationml.x2006.main.CTShape sp)) continue;
            if (!sp.getNvSpPr().getNvPr().isSetPh()) continue;
            var t = sp.getNvSpPr().getNvPr().getPh().getType();
            if (t == org.openxmlformats.schemas.presentationml.x2006.main.STPlaceholderType.FTR
                    || t == org.openxmlformats.schemas.presentationml.x2006.main.STPlaceholderType.SLD_NUM
                    || t == org.openxmlformats.schemas.presentationml.x2006.main.STPlaceholderType.DT) {
                slide.removeShape(sh);
            }
        }
        double w = 720, h = 540;
        try { w = slide.getSlideShow().getPageSize().getWidth(); h = slide.getSlideShow().getPageSize().getHeight(); }
        catch (Exception ignore) { }
        if (date) makePh(slide, org.openxmlformats.schemas.presentationml.x2006.main.STPlaceholderType.DT,
                "datetime1", null, w * 0.04, h * 0.90, w * 0.26, h * 0.06);
        if (text != null && !text.isBlank())
            makePh(slide, org.openxmlformats.schemas.presentationml.x2006.main.STPlaceholderType.FTR,
                    null, text, w * 0.32, h * 0.90, w * 0.36, h * 0.06);
        if (num) makePh(slide, org.openxmlformats.schemas.presentationml.x2006.main.STPlaceholderType.SLD_NUM,
                "slidenum", null, w * 0.72, h * 0.90, w * 0.24, h * 0.06);
    }

    /** 자리 표시자 하나. fld 가 있으면 스스로 값이 채워지는 칸이 된다 */
    private static void makePh(XSLFSlide slide,
            org.openxmlformats.schemas.presentationml.x2006.main.STPlaceholderType.Enum kind,
            String fld, String text, double x, double y, double w, double h) {
        var box = slide.createTextBox();
        box.setAnchor(new java.awt.geom.Rectangle2D.Double(x, y, w, h));
        var sp = (org.openxmlformats.schemas.presentationml.x2006.main.CTShape) box.getXmlObject();
        sp.getNvSpPr().getNvPr().addNewPh().setType(kind);
        var para = box.addNewTextParagraph();
        if (fld != null) {
            var f = para.getXmlObject().addNewFld();
            f.setId("{" + java.util.UUID.randomUUID().toString().toUpperCase() + "}");
            f.setType(fld);
            f.setT(fld.equals("slidenum") ? String.valueOf(slide.getSlideNumber()) : "");
        } else {
            para.addNewTextRun().setText(text);
        }
    }

    /** 슬라이드 쇼에서 건너뛰는 슬라이드인가 — 파워포인트는 <p:sld show="0"> 으로 적는다 */
    private static String shownOf(XSLFSlide slide) {
        try {
            var sd = slide.getXmlObject();
            return sd.isSetShow() && !sd.getShow() ? "HIDDEN" : "VISIBLE";
        } catch (Exception e) { return "VISIBLE"; }
    }

    /** 슬라이드 바탕색 — 슬라이드가 제 바탕을 따로 가지고 있을 때만. 마스터에서 물려받은 것은 null */
    private static String bgOf(XSLFSlide slide) {
        try {
            if (!slide.getXmlObject().getCSld().isSetBg()) return null;
            return hexOf(slide.getBackground().getFillColor());
        } catch (Exception e) { return null; }
    }

    /** 슬라이드 바탕색을 칠한다. 비우면 마스터 바탕으로 돌아간다 */
    private static void setBg(XSLFSlide slide, String hex) {
        var cs = slide.getXmlObject().getCSld();
        java.awt.Color c = awtOf(hex);
        if (c == null) { if (cs.isSetBg()) cs.unsetBg(); return; }
        /* 슬라이드가 제 바탕을 아직 안 가졌으면 먼저 만든다 — POI 는 없는 바탕을 null 로 준다 */
        if (!cs.isSetBg()) cs.addNewBg();
        var bgPr = cs.getBg().isSetBgPr() ? cs.getBg().getBgPr() : cs.getBg().addNewBgPr();
        var fill = bgPr.isSetSolidFill() ? bgPr.getSolidFill() : bgPr.addNewSolidFill();
        var clr = fill.isSetSrgbClr() ? fill.getSrgbClr() : fill.addNewSrgbClr();
        clr.setVal(new byte[] { (byte) c.getRed(), (byte) c.getGreen(), (byte) c.getBlue() });
        if (!bgPr.isSetEffectLst()) bgPr.addNewEffectLst();
    }

    private static final java.util.Map<String, String> TRANS_PPT = java.util.Map.ofEntries(
            java.util.Map.entry("fade", "fade"), java.util.Map.entry("push", "push"),
            java.util.Map.entry("wipe", "wipe"), java.util.Map.entry("split", "split"),
            java.util.Map.entry("cut", "cut"), java.util.Map.entry("wheel", "wheel"),
            java.util.Map.entry("pull", "pull"), java.util.Map.entry("cover", "cover"),
            java.util.Map.entry("dissolve", "dissolve"), java.util.Map.entry("checker", "checker"),
            java.util.Map.entry("blinds", "blinds"), java.util.Map.entry("comb", "comb"),
            java.util.Map.entry("morph", "fade"), java.util.Map.entry("appear", "cut"),
            java.util.Map.entry("shape", "circle"), java.util.Map.entry("blink", "fade"),
            java.util.Map.entry("fall", "wipe"), java.util.Map.entry("drape", "cover"),
            java.util.Map.entry("curtain", "split"), java.util.Map.entry("wind", "wipe"),
            java.util.Map.entry("prestige", "zoom"), java.util.Map.entry("shatter", "dissolve"),
            java.util.Map.entry("crush", "zoom"), java.util.Map.entry("peel", "pull"),
            java.util.Map.entry("pageCurl", "pull"), java.util.Map.entry("airplane", "pull"),
            java.util.Map.entry("origami", "split"), java.util.Map.entry("clock", "wheel"),
            java.util.Map.entry("ripple", "circle"), java.util.Map.entry("honeycomb", "dissolve"),
            java.util.Map.entry("glitter", "dissolve"), java.util.Map.entry("vortex", "wheel"),
            java.util.Map.entry("shred", "strips"), java.util.Map.entry("switch", "cover"),
            java.util.Map.entry("flip", "cover"), java.util.Map.entry("gallery", "push"),
            java.util.Map.entry("cube", "push"), java.util.Map.entry("doors", "split"),
            java.util.Map.entry("box", "zoom"));

    /** 본디 전환 이름을 적어 두는 파일 속성 — 「0:fall|2:cube」. 파워포인트는 모르는 속성을 그냥 둔다 */
    private static final String TRANS_PROP = "gwTrans";

    /** 파일에 적어 둔 본디 전환 이름을 슬라이드 번호별로 읽는다 */
    private static java.util.Map<Integer, String> transNames(XMLSlideShow ppt) {
        java.util.Map<Integer, String> out = new java.util.HashMap<>();
        try {
            var cp = ppt.getProperties().getCustomProperties();
            if (cp == null) return out;
            var p = cp.getProperty(TRANS_PROP);
            if (p == null || p.getLpwstr() == null) return out;
            for (String one : p.getLpwstr().split("\\|")) {
                int c = one.indexOf(':');
                if (c > 0) out.put(Integer.parseInt(one.substring(0, c)), one.substring(c + 1));
            }
        } catch (Exception ignore) { /* 속성이 없는 자료도 있다 */ }
        return out;
    }

    /** 본디 전환 이름을 파일 속성에 적는다 */
    private static void putTransNames(XMLSlideShow ppt, java.util.Map<Integer, String> names) {
        try {
            StringBuilder sb = new StringBuilder();
            names.entrySet().stream().sorted(java.util.Map.Entry.comparingByKey()).forEach(e -> {
                if (e.getValue() == null || e.getValue().isBlank()) return;
                if (sb.length() > 0) sb.append("|");
                sb.append(e.getKey()).append(":").append(e.getValue());
            });
            var cp = ppt.getProperties().getCustomProperties();
            var had = cp.getProperty(TRANS_PROP);
            /* 지우는 길이 없어, 있으면 값을 갈아 끼운다 */
            if (had != null) had.setLpwstr(sb.toString());
            else if (sb.length() > 0) cp.addProperty(TRANS_PROP, sb.toString());
        } catch (Exception ignore) { /* 속성을 못 쓰는 자료도 있다 */ }
    }

    /** 슬라이드에 걸린 화면 전환을 파워포인트 표준 이름으로 읽는다 — 없으면 null */
    private static String transOf(XSLFSlide slide) {
        try {
            var cs = slide.getXmlObject();
            if (!cs.isSetTransition()) return null;
            var tr = cs.getTransition();
            for (String ppt : new java.util.TreeSet<>(TRANS_PPT.values())) {
                var m = tr.getClass().getMethod("isSet" + cap(ppt));
                if (Boolean.TRUE.equals(m.invoke(tr))) return ppt;
            }
            return null;
        } catch (Exception e) { return null; }
    }

    /** 화면으로 보낼 전환 글 — 「이름|걸리는 시간ms|몇 초 뒤 넘김」 */
    private static String withTiming(String name, XSLFSlide slide) {
        /* 효과 없이 「몇 초 뒤 넘김」만 적힌 장도 있다 — 그 시간을 잃지 않게 이름이 비어도 읽는다 */
        String nm = name == null ? "" : name;
        try {
            var cs = slide.getXmlObject();
            if (!cs.isSetTransition()) return name;
            var tr = cs.getTransition();
            int ms = 700;
            if (tr.isSetSpd()) ms = switch (tr.getSpd().toString()) {
                case "fast" -> 400; case "slow" -> 1500; default -> 700; };
            double auto = tr.isSetAdvTm() ? tr.getAdvTm() / 1000.0 : 0;
            String dir = transDir(slide);
            return nm + "|" + ms + "|" + auto + "|" + (dir == null ? "" : dir);
        } catch (Exception e) { return name; }
    }

    /** 전환 하나 — 효과 이름만 바꾸고 나머지는 건들지 않는다 */
    private static void setTrans(XSLFSlide slide, String name) {
        setTrans(slide, name, null, null, null);
    }

    /** 전환 — 효과와 함께 걸리는 시간(ms)·누를 때 넘김·몇 초 뒤 넘김(ms)까지 적는다 */
    private static void setTrans(XSLFSlide slide, String name, Integer ms, Boolean onClick, Integer autoMs) {
        setTrans(slide, name, ms, onClick, autoMs, null);
    }

    /** 전환 — 어느 쪽에서 들어올지(dir)까지 적는다 */
    private static void setTrans(XSLFSlide slide, String name, Integer ms, Boolean onClick,
            Integer autoMs, String dir) {
        try {
            var cs = slide.getXmlObject();
            if (cs.isSetTransition()) cs.unsetTransition();
            if (name == null || name.isBlank() || "none".equals(name)) {
                /* 효과는 없어도 「몇 초 뒤 넘김」은 남겨야 한다 — 파워포인트도 효과 없이 advTm 만 적는다 */
                if (autoMs != null && autoMs > 0) {
                    var only = cs.addNewTransition();
                    if (onClick != null) only.setAdvClick(onClick);
                    only.setAdvTm(autoMs);
                }
                return;
            }
            String ppt = TRANS_PPT.getOrDefault(name, "fade");
            var tr = cs.addNewTransition();
            Object made = tr.getClass().getMethod("addNew" + cap(ppt)).invoke(tr);
            /* 방향을 가진 전환에만 「어느 쪽에서」를 적는다 */
            if (dir != null && TDIR_OK.contains(ppt)) setSideDir(made, dir);
            /* 걸리는 시간 — 표준에는 빠름·보통·느림 세 가지뿐이라 가까운 것으로 적는다 */
            if (ms != null) tr.setSpd(ms <= 500
                    ? org.openxmlformats.schemas.presentationml.x2006.main.STTransitionSpeed.FAST
                    : ms >= 1200 ? org.openxmlformats.schemas.presentationml.x2006.main.STTransitionSpeed.SLOW
                    : org.openxmlformats.schemas.presentationml.x2006.main.STTransitionSpeed.MED);
            if (onClick != null) tr.setAdvClick(onClick);
            if (autoMs != null && autoMs > 0) tr.setAdvTm(autoMs);
        } catch (Exception ignore) { /* 전환을 못 거는 자료도 있다 */ }
    }

    private static String cap(String v) { return Character.toUpperCase(v.charAt(0)) + v.substring(1); }

    /** 우리 움직임 이름 → 파워포인트 효과 번호 「갈래:번호:잔번호」.
     *  진입(entr)·강조(emph)는 파워포인트가 직접 내보낸 값을 받아 적었다. */
    private static final java.util.Map<String, String> ANIM_PPT = java.util.Map.ofEntries(
            java.util.Map.entry("appear", "entr:1:0"), java.util.Map.entry("fade", "entr:10:0"),
            java.util.Map.entry("fly", "entr:2:4"), java.util.Map.entry("float", "entr:30:0"),
            java.util.Map.entry("split", "entr:16:21"), java.util.Map.entry("wipe", "entr:22:4"),
            java.util.Map.entry("shape", "entr:6:16"), java.util.Map.entry("wheel", "entr:21:1"),
            java.util.Map.entry("wheelLine", "entr:21:2"), java.util.Map.entry("spinFade", "entr:45:0"),
            java.util.Map.entry("zoom", "entr:23:16"), java.util.Map.entry("bounce", "entr:26:0"),
            java.util.Map.entry("spin", "emph:8:0"), java.util.Map.entry("spin2", "emph:8:0"),
            java.util.Map.entry("grow", "emph:6:0"), java.util.Map.entry("pulse", "emph:6:0"),
            java.util.Map.entry("colorWave", "emph:1:0"), java.util.Map.entry("shake", "emph:26:0"),
            java.util.Map.entry("blur", "emph:9:0"), java.util.Map.entry("darken", "emph:10:0"),
            java.util.Map.entry("lighten", "emph:14:0"));

    /** 방향을 가진 전환들 — 흐림·원형 같은 것은 방향이 없다 */
    /** 화면이 보내는 방향 번호 — 파일에 적는 글자 */
    private static final java.util.Map<Integer, String> TDIR_NAME =
            java.util.Map.of(1, "l", 2, "r", 3, "u", 4, "d");

    private static final java.util.Set<String> TDIR_OK =
            java.util.Set.of("push", "cover", "pull", "wipe");

    /** 전환 조각에 dir 을 적는다 — 조각마다 타입이 달라 비춤으로 부른다 */
    private static void setSideDir(Object made, String dir) {
        try {
            for (var m : made.getClass().getMethods()) {
                if (!m.getName().equals("setDir") || m.getParameterCount() != 1) continue;
                Class<?> t = m.getParameterTypes()[0];
                Object v = t.getMethod("forString", String.class).invoke(null, dir);
                if (v != null) { m.invoke(made, v); return; }
            }
        } catch (Exception ignore) { /* 방향을 못 적는 조각도 있다 */ }
    }

    /** 전환에 적혀 있는 방향 — 없으면 null */
    private static String transDir(XSLFSlide slide) {
        try {
            var cs = slide.getXmlObject();
            if (!cs.isSetTransition()) return null;
            var tr = cs.getTransition();
            for (String ppt : TDIR_OK) {
                var has = tr.getClass().getMethod("isSet" + cap(ppt));
                if (!Boolean.TRUE.equals(has.invoke(tr))) continue;
                Object one = tr.getClass().getMethod("get" + cap(ppt)).invoke(tr);
                var get = one.getClass().getMethod("getDir");
                Object v = get.invoke(one);
                return v == null ? null : v.toString();
            }
        } catch (Exception ignore) { /* 방향을 못 읽는 자료도 있다 */ }
        return null;
    }

    /** 「어느 쪽에서」 — 파워포인트가 쓰는 방향 번호 */
    private static final java.util.Map<String, Integer> DIR_PPT = java.util.Map.of(
            "top", 1, "right", 2, "bottom", 4, "left", 8);

    /** 방향을 가진 효과들 — 나타나기·확대축소 같은 것은 방향이 없다 */
    private static final java.util.Set<String> DIR_OK = java.util.Set.of("fly", "wipe", "float", "split");

    /** 본디 움직임 이름을 적어 두는 파일 속성 — 「0:1=fly|0:2=zoom」(슬라이드:도형=효과) */
    private static final String ANIM_PROP = "gwAnim";

    /** 파일에 적어 둔 본디 움직임 이름을 「슬라이드」 → 「도형=효과|…」 로 읽는다 */
    private static java.util.Map<Integer, java.util.Map<Integer, String>> animNames(XMLSlideShow ppt) {
        java.util.Map<Integer, java.util.Map<Integer, String>> out = new java.util.HashMap<>();
        try {
            var cp = ppt.getProperties().getCustomProperties();
            if (cp == null) return out;
            var p = cp.getProperty(ANIM_PROP);
            if (p == null || p.getLpwstr() == null) return out;
            for (String one : p.getLpwstr().split("\\|")) {
                int eq = one.indexOf('=');
                int c = one.indexOf(':');
                if (eq <= 0 || c <= 0 || c > eq) continue;
                int si = Integer.parseInt(one.substring(0, c));
                int sh = Integer.parseInt(one.substring(c + 1, eq));
                out.computeIfAbsent(si, k -> new java.util.HashMap<>()).put(sh, one.substring(eq + 1));
            }
        } catch (Exception ignore) { /* 속성이 없는 자료도 있다 */ }
        return out;
    }

    /** 본디 움직임 이름을 파일 속성에 적는다 */
    private static void putAnimNames(XMLSlideShow ppt, java.util.Map<Integer, java.util.Map<Integer, String>> names) {
        try {
            StringBuilder sb = new StringBuilder();
            names.entrySet().stream().sorted(java.util.Map.Entry.comparingByKey()).forEach(e ->
                e.getValue().entrySet().stream().sorted(java.util.Map.Entry.comparingByKey()).forEach(q -> {
                    if (q.getValue() == null || q.getValue().isBlank()) return;
                    if (sb.length() > 0) sb.append("|");
                    sb.append(e.getKey()).append(":").append(q.getKey()).append("=").append(q.getValue());
                }));
            var cp = ppt.getProperties().getCustomProperties();
            var had = cp.getProperty(ANIM_PROP);
            if (had != null) had.setLpwstr(sb.toString());
            else if (sb.length() > 0) cp.addProperty(ANIM_PROP, sb.toString());
        } catch (Exception ignore) { /* 속성을 못 쓰는 자료도 있다 */ }
    }

    /** 슬라이드에 걸린 움직임을 「도형번호=효과」 로 묶어 돌려준다 — 화면이 그대로 쓴다 */
    private static String animsOf(XMLSlideShow ppt, int si, XSLFSlide slide) {
        var byShape = animNames(ppt).get(si);
        if (byShape == null || byShape.isEmpty()) return null;
        StringBuilder sb = new StringBuilder();
        byShape.entrySet().stream().sorted(java.util.Map.Entry.comparingByKey()).forEach(e -> {
            if (sb.length() > 0) sb.append("|");
            sb.append(e.getKey()).append("=").append(e.getValue());
        });
        return sb.length() == 0 ? null : sb.toString();
    }

    /** 글을 숫자로 — 못 읽으면 기본값 */
    private static int parseInt(String v, int fallback) {
        try { return Integer.parseInt(v.trim()); } catch (Exception e) { return fallback; }
    }

    /** 슬라이드의 움직임을 파워포인트가 읽는 차례표(p:timing)로 다시 쓴다.
     *  「도형 차례 → 우리 효과 이름」을 받아, 비면 차례표를 통째로 뗀다. */
    private static void setAnims(XSLFSlide slide, java.util.Map<Integer, String> byShape) {
        try {
            var cs = slide.getXmlObject();
            var shapes = slide.getShapes();
            StringBuilder eff = new StringBuilder(), bld = new StringBuilder();
            int id = 3;
            for (var e : new java.util.TreeMap<>(byShape).entrySet()) {
                int at = e.getKey();
                String name = e.getValue();
                if (name == null || name.isBlank() || "none".equals(name)) continue;
                if (at < 0 || at >= shapes.size()) continue;
                /* 「효과;시작;재생시간ms;지연ms」 — 뒤쪽은 없을 수도 있다 */
                String[] t = name.split(";");
                String kind = t[0];
                String start = t.length > 1 && !t[1].isBlank() ? t[1] : "click";
                int dur = t.length > 2 ? parseInt(t[2], 500) : 500;
                int wait = t.length > 3 ? parseInt(t[3], 0) : 0;
                String node = "with".equals(start) ? "withEffect"
                        : "after".equals(start) ? "afterEffect" : "clickEffect";
                String head = "clickEffect".equals(node) ? "indefinite" : "0";
                String[] p = ANIM_PPT.getOrDefault(kind, "entr:1:0").split(":");
                /* 방향을 가진 효과만 「어느 쪽에서」를 바꿼다 — 파워포인트는 방향을 잔번호로 적는다 */
                if (t.length > 4 && DIR_PPT.containsKey(t[4]) && DIR_OK.contains(kind))
                    p[2] = String.valueOf(DIR_PPT.get(t[4]));
                int spid = shapes.get(at).getShapeId();
                eff.append("<p:par><p:cTn id=\"").append(id).append("\" fill=\"hold\">")
                   .append("<p:stCondLst><p:cond delay=\"").append(head).append("\"/></p:stCondLst><p:childTnLst>")
                   .append("<p:par><p:cTn id=\"").append(id + 1).append("\" fill=\"hold\">")
                   .append("<p:stCondLst><p:cond delay=\"0\"/></p:stCondLst><p:childTnLst>")
                   .append("<p:par><p:cTn id=\"").append(id + 2).append("\" presetID=\"").append(p[1])
                   .append("\" presetClass=\"").append(p[0]).append("\" presetSubtype=\"").append(p[2])
                   .append("\" fill=\"hold\" grpId=\"0\" nodeType=\"").append(node).append("\" dur=\"")
                   .append(dur).append("\">")
                   .append("<p:stCondLst><p:cond delay=\"").append(wait).append("\"/></p:stCondLst><p:childTnLst>")
                   .append("<p:set><p:cBhvr><p:cTn id=\"").append(id + 3).append("\" dur=\"").append(dur).append("\" fill=\"hold\">")
                   .append("<p:stCondLst><p:cond delay=\"0\"/></p:stCondLst></p:cTn>")
                   .append("<p:tgtEl><p:spTgt spid=\"").append(spid).append("\"/></p:tgtEl>")
                   .append("<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst>")
                   .append("</p:cBhvr><p:to><p:strVal val=\"visible\"/></p:to></p:set>")
                   .append("</p:childTnLst></p:cTn></p:par>")
                   .append("</p:childTnLst></p:cTn></p:par>")
                   .append("</p:childTnLst></p:cTn></p:par>");
                bld.append("<p:bldP spid=\"").append(spid).append("\" grpId=\"0\"/>");
                id += 4;
            }
            if (eff.length() == 0) { if (cs.isSetTiming()) cs.unsetTiming(); return; }
            /* XMLBeans 는 <xml-fragment> 를 「껍데기」로 본다 — 이래야 p:timing 이 두 겹으로 안 들어간다 */
            String xml = "<xml-fragment xmlns:p=\"http://schemas.openxmlformats.org/presentationml/2006/main\">"
                    + "<p:tnLst><p:par><p:cTn id=\"1\" dur=\"indefinite\" restart=\"never\" nodeType=\"tmRoot\">"
                    + "<p:childTnLst><p:seq concurrent=\"1\" nextAc=\"seek\">"
                    + "<p:cTn id=\"2\" dur=\"indefinite\" nodeType=\"mainSeq\"><p:childTnLst>"
                    + eff
                    + "</p:childTnLst></p:cTn>"
                    + "<p:prevCondLst><p:cond evt=\"onPrev\" delay=\"0\"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>"
                    + "<p:nextCondLst><p:cond evt=\"onNext\" delay=\"0\"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>"
                    + "</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>"
                    + "<p:bldLst>" + bld + "</p:bldLst></xml-fragment>";
            var made = org.openxmlformats.schemas.presentationml.x2006.main.CTSlideTiming.Factory.parse(xml);
            cs.setTiming(made);
        } catch (Exception ignore) { /* 차례표를 못 쓰는 자료도 있다 */ }
    }

    /** 슬라이드 글자에 형광펜을 칠한다 — XSLFTextRun 에는 설정 메서드가 없다 */
    private static void setHighlight(XSLFTextRun tr, String name) {
        if (!(tr.getXmlObject() instanceof org.openxmlformats.schemas.drawingml.x2006.main.CTRegularTextRun rt)) return;
        var rPr = rt.isSetRPr() ? rt.getRPr() : rt.addNewRPr();
        String hex = HL_HEX.get(name);
        if (hex == null) {                       /* "none" 이거나 모르는 이름이면 지운다 */
            if (rPr.isSetHighlight()) rPr.unsetHighlight();
            return;
        }
        var h = rPr.isSetHighlight() ? rPr.getHighlight() : rPr.addNewHighlight();
        var c = h.isSetSrgbClr() ? h.getSrgbClr() : h.addNewSrgbClr();
        c.setVal(new byte[] { (byte) Integer.parseInt(hex.substring(0, 2), 16),
                              (byte) Integer.parseInt(hex.substring(2, 4), 16),
                              (byte) Integer.parseInt(hex.substring(4, 6), 16) });
    }
}
