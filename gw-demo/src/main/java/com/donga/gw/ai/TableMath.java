package com.donga.gw.ai;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

/**
 * 표에 계산 칸이나 계산 행을 더한다.
 *
 * <p>무엇을 계산할지는 AI 가 정하고, 실제 셈은 여기서 한다. AI 는 열 이름만 보고
 * {@code 합계 = 신문 + 제휴상품} 같은 식을 쓸 뿐 숫자는 보지 않는다 —
 * 8B 모델이 발송부수와 기준부수를 섞어 -433 을 적은 적이 있다. 실제 값은 -28 이었다.
 *
 * <p>식을 못 읽거나 열 이름이 틀리면 표를 건드리지 않는다. 계산을 못 했다는 사실은
 * 부르는 쪽이 문서에 적는다 — 조용히 넘어가면 결재자가 빠진 줄 모른다.
 */
final class TableMath {

    private TableMath() {}

    /** 계산 하나. 왼쪽이 결과를 넣을 이름, 오른쪽이 식이다. */
    record Formula(String name, String expression) {}

    /** 계산 결과. 바뀐 표와, 안 된 식의 까닭을 함께 들고 간다. */
    record Result(List<List<String>> table, List<String> applied, List<String> failed) {}

    static Result apply(List<List<String>> table, List<Formula> formulas) {
        List<String> applied = new ArrayList<>();
        List<String> failed = new ArrayList<>();
        List<List<String>> made = table;
        for (Formula one : formulas) {
            try {
                List<List<String>> next = wholeColumn(one.expression())
                        ? addRow(made, one)
                        : addColumn(made, one);
                if (next == null) {
                    failed.add(one.name() + " = " + one.expression());
                    continue;
                }
                made = next;
                applied.add(one.name() + " = " + one.expression());
            } catch (RuntimeException ex) {
                failed.add(one.name() + " = " + one.expression());
            }
        }
        return new Result(made, applied, failed);
    }

    /** SUM 처럼 열 전체를 쓰는 식인가. 그런 식은 행이 하나 늘고, 아니면 칸이 하나 는다. */
    private static boolean wholeColumn(String expression) {
        return expression.toUpperCase(java.util.Locale.ROOT)
                .matches(".*\\b(SUM|AVG|MIN|MAX|COUNT)\\s*\\(.*");
    }

    /** 행마다 계산해 오른쪽에 칸을 하나 붙인다. */
    private static List<List<String>> addColumn(List<List<String>> table, Formula formula) {
        int headRow = lastHeadRow(table);
        List<String> names = table.get(headRow);
        List<List<String>> out = new ArrayList<>();
        java.util.Set<String> seen = new java.util.HashSet<>();
        boolean any = false;
        for (int r = 0; r < table.size(); r++) {
            List<String> row = new ArrayList<>(table.get(r));
            if (r <= headRow) {
                row.add(r == headRow ? formula.name() : "");
                out.add(row);
                continue;
            }
            String value = valueOf(formula.expression(), names, table.get(r));
            if (value != null) { any = true; seen.add(value); }
            row.add(value == null ? "" : value);
            out.add(row);
        }
        if (!any) return null;
        // 행마다 값이 다 같으면 그 식은 표의 열을 하나도 안 쓴 것이다.
        // AI 가 [3] 대신 3 이라고 적어 3+4+5…=42 가 모든 행에 찍힌 적이 있다.
        if (seen.size() <= 1 && out.size() > headRow + 2) return null;
        return out;
    }

    /** 열 전체를 셈해 맨 아래에 행을 하나 붙인다. */
    private static List<List<String>> addRow(List<List<String>> table, Formula formula) {
        int headRow = lastHeadRow(table);
        List<String> names = table.get(headRow);
        int width = names.size();
        List<String> made = new ArrayList<>();
        made.add(formula.name());
        boolean any = false;
        for (int c = 1; c < width; c++) {
            String value = columnValue(formula.expression(), names, table, headRow, c);
            if (value != null) any = true;
            made.add(value == null ? "" : value);
        }
        if (!any) return null;
        List<List<String>> out = new ArrayList<>(table);
        out.add(made);
        return out;
    }

    /**
     * 머리글의 마지막 줄.
     *
     * <p>붙여넣은 표는 머리글이 두 줄인 때가 있다. 열 이름을 찾을 때는 값이 적힌 줄 바로 위,
     * 곧 마지막 머리글 줄을 본다.
     */
    static int lastHeadRow(List<List<String>> table) {
        for (int r = 1; r < table.size(); r++) {
            List<String> row = table.get(r);
            long numbers = row.stream().filter(cell -> number(cell) != null).count();
            if (numbers * 2 > row.size()) return r - 1;
        }
        return 0;
    }

