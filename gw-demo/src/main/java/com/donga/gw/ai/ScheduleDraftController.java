package com.donga.gw.ai;

import com.donga.gw.common.auth.AuthService;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 말로 적은 일정을 등록 칸에 채워 넣는다.
 *
 * <p>「다음 주 화요일 오후 2시 개발팀 주간회의」라고 적으면 제목·날짜·시각·장소를 뽑아
 * 일정 등록 창을 채운 채로 연다.
 *
 * <p><b>저장은 하지 않는다.</b> 채우는 데까지가 AI 몫이고, 맞는지 보고 누르는 것은 사람 몫이다.
 * 잘못 알아들은 일정이 말없이 달력에 박히면 그 뒤로는 아무도 이 칸에 입력하지 않는다.
 *
 * <p>날짜 계산은 {@link ScheduleWhen} 이 한다. AI 는 「다음 주」와 「화요일」을 뽑아 줄 뿐이고,
 * 이레를 더하는 일은 코드가 한다 — 모델은 오늘이 며칠인지 모른다.
 */
@RestController
@RequestMapping("/api/ai/schedule")
public class ScheduleDraftController {

    private static final Logger log = LoggerFactory.getLogger(ScheduleDraftController.class);

    private final AuthService auth;
    private final DraftController writer;
    private final PromptStore prompts;

    public ScheduleDraftController(AuthService auth, DraftController writer, PromptStore prompts) {
        this.auth = auth;
        this.writer = writer;
        this.prompts = prompts;
    }

    record Said(String text) {}

