package com.donga.gw.search;

import com.donga.gw.common.auth.AuthService;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.*;

/**
 * 통합 검색.
 *
 *   첨부 파일 ─▶ Tika(글자 추출) ─▶ 문단으로 자르기 ─▶ OpenSearch(색인)
 *                                                  └▶ BGE-M3(벡터) ─┘
 *
 * 검색은 두 갈래를 함께 돌려 섞는다.
 *   글자 검색 — 적힌 말이 그대로 든 문단. 사람 이름·문서 번호에 강하다
 *   뜻  검색 — 말이 달라도 뜻이 가까운 문단. "휴가 넘기기" 로 연차 이월 규정을 찾는다
 * 벡터를 못 만들면(모델이 없거나 죽었으면) 글자 검색만으로 그대로 돈다.
 *
 * <h2>문단 단위로 넣는 이유</h2>
 * 5만 글자짜리 화면 명세서를 통째로 넣으면 그 안에 온갖 업무 단어가 다 들어 있어
 * 어떤 질문에나 걸린다. 문단으로 잘라 두면 질문에 맞는 문단만 걸리고 나머지는 안 걸린다.
 *
 * <h2>권한</h2>
 * 문단마다 "볼 수 있는 사람"({@code acl})을 같이 저장하고, 검색할 때 그 값으로 거른다.
 * 색인에 권한을 함께 넣어 조회 때 거르는 이 방식을 security trimming 이라 하고,
 * 사내 검색 제품들이 쓰는 방식이다.
 *
 * <b>권한은 AI 에게 맡기면 안 된다.</b> 못 볼 문서를 AI 에게 주고 "빼고 답해" 라고 해봐야
 * 지키지 않는다. 검색이 애초에 집어 오지 않아야 한다 — 그래서 거르는 자리가 여기다.
 */
@Service
public class SearchService {

    private static final Logger log = LoggerFactory.getLogger(SearchService.class);

    /** 전원이 볼 수 있는 문서에 붙이는 값 */
    public static final String PUBLIC = "public";
    /**
     * 관리자 열쇠.
     *
     * <b>통합검색에서는 쓰지 않는다.</b> 관리자도 통합검색에서는 자기가 관여한 문서만 본다 —
     * 검색창에 치는 대로 남의 결재가 딸려 나오면 관리자 계정 하나가 뚫릴 때 전부 샌다.
     *
     * 전체를 보는 자리는 관리자 메뉴다. 그 화면만 {@link #keysOfAdmin} 로 이 열쇠를 쓴다.
     */
    public static final String ADMIN = "admin";

