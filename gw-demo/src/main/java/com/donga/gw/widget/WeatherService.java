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
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 날씨. 기상청 단기예보 (공공데이터포털).
 *
 * <b>공식이고, 무료이고, 상업적으로 쓸 수 있고, 1시간마다 새로 나온다.</b>
 * 증시처럼 「공식이면 실시간 포기」 하는 맞바꿈이 없어서 이것 하나만 쓴다.
 *
 * 두 가지를 받는다.
 * <pre>
 *   초단기실황 getUltraSrtNcst  지금 기온·습도·강수형태   매시 정시 발표(40분 뒤부터 조회)
 *   단기예보   getVilageFcst    오늘·내일 최저/최고·하늘·강수확률
 *                               02·05·08·11·14·17·20·23시 발표
 * </pre>
 *
 * 기상청은 위경도가 아니라 <b>격자 번호(nx, ny)</b>로 받는다. 주요 도시는 미리 적어 둔다.
 */
@Service
public class WeatherService {

    private static final Logger log = LoggerFactory.getLogger(WeatherService.class);
    private static final String BASE =
            "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/";
    private static final DateTimeFormatter YMD = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");

    /** {코드, 이름, nx, ny} — 기상청 격자 */
    private static final String[][] CITIES = {
            {"seoul", "서울", "60", "127"},
            {"incheon", "인천", "55", "124"},
            {"suwon", "수원", "60", "121"},
            {"chuncheon", "춘천", "73", "134"},
            {"gangneung", "강릉", "92", "131"},
            {"daejeon", "대전", "67", "100"},
            {"sejong", "세종", "66", "103"},
            {"cheongju", "청주", "69", "106"},
            {"jeonju", "전주", "63", "89"},
            {"gwangju", "광주", "58", "74"},
            {"daegu", "대구", "89", "90"},
            {"pohang", "포항", "102", "94"},
            {"ulsan", "울산", "102", "84"},
            {"busan", "부산", "98", "76"},
            {"jeju", "제주", "52", "38"},
    };

    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    private final com.donga.gw.common.SettingService settings;
    private final String keyFromFile;
    private final long cacheMs;
    private final Map<String, Cached> cache = new java.util.concurrent.ConcurrentHashMap<>();

    private record Cached(Map<String, Object> body, long at) {
    }

    public WeatherService(com.donga.gw.common.SettingService settings,
                          @Value("${gw.weather.key:}") String key,
                          @Value("${gw.weather.cache-seconds:600}") long cacheSeconds) {
        this.settings = settings;
        this.keyFromFile = key == null ? "" : key.trim();
        this.cacheMs = cacheSeconds * 1000;
    }

    /**
     * 인증키. <b>관리자 화면에서 넣은 값(DB)이 먼저다.</b>
     * 설정 파일 값은 그게 비었을 때만 쓴다 — 파일에 키를 적으면 커밋에 섞여 나간다.
     */
    private String key() {
        return settings.get("weather.key", keyFromFile);
    }

    /** 위경도로. 기상청 격자로 바꿔서 본다 */
    public Map<String, Object> forecast(double lat, double lon) {
        int[] xy = toGrid(lat, lon);
        return forecast(new String[]{"here", "현재 위치", String.valueOf(xy[0]), String.valueOf(xy[1])});
    }

    public Map<String, Object> forecast(String cityCd) {
        return forecast(city(cityCd));
    }