    @PostMapping("/parse")
    public ResponseEntity<?> parse(@RequestBody Said req, HttpServletRequest http) {
        AuthService.LoginUser me = auth.current(http);
        if (me == null) return ResponseEntity.status(401).body(Map.of("message", "로그인이 필요합니다."));

        String said = req == null || req.text() == null ? "" : req.text().trim();
        if (said.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "일정 내용을 적어 주세요."));
        }
        if (said.length() > 300) {
            // 한 줄로 적는 칸이다. 긴 글이 들어오면 제목이 아니라 본문을 붙여 넣은 것이다.
            return ResponseEntity.badRequest().body(Map.of("message", "한 줄로 짧게 적어 주세요."));
        }

        LocalDate today = LocalDate.now();
        JsonNode got;
        try {
            got = writer.writeJson(ask(said, today), prompts.number("SCHEDULE_TOKENS", 200),
                    prompts.of("SCHEDULE", BASE_SCHEDULE), SCHEDULE_SCHEMA);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return ResponseEntity.status(503).body(Map.of("message", "읽어 들이다 멈췄습니다."));
        } catch (Exception ex) {
            log.warn("일정 읽기 실패: {}", ex.toString());
            return ResponseEntity.status(503).body(Map.of("message", "AI 서버에 연결하지 못했습니다."));
        }

        String title = clean(got.path("title").asText(""), 60);
        if (title.isBlank()) {
            // 제목을 못 뽑았으면 적은 말을 그대로 제목으로 둔다. 빈 칸을 돌려주느니 고칠 거리를 준다.
            title = clean(said, 60);
        }

        boolean allDay = got.path("allDay").asBoolean(false);
        LocalDate day = ScheduleWhen.day(today, got.path("day").asText(""),
                got.path("date").asText(""), got.path("weekday").asText(""),
                got.path("dayOfMonth").asInt(0));
        LocalDateTime start = ScheduleWhen.start(day, got.path("hour").asInt(-1),
                got.path("minute").asInt(0), allDay);
        LocalDateTime end = ScheduleWhen.end(start, got.path("durationMin").asInt(0), allDay);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("title", title);
        out.put("start_at", start.toString().length() == 16 ? start + ":00" : start.toString());
        out.put("end_at", end.toString().length() == 16 ? end + ":00" : end.toString());
        out.put("all_day", allDay);
        out.put("place", clean(got.path("place").asText(""), 40));
        out.put("kind_cd", kind(got.path("kind").asText("")));
        return ResponseEntity.ok(out);
    }

    /** 오늘이 며칠이고 무슨 요일인지 알려 준다 — 말 속의 「내일」이 어디를 가리키는지 재는 기준이다. */
    private static String ask(String said, LocalDate today) {
        return "오늘은 " + today + " " + weekdayName(today) + "요일입니다.\n\n적은 말:\n" + said;
    }

    private static String weekdayName(LocalDate day) {
        return "월화수목금토일".substring(day.getDayOfWeek().getValue() - 1, day.getDayOfWeek().getValue());
    }

    /** 개인(P)·부서(D)·전사(C) 밖의 값은 개인으로 둔다 — 잘못 알아듣고 전사 일정을 만들면 모두에게 보인다. */
    private static String kind(String said) {
        return switch (said == null ? "" : said.trim().toUpperCase()) {
            case "D" -> "D";
            case "C" -> "C";
            default -> "P";
        };
    }

    /** 줄바꿈과 앞뒤 공백을 걷어 내고 길이를 끊는다. */
    private static String clean(String value, int limit) {
        if (value == null) return "";
        String made = value.replaceAll("\\s+", " ").trim();
        return made.length() > limit ? made.substring(0, limit) : made;
    }

    private static final String SCHEDULE_SCHEMA = """
            {"type":"object",
             "properties":{
               "title":{"type":"string"},
               "place":{"type":"string"},
               "day":{"type":"string","enum":["TODAY","TOMORROW","AFTER_TOMORROW","THIS_WEEK","NEXT_WEEK","AFTER_NEXT_WEEK","THIS_MONTH","NEXT_MONTH","DATE","NONE"]},
               "date":{"type":"string"},
               "weekday":{"type":"string","enum":["MON","TUE","WED","THU","FRI","SAT","SUN","NONE"]},
               "hour":{"type":"integer"},
               "minute":{"type":"integer"},
               "dayOfMonth":{"type":"integer"},
               "durationMin":{"type":"integer"},
               "allDay":{"type":"boolean"},
               "kind":{"type":"string","enum":["P","D","C"]}},
             "required":["title","date","day","weekday","dayOfMonth","hour","minute","durationMin","allDay","kind"]}
            """;

    /** DB 에 지시문이 없을 때 쓰는 기본 문구. */
    private static final String BASE_SCHEDULE =
            "적은 말에서 일정 칸을 뽑습니다. 적혀 있는 것만 쓰고 없는 것은 지어내지 마세요.\n"
            + "title — 일정 이름. 날짜와 시각은 빼고 무엇을 하는지만 적습니다.\n"
            + "place — 장소가 적혀 있을 때만. 없으면 빈 글자.\n"
            + "day — 며칠인지. 날짜를 직접 적었으면 DATE 와 date(2026-12-31 모양, 해를 말하지 않았으면 올해), "
            + "오늘이면 TODAY, 내일 TOMORROW, 모레 AFTER_TOMORROW, "
            + "이번 주 THIS_WEEK, 다음 주 NEXT_WEEK, 다다음 주 AFTER_NEXT_WEEK, "
            + "이번 달 THIS_MONTH, 다음 달 NEXT_MONTH, 아무 말 없으면 NONE.\n"
            + "dayOfMonth — 달 단위로 말했을 때 며칠인지. 「다음 달 3일」이면 3, 말일이면 99, 안 말했으면 0.\n"
            + "weekday — 요일을 말했으면 MON~SUN, 아니면 NONE.\n"
            + "hour, minute — 24시로 적습니다. 오후 2시는 14, 오전 9시 반은 9와 30. 시각을 말하지 않았으면 hour 는 -1.\n"
            + "durationMin — 몇 분짜리인지. 「한 시간」이면 60, 말하지 않았으면 0.\n"
            + "allDay — 하루 종일이면 true.\n"
            + "kind — 내 일정이면 P, 부서 일정이면 D, 전사 일정이면 C. 분명하지 않으면 P.\n"
            + "날짜를 직접 더하지 마세요. 「다음 주 화요일」이면 day 는 NEXT_WEEK, weekday 는 TUE 입니다.";
}
