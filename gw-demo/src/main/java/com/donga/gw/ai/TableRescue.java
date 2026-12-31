package com.donga.gw.ai;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.List;

/**
 * 붙여넣다 칸 구분이 사라진 표를 되살린다.
 *
 * <p>한글이나 워드의 표를 그냥 복사하면 한 줄에 한 칸씩 쪼개져 들어온다. 어디까지가 한 행인지
 * 알 수 없어, 그대로 AI 에 넘기면 판매가 자리에 합계를 적는 식으로 열이 섞인다.
 * 글자 수도 13배로 불어 기안서 한 편에 30분이 넘게 걸린다.
 *
 * <p>칸 수를 코드로 세어 맞춰 보았으나 31% 만 가지런히 잘렸다. 반복 주기가 표마다 다르고
 * 머리글이 세로로 합쳐져 있어서다. 코드가 틀리면 사람이 의심조차 안 하므로 그 길은 버렸다.
 *
 * <p>그래서 되살리는 일은 AI 가 하고, <b>숫자가 맞는지는 코드가 센다.</b>
 * 원문에 있던 숫자가 빠지거나 없던 숫자가 생기면 되살리기를 통째로 버리고 원문을 그대로 쓴다.
 * 되살아나면 기안서가 빨라지고, 안 되살아나도 지금보다 나빠지지 않는다.
 */
final class TableRescue {

    private static final Logger log = LoggerFactory.getLogger(TableRescue.class);

    private TableRescue() {}

    /** 표로 볼 만큼 칸이 이어져야 하는 최소 개수. 이보다 적으면 그냥 글로 둔다. */
    private static final int MIN_CELLS = 12;
    /** 칸 하나로 보기에 너무 긴 줄. 이런 줄에서 표가 끊긴다. */
    private static final int MAX_CELL_LENGTH = 30;

    static final String RESCUE_PROMPT =
            "붙여넣다 칸 구분이 사라진 표를 되살립니다.\n"
            + "주어진 값을 적힌 순서 그대로 행으로 묶으세요. 순서를 바꾸지 마세요.\n"
            + "숫자는 한 글자도 바꾸지 말고 그대로 옮기세요. 더하거나 빼지 마세요.\n"
            + "주어지지 않은 칸을 만들지 말고, 주어진 칸을 빠뜨리지 마세요.\n"
            + "첫 행은 머리글입니다. 한 행의 칸 수는 모든 행이 같아야 합니다.";

    /** 되살리기에 넘길 표 후보. 원문에서 어디를 차지하는지 함께 들고 있어야 그 자리에 자리표시를 넣는다. */
    record Candidate(int fromLine, int toLine, List<String> cells) {}

