package com.donga.gw.ai;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;

/**
 * 「다음 주 화요일 오후 2시」를 실제 날짜와 시각으로 바꾼다.
 *
 * <p><b>날짜를 세는 일은 AI 에게 맡기지 않는다.</b> 브리핑에서 건수를 코드가 센 것과 같은 까닭이다 —
 * 모델은 오늘이 며칠인지 모르고, 알려 줘도 「다음 주 화요일」에서 이레를 더하다 틀린다.
 * AI 는 말에서 「다음 주」와 「화요일」을 뽑아 주기만 하고, 더하기는 여기서 한다.
 *
 * <p>그래서 이 클래스에는 AI 도 DB 도 없다. 오늘 날짜를 받아 답을 내므로 시험할 수 있다.
 */
final class ScheduleWhen {

    private ScheduleWhen() {}

    /** 요일 이름. AI 는 이 가운데 하나만 적을 수 있다. */
    private static DayOfWeek dayOfWeek(String name) {
        return switch (name == null ? "" : name.trim().toUpperCase()) {
            case "MON" -> DayOfWeek.MONDAY;
            case "TUE" -> DayOfWeek.TUESDAY;
            case "WED" -> DayOfWeek.WEDNESDAY;
            case "THU" -> DayOfWeek.THURSDAY;
            case "FRI" -> DayOfWeek.FRIDAY;
            case "SAT" -> DayOfWeek.SATURDAY;
            case "SUN" -> DayOfWeek.SUNDAY;
            default -> null;
        };
    }

    /**
     * 시작 날짜를 정한다.
     *
     * @param today 오늘. 시험에서 고정한 날을 넣는다
     * @param when  TODAY · TOMORROW · AFTER_TOMORROW · THIS_WEEK · NEXT_WEEK · AFTER_NEXT_WEEK · DATE
     * @param date  when 이 DATE 일 때의 yyyy-MM-dd
     * @param weekday 요일. 주 단위 지시(THIS_WEEK 등)와 함께 쓴다
     */
    static LocalDate day(LocalDate today, String when, String date, String weekday) {
        return day(today, when, date, weekday, 0);
    }

    /**
     * @param dayOfMonth 달 단위로 말했을 때 며칠인지. 0 이면 안 말한 것, 99 는 말일
     */
    static LocalDate day(LocalDate today, String when, String date, String weekday, int dayOfMonth) {
        String key = when == null ? "" : when.trim().toUpperCase();
        DayOfWeek want = dayOfWeek(weekday);

        // 「다음 달 3일」 — 달을 옮기는 일도 코드가 한다. 모델에게 맡기면 하루씩 밀린다(실제로 밀렸다).
        if ("THIS_MONTH".equals(key)) return inMonth(today, dayOfMonth);
        if ("NEXT_MONTH".equals(key)) return inMonth(today.plusMonths(1), dayOfMonth);

        if ("DATE".equals(key)) {
            LocalDate said = parse(date);
            // 날짜를 읽지 못하면 요일만이라도 살린다. 그것도 없으면 오늘.
            if (said == null) return want == null ? today : next(today, want);
            // 「1월 9일」처럼 해를 말하지 않으면 모델이 올해를 적는다. 연말에 그러면 지난 날이 된다 —
            // 일정은 앞으로 잡는 것이므로 다가오는 해로 민다.
            while (said.isBefore(today)) said = said.plusYears(1);
            return said;
        }

        return switch (key) {
            case "TOMORROW" -> today.plusDays(1);
            case "AFTER_TOMORROW" -> today.plusDays(2);
            // 「이번 주 화요일」 — 이미 지났어도 이번 주다. 사람이 그렇게 말했으면 그 뜻이다.
            case "THIS_WEEK" -> want == null ? today : monday(today).with(want);
            case "NEXT_WEEK" -> want == null ? today.plusWeeks(1) : monday(today).plusWeeks(1).with(want);
            case "AFTER_NEXT_WEEK" -> want == null ? today.plusWeeks(2) : monday(today).plusWeeks(2).with(want);
            case "TODAY" -> want == null ? today : today;
            // 주를 말하지 않고 요일만 말했으면 「돌아오는 그 요일」이다. 오늘이 그 요일이어도 다음 주로 넘긴다 —
            // 「화요일에 보자」를 오늘(화요일)로 잡으면 이미 지난 시각일 때가 많다.
            default -> want == null ? today : next(today, want);
        };
    }

    /**
     * 그 달의 며칠. 말일(99)과 없는 날(2월 31일)은 그 달 마지막 날로 맞춘다.
     *
     * <p>며칠인지 말하지 않았으면 1일로 둔다 — 「다음 달에 하자」는 그 달 첫머리를 뜻한다.
     */
    private static LocalDate inMonth(LocalDate month, int dayOfMonth) {
        int last = month.lengthOfMonth();
        if (dayOfMonth >= 99) return month.withDayOfMonth(last);
        if (dayOfMonth <= 0) return month.withDayOfMonth(1);
        return month.withDayOfMonth(Math.min(dayOfMonth, last));
    }

    /** 그 주의 월요일. 주 단위 계산의 기준을 한곳에 둔다. */
    private static LocalDate monday(LocalDate today) {
        return today.minusDays(today.getDayOfWeek().getValue() - 1L);
    }

    /** 오늘 다음으로 오는 그 요일. 오늘은 포함하지 않는다. */
    private static LocalDate next(LocalDate today, DayOfWeek want) {
        LocalDate walk = today.plusDays(1);
        while (walk.getDayOfWeek() != want) walk = walk.plusDays(1);
        return walk;
    }

    private static LocalDate parse(String date) {
        if (date == null || date.isBlank()) return null;
        try {
            return LocalDate.parse(date.trim().substring(0, Math.min(10, date.trim().length())));
        } catch (DateTimeParseException | IndexOutOfBoundsException ex) {
            return null;
        }
    }

    /** 시각. 모델이 24시로 적지 않거나 터무니없는 값을 주면 업무 시작 시각으로 돌린다. */
    static LocalDateTime start(LocalDate day, int hour, int minute, boolean allDay) {
        if (allDay) return day.atStartOfDay();
        int h = hour >= 0 && hour <= 23 ? hour : 9;
        int m = minute >= 0 && minute <= 59 ? minute : 0;
        return day.atTime(h, m);
    }

    /** 끝나는 때. 길이를 말하지 않았으면 한 시간. 하루를 넘기지 않는다. */
    static LocalDateTime end(LocalDateTime start, int minutes, boolean allDay) {
        if (allDay) return start.toLocalDate().plusDays(1).atStartOfDay();
        int use = minutes >= 5 && minutes <= 1440 ? minutes : 60;
        return start.plusMinutes(use);
    }
}