    private static final int SIZE = 20;
    /** 문단 하나의 최대 길이. 넘으면 더 자른다 */
    private static final int CHUNK_MAX = 1000;
    /** 이보다 짧은 조각은 앞 조각에 붙인다 — 한 줄짜리 조각은 혼자서는 뜻이 안 통한다 */
    private static final int CHUNK_MIN = 200;
    /** 문서 하나를 몇 조각까지 넣을지. 아주 긴 문서가 색인을 다 먹지 않게 */
    private static final int CHUNK_LIMIT = 200;
    /** AI 에게 줄 때 한 문서에서 가져올 문단 수 */
    private static final int CHUNKS_PER_DOC = 2;

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5)).build();
    private final ObjectMapper json = new ObjectMapper();

    private final String tika;
    private final String opensearch;
    private final String index;
    private final Embeddings embeddings;

    public SearchService(@Value("${gw.tika:http://localhost:9998}") String tika,
                         @Value("${gw.opensearch:http://localhost:9200}") String opensearch,
                         @Value("${gw.index:gw}") String index,
                         Embeddings embeddings) {
        this.tika = tika;
        this.opensearch = opensearch;
        this.index = index;
        this.embeddings = embeddings;
    }

    // ───────────────────────────────── 권한

    /**
     * 로그인한 사람이 들고 있는 열쇠. 문단의 {@code acl} 에 이 중 하나라도 있으면 보여 준다.
     *
     * <b>화면이 보낸 값으로 만들면 안 된다.</b> 부서코드를 바꿔 보내면 남의 문서가 열린다.
     * 반드시 서버가 들고 있는 로그인 정보로 만든다.
     */
    public static List<String> keysOf(AuthService.LoginUser user) {
        if (user == null) return List.of(PUBLIC);
        List<String> keys = new ArrayList<>();
        keys.add(PUBLIC);
        if (user.loginId() != null) keys.add("user:" + user.loginId());
        if (user.deptCd() != null) keys.add("dept:" + user.deptCd());
        return keys;
    }

    /**
     * 관리자 메뉴에서 쓰는 열쇠. 자기 문서에 더해 {@link #ADMIN} 이 열어 준 것까지 본다.
     *
     * 부르는 쪽에서 관리자인지 반드시 먼저 확인할 것. 이 메서드는 확인하지 않는다.
     */
    public static List<String> keysOfAdmin(AuthService.LoginUser user) {
        List<String> keys = new ArrayList<>(keysOf(user));
        keys.add(ADMIN);
        return keys;
    }

    // ───────────────────────────────── 색인

    /** 파일에서 글자를 뽑아 색인한다 */
    public void index(String id, String title, Path file, List<String> acl) {
        try {
            String text = Files.exists(file) ? extract(file) : "";
            put(id, title, text, "문서함", "/doc/" + id, acl, stampOf(file));
        } catch (Exception e) {
            log.warn("색인 실패 {} : {}", title, e.toString());
        }
    }

    /** 파일이 그때 그 파일인지 가리는 표. 고친 시각과 크기면 충분하다 */
    private static String stampOf(Path file) {
        try {
            return Files.getLastModifiedTime(file).toMillis() + ":" + Files.size(file);
        } catch (Exception e) {
            return "";
        }
    }

    /**
     * 이 파일이 이미 그대로 색인돼 있는지.
     *
     * 띄울 때마다 문서함을 통째로 다시 넣으면, 조각마다 벡터를 새로 만드느라
     * 기동이 몇 분씩 걸린다. 안 바뀐 파일은 건너뛴다.
     */
    public boolean indexedAlready(String docId, Path file) {
        try {
            String body = """
                    {"size": 1, "_source": {"includes": ["stamp"]},
                     "query": {"term": {"docId": %s}}}""".formatted(json.writeValueAsString(docId));
            HttpRequest req = HttpRequest.newBuilder(
                            URI.create(opensearch + "/" + index + "/_search"))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .timeout(Duration.ofSeconds(10)).build();
            var res = json.readTree(http.send(req, HttpResponse.BodyHandlers.ofString()).body());
            var first = res.path("hits").path("hits").path(0).path("_source").path("stamp");
            return first.isTextual() && !first.asText().isEmpty()
                    && first.asText().equals(stampOf(file));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    /** 게시글처럼 이미 글자인 것 */
    public void indexText(String id, String title, String text, String kind, String link, List<String> acl) {
        try {
            put(id, title, text, kind, link, acl, "");
        } catch (Exception e) {
            log.warn("색인 실패 {} : {}", title, e.toString());
        }
    }

    /** 문서 하나에 딸린 조각을 모두 지운다 */
    public void remove(String docId) {
        try {
            String body = """
                    {"query": {"term": {"docId": %s}}}""".formatted(json.writeValueAsString(docId));
            var request = HttpRequest.newBuilder(
                            URI.create(opensearch + "/" + index + "/_delete_by_query?refresh=true"))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .timeout(Duration.ofSeconds(20)).build();
            var response = http.send(request, HttpResponse.BodyHandlers.discarding());
            if (response.statusCode() >= 400) {
                log.warn("색인 삭제 실패 {} : {}", docId, response.statusCode());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.warn("색인 삭제 실패 {} : {}", docId, e.toString());
        }
    }

    public String extract(Path file) throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(tika + "/tika"))
                .header("Accept", "text/plain")
                .PUT(HttpRequest.BodyPublishers.ofFile(file))
                .timeout(Duration.ofSeconds(60))
                .build();
        return http.send(req, HttpResponse.BodyHandlers.ofString()).body();
    }

    /**
     * 긴 글을 문단으로 자른다.
     * 빈 줄로 먼저 나누고, 너무 긴 문단은 더 자르고, 너무 짧은 조각은 앞에 붙인다.
     */
    static List<String> chunks(String text) {
        if (text == null || text.isBlank()) return List.of("");
        List<String> out = new ArrayList<>();
        StringBuilder hold = new StringBuilder();
        for (String piece : text.split("\\n\\s*\\n")) {
            String one = piece.strip();
            if (one.isEmpty()) continue;
            while (one.length() > CHUNK_MAX) {
                out.add(one.substring(0, CHUNK_MAX));
                one = one.substring(CHUNK_MAX);
                if (out.size() >= CHUNK_LIMIT) return out;
            }
            // 짧은 조각은 혼자 두지 않고 앞 것에 붙여 뜻이 통하게 한다
            if (hold.length() > 0 && hold.length() + one.length() <= CHUNK_MAX) {
                hold.append("\n").append(one);
            } else {
                if (hold.length() > 0) out.add(hold.toString());
                hold = new StringBuilder(one);
            }
            if (hold.length() >= CHUNK_MIN) {
                out.add(hold.toString());
                hold = new StringBuilder();
            }
            if (out.size() >= CHUNK_LIMIT) return out;
        }
        if (hold.length() > 0) out.add(hold.toString());
        return out.isEmpty() ? List.of(text.strip()) : out;
    }

    private void put(String docId, String title, String text, String kind, String link,
                     List<String> acl, String stamp) throws Exception {
        remove(docId);
        List<String> parts = chunks(text == null ? "" : text);
        List<String> readers = acl == null || acl.isEmpty() ? List.of(PUBLIC) : acl;
        int part = 0;
        for (String one : parts) {
            Map<String, Object> doc = new LinkedHashMap<>();
            doc.put("docId", docId);
            doc.put("part", part);
            doc.put("title", title);
            doc.put("content", one);
            doc.put("kind", kind);
            doc.put("link", link);
            doc.put("stamp", stamp);
            // 조각마다 권한을 그대로 복사한다. 한 조각이라도 빠지면 그 조각으로 내용이 샌다
            doc.put("acl", readers);
            // 제목을 앞에 붙여 벡터를 만든다 — 조각만 보면 무슨 문서인지 알 수 없다
            float[] vector = embeddings.of(title + "\n" + one);
            if (vector != null) doc.put("vector", vector);

            HttpRequest req = HttpRequest.newBuilder(URI.create(
                            opensearch + "/" + index + "/_doc/" + docId + "%23" + part + "?refresh=true"))
                    .header("Content-Type", "application/json")
                    .PUT(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(doc)))
                    .timeout(Duration.ofSeconds(20))
                    .build();
            http.send(req, HttpResponse.BodyHandlers.ofString());
            part++;
        }
    }

    // ───────────────────────────────── 검색

    /**
     * @param snippet 화면에 보여 줄 짧은 조각
     * @param chunk   걸린 문단 통째. AI 가 근거로 읽는다 —
     *                문서를 통째로 주면 읽는 데만 1분 넘게 걸리고, 엉뚱한 대목이 섞인다
     */
    public record Hit(String id, String title, String kind, String link,
                      String snippet, String chunk) {
    }

    /**
     * 글자 검색과 뜻 검색을 함께 돌려 하나로 섞는다.
     *
     * 섞는 방법은 순위만 본다(RRF). 두 검색은 점수 매기는 자가 서로 달라 숫자를 바로 못 더한다.
     * 대신 "글자 검색에서 3등, 뜻 검색에서 1등" 처럼 등수만 받아 1/(60+등수) 를 더한다.
     * 한쪽에서만 걸린 문단도 남고, 양쪽에서 걸린 문단이 위로 간다.
     *
     * @param keys 보는 사람이 들고 있는 열쇠. {@link #keysOf} 가 만든다
     */
    public List<Hit> search(String q, List<String> keys) {
        List<Hit> byWord = byKeyword(q, keys, true);
        List<Hit> byMeaning = byVector(q, keys, true);

        Map<String, Hit> found = new LinkedHashMap<>();
        Map<String, Double> score = new HashMap<>();
        for (List<Hit> list : List.of(byWord, byMeaning)) {
            for (int rank = 0; rank < list.size(); rank++) {
                Hit hit = list.get(rank);
                // 글자 검색이 걸린 대목을 잘라 주므로, 그쪽 조각을 먼저 챙긴다
                found.putIfAbsent(hit.id(), hit);
                score.merge(hit.id(), 1.0 / (60 + rank + 1), Double::sum);
            }
        }
        return found.values().stream()
                .sorted(Comparator.comparingDouble((Hit h) -> score.get(h.id())).reversed())
                .limit(SIZE)
                .toList();
    }

    /**
     * 문단을 문서로 묶지 않고 그대로 돌려준다. AI 가 근거로 읽을 때 쓴다.
     *
     * 화면 검색은 "무슨 문서가 있나" 를 보여 주면 되지만, AI 는 답이 든 대목을 읽어야 한다.
     * 한 문서에서 걸린 문단이 둘이면 둘 다 줘야 한다 — 하나만 주면
     * 5만 글자짜리 명세서에서 질문에 답하는 대목이 빠져 엉뚱하게 답한다.
     *
     * 다만 한 문서에서 {@link #CHUNKS_PER_DOC} 개까지만 가져온다. 조각이 쉰 개인 문서는
     * 아무 질문에나 쉰 번 걸려 자리를 다 먹는다 — 그러면 정작 답이 든 짧은 공지가 밀려난다.
     */
    public List<Hit> searchChunks(String q, List<String> keys, int want) {
        List<Hit> byWord = byKeyword(q, keys, false);
        List<Hit> byMeaning = byVector(q, keys, false);

        // 문단 내용을 이름 삼아 섞는다. 글자까지 같은 문단은 저절로 한 번만 남는다
        Map<String, Hit> found = new LinkedHashMap<>();
        Map<String, Double> score = new HashMap<>();
        for (List<Hit> list : List.of(byWord, byMeaning)) {
            for (int rank = 0; rank < list.size(); rank++) {
                Hit hit = list.get(rank);
                found.putIfAbsent(hit.chunk(), hit);
                score.merge(hit.chunk(), 1.0 / (60 + rank + 1), Double::sum);
            }
        }
        List<Hit> ranked = found.values().stream()
                .sorted(Comparator.comparingDouble((Hit h) -> score.get(h.chunk())).reversed())
                .toList();
        List<Hit> out = new ArrayList<>();
        Map<String, Integer> perDoc = new HashMap<>();
        for (Hit hit : ranked) {
            if (out.size() >= want) break;
            int taken = perDoc.getOrDefault(hit.id(), 0);
            if (taken >= CHUNKS_PER_DOC) continue;
            perDoc.put(hit.id(), taken + 1);
            out.add(hit);
        }
        return out;
    }

    /** 볼 수 있는 문단만 남기는 조건 */
    private String aclFilter(List<String> keys) throws Exception {
        return """
                {"terms": {"acl": %s}}""".formatted(json.writeValueAsString(keys));
    }

    /** 적힌 말이 그대로 든 문단. 걸린 대목을 잘라 보여 준다 */
    private List<Hit> byKeyword(String q, List<String> keys, boolean oneEach) {
        try {
            String body = """
                    {
                      "size": %d,
                      "_source": { "excludes": ["vector"] },
                      "query": { "bool": {
                        "must":   [ { "multi_match": { "query": %s, "fields": ["title^3","content"] } } ],
                        "filter": [ %s ]
                      } },
                      "highlight": { "fields": { "content": { "fragment_size": 120, "number_of_fragments": 1 } } }
                    }""".formatted(SIZE * 3, json.writeValueAsString(q), aclFilter(keys));
            return hits(body, oneEach);
        } catch (Exception e) {
            log.warn("글자 검색 실패 : {}", e.toString());
            return List.of();
        }
    }

    /**
     * 뜻이 가까운 문단. 질문도 같은 모델로 벡터를 만들어 견준다.
     *
     * 권한 조건은 반드시 knn 안에 넣는다. 밖에서 거르면 20건을 뽑은 뒤 걸러내므로
     * 볼 수 있는 문단이 몇 건 안 되는 사람에게는 결과가 비어 버린다.
     */
    private List<Hit> byVector(String q, List<String> keys, boolean oneEach) {
        float[] vector = embeddings.of(q);
        if (vector == null) return List.of();
        try {
            String body = """
                    {
                      "size": %d,
                      "_source": { "excludes": ["vector"] },
                      "query": { "knn": { "vector": {
                        "vector": %s, "k": %d, "filter": %s
                      } } }
                    }""".formatted(SIZE * 3, json.writeValueAsString(vector), SIZE * 3, aclFilter(keys));
            return hits(body, oneEach);
        } catch (Exception e) {
            log.warn("뜻 검색 실패 : {}", e.toString());
            return List.of();
        }
    }

    /**
     * 응답을 읽는다.
     *
     * @param oneEach true 면 같은 문서의 조각 중 제일 위엣것만 남긴다 — 화면 검색은
     *                문서 목록을 보여 주는 자리라 같은 문서가 여러 줄 나오면 안 된다.
     *                false 면 걸린 문단을 그대로 둔다 — AI 는 답이 든 대목을 다 읽어야 한다.
     */
    private List<Hit> hits(String body, boolean oneEach) throws Exception {
        HttpRequest req = HttpRequest.newBuilder(
                        URI.create(opensearch + "/" + index + "/_search"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .timeout(Duration.ofSeconds(20))
                .build();

        var res = json.readTree(http.send(req, HttpResponse.BodyHandlers.ofString()).body());
        Map<String, Hit> out = new LinkedHashMap<>();
        for (var h : res.path("hits").path("hits")) {
            var src = h.path("_source");
            String docId = src.path("docId").asText();
            // 문단을 가릴 이름. 묶을 때는 문서 하나로, 안 묶을 때는 문단마다 따로
            String key = oneEach ? docId : h.path("_id").asText();
            if (out.containsKey(key)) continue;
            String snip = h.path("highlight").path("content").path(0).asText("");
            String text = src.path("content").asText("");
            out.put(key, new Hit(docId,
                    src.path("title").asText(),
                    src.path("kind").asText(),
                    src.path("link").asText(),
                    snip.isBlank() ? shorten(text) : snip,
                    text));
            if (out.size() >= SIZE) break;
        }
        return List.copyOf(out.values());
    }

    /**
     * 문서 본문을 조각을 이어 붙여 돌려준다. AI 가 근거로 읽을 때 쓴다.
     * 권한을 여기서도 본다 — 주소를 직접 쳐도 못 볼 문서는 안 나가야 한다.
     */
    public String body(String docId, List<String> keys) {
        try {
            String body = """
                    {
                      "size": %d,
                      "_source": { "includes": ["content","part"] },
                      "query": { "bool": {
                        "must":   [ { "term": { "docId": %s } } ],
                        "filter": [ %s ]
                      } },
                      "sort": [ { "part": "asc" } ]
                    }""".formatted(CHUNK_LIMIT, json.writeValueAsString(docId), aclFilter(keys));
            HttpRequest req = HttpRequest.newBuilder(
                            URI.create(opensearch + "/" + index + "/_search"))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .timeout(Duration.ofSeconds(20)).build();
            var res = json.readTree(http.send(req, HttpResponse.BodyHandlers.ofString()).body());
            StringBuilder text = new StringBuilder();
            for (var h : res.path("hits").path("hits")) {
                if (text.length() > 0) text.append("\n\n");
                text.append(h.path("_source").path("content").asText());
            }
            return text.toString();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return "";
        } catch (Exception e) {
            log.warn("본문 읽기 실패 {} : {}", docId, e.toString());
            return "";
        }
    }

    private String shorten(String s) {
        String t = s.replaceAll("\\s+", " ").trim();
        return t.length() > 120 ? t.substring(0, 120) + "…" : t;
    }

    /**
     * 그 종류의 조각이 색인에 몇 개 있는지. 0 이면 처음 띄웠거나 색인이 날아간 것이다.
     * 전체 건수로 보면 안 된다 — 문서함이 먼저 들어가 버리면 게시판이 비어도 0 이 아니다.
     */
    /**
     * 이미 색인된 글 번호. 다시 넣을 것을 가려내는 데 쓴다.
     *
     * <p>글 수와 조각 수를 견주면 긴 글이 여러 조각이 되는 탓에 판단이 틀린다.
     * 틀리면 전체를 다시 넣어 한 시간 동안 CPU 를 잡아먹는다. 그래서 번호를 직접 받아 본다.
     */
    public java.util.Set<String> indexedIds(String kind) {
        try {
            String body = """
                    {"size": 0, "query": {"term": {"kind": %s}},
                     "aggs": {"ids": {"terms": {"field": "docId", "size": 50000}}}}"""
                    .formatted(json.writeValueAsString(kind));
            HttpRequest req = HttpRequest.newBuilder(URI.create(opensearch + "/" + index + "/_search"))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .timeout(Duration.ofSeconds(30)).build();
            var res = http.send(req, HttpResponse.BodyHandlers.ofString());
            java.util.Set<String> ids = new java.util.HashSet<>();
            json.readTree(res.body()).path("aggregations").path("ids").path("buckets")
                    .forEach(bucket -> ids.add(bucket.path("key").asText()));
            return ids;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return java.util.Set.of();
        } catch (Exception e) {
            log.warn("색인된 글 번호를 읽지 못했습니다: {}", e.toString());
            return java.util.Set.of();
        }
    }

    public long count(String kind) {
        try {
            String body = """
                    {"query": {"term": {"kind": %s}}}""".formatted(json.writeValueAsString(kind));
            HttpRequest req = HttpRequest.newBuilder(URI.create(opensearch + "/" + index + "/_count"))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .timeout(Duration.ofSeconds(10)).build();
            var res = http.send(req, HttpResponse.BodyHandlers.ofString());
            return json.readTree(res.body()).path("count").asLong(-1);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return -1;
        } catch (Exception e) {
            return -1;
        }
    }

    public boolean alive() {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(opensearch))
                    .timeout(Duration.ofSeconds(3)).GET().build();
            return http.send(req, HttpResponse.BodyHandlers.discarding()).statusCode() == 200;
        } catch (Exception e) {
            return false;
        }
    }

    // ───────────────────────────────── 색인 틀

    /**
     * 색인이 없으면 만든다.
     *
     * 틀을 코드에 둔 이유는 손으로 만든 색인과 코드가 어긋나면 조용히 망가지기 때문이다.
     * 한국어 분석기가 빠지면 "회의실을" 로 친 사람이 "회의실" 문서를 못 찾고,
     * 벡터 칸이 빠지면 뜻 검색이 통째로 죽는데 둘 다 오류 없이 결과만 나빠진다.
     */
    @PostConstruct
    void ensureIndex() {
        try {
            HttpRequest head = HttpRequest.newBuilder(URI.create(opensearch + "/" + index))
                    .timeout(Duration.ofSeconds(5)).method("HEAD", HttpRequest.BodyPublishers.noBody()).build();
            if (http.send(head, HttpResponse.BodyHandlers.discarding()).statusCode() == 200) return;

            HttpRequest make = HttpRequest.newBuilder(URI.create(opensearch + "/" + index))
                    .header("Content-Type", "application/json")
                    .PUT(HttpRequest.BodyPublishers.ofString(MAPPING))
                    .timeout(Duration.ofSeconds(30)).build();
            var res = http.send(make, HttpResponse.BodyHandlers.ofString());
            log.info("검색 색인 생성 {} : {}", index, res.statusCode());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.warn("검색 색인을 만들지 못했다 : {}", e.toString());
        }
    }

    /**
     * 한국어 분석기(nori) · 권한 칸 · 벡터.
     *
     * decompound_mode mixed 는 "노트북" 을 통째로도, "노트"+"북" 으로도 남긴다.
     * 품사 거르개는 조사·어미를 버린다 — "연차를 이월하고 싶습니다" 가 "연차"+"이월" 만 남는다.
     * 벡터는 fp16 으로 눌러 담는다. 정확도는 거의 그대로이고 메모리는 절반이다.
     */
    private static final String MAPPING = """
            {
              "settings": {
                "index": { "knn": true },
                "analysis": {
                  "analyzer": { "ko": {
                    "type": "custom", "tokenizer": "ko_tokenizer", "filter": ["ko_pos", "lowercase"] } },
                  "tokenizer": { "ko_tokenizer": {
                    "type": "nori_tokenizer", "decompound_mode": "mixed" } },
                  "filter": { "ko_pos": { "type": "nori_part_of_speech", "stoptags": [
                    "E","IC","J","MAG","MAJ","MM","SP","SSC","SSO","SC","SE",
                    "XPN","XSA","XSN","XSV","UNA","NA","VSV","VCP","VCN","VX","VV","VA"] } }
                }
              },
              "mappings": { "properties": {
                "docId":   { "type": "keyword" },
                "part":    { "type": "integer" },
                "title":   { "type": "text", "analyzer": "ko" },
                "content": { "type": "text", "analyzer": "ko" },
                "kind":    { "type": "keyword" },
                "link":    { "type": "keyword" },
                "stamp":   { "type": "keyword" },
                "acl":     { "type": "keyword" },
                "aclDeny": { "type": "keyword" },
                "vector":  { "type": "knn_vector", "dimension": 1024,
                             "method": { "name": "hnsw", "space_type": "cosinesimil", "engine": "faiss",
                               "parameters": { "encoder": { "name": "sq", "parameters": { "type": "fp16" } } } } }
              } }
            }
            """;
}