    private Map<String, Object> forecast(String[] city) {

        // 받아 둔 값은 격자 번호로 가른다. 이름으로 가르면 「현재 위치」가 전부 한 칸이 된다
        String key = city[0] + ":" + city[2] + ":" + city[3];

        Cached hit = cache.get(key);
        if (hit != null && System.currentTimeMillis() - hit.at() < cacheMs) {
            return hit.body();
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cities", cities());
        out.put("city", city[0]);
        out.put("cityNm", city[1]);
        out.put("source", "기상청 단기예보");
        out.put("at", LocalDateTime.now().format(HM));

        if (key().isEmpty()) {
            out.put("alive", false);
            out.put("needKey", true);
            out.put("message", "기상청 인증키가 없습니다. 시스템 관리 › 환경설정에서 넣으세요.");
            return out;
        }

        try {
            out.putAll(now(city));
            out.put("days", days(city));
            out.put("alive", true);
        } catch (Exception e) {
            log.debug("날씨를 못 받았습니다: {}", e.getMessage());
            out.put("alive", false);
            out.put("message", "날씨를 받지 못했습니다: " + e.getMessage());
        }

        cache.put(key, new Cached(out, System.currentTimeMillis()));
        return out;
    }

    // ───────────────────────────────── 지금 (초단기실황)

    private Map<String, Object> now(String[] city) throws Exception {
        // 매시 정시 자료가 40분쯤 올라온다. 그 전에는 한 시간 전 것을 본다
        LocalDateTime t = LocalDateTime.now();
        if (t.getMinute() < 45) {
            t = t.minusHours(1);
        }
        Map<String, String> v = items(call("getUltraSrtNcst", city,
                t.toLocalDate(), String.format("%02d00", t.getHour())), "obsrValue");

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("temp", num(v.get("T1H")));
        m.put("humidity", num(v.get("REH")));
        m.put("wind", num(v.get("WSD")));
        m.put("rain1h", num(v.get("RN1")));
        m.put("ptyCd", v.getOrDefault("PTY", "0"));
        m.put("pty", rainType(v.getOrDefault("PTY", "0")));
        m.put("baseTime", String.format("%02d:00", t.getHour()));
        return m;
    }

    // ───────────────────────────────── 오늘·내일·모레 (단기예보)

    private List<Map<String, Object>> days(String[] city) throws Exception {
        // 발표 시각 중 지금보다 앞선 가장 최근 것
        int[] slots = {23, 20, 17, 14, 11, 8, 5, 2};
        LocalDateTime t = LocalDateTime.now();
        LocalDate day = t.toLocalDate();
        int hour = -1;
        for (int s : slots) {
            if (t.getHour() > s || (t.getHour() == s && t.getMinute() >= 15)) {
                hour = s;
                break;
            }
        }
        if (hour < 0) {              // 새벽 2시 15분 이전이면 어제 23시 발표
            day = day.minusDays(1);
            hour = 23;
        }

        JsonNode rows = call("getVilageFcst", city, day, String.format("%02d00", hour));

        // 날짜별로 모은다
        Map<String, Map<String, String>> byDay = new java.util.LinkedHashMap<>();
        for (JsonNode r : rows) {
            String d = r.path("fcstDate").asText();
            String cat = r.path("category").asText();
            String val = r.path("fcstValue").asText();
            Map<String, String> one = byDay.computeIfAbsent(d, k -> new LinkedHashMap<>());
            // 최저·최고·하늘·강수확률은 하루에 한 번만 잡으면 된다
            switch (cat) {
                case "TMN", "TMX" -> one.put(cat, val);
                // 시간별 기온도 모은다. 오늘치는 최저/최고가 안 올 때가 있어서
                // (최저는 새벽 발표분에만 들어 있다) 이걸로 메운다
                case "TMP", "SKY", "POP", "PTY" -> one.merge(cat + "@" + r.path("fcstTime").asText(), val,
                        (a, b) -> a);
                default -> {
                }
            }
        }

        List<Map<String, Object>> out = new ArrayList<>();
        int i = 0;
        for (Map.Entry<String, Map<String, String>> e : byDay.entrySet()) {
            if (i++ >= 3) {
                break;
            }
            Map<String, String> v = e.getValue();
            Map<String, Object> d = new LinkedHashMap<>();
            d.put("date", e.getKey());
            d.put("label", i == 1 ? "오늘" : i == 2 ? "내일" : "모레");
            d.put("min", v.containsKey("TMN") ? num(v.get("TMN")) : minOf(v));
            d.put("max", v.containsKey("TMX") ? num(v.get("TMX")) : maxOf(v, "TMP"));
            // 낮(12시) 기준 하늘과, 그 날 가장 높은 강수확률
            d.put("sky", sky(pick(v, "SKY", "1200")));
            d.put("pop", maxOf(v, "POP"));
            out.add(d);
        }
        return out;
    }

    private static String pick(Map<String, String> v, String cat, String time) {
        String exact = v.get(cat + "@" + time);
        if (exact != null) {
            return exact;
        }
        for (Map.Entry<String, String> e : v.entrySet()) {
            if (e.getKey().startsWith(cat + "@")) {
                return e.getValue();
            }
        }
        return "1";
    }

    /** 그 날 시간별 기온 가운데 가장 낮은 것 */
    private static double minOf(Map<String, String> v) {
        double min = Double.MAX_VALUE;
        for (Map.Entry<String, String> e : v.entrySet()) {
            if (e.getKey().startsWith("TMP@")) {
                min = Math.min(min, num(e.getValue()));
            }
        }
        return min == Double.MAX_VALUE ? 0 : min;
    }

    private static int maxOf(Map<String, String> v, String cat) {
        int max = Integer.MIN_VALUE;
        for (Map.Entry<String, String> e : v.entrySet()) {
            if (e.getKey().startsWith(cat + "@")) {
                max = Math.max(max, (int) num(e.getValue()));
            }
        }
        return max == Integer.MIN_VALUE ? 0 : max;
    }

    // ───────────────────────────────── 부르기

    private JsonNode call(String op, String[] city, LocalDate day, String time) throws Exception {
        String url = BASE + op
                + "?serviceKey=" + key()                       // 포털이 준 키는 이미 인코딩돼 있다
                + "&dataType=JSON&numOfRows=1000&pageNo=1"
                + "&base_date=" + day.format(YMD)
                + "&base_time=" + time
                + "&nx=" + city[2] + "&ny=" + city[3];

        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(10)).GET().build();
        String body = http.send(req, HttpResponse.BodyHandlers.ofString()).body();

        if (!body.trim().startsWith("{")) {                 // 키가 틀리면 XML 로 온다
            throw new IllegalStateException(reason(body));
        }
        JsonNode root = json.readTree(body);
        String code = root.path("response").path("header").path("resultCode").asText("");
        if (!"00".equals(code)) {
            throw new IllegalStateException(
                    root.path("response").path("header").path("resultMsg").asText("알 수 없는 오류"));
        }
        return root.path("response").path("body").path("items").path("item");
    }

