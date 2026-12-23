package com.donga.gw.widget;

import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 오늘의 운세.
 *
 * 무료로 가져다 쓸 수 있는 공식 운세 API 는 없다. 그래서 직접 만든다.
 *
 * <b>날짜와 띠로 값을 정한다.</b> 같은 날 같은 띠면 몇 번을 눌러도 같은 글이 나온다 —
 * 새로고침할 때마다 운세가 바뀌면 아무도 믿지 않는다.
 * 무작위가 아니라 <b>섞는 규칙</b>이므로 서버를 다시 띄워도 그대로다.
 */
@Service
public class FortuneService {

    private final SajuClient saju;

    public FortuneService(SajuClient saju) {
        this.saju = saju;
    }

    /** 띠 — 쥐띠가 1900, 1912… 즉 (해 - 4) % 12 */
    private static final String[][] ZODIAC = {
            {"rat", "쥐", "🐭"}, {"ox", "소", "🐮"}, {"tiger", "범", "🐯"}, {"rabbit", "토끼", "🐰"},
            {"dragon", "용", "🐲"}, {"snake", "뱀", "🐍"}, {"horse", "말", "🐴"}, {"goat", "양", "🐑"},
            {"monkey", "원숭이", "🐵"}, {"rooster", "닭", "🐔"}, {"dog", "개", "🐶"}, {"pig", "돼지", "🐷"},
    };

    private static final String[] OVERALL = {
            "서두르지 않으면 풀립니다. 오늘은 먼저 듣는 쪽이 이깁니다.",
            "미뤄 둔 일을 꺼내기 좋은 날입니다. 한 가지만 끝내 보세요.",
            "주변에서 도움이 들어옵니다. 혼자 안고 가지 마세요.",
            "말보다 글이 잘 통하는 날입니다. 중요한 건 적어서 남기세요.",
            "작은 결정이 길게 갑니다. 오늘 고른 쪽을 믿으세요.",
            "분주하지만 성과는 오후에 옵니다. 오전은 준비로 쓰세요.",
            "익숙한 길이 안전합니다. 새로 벌이는 건 내일로.",
            "한 번 더 확인하면 손해 볼 일이 없습니다.",
            "오래 끌던 이야기가 매듭지어집니다. 먼저 손 내미세요.",
            "컨디션이 좋습니다. 큰 일을 오늘 안에 처리하세요.",
            "뜻밖의 연락이 반가운 소식입니다.",
            "조용히 보내는 편이 이득입니다. 나서지 않아도 됩니다.",
    };

    private static final String[] WORK = {
            "회의에서 짧게 말할수록 설득됩니다.",
            "자료를 한 번 더 보면 빠진 게 보입니다.",
            "협조를 구하면 바로 응해 줍니다.",
            "마감이 당겨질 수 있으니 여유를 두세요.",
            "지난 일의 공이 오늘 돌아옵니다.",
            "새 일보다 쌓인 일을 먼저 치우세요.",
            "기록을 남겨 두면 나중에 지켜 줍니다.",
            "윗사람의 한마디에 기회가 있습니다.",
    };

    private static final String[] MONEY = {
            "큰 지출은 다음 주로 미루는 편이 낫습니다.",
            "작게 아낀 것이 눈에 보이는 날입니다.",
            "빌려준 것을 돌려받을 수 있습니다.",
            "충동구매를 조심하세요. 오늘은 둘러보기만.",
            "예상 못 한 수입이 들어옵니다.",
            "계산을 다시 해 보면 아낄 데가 보입니다.",
    };

    private static final String[] HEALTH = {
            "목과 어깨를 자주 펴 주세요.",
            "물을 평소보다 더 드세요.",
            "점심 뒤 짧게 걸으면 오후가 가볍습니다.",
            "잠이 모자랍니다. 오늘은 일찍 쉬세요.",
            "눈이 피로합니다. 한 시간에 한 번은 먼 곳을 보세요.",
            "속이 예민할 수 있으니 자극적인 음식은 피하세요.",
    };

    private static final String[] COLOR = {
            "남색", "흰색", "연두", "주황", "하늘색", "검정", "노랑", "분홍", "초록", "회색",
    };

    private static final String[] GRADE = {"대길", "길", "평", "소길", "무난"};

    /** 해 → 띠 번호 */
    public static int zodiacOf(int year) {
        int i = (year - 4) % 12;
        return i < 0 ? i + 12 : i;
    }

