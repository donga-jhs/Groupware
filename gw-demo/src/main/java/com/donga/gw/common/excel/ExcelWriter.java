package com.donga.gw.common.excel;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * 목록을 엑셀로 떨군다. Apache POI (Apache 2.0).
 *
 * 화면마다 따로 만들지 않는다. <b>칸 정의 + 줄 목록</b>만 주면 된다.
 * 줄이 많아도 메모리가 터지지 않게 SXSSF(흘려 쓰기)를 쓴다.
 */
public final class ExcelWriter {

    /** 칸 하나. key 는 줄(Map)에서 꺼낼 이름 */
    public record Col(String key, String title, int width) {
        public static Col of(String key, String title) {
            return new Col(key, title, 16);
        }
    }

    private ExcelWriter() {
    }

    public static byte[] write(String title, List<Col> cols, List<Map<String, Object>> rows) {
        try (SXSSFWorkbook wb = new SXSSFWorkbook(200);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {

            Sheet sheet = wb.createSheet(sheetName(title));

            CreationHelper helper = wb.getCreationHelper();
            Font base = wb.createFont();
            base.setFontName("맑은 고딕");
            base.setFontHeightInPoints((short) 10);

            Font bold = wb.createFont();
            bold.setFontName("맑은 고딕");
            bold.setFontHeightInPoints((short) 11);
            bold.setBold(true);

            // 맨 윗줄 — 무슨 자료인지
            CellStyle titleStyle = wb.createCellStyle();
            titleStyle.setFont(bold);
            titleStyle.setAlignment(HorizontalAlignment.LEFT);
            titleStyle.setVerticalAlignment(VerticalAlignment.CENTER);

            CellStyle head = wb.createCellStyle();
            head.setFont(bold);
            head.setAlignment(HorizontalAlignment.CENTER);
            head.setVerticalAlignment(VerticalAlignment.CENTER);
            head.setFillForegroundColor(IndexedColors.PALE_BLUE.getIndex());
            head.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            border(head);

            CellStyle text = wb.createCellStyle();
            text.setFont(base);
            text.setVerticalAlignment(VerticalAlignment.CENTER);
            border(text);

            CellStyle num = wb.createCellStyle();
            num.cloneStyleFrom(text);
            num.setAlignment(HorizontalAlignment.RIGHT);
            num.setDataFormat(helper.createDataFormat().getFormat("#,##0"));

            CellStyle date = wb.createCellStyle();
            date.cloneStyleFrom(text);
            date.setAlignment(HorizontalAlignment.CENTER);
            date.setDataFormat(helper.createDataFormat().getFormat("yyyy-mm-dd hh:mm"));

            CellStyle day = wb.createCellStyle();
            day.cloneStyleFrom(text);
            day.setAlignment(HorizontalAlignment.CENTER);
            day.setDataFormat(helper.createDataFormat().getFormat("yyyy-mm-dd"));

            int r = 0;
            Row t = sheet.createRow(r++);
            t.setHeightInPoints(22);
            Cell tc = t.createCell(0);
            tc.setCellValue(title + "  (" + rows.size() + "건, " + LocalDate.now() + ")");
            tc.setCellStyle(titleStyle);
            if (cols.size() > 1) {
                sheet.addMergedRegion(new CellRangeAddress(0, 0, 0, cols.size() - 1));
            }
            r++;   // 한 줄 띄우기

            Row h = sheet.createRow(r++);
            h.setHeightInPoints(20);
            for (int i = 0; i < cols.size(); i++) {
                Cell c = h.createCell(i);
                c.setCellValue(cols.get(i).title());
                c.setCellStyle(head);
                sheet.setColumnWidth(i, cols.get(i).width() * 256);
            }

            for (Map<String, Object> row : rows) {
                Row rr = sheet.createRow(r++);
                for (int i = 0; i < cols.size(); i++) {
                    Cell c = rr.createCell(i);
                    put(c, row.get(cols.get(i).key()), text, num, date, day);
                }
            }

            // 제목 줄 밑에서 고정 — 내려도 칸 이름이 붙어 있는다
            sheet.createFreezePane(0, 3);
            sheet.setAutoFilter(new CellRangeAddress(2, Math.max(2, r - 1), 0, cols.size() - 1));

            wb.write(out);
            return out.toByteArray();

        } catch (Exception e) {
            throw new IllegalStateException("엑셀을 만들지 못했습니다: " + e.getMessage(), e);
        }
    }

    private static void put(Cell c, Object v, CellStyle text, CellStyle num,
                            CellStyle date, CellStyle day) {
        if (v == null) {
            c.setCellStyle(text);
            c.setCellValue("");
            return;
        }
        switch (v) {
            case Number n -> {
                c.setCellStyle(num);
                c.setCellValue(n.doubleValue());
            }
            case Boolean b -> {
                c.setCellStyle(text);
                c.setCellValue(b ? "예" : "아니오");
            }
            case Timestamp ts -> {
                c.setCellStyle(date);
                c.setCellValue(ts.toLocalDateTime());
            }
            case LocalDateTime dt -> {
                c.setCellStyle(date);
                c.setCellValue(dt);
            }
            case java.sql.Date d -> {
                c.setCellStyle(day);
                c.setCellValue(d.toLocalDate());
            }
            case LocalDate d -> {
                c.setCellStyle(day);
                c.setCellValue(d);
            }
            default -> {
                c.setCellStyle(text);
                c.setCellValue(String.valueOf(v));
            }
        }
    }

    private static void border(CellStyle s) {
        s.setBorderTop(BorderStyle.THIN);
        s.setBorderBottom(BorderStyle.THIN);
        s.setBorderLeft(BorderStyle.THIN);
        s.setBorderRight(BorderStyle.THIN);
    }

    /** 엑셀 시트 이름에 못 쓰는 글자를 걸러낸다 */
    private static String sheetName(String s) {
        String n = s.replaceAll("[\\\\/?*\\[\\]:]", " ").trim();
        return n.isEmpty() ? "목록" : n.substring(0, Math.min(31, n.length()));
    }

    /**
     * 내려받기 응답. 한글 파일명은 그냥 넣으면 깨지므로 규격대로 인코딩한다.
     */
    public static ResponseEntity<byte[]> download(String fileName, byte[] body) {
        ContentDisposition cd = ContentDisposition.attachment()
                .filename(fileName, StandardCharsets.UTF_8)
                .build();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, cd.toString())
                .contentType(MediaType.parseMediaType(
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(body);
    }
}