    /** 한 행에 식을 적용한다. 쓸 숫자가 없으면 null. */
    private static String valueOf(String expression, List<String> names, List<String> row) {
        var calc = new Calc(expression, names, row, null, 0, 0);
        BigDecimal got = calc.run();
        if (got == null) return null;
        return format(got, row);
    }

    /** 열 하나에 SUM 같은 식을 적용한다. */
    private static String columnValue(String expression, List<String> names,
            List<List<String>> table, int headRow, int column) {
        var calc = new Calc(expression, names, null, table, headRow, column);
        BigDecimal got = calc.run();
        if (got == null) return null;
        return format(got, table.size() > headRow + 1 ? table.get(headRow + 1) : List.of());
    }

    /**
     * 결과를 원래 칸 모양에 맞춰 적는다.
     *
     * <p>36,000 이 있던 표에 109555 라고 적으면 눈에 띄게 어긋난다. 그 표가 쉼표를 쓰면 쉼표를 찍는다.
     */
    private static String format(BigDecimal value, List<String> sample) {
        BigDecimal trimmed = value.setScale(value.scale() > 0 ? 1 : 0, RoundingMode.HALF_UP).stripTrailingZeros();
        boolean comma = sample.stream().anyMatch(cell -> cell != null && cell.contains(","));
        String text = trimmed.toPlainString();
        if (!comma || text.contains(".")) return text;
        boolean minus = text.startsWith("-");
        String digits = minus ? text.substring(1) : text;
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < digits.length(); i++) {
            if (i > 0 && (digits.length() - i) % 3 == 0) out.append(',');
            out.append(digits.charAt(i));
        }
        return (minus ? "-" : "") + out;
    }

    /** 칸에 적힌 글을 숫자로. 쉼표와 퍼센트를 떼고, 줄표와 빈칸은 0 으로 본다. */
    static BigDecimal number(String cell) {
        if (cell == null) return null;
        String text = cell.trim().replace(",", "").replace("%", "").replace("&nbsp;", "");
        if (text.isEmpty() || text.equals("-") || text.equals("–") || text.equals("—")) return BigDecimal.ZERO;
        if (!text.matches("^[+-]?\\d+(\\.\\d+)?$")) return null;
        if (text.startsWith("+")) text = text.substring(1);
        return new BigDecimal(text);
    }

    /**
     * 식을 읽어 셈한다. 괄호와 곱셈 우선순위를 지키는 작은 계산기다.
     *
     * <p>외부 라이브러리를 쓰지 않는다 — 고객사에 팔 때 라이선스가 하나 더 붙는 것을 피한다.
     */
    private static final class Calc {
        private final String text;
        private final List<String> names;
        private final List<String> row;          // 행 계산일 때
        private final List<List<String>> table;  // 열 계산일 때
        private final int headRow;
        private final int column;
        private int at;

        Calc(String text, List<String> names, List<String> row,
                List<List<String>> table, int headRow, int column) {
            this.text = text;
            this.names = names;
            this.row = row;
            this.table = table;
            this.headRow = headRow;
            this.column = column;
        }

        BigDecimal run() {
            try {
                at = 0;
                BigDecimal got = expression();
                skip();
                return at >= text.length() ? got : null;
            } catch (RuntimeException ex) {
                return null;
            }
        }

        private BigDecimal expression() {
            BigDecimal left = term();
            while (true) {
                skip();
                if (eat('+')) left = left.add(term());
                else if (eat('-')) left = left.subtract(term());
                else return left;
            }
        }

        private BigDecimal term() {
            BigDecimal left = unit();
            while (true) {
                skip();
                if (eat('*') || eat('×')) left = left.multiply(unit());
                else if (eat('/') || eat('÷')) {
                    BigDecimal by = unit();
                    if (by.signum() == 0) throw new ArithmeticException("0 으로 나눔");
                    left = left.divide(by, 4, RoundingMode.HALF_UP);
                } else return left;
            }
        }

        private BigDecimal unit() {
            skip();
            if (eat('-')) return unit().negate();
            if (eat('(')) {
                BigDecimal inner = expression();
                skip();
                if (!eat(')')) throw new IllegalStateException("괄호가 안 닫힘");
                return inner;
            }
            int from = at;
            if (text.charAt(at) == '[') {                      // [3] 처럼 번호로 가리킨 열
                int close = text.indexOf(']', at);
                if (close < 0) throw new IllegalStateException("대괄호가 안 닫힘");
                String marked = text.substring(at, close + 1);
                at = close + 1;
                return valueOfWord(marked);
            }
            while (at < text.length() && "+-*/×÷()[]".indexOf(text.charAt(at)) < 0) at++;
            String word = text.substring(from, at).trim();
            if (word.isEmpty()) throw new IllegalStateException("빈 자리");
            // SUM(판매가) 처럼 낱말 뒤에 괄호가 붙으면 묶음 계산이다.
            // 괄호를 셈 괄호로 읽으면 "SUM" 과 "(판매가)" 가 따로 놀아 식이 깨진다.
            if (at < text.length() && text.charAt(at) == '(' && isAggregate(word)) {
                int close = text.indexOf(')', at);
                if (close < 0) throw new IllegalStateException("괄호가 안 닫힘");
                String inside = text.substring(at + 1, close).trim();
                at = close + 1;
                return aggregate(word.toUpperCase(java.util.Locale.ROOT), inside);
            }
            return valueOfWord(word);
        }

        /** 낱말 하나를 값으로. 숫자이거나, 열 이름이거나, SUM(열) 같은 묶음 계산이다. */
        private BigDecimal valueOfWord(String word) {
            if (isAggregate(word)) return aggregate(word.toUpperCase(java.util.Locale.ROOT), "");
            BigDecimal plain = number(word);
            if (plain != null && word.matches("^[+-]?[\\d,.]+%?$")) return plain;
            int index = columnIndex(word);
            if (index < 0) throw new IllegalStateException("모르는 열: " + word);
            if (row == null) throw new IllegalStateException("행이 없음");
            BigDecimal got = number(row.get(index));
            if (got == null) throw new IllegalStateException("숫자가 아님");
            return got;
        }

        /** 열 전체를 셈한다. 어느 열인지는 부르는 쪽이 정해 준다. */
        private static boolean isAggregate(String word) {
            return word.matches("(?i)^(SUM|AVG|MIN|MAX|COUNT)$");
        }

        /**
         * 열 전체를 셈한다.
         *
         * <p>괄호 안에 열 이름이 적혀 있으면 그 열에서만 값을 낸다 — "판매가만 더해줘" 라는 뜻이다.
         * 비어 있으면 숫자가 든 모든 열을 각각 셈한다. 합계 행에 흔히 바라는 모습이다.
         */
        private BigDecimal aggregate(String kind, String wanted) {
            if (table == null) throw new IllegalStateException("표가 없음");
            if (!wanted.isEmpty()) {
                int index = columnIndex(wanted);
                if (index < 0) throw new IllegalStateException("모르는 열: " + wanted);
                if (index != column) throw new IllegalStateException("다른 열");
            }
            List<BigDecimal> values = new ArrayList<>();
            for (int r = headRow + 1; r < table.size(); r++) {
                List<String> line = table.get(r);
                if (column >= line.size()) continue;
                BigDecimal got = number(line.get(column));
                if (got != null) values.add(got);
            }
            if (values.isEmpty()) throw new IllegalStateException("셈할 값이 없음");
            return switch (kind) {
                case "SUM" -> values.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
                case "AVG" -> values.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                        .divide(BigDecimal.valueOf(values.size()), 1, RoundingMode.HALF_UP);
                case "MIN" -> values.stream().min(BigDecimal::compareTo).orElseThrow();
                case "MAX" -> values.stream().max(BigDecimal::compareTo).orElseThrow();
                case "COUNT" -> BigDecimal.valueOf(values.size());
                default -> throw new IllegalStateException("모르는 셈: " + kind);
            };
        }

        /** 열 이름을 찾는다. 띄어쓰기와 대소문자는 무시한다 — AI 가 띄어쓰기를 자주 바꾼다. */
        private int columnIndex(String word) {
            // 머리글이 합쳐진 표는 이름이 제자리에 없다. 그럴 때 AI 가 [3] 처럼 번호로 가리킨다.
            var number = java.util.regex.Pattern.compile("^\\[\\s*(\\d+)\\s*\\]$").matcher(word.trim());
            if (number.matches()) {
                int at = Integer.parseInt(number.group(1)) - 1;
                return at >= 0 && at < names.size() ? at : -1;
            }
            String want = word.replaceAll("\\s+", "").toLowerCase(java.util.Locale.ROOT);
            for (int i = 0; i < names.size(); i++) {
                String have = names.get(i) == null ? ""
                        : names.get(i).replaceAll("\\s+", "").toLowerCase(java.util.Locale.ROOT);
                if (!have.isEmpty() && have.equals(want)) return i;
            }
            return -1;
        }

        private void skip() {
            while (at < text.length() && Character.isWhitespace(text.charAt(at))) at++;
        }

        private boolean eat(char ch) {
            skip();
            if (at < text.length() && text.charAt(at) == ch) { at++; return true; }
            return false;
        }
    }
}