    /**
     * 글에서 표로 보이는 구간을 찾는다.
     *
     * <p>짧은 토막이 길게 이어지면 표로 본다. 문장이 나오면 거기서 끊는다 —
     * 표와 표 사이에는 "2-2) 상품별 조정 금액" 같은 제목이 끼어 있다.
     */
    static List<Candidate> findTables(String text) {
        String[] lines = text.split("\n", -1);
        List<Candidate> found = new ArrayList<>();
        List<String> cells = new ArrayList<>();
        int from = -1;
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.isEmpty()) continue;          // 붙여넣기에 빈 줄이 잔뜩 섞여 들어온다
            if (looksLikeProse(line)) {
                if (cells.size() >= MIN_CELLS) found.add(new Candidate(from, i - 1, List.copyOf(cells)));
                cells.clear();
                from = -1;
                continue;
            }
            if (from < 0) from = i;
            cells.add(line);
        }
        if (cells.size() >= MIN_CELLS) found.add(new Candidate(from, lines.length - 1, List.copyOf(cells)));
        return found;
    }

    /** 표의 칸이 아니라 글인 줄. 길거나, 글머리표로 시작하거나, 문장으로 끝난다. */
    private static boolean looksLikeProse(String line) {
        return line.length() > MAX_CELL_LENGTH
                || line.matches("^[-·*]\\s.*")
                || line.matches("^\\d+\\s*[-.)]\\s*\\d*\\s*\\).*")
                || line.matches("^\\d+\\.\\s.*")
                || line.matches(".*(습니다|하고자 함|입니다|바랍니다)\\s*$");
    }

    /**
     * 칸을 행으로 묶는다. AI 없이 코드가 센다.
     *
     * <p>값(숫자·기호)이 몇 개씩 이어지는지 보면 열 수를 알 수 있다. 조정금액 표는 7개씩 이어지고,
     * 그 앞 한 칸이 상품명이다. 값이 안 따라오는 이름은 세로로 합쳐진 칸이다 —
     * "3개월"·"6개월"·"1년" 처럼 묶음 맨 앞에 한 번만 나온다. 그 칸은 뒤따르는 행의 맨 앞에 붙인다.
     *
     * <p>쓴 칸 수가 원문과 다르면 묶기에 실패한 것이므로 빈 표를 돌려준다.
     * 281칸·246칸짜리 표를 한 칸도 안 틀리고 묶는 것을 확인했다.
     */
    static List<List<String>> weave(List<String> cells) {
        int valueCount = commonRunLength(cells);
        if (valueCount < 2) return List.of();

        boolean hasMerged = mergedExists(cells, valueCount);
        List<List<String>> rows = new ArrayList<>();
        int headEnds = -1;
        String merged = null;
        int at = 0;
        while (at < cells.size()) {
            if (isValue(cells.get(at))) { at++; continue; }
            List<String> values = new ArrayList<>();
            int next = at + 1;
            while (next < cells.size() && isValue(cells.get(next)) && values.size() < valueCount) {
                values.add(cells.get(next));
                next++;
            }
            if (values.size() < valueCount) {
                // 값이 안 따라오는 이름. 묶음 머리인 병합 칸이거나, 아직 머리글 안이다.
                if (hasMerged && !rows.isEmpty()) merged = cells.get(at);
                else if (hasMerged && rows.isEmpty() && startsRow(cells, at + 1, valueCount)) {
                    merged = cells.get(at);
                    if (headEnds < 0) headEnds = at;
                }
                at++;
                continue;
            }
            if (headEnds < 0) headEnds = at;
            List<String> row = new ArrayList<>();
            if (merged != null) row.add(merged);
            row.add(cells.get(at));
            row.addAll(values);
            rows.add(row);
            merged = null;
            at = next;
        }
        if (rows.size() < 2 || headEnds < 0) return List.of();

        List<String> head = new ArrayList<>(cells.subList(0, headEnds));
        int used = head.size() + rows.stream().mapToInt(List::size).sum();
        if (used != cells.size()) return List.of();   // 한 칸이라도 흘리면 못 믿는다
        return squared(head, rows);
    }

    /**
     * 세로로 합쳐진 칸이 있는 표인가.
     *
     * <p>첫 데이터 행이 나온 뒤에도 값이 안 따라오는 이름이 또 나오면 병합 칸이 있는 표다.
     * "3개월"·"6개월"·"1년" 처럼 묶음마다 한 번씩 나온다.
     * 한 번도 안 나오면 단순한 표이고, 머리글 끝자락을 병합 칸으로 오해하면 안 된다.
     */
    private static boolean mergedExists(List<String> cells, int valueCount) {
        boolean seenRow = false;
        int at = 0;
        while (at < cells.size()) {
            if (isValue(cells.get(at))) { at++; continue; }
            if (startsRow(cells, at, valueCount)) {
                seenRow = true;
                at += valueCount + 1;
                continue;
            }
            if (seenRow) return true;
            at++;
        }
        return false;
    }

    /** 이 자리에서 "이름 한 칸 + 값 valueCount개" 가 시작되는가. */
    private static boolean startsRow(List<String> cells, int at, int valueCount) {
        if (at >= cells.size() || isValue(cells.get(at))) return false;
        if (at + valueCount >= cells.size()) return false;
        for (int i = at + 1; i <= at + valueCount; i++) {
            if (!isValue(cells.get(i))) return false;
        }
        return true;
    }

    /**
     * 모든 행의 칸 수를 맞춘다.
     *
     * <p>병합 칸이 붙은 행만 한 칸 길어, 그대로 그리면 열이 밀린다. 짧은 행은 앞에 빈 칸을 넣는다 —
     * 원래 그 자리가 위 칸과 합쳐져 비어 있던 자리다.
     */
    private static List<List<String>> squared(List<String> head, List<List<String>> rows) {
        int width = rows.stream().mapToInt(List::size).max().orElse(0);
        List<List<String>> out = new ArrayList<>();
        // 머리글은 세로로 합쳐져 있어 데이터보다 칸이 많다. 잘라 버리면 열 이름이 사라지므로
        // 폭에 맞춰 여러 줄로 접는다.
        for (int at = 0; at < head.size(); at += width) {
            List<String> line = new ArrayList<>(head.subList(at, Math.min(at + width, head.size())));
            while (line.size() < width) line.add("");
            out.add(line);
        }
        for (List<String> row : rows) {
            List<String> even = new ArrayList<>(row);
            while (even.size() < width) even.add(0, "");
            out.add(even);
        }
        return out;
    }

    /** 값이 몇 개씩 이어지는지 세어, 가장 자주 나오는 길이를 고른다. 그것이 값 열의 수다. */
    private static int commonRunLength(List<String> cells) {
        java.util.Map<Integer, Integer> tally = new java.util.HashMap<>();
        int run = 0;
        for (String cell : cells) {
            if (isValue(cell)) { run++; continue; }
            if (run > 0) tally.merge(run, 1, Integer::sum);
            run = 0;
        }
        if (run > 0) tally.merge(run, 1, Integer::sum);
        return tally.entrySet().stream()
                .max(java.util.Comparator.<java.util.Map.Entry<Integer, Integer>>comparingInt(
                        java.util.Map.Entry::getValue).thenComparingInt(java.util.Map.Entry::getKey))
                .map(java.util.Map.Entry::getKey).orElse(0);
    }

    /** 숫자·비율·줄표처럼 표의 값으로 쓰이는 칸인가. */
    private static boolean isValue(String cell) {
        return cell != null
                && (cell.matches("^[+-]?[\\d,]+$") || cell.matches("^[\\d.,]+%$") || cell.matches("^[-–—]$"));
    }

    /**
     * AI 가 되살린 표를 받아들일지 본다.
     *
     * <p>원문 칸에 있던 숫자와 되살린 표의 숫자가 똑같아야 한다. 몇 번 나왔는지까지 센다 —
     * 한 번만 세면 값을 한 번 더 적어 넣어도 모르고 지나간다.
     * 행마다 칸 수가 다르면 열이 밀린 것이므로 그것도 버린다.
     */
    static boolean trustworthy(List<String> cells, List<List<String>> rows) {
        if (rows == null || rows.size() < 2) return false;
        int width = rows.get(0).size();
        if (width < 2) return false;
        for (List<String> row : rows) {
            if (row.size() != width) return false;
        }
        // 칸을 통째로 맞춰 본다. 숫자만 세면 머리글이 통째로 빠져도 모르고 지나간다 —
        // 실제로 8B 모델이 "개월 | 기존가 | 변경가 | 증감" 한 줄을 버린 채 돌려주었다.
        List<String> before = new ArrayList<>(cells);
        List<String> after = new ArrayList<>();
        for (List<String> row : rows) after.addAll(row);
        before.replaceAll(String::trim);
        after.replaceAll(String::trim);
        before.sort(null);
        after.sort(null);
        return before.equals(after);
    }

    /** AI 가 돌려준 JSON 에서 표를 꺼낸다. 모양이 안 맞으면 빈 표를 돌려준다. */
    static List<List<String>> parse(JsonNode answer) {
        List<List<String>> rows = new ArrayList<>();
        JsonNode list = answer.path("rows");
        if (!list.isArray()) return rows;
        for (JsonNode row : list) {
            if (!row.isArray()) return List.of();
            List<String> cells = new ArrayList<>();
            for (JsonNode cell : row) cells.add(cell.asText("").trim());
            rows.add(cells);
        }
        return rows;
    }

    /**
     * 되살린 표 자리를 자리표시로 바꾼 글을 만든다.
     *
     * <p>뒤에서부터 바꾼다 — 앞에서 바꾸면 줄 번호가 밀려 다음 표를 못 찾는다.
     */
    static String replaceWithSlots(String text, List<Candidate> rescued, int firstNumber) {
        String[] lines = text.split("\n", -1);
        for (int i = rescued.size() - 1; i >= 0; i--) {
            Candidate one = rescued.get(i);
            lines[one.fromLine()] = "[[표" + (firstNumber + i) + "]]";
            for (int line = one.fromLine() + 1; line <= one.toLine() && line < lines.length; line++) {
                lines[line] = null;
            }
        }
        StringBuilder out = new StringBuilder();
        for (String line : lines) {
            if (line != null) out.append(line).append('\n');
        }
        return out.toString().replaceAll("\n{3,}", "\n\n").trim();
    }

    static void note(String what, Object... args) {
        log.info(what, args);
    }
}
