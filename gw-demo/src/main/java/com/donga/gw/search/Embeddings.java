package com.donga.gw.search;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

/**
 * 글을 숫자 줄(벡터)로 바꾼다. 뜻이 가까운 글끼리는 숫자 줄도 가깝다.
 *
 *   "연차 이월"  ─▶ [0.21, -0.07, …]  ┐ 글자는 하나도 안 겹치지만
 *   "휴가 넘기기" ─▶ [0.19, -0.05, …]  ┘ 숫자 줄은 거의 같다
 *
 * 그래서 글자 그대로 찾는 검색이 놓치는 문서를 찾아낸다.
 * 쓰는 모델은 BGE-M3 — 라이선스 MIT, 한국어를 같이 배웠고, Ollama 로 돈다.
 */
@Service
public class Embeddings {

    private static final Logger log = LoggerFactory.getLogger(Embeddings.class);

    /** 벡터 길이. OpenSearch 인덱스의 knn_vector dimension 과 반드시 같아야 한다 */
    public static final int DIMENSION = 1024;

    private static final String MODEL = "bge-m3";
    /** 모델이 한 번에 읽는 길이. 넘는 부분은 잘라낸다 — 문서 앞머리에 제목·요지가 있다 */
    private static final int MAX_CHARS = 4000;
    /**
     * 쓰고 난 뒤 모델을 메모리에 두는 시간.
     * 검색할 때마다 부르는 모델이라 늘 올려 둔다. 1.2GB 로 작고,
     * 매번 다시 읽으면 검색이 눈에 띄게 느려지고 색인은 하염없이 느려진다.
     */
    private static final String KEEP_ALIVE = "2h";

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(3)).build();
    private final ObjectMapper json;
    private final String ollama;

    public Embeddings(ObjectMapper json,
                      @Value("${GW_AI_URL:http://127.0.0.1:11434}") String ollama) {
        this.json = json;
        this.ollama = ollama.replaceAll("/+$", "");
    }

    /** 벡터를 만든다. 못 만들면 null — 부르는 쪽은 글자 검색만으로 계속 간다 */
    public float[] of(String text) {
        if (text == null || text.isBlank()) return null;
        String input = text.length() > MAX_CHARS ? text.substring(0, MAX_CHARS) : text;
        try {
            String body = json.writeValueAsString(
                    Map.of("model", MODEL, "input", input, "keep_alive", KEEP_ALIVE));
            HttpRequest req = HttpRequest.newBuilder(URI.create(ollama + "/api/embed"))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .timeout(Duration.ofSeconds(60))
                    .build();
            var res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) {
                log.warn("벡터 생성 실패 : {}", res.statusCode());
                return null;
            }
            var numbers = json.readTree(res.body()).path("embeddings").path(0);
            if (!numbers.isArray() || numbers.size() != DIMENSION) {
                log.warn("벡터 길이가 {} 이 아니다 : {}", DIMENSION, numbers.size());
                return null;
            }
            float[] out = new float[DIMENSION];
            for (int i = 0; i < DIMENSION; i++) out[i] = (float) numbers.get(i).asDouble();
            return out;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        } catch (Exception e) {
            log.warn("벡터 생성 실패 : {}", e.toString());
            return null;
        }
    }

    /** 모델이 준비돼 있는지. 없으면 뜻 검색은 꺼진 채로 돌아간다 */
    public boolean alive() {
        return of("확인") != null;
    }
}
