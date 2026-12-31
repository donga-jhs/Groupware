package com.donga.gw.ai;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * AI 에게 주는 지시문을 DB 에서 읽어 들고 있는다.
 *
 * <p>지시문은 코드가 아니라 사람이 읽는 문장이다. 코드에 박아 두면 한 줄 고치는 데
 * 빌드와 재기동이 필요하고, 그동안 만들던 문서가 날아간다. 고객사에 넘기면 그쪽은 손도 못 댄다.
 *
 * <p>DB 에서 읽되 메모리에 들고 있는다. 글 한 편을 만드는 데 AI 를 네 번까지 부르는데
 * 그때마다 DB 를 보러 갈 일이 아니다. 고친 뒤에는 {@link #reload()} 로 다시 읽는다.
 */
@Component
public class PromptStore {

    private static final Logger log = LoggerFactory.getLogger(PromptStore.class);

    private final JdbcTemplate jdbc;
    private final Map<String, String> loaded = new ConcurrentHashMap<>();
    private final Map<String, String> settings = new ConcurrentHashMap<>();

    public PromptStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @org.springframework.context.event.EventListener(
            org.springframework.boot.context.event.ApplicationReadyEvent.class)
    public void reload() {
        try {
            List<Map<String, Object>> rows = jdbc.queryForList("select code, body from gw_ai_prompt");
            loaded.clear();
            for (Map<String, Object> row : rows) {
                loaded.put(String.valueOf(row.get("code")), String.valueOf(row.get("body")));
            }
            log.info("AI 지시문 {}건을 읽었습니다", loaded.size());
        } catch (RuntimeException ex) {
            log.warn("AI 지시문을 읽지 못했습니다. 코드에 둔 기본 문구를 씁니다: {}", ex.toString());
        }
        try {
            List<Map<String, Object>> rows = jdbc.queryForList("select code, value from gw_ai_setting");
            settings.clear();
            for (Map<String, Object> row : rows) {
                settings.put(String.valueOf(row.get("code")), String.valueOf(row.get("value")));
            }
            log.info("AI 설정 {}건을 읽었습니다", settings.size());
        } catch (RuntimeException ex) {
            log.warn("AI 설정을 읽지 못했습니다. 코드에 둔 기본값을 씁니다: {}", ex.toString());
        }
    }

    /** 설정값을 글자로 꺼낸다. 없으면 코드에 둔 기본값. */
    String text(String code, String fallback) {
        String found = settings.get(code);
        return found == null || found.isBlank() ? fallback : found.trim();
    }

    /** 설정값을 숫자로 꺼낸다. 숫자가 아니면 기본값 — 잘못 적어 둔 값으로 서버가 멈추면 안 된다. */
    int number(String code, int fallback) {
        try {
            int got = Integer.parseInt(text(code, String.valueOf(fallback)));
            return got > 0 ? got : fallback;
        } catch (NumberFormatException ex) {
            log.warn("설정 {} 이 숫자가 아닙니다. {} 을 씁니다", code, fallback);
            return fallback;
        }
    }

    /** 쉼표로 나눈 목록. 비면 기본값. */
    List<String> list(String code, List<String> fallback) {
        String found = text(code, "");
        if (found.isBlank()) return fallback;
        List<String> made = new java.util.ArrayList<>();
        for (String one : found.split(",")) {
            if (!one.isBlank()) made.add(one.trim());
        }
        return made.isEmpty() ? fallback : made;
    }

    /**
     * 지시문을 꺼낸다.
     *
     * <p>DB 에 없으면 코드에 둔 기본 문구를 쓴다. 지시문이 통째로 비면 AI 가 제멋대로 답해
     * 문서가 엉망이 되므로, 빈 값을 돌려주지 않는다.
     */
    String of(String code, String fallback) {
        String found = loaded.get(code);
        return found == null || found.isBlank() ? fallback : found;
    }
}
