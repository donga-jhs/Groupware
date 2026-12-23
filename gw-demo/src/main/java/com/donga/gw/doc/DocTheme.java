package com.donga.gw.doc;

import org.apache.poi.xssf.model.ThemesTable;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 통합 문서 테마(xl/theme/theme1.xml) 를 다룬다.
 *
 * 테마에는 색 12개(어두운색1·2, 밝은색1·2, 강조1~6, 하이퍼링크 2개)와
 * 글꼴 두 벌(제목·본문), 도형 서식 묶음이 들어 있다. 엑셀의 색 판 윗줄 10칸과
 * 그 아래 밝게·어둡게 50칸, 차트 계열 색, 기본 글꼴이 모두 여기서 나온다.
 *
 * POI 에는 테마를 바꾸는 함수가 없다. 그래서 테마 부품을 글로 꺼내
 * 색·글꼴·효과 토막만 갈아 끼운 뒤 그대로 다시 넣는다.
 */
final class DocTheme {

    private DocTheme() { }

    /** 테마 색 12칸의 이름. 엑셀 색 판 차례와 같다 */
    static final String[] SLOTS = {
            "dk1", "lt1", "dk2", "lt2",
            "accent1", "accent2", "accent3", "accent4", "accent5", "accent6",
            "hlink", "folHlink" };

    private static final Pattern CLR = Pattern.compile("(?s)<a:clrScheme\\b.*?</a:clrScheme>");
    private static final Pattern FONT = Pattern.compile("(?s)<a:fontScheme\\b.*?</a:fontScheme>");
    private static final Pattern EFFECT = Pattern.compile("(?s)<a:effectStyleLst\\b.*?</a:effectStyleLst>");
    private static final Pattern ONE_COLOR = Pattern.compile(
            "(?s)<a:(dk1|lt1|dk2|lt2|accent[1-6]|hlink|folHlink)>\\s*<a:(srgbClr|sysClr) val=\"([^\"]+)\""
                    + "(?:\\s+lastClr=\"([^\"]+)\")?");
    private static final Pattern MAJOR = Pattern.compile("(?s)<a:majorFont>\\s*<a:latin typeface=\"([^\"]*)\"");
    private static final Pattern MINOR = Pattern.compile("(?s)<a:minorFont>\\s*<a:latin typeface=\"([^\"]*)\"");

    /* ───────── 읽기 ───────── */

