package com.donga.gw.widget;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 사주 운세. hjsh200219/fortuneteller (MIT) 를 쓴다.
 *
 * 그 쪽은 MCP 서버라 자바가 바로 못 부른다. 그래서 <b>노드로 만든 작은 창구</b>를
 * 띄워 두고(gw-saju/server.mjs, 3100번) 평범한 HTTP 로 물어본다.
 *
 * 창구가 꺼져 있으면 <b>조용히 포기한다</b> — 그러면 FortuneService 가 원래 쓰던
 * 띠 운세로 돌아간다. 운세 하나 때문에 메인 화면이 비면 안 된다.
 */
@Service
public class SajuClient {

    private static final Logger log = LoggerFactory.getLogger(SajuClient.class);

    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(2))
            .build();

    private final String base;
    private final boolean enabled;

    public SajuClient(@Value("${gw.saju.url:http://localhost:3100}") String base,
                      @Value("${gw.saju.enabled:true}") boolean enabled) {
        this.base = base.endsWith("/") ? base.substring(0, base.length() - 1) : base;
        this.enabled = enabled;
    }

    public boolean alive() {
        if (!enabled) {
            return false;
        }
        try {
            return get("/health").path("ok").asBoolean(false);
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * 생년월일시로 오늘 운세를 받는다.
     *
     * @param birthDate 1990-03-15
     * @param birthTime 09:00  (사주는 시간이 있어야 한다. 없으면 라이브러리가 거부한다)
     * @param gender    male / female
     * @param calendar  solar / lunar
     * @return 못 받으면 null
     */
    public Map<String, Object> daily(String birthDate, String birthTime,
                                     String gender, String calendar, boolean leapMonth) {
        if (!enabled) {
            return null;
        }
        try {
            String q = "/daily?birthDate=" + enc(birthDate)
                    + "&birthTime=" + enc(birthTime)
                    + "&gender=" + enc("female".equals(gender) ? "female" : "male")
                    + "&calendar=" + enc("lunar".equals(calendar) ? "lunar" : "solar")
                    + "&isLeapMonth=" + leapMonth
                    + "&targetDate=" + LocalDate.now();

            JsonNode n = get(q);
            if (n.has("message")) {
                log.debug("사주를 못 받았습니다: {}", n.path("message").asText());
                return null;
            }

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("date", n.path("date").asText());
            m.put("overall", n.path("overallLuck").asInt());
            m.put("wealth", n.path("wealthLuck").asInt());
            m.put("career", n.path("careerLuck").asInt());
            m.put("health", n.path("healthLuck").asInt());
            m.put("love", n.path("loveLuck").asInt());
            m.put("color", n.path("luckyColor").asText(""));
            m.put("direction", n.path("luckyDirection").asText(""));
            m.put("advice", n.path("advice").asText(""));
            return m;

        } catch (Exception e) {
            log.debug("사주 창구에 닿지 못했습니다: {}", e.getMessage());
            return null;
        }
    }


    private JsonNode get(String path) throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(base + path))
                .timeout(Duration.ofSeconds(4)).GET().build();
        return json.readTree(http.send(req, HttpResponse.BodyHandlers.ofString()).body());
    }

    private static String enc(String s) {
        return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
    }
}
