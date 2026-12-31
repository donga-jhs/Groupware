package com.donga.gw.ai;

import java.util.ArrayList;
import java.util.List;

/**
 * 기안 내용에 붙여넣은 표를 다룬다.
 *
 * <p>표를 글로 풀어 AI 에 넘기면 숫자가 틀린다. 실제로 11.5B 모델은 원본에 없는 금액을 적었고,
 * 8B 모델은 판매가 열과 합계 열을 바꿔 썼다. 모델을 키워도 사라지지 않는 종류의 오류다.
 *
 * <p>그래서 표는 AI 에 보내지 않는다. 화면에서 붙여넣을 때 칸 구조 그대로 떼어 두고,
 * 본문에는 {@code [[표1]]} 같은 자리만 남긴다. AI 가 줄글을 다 쓰면 그 자리에 표를 끼운다.
 * 숫자가 모델을 거치지 않으므로 틀릴 수가 없다.
 */
final class ReportTables {

    private ReportTables() {}

    /** 본문에서 표 자리를 가리키는 표시. 화면과 서버가 같은 모양을 쓴다. */
    private static final java.util.regex.Pattern SLOT =
            java.util.regex.Pattern.compile("\\[\\[표\\s*(\\d+)\\s*\\]\\]");

    /**
     * 자리표시 하나가 가리키는 것.
     *
     * <p>되살아난 표이거나, 되살리지 못해 원문 그대로 둔 토막이다. 어느 쪽이든 AI 에는 보내지 않는다 —
     * 되살리기에 실패했다고 글에 남겨 두었더니 AI 가 표 두 개를 통째로 건너뛰어
     * 36,000 도 51,000 도 없는 기안서가 나왔다. 틀린 숫자보다 사라진 숫자가 나쁘다.
     */
    record Block(List<List<String>> table, String raw) {
        boolean restored() { return table != null && !table.isEmpty(); }
    }

    /**
     * AI 에게 표를 설명하는 한 줄. 내용은 주지 않고 자리와 크기만 알린다.
     *
     * <p>내용을 주면 그대로 옮겨 적으려 들다가 틀린다. 크기만 알려 주면
     * 그 자리에 표가 온다는 것만 알고 줄글을 그 흐름에 맞게 쓴다.
     */
    static String describe(List<Block> blocks) {
        if (blocks == null || blocks.isEmpty()) return "";
        StringBuilder note = new StringBuilder("\n본문에 [[표1]] 같은 표시가 있습니다. "
                + "그 표시를 지우지 말고 있는 자리에 그대로 두세요. 표 내용은 따로 붙으니 직접 쓰지 마세요.\n");
        for (int i = 0; i < blocks.size(); i++) {
            Block one = blocks.get(i);
            note.append("[[표").append(i + 1).append("]]");
            if (one.restored()) {
                note.append(" — ").append(one.table().size()).append("행");
                List<String> head = one.table().get(0);
                if (head != null && !head.isEmpty()) {
                    note.append(", 머리글: ").append(String.join(" / ", head));
                }
            }
            note.append('\n');
        }
        return note.toString();
    }

    /**
     * 다 쓴 글의 표 자리에 실제 표를 끼운다.
     *
     * <p>AI 가 표시를 지웠으면 끼울 자리가 없다. 그런 표는 글 끝에 차례로 붙인다 —
     * 자리를 못 찾았다고 표를 버리면 기안서에서 숫자가 통째로 사라진다.
     */
    static String fill(String written, List<Block> tables) {
        if (tables == null || tables.isEmpty()) return written;
        boolean[] used = new boolean[tables.size()];
        StringBuilder out = new StringBuilder();
        var found = SLOT.matcher(written);
        int at = 0;
        while (found.find()) {
            int index = Integer.parseInt(found.group(1)) - 1;
            out.append(written, at, found.start());
            if (index >= 0 && index < tables.size()) {
                out.append(show(tables.get(index)));
                used[index] = true;
            }
            at = found.end();
        }
        out.append(written.substring(at));
        for (int i = 0; i < tables.size(); i++) {
            if (!used[i]) out.append("\n\n").append(show(tables.get(i)));
        }
        return out.toString();
    }

    /** 표를 HTML 로 그린다. 기안 화면이 HTML 을 그대로 보여 준다. */
    private static String html(List<List<String>> grid) {
        if (grid == null || grid.isEmpty()) return "";
        StringBuilder table = new StringBuilder("\n<table border=\"1\" cellspacing=\"0\" cellpadding=\"4\">");
        for (int row = 0; row < grid.size(); row++) {
            String cell = row == 0 ? "th" : "td";
            table.append("<tr>");
            for (String value : grid.get(row)) {
                table.append('<').append(cell).append('>')
                     .append(escape(value)).append("</").append(cell).append('>');
            }
            table.append("</tr>");
        }
        return table.append("</table>\n").toString();
    }

    private static String escape(String value) {
        if (value == null || value.isBlank()) return "&nbsp;";
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    /**
     * 자리표시 자리에 넣을 것. 되살아났으면 표로, 아니면 원문 그대로 보여 준다.
     *
     * <p>되살리지 못한 토막은 원문 줄을 그대로 둔다. 모양은 투박해도 숫자가 하나도 안 사라진다.
     */
    private static String show(Block block) {
        if (block.restored()) return html(block.table());
        return "\n<pre>" + escape(block.raw()) + "</pre>\n";
    }

    /** 비어 있거나 칸이 하나뿐인 표는 버린다 — 화면이 표가 아닌 것을 표로 읽었을 때다. */
    static List<List<List<String>>> clean(List<List<List<String>>> tables) {
        if (tables == null) return List.of();
        List<List<List<String>>> kept = new ArrayList<>();
        for (List<List<String>> grid : tables) {
            if (grid == null || grid.size() < 2) continue;
            int cells = grid.stream().mapToInt(row -> row == null ? 0 : row.size()).sum();
            if (cells < 4) continue;
            kept.add(grid);
        }
        return kept;
    }
}
