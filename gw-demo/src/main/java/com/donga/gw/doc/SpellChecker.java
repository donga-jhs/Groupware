package com.donga.gw.doc;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * 한국어 맞춤법 검사 (hunspell).
 *
 * ClamAV 와 같은 방식이다. hunspell 과 한국어 사전은 LGPL·GPL·MPL 삼중 라이선스라
 * 우리 코드에 라이브러리로 넣지 않고 <b>따로 깔린 프로그램</b>을 불러 쓰기만 한다.
 * 그래서 납품물이 GPL 에 걸리지 않는다.
 *
 * 부르는 법은 ispell 호환 방식 한 가지뿐이다.
 *   hunspell -d ko_KR -a   ← 낱말을 한 줄에 하나씩 넣는다
 *     *            맞는 말
 *     & 낱말 수 자리: 고침1, 고침2 …
 *     # 낱말 자리            틀렸는데 고칠 말이 없음
 *
 * hunspell 이 안 깔려 있으면 막지 않고 「검사기가 없다」고 알린다.
 */
@Service
public class SpellChecker {

    private static final Logger log = LoggerFactory.getLogger(SpellChecker.class);

    @Value("${gw.spell.cmd:hunspell}")
    private String cmd;

    @Value("${gw.spell.dict:ko_KR}")
    private String dict;

    /** 검사기가 깔려 있나 */
    public boolean alive() {
        try {
            Process p = new ProcessBuilder(cmd, "-vv").redirectErrorStream(true).start();
            boolean done = p.waitFor(3, TimeUnit.SECONDS);
            if (!done) { p.destroyForcibly(); return false; }
            return p.exitValue() == 0;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * 낱말을 검사한다.
     *
     * @return 틀린 낱말 → 고침 제안. 맞는 말은 아예 담기지 않는다.
     */
    public Map<String, List<String>> check(List<String> words) {
        Map<String, List<String>> bad = new LinkedHashMap<>();
        if (words == null || words.isEmpty()) return bad;
        Process p = null;
        try {
            p = new ProcessBuilder(cmd, "-d", dict, "-a", "-i", "UTF-8").start();
            try (BufferedWriter out = new BufferedWriter(
                    new OutputStreamWriter(p.getOutputStream(), StandardCharsets.UTF_8))) {
                for (String w : words) {
                    /* 한 줄에 하나씩. 줄바꿈이 섞이면 자리가 어긋난다 */
                    out.write(w.replace("\n", " ").replace("\r", " "));
                    out.newLine();
                }
            }
            List<String> order = new ArrayList<>(words);
            int idx = 0;
            try (BufferedReader in = new BufferedReader(
                    new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                boolean first = true;
                while ((line = in.readLine()) != null) {
                    if (first) { first = false; continue; }      /* 첫 줄은 판 이름 */
                    if (line.isBlank()) { idx++; continue; }     /* 낱말 하나가 끝났다는 표시 */
                    char k = line.charAt(0);
                    if (k == '&' || k == '#') {
                        String[] head = line.split(" ", 3);
                        String word = head.length > 1 ? head[1] : (idx < order.size() ? order.get(idx) : "");
                        List<String> sug = new ArrayList<>();
                        int colon = line.indexOf(':');
                        if (k == '&' && colon > 0) {
                            for (String s : line.substring(colon + 1).split(",")) {
                                String t = s.trim();
                                if (!t.isEmpty()) sug.add(t);
                            }
                        }
                        bad.put(word, sug.size() > 5 ? new ArrayList<>(sug.subList(0, 5)) : sug);
                    }
                }
            }
            p.waitFor(20, TimeUnit.SECONDS);
        } catch (Exception e) {
            log.warn("맞춤법 검사기를 부르지 못했습니다: {}", e.toString());
            throw new IllegalStateException("맞춤법 검사기를 부르지 못했습니다.");
        } finally {
            if (p != null && p.isAlive()) p.destroyForcibly();
        }
        return bad;
    }

    /** 글에서 한글 낱말만 뽑는다 — 숫자·영문·기호는 맞춤법 대상이 아니다 */
    public static List<String> wordsOf(String text) {
        if (text == null) return List.of();
        List<String> out = new ArrayList<>();
        for (String w : text.split("[^가-힣]+")) if (w.length() >= 2) out.add(w);
        return out;
    }

    /** 여러 글에서 겹치지 않게 낱말을 모은다 */
    public static List<String> collect(List<String> texts, int limit) {
        List<String> out = new ArrayList<>();
        for (String t : texts) {
            for (String w : wordsOf(t)) {
                if (!out.contains(w)) out.add(w);
                if (out.size() >= limit) return out;
            }
        }
        return out;
    }

    /** 사전 이름 — 화면에 그대로 보여 주기 위해 */
    public String dictName() { return dict; }

    @Override public String toString() { return "SpellChecker[" + cmd + " -d " + dict + "]"; }

    /** 쓰이지 않는 설정이 남지 않도록 — 설정 두 개가 전부다 */
    public List<String> settings() { return Arrays.asList(cmd, dict); }
}