    /**
     * 생년월일시를 주면 <b>사주</b>로, 띠만 주면 <b>띠 운세</b>로 답한다.
     *
     * 사주 창구가 꺼져 있으면 띠 운세로 돌아간다 — 메인 화면이 비면 안 된다.
     */
    public Map<String, Object> today(String birthDate, String birthTime,
                                     String gender, String calendar, boolean leap) {
        // 태어난 시각을 모르는 사람이 많다. 비면 한낮(12:00)으로 놓고 본다.
        // 사주는 시주가 있어야 여덟 글자가 차므로 비워 둘 수 없다 —
        // 대신 '시각을 몰라 한낮 기준' 이라고 화면에 적는다. 몰래 지어내지 않는다.
        boolean timeKnown = birthTime != null && !birthTime.isBlank();
        String time = timeKnown ? birthTime : "12:00";

        Map<String, Object> s = saju.daily(birthDate, time, gender, calendar, leap);
        if (s == null) {
            Map<String, Object> back = today(null, zodiacFromDate(birthDate));
            back.put("mode", "zodiac");
            back.put("fallback", true);
            back.put("notice", "사주 풀이를 받지 못해 띠 운세로 보여 드립니다.");
            return back;
        }

        Map<String, Object> out = new LinkedHashMap<>(s);
        out.put("mode", "saju");
        out.put("picked", true);
        out.put("timeKnown", timeKnown);
        out.put("grade", gradeOf((int) s.get("overall")));
        out.put("score", s.get("overall"));
        out.put("zodiacList", list());
        out.put("notice", "재미로 보는 것입니다.");
        return out;
    }

    /** 점수를 말로 */
    private static String gradeOf(int score) {
        if (score >= 80) return "대길";
        if (score >= 60) return "길";
        if (score >= 40) return "평";
        if (score >= 20) return "소흉";
        return "흉";
    }

    /** 생년월일에서 띠만 뽑는다 (사주가 안 될 때 돌아갈 곳) */
    private static String zodiacFromDate(String birthDate) {
        try {
            return ZODIAC[zodiacOf(Integer.parseInt(birthDate.substring(0, 4)))][0];
        } catch (RuntimeException e) {
            return null;
        }
    }

    public Map<String, Object> today(Integer birthYear, String zodiacCd) {
        LocalDate day = LocalDate.now();

        int z;
        if (zodiacCd != null && !zodiacCd.isBlank()) {
            z = indexOf(zodiacCd);
        } else if (birthYear != null && birthYear > 1900) {
            z = zodiacOf(birthYear);
        } else {
            z = -1;
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("date", day.toString());
        out.put("zodiacList", list());

        if (z < 0) {
            out.put("picked", false);
            return out;
        }

        // 날짜 + 띠를 섞어 숫자 하나를 만든다. 같은 날 같은 띠면 늘 같은 값이다
        long seed = mix(day.toEpochDay() * 31L + z * 7919L);

        out.put("picked", true);
        out.put("zodiac", ZODIAC[z][0]);
        out.put("zodiacNm", ZODIAC[z][1] + "띠");
        out.put("emoji", ZODIAC[z][2]);
        out.put("grade", GRADE[(int) (seed % GRADE.length)]);
        out.put("score", 55 + (int) ((seed >> 3) % 46));          // 55~100
        out.put("overall", OVERALL[(int) ((seed >> 7) % OVERALL.length)]);
        out.put("work", WORK[(int) ((seed >> 11) % WORK.length)]);
        out.put("money", MONEY[(int) ((seed >> 17) % MONEY.length)]);
        out.put("health", HEALTH[(int) ((seed >> 23) % HEALTH.length)]);
        out.put("color", COLOR[(int) ((seed >> 29) % COLOR.length)]);
        out.put("number", 1 + (int) ((seed >> 31) % 45));
        out.put("mode", "zodiac");
        out.put("notice", "재미로 보는 것입니다.");
        return out;
    }

    private List<Map<String, String>> list() {
        List<Map<String, String>> l = new java.util.ArrayList<>();
        for (String[] z : ZODIAC) {
            l.add(Map.of("cd", z[0], "nm", z[1] + "띠", "emoji", z[2]));
        }
        return l;
    }

    private static int indexOf(String cd) {
        for (int i = 0; i < ZODIAC.length; i++) {
            if (ZODIAC[i][0].equals(cd)) {
                return i;
            }
        }
        return -1;
    }

    /** 가까운 날끼리 비슷한 값이 나오지 않게 흩뜨린다 */
    private static long mix(long v) {
        v ^= (v >>> 33);
        v *= 0xff51afd7ed558ccdL;
        v ^= (v >>> 33);
        v *= 0xc4ceb9fe1a85ec53L;
        v ^= (v >>> 33);
        return v & Long.MAX_VALUE;
    }
}
