package com.donga.gw.widget;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** 메인 화면 위젯이 쓰는 것들 */
@RestController
@RequestMapping("/api/widget")
public class WidgetController {

    private final FortuneService fortune;
    private final WeatherService weather;
    private final SajuClient saju;
    private final BirthBook births;
    private final com.donga.gw.common.auth.AuthService auth;

    public WidgetController(FortuneService fortune, WeatherService weather, SajuClient saju,
                            BirthBook births, com.donga.gw.common.auth.AuthService auth) {
        this.fortune = fortune;
        this.weather = weather;
        this.saju = saju;
        this.births = births;
        this.auth = auth;
    }

    /**
     * 날씨. 위경도를 주면 그 자리, 아니면 고른 도시.
     *
     * 위경도는 쓰고 버린다 — 저장하지도 로그에 남기지도 않는다.
     */
    @GetMapping("/weather")
    public Map<String, Object> weather(@RequestParam(required = false) String city,
                                       @RequestParam(required = false) Double lat,
                                       @RequestParam(required = false) Double lon) {
        if (lat != null && lon != null) {
            return weather.forecast(lat, lon);
        }
        return weather.forecast(city);
    }

    /**
     * 오늘의 운세.
     *
     * 아무것도 안 주면 <b>로그인한 사람의 생년월일</b>로 본다 — 사람마다 다르게 나온다.
     * 값을 주면 그것으로 본다(다른 날짜로 눌러 볼 때).
     */
    @GetMapping("/fortune")
    public Map<String, Object> fortune(@RequestParam(required = false) String birthDate,
                                       @RequestParam(required = false) String birthTime,
                                       @RequestParam(required = false) String gender,
                                       @RequestParam(required = false) String calendar,
                                       @RequestParam(defaultValue = "false") boolean leap,
                                       @RequestParam(required = false) Integer birthYear,
                                       @RequestParam(required = false) String zodiac,
                                       HttpServletRequest http) {
        // 1. 주소로 받은 값이 있으면 그것
        if (birthDate != null && !birthDate.isBlank()) {
            return fortune.today(birthDate, birthTime, gender,
                    calendar == null ? "solar" : calendar, leap);
        }
        // 2. 띠만 골랐으면 띠 운세
        if (zodiac != null && !zodiac.isBlank()) {
            return fortune.today(birthYear, zodiac);
        }
        // 3. 아무것도 없으면 로그인한 사람의 생년월일
        AuthService.LoginUser me = auth.current(http);
        if (me != null) {
            BirthBook.Birth b = births.of(me.loginId());
            if (b != null) {
                Map<String, Object> out = new java.util.LinkedHashMap<>(
                        fortune.today(b.date(), b.time(), b.gender(), b.calendar(), false));
                out.put("who", me.empNm());
                out.put("birthDate", b.date());
                out.put("birthMade", b.made());
                return out;
            }
        }
        return fortune.today(birthYear, zodiac);
    }

    /** 사주 창구가 떠 있는지 — 화면에서 안내를 바꾸는 데 쓴다 */
    @GetMapping("/saju-alive")
    public Map<String, Object> sajuAlive() {
        return Map.of("alive", saju.alive());
    }
}