    /** 지금 테마 부품을 글로. 없으면 기본 테마를 쓴다 */
    static String read(XSSFWorkbook wb) {
        try {
            ThemesTable t = wb.getStylesSource() == null ? null : wb.getStylesSource().getTheme();
            if (t != null) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                t.writeTo(out);
                String s = out.toString(StandardCharsets.UTF_8);
                if (s.contains("<a:clrScheme")) return s;
            }
        } catch (Exception ignore) { /* 아래 기본 테마로 */ }
        return fallback();
    }

    /** 색 12개를 꺼낸다. 화면 색 판에 그대로 쓴다 */
    static Map<String, String> colors(String xml) {
        Map<String, String> out = new LinkedHashMap<>();
        Matcher m = ONE_COLOR.matcher(xml);
        while (m.find()) {
            String v = "sysClr".equals(m.group(2)) ? (m.group(4) == null ? "000000" : m.group(4)) : m.group(3);
            out.putIfAbsent(m.group(1), v.toUpperCase());
        }
        for (String s : SLOTS) out.putIfAbsent(s, s.equals("lt1") || s.equals("lt2") ? "FFFFFF" : "000000");
        return out;
    }

    /** 제목·본문 글꼴 */
    static String[] fonts(String xml) {
        Matcher a = MAJOR.matcher(xml), b = MINOR.matcher(xml);
        return new String[] { a.find() ? a.group(1) : "맑은 고딕", b.find() ? b.group(1) : "맑은 고딕" };
    }

    /* ───────── 갈아 끼우기 ───────── */

    /** 색 묶음 교체. hex 는 SLOTS 차례로 12개 */
    static String withColors(String xml, String name, String[] hex) {
        StringBuilder sb = new StringBuilder("<a:clrScheme name=\"" + esc(name) + "\">");
        for (int i = 0; i < SLOTS.length; i++) {
            String slot = SLOTS[i];
            String v = i < hex.length ? clean(hex[i]) : "000000";
            /* dk1·lt1 은 엑셀이 창 색으로 쓴다 — 쓰임새를 지키면서 실제 색도 적어 둔다 */
            if (slot.equals("dk1")) {
                sb.append("<a:dk1><a:sysClr val=\"windowText\" lastClr=\"").append(v).append("\"/></a:dk1>");
            } else if (slot.equals("lt1")) {
                sb.append("<a:lt1><a:sysClr val=\"window\" lastClr=\"").append(v).append("\"/></a:lt1>");
            } else {
                sb.append("<a:").append(slot).append("><a:srgbClr val=\"").append(v)
                        .append("\"/></a:").append(slot).append(">");
            }
        }
        sb.append("</a:clrScheme>");
        return replaceOne(CLR, xml, sb.toString());
    }

    /** 글꼴 두 벌 교체 */
    static String withFonts(String xml, String name, String major, String minor) {
        String s = "<a:fontScheme name=\"" + esc(name) + "\">"
                + font("majorFont", major) + font("minorFont", minor)
                + "</a:fontScheme>";
        return replaceOne(FONT, xml, s);
    }

    private static String font(String tag, String face) {
        String f = esc(face);
        return "<a:" + tag + "><a:latin typeface=\"" + f + "\"/>"
                + "<a:ea typeface=\"" + f + "\"/><a:cs typeface=\"" + f + "\"/></a:" + tag + ">";
    }

    /** 도형 효과 묶음 교체 — 메뉴의 효과 6종 */
    static String withEffect(String xml, String kind) {
        String one = effectOf(kind);
        String s = "<a:effectStyleLst>"
                + "<a:effectStyle><a:effectLst/></a:effectStyle>"
                + "<a:effectStyle><a:effectLst>" + one + "</a:effectLst></a:effectStyle>"
                + "<a:effectStyle><a:effectLst>" + one + "</a:effectLst></a:effectStyle>"
                + "</a:effectStyleLst>";
        return replaceOne(EFFECT, xml, s);
    }

    /**
     * 효과 한 가지의 알맹이. 도형에 그대로 걸 수도 있어 따로 꺼내 쓴다.
     * 엑셀 메뉴 이름을 그대로 받는다.
     */
    static String effectOf(String kind) {
        return switch (kind == null ? "" : kind) {
            case "낡은 질감" -> "<a:outerShdw blurRad=\"50800\" dist=\"38100\" dir=\"5400000\" algn=\"ctr\""
                    + " rotWithShape=\"0\"><a:srgbClr val=\"000000\"><a:alpha val=\"43000\"/></a:srgbClr></a:outerShdw>";
            case "넓기" -> "<a:outerShdw blurRad=\"63500\" dist=\"25400\" dir=\"2700000\" algn=\"tl\""
                    + " rotWithShape=\"0\"><a:srgbClr val=\"000000\"><a:alpha val=\"30000\"/></a:srgbClr></a:outerShdw>";
            case "리플렛" -> "<a:outerShdw blurRad=\"25400\" dist=\"12700\" dir=\"5400000\" algn=\"ctr\""
                    + " rotWithShape=\"0\"><a:srgbClr val=\"000000\"><a:alpha val=\"25000\"/></a:srgbClr></a:outerShdw>";
            case "반사" -> "<a:reflection blurRad=\"6350\" stA=\"50000\" endA=\"300\" endPos=\"45000\""
                    + " dist=\"2540\" dir=\"5400000\" sy=\"-100000\" algn=\"bl\" rotWithShape=\"0\"/>";
            case "광택" -> "<a:glow rad=\"63500\"><a:schemeClr val=\"accent1\"><a:alpha val=\"55000\"/>"
                    + "</a:schemeClr></a:glow>";
            default -> "<a:outerShdw blurRad=\"38100\" dist=\"19050\" dir=\"5400000\" algn=\"ctr\""
                    + " rotWithShape=\"0\"><a:srgbClr val=\"000000\"><a:alpha val=\"35000\"/></a:srgbClr></a:outerShdw>";
        };
    }

    /** 고친 테마를 통합 문서에 돌려 넣는다 */
    static void write(XSSFWorkbook wb, String xml) {
        try {
            var styles = wb.getStylesSource();
            styles.ensureThemesTable();
            ThemesTable t = styles.getTheme();
            t.readFrom(new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("테마를 넣지 못했습니다: " + e.getMessage(), e);
        }
    }

    /* ───────── 거들기 ───────── */

    /** 올린 .thmx(또는 테마 xml) 에서 테마 부품만 꺼낸다 */
    static String fromThmx(byte[] data) {
        String s = new String(data, StandardCharsets.UTF_8);
        if (s.startsWith("<?xml") && s.contains("<a:theme")) return s;
        try (var zip = new java.util.zip.ZipInputStream(new ByteArrayInputStream(data))) {
            java.util.zip.ZipEntry e;
            String best = null;
            while ((e = zip.getNextEntry()) != null) {
                if (!e.getName().endsWith("theme1.xml")) continue;
                String body = new String(zip.readAllBytes(), StandardCharsets.UTF_8);
                if (!body.contains("<a:clrScheme")) continue;
                /* theme/theme/theme1.xml 이 본 테마, themeVariants/… 는 변형이다 */
                if (best == null || !e.getName().contains("themeVariants")) best = body;
                if (e.getName().equals("theme/theme/theme1.xml")) return body;
            }
            if (best != null) return best;
        } catch (Exception ignore) { /* 아래에서 알린다 */ }
        throw new IllegalArgumentException("테마 파일이 아닙니다(.thmx 를 올려 주세요).");
    }

    /** 지금 테마를 엑셀이 읽을 수 있는 .thmx 묶음으로 */
    static byte[] toThmx(String xml) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (var zip = new java.util.zip.ZipOutputStream(out)) {
            put(zip, "[Content_Types].xml",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
                    + "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
                    + "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
                    + "<Override PartName=\"/theme/theme/themeManager.xml\" ContentType=\""
                    + "application/vnd.openxmlformats-officedocument.themeManager+xml\"/>"
                    + "<Override PartName=\"/theme/theme/theme1.xml\" ContentType=\""
                    + "application/vnd.openxmlformats-officedocument.theme+xml\"/></Types>");
            put(zip, "_rels/.rels",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                    + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/"
                    + "relationships/officeDocument\" Target=\"theme/theme/themeManager.xml\"/></Relationships>");
            put(zip, "theme/theme/_rels/themeManager.xml.rels",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                    + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/"
                    + "relationships/theme\" Target=\"theme1.xml\"/></Relationships>");
            put(zip, "theme/theme/themeManager.xml",
                    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<a:themeManager xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\"/>");
            put(zip, "theme/theme/theme1.xml", xml);
        } catch (Exception e) {
            throw new IllegalStateException("테마 파일을 만들지 못했습니다: " + e.getMessage(), e);
        }
        return out.toByteArray();
    }

    private static void put(java.util.zip.ZipOutputStream zip, String name, String body) throws Exception {
        zip.putNextEntry(new java.util.zip.ZipEntry(name));
        zip.write(body.getBytes(StandardCharsets.UTF_8));
        zip.closeEntry();
    }

    private static String replaceOne(Pattern p, String xml, String with) {
        Matcher m = p.matcher(xml);
        if (!m.find()) return xml;
        return xml.substring(0, m.start()) + with + xml.substring(m.end());
    }

    private static String clean(String hex) {
        String v = hex == null ? "" : hex.replace("#", "").trim().toUpperCase();
        return v.matches("[0-9A-F]{6}") ? v : "000000";
    }

    private static String esc(String s) {
        return (s == null ? "" : s).replace("&", "&amp;").replace("<", "&lt;").replace("\"", "&quot;");
    }

    /** 통합 문서에 테마 부품이 아예 없을 때 쓸 밑바탕 */
    private static String fallback() {
        try (InputStream in = DocTheme.class.getResourceAsStream("/office/theme-default.xml")) {
            if (in != null) return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (Exception ignore) { /* 아래 */ }
        throw new IllegalStateException("기본 테마 파일이 없습니다.");
    }
}