    private static String reason(String xml) {
        int a = xml.indexOf("<returnAuthMsg>");
        if (a > 0) {
            return xml.substring(a + 15, xml.indexOf("<", a + 15));
        }
        return "응답 모양이 다릅니다";
    }

    /** 코드별 값만 뽑아 지도로 */
    private static Map<String, String> items(JsonNode rows, String field) {
        Map<String, String> m = new LinkedHashMap<>();
        for (JsonNode r : rows) {
            m.put(r.path("category").asText(), r.path(field).asText());
        }
        return m;
    }

    // ───────────────────────────────── 말로 바꾸기

    private static String rainType(String cd) {
        return switch (cd) {
            case "1" -> "비";
            case "2" -> "비/눈";
            case "3" -> "눈";
            case "4" -> "소나기";
            case "5" -> "빗방울";
            case "6" -> "빗방울/눈날림";
            case "7" -> "눈날림";
            default -> "";
        };
    }

    private static String sky(String cd) {
        return switch (cd) {
            case "3" -> "구름많음";
            case "4" -> "흐림";
            default -> "맑음";
        };
    }

    private static double num(String s) {
        if (s == null || s.isBlank()) {
            return 0;
        }
        try {
            double d = Double.parseDouble(s.trim());
            return d <= -900 ? 0 : d;           // 기상청은 없는 값을 -999 로 준다
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /**
     * 위경도 → 기상청 격자(nx, ny).
     *
     * 기상청이 쓰는 람베르트 정각 원뿔 도법이다. 숫자는 기상청이 공개한 값 그대로다.
     * 위경도는 <b>쓰고 버린다</b> — 저장하지도 로그에 남기지도 않는다.
     */
    static int[] toGrid(double lat, double lon) {
        final double RE = 6371.00877;   // 지구 반지름(km)
        final double GRID = 5.0;        // 격자 간격(km)
        final double SLAT1 = 30.0;      // 표준 위도 1
        final double SLAT2 = 60.0;      // 표준 위도 2
        final double OLON = 126.0;      // 기준점 경도
        final double OLAT = 38.0;       // 기준점 위도
        final double XO = 43;           // 기준점 X
        final double YO = 136;          // 기준점 Y

        double DEGRAD = Math.PI / 180.0;
        double re = RE / GRID;
        double slat1 = SLAT1 * DEGRAD;
        double slat2 = SLAT2 * DEGRAD;
        double olon = OLON * DEGRAD;
        double olat = OLAT * DEGRAD;

        double sn = Math.tan(Math.PI * 0.25 + slat2 * 0.5) / Math.tan(Math.PI * 0.25 + slat1 * 0.5);
        sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(sn);
        double sf = Math.tan(Math.PI * 0.25 + slat1 * 0.5);
        sf = Math.pow(sf, sn) * Math.cos(slat1) / sn;
        double ro = Math.tan(Math.PI * 0.25 + olat * 0.5);
        ro = re * sf / Math.pow(ro, sn);

        double ra = Math.tan(Math.PI * 0.25 + lat * DEGRAD * 0.5);
        ra = re * sf / Math.pow(ra, sn);
        double theta = lon * DEGRAD - olon;
        if (theta > Math.PI) {
            theta -= 2.0 * Math.PI;
        }
        if (theta < -Math.PI) {
            theta += 2.0 * Math.PI;
        }
        theta *= sn;

        return new int[] {
                (int) Math.floor(ra * Math.sin(theta) + XO + 0.5),
                (int) Math.floor(ro - ra * Math.cos(theta) + YO + 0.5)
        };
    }

    private static String[] city(String cd) {
        for (String[] c : CITIES) {
            if (c[0].equals(cd)) {
                return c;
            }
        }
        return CITIES[0];
    }

    private static List<Map<String, String>> cities() {
        List<Map<String, String>> l = new ArrayList<>();
        for (String[] c : CITIES) {
            l.add(Map.of("cd", c[0], "nm", c[1]));
        }
        return l;
    }
}
