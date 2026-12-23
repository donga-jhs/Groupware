package com.donga.gw.doc;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import com.donga.gw.search.SearchService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/doc")
public class DocController {

    private final DocStore store;
    private final SearchService search;
    private final AuthService auth;
    private final VirusScanner scanner;
    private final DocEditor editor;
    private final SpellChecker spell;
    private final String collabora;
    private final String selfForCollabora;

    private volatile String editorUrl;

    public DocController(DocStore store, SearchService search, AuthService auth,
                         VirusScanner scanner, DocEditor editor, SpellChecker spell,
                         @Value("${gw.collabora:http://localhost:9980}") String collabora,
                         @Value("${gw.self-for-collabora:http://172.17.0.1:8912}") String selfForCollabora) {
        this.store = store;
        this.search = search;
        this.auth = auth;
        this.scanner = scanner;
        this.editor = editor;
        this.spell = spell;
        this.collabora = collabora;
        this.selfForCollabora = selfForCollabora;
    }

    public record DocView(String id, String name, String ext, long size,
                          boolean editable, String editorUrl, boolean ownEdit) {
    }

    // ─────────── 우리 화면에서 직접 고치기 (Apache POI 로 원본을 그대로 두고 글자만 바꾼다)

    @GetMapping("/{id}/edit")
    public DocEditor.View readForEdit(@PathVariable String id) {
        return editor.read(store.find(id));
    }

    /** runs 는 문단 안의 글자 조각 — 「전산팀」만 굵게 같은 것. 워드에서만 온다 */
    public record EditInput(Map<String, String> changes, Map<String, Map<String, Object>> styles,
                            java.util.List<DocEditor.Op> ops,
                            Map<String, java.util.List<Map<String, Object>>> runs) {}

    @PostMapping("/{id}/edit")
    public Map<String, Object> saveEdit(@PathVariable String id, @RequestBody EditInput body) throws IOException {
        DocStore.Doc d = store.find(id);
        int n = editor.write(d, body.changes(), body.styles(), body.ops(), body.runs());
        store.touch(id);
        return Map.of("result", "ok", "changed", n);
    }

    // ─────────── 맞춤법 검사 (따로 깔린 hunspell 을 불러 쓴다)

    public record SpellInput(java.util.List<String> texts) {}

    @PostMapping("/spell")
    public Map<String, Object> spellCheck(@RequestBody SpellInput body) {
        java.util.List<String> words = SpellChecker.collect(
                body.texts() == null ? java.util.List.of() : body.texts(), 2000);
        if (!spell.alive()) {
            return Map.of("result", "no-checker",
                    "message", "맞춤법 검사기(hunspell)가 깔려 있지 않습니다.");
        }
        Map<String, java.util.List<String>> bad = spell.check(words);
        return Map.of("result", "ok", "dict", spell.dictName(),
                "checked", words.size(), "bad", bad);
    }

    /** 올린 .thmx 에서 테마만 꺼내 돌려준다. 화면이 받아 두었다가 저장할 때 같이 보낸다 */
    @PostMapping("/{id}/theme")
    public Map<String, Object> readTheme(@PathVariable String id,
                                         @RequestParam("file") MultipartFile file) throws IOException {
        store.find(id);
        String xml = editor.themeOf(file.getBytes());
        return Map.of("name", file.getOriginalFilename() == null ? "테마" : file.getOriginalFilename(),
                "xml", xml, "colors", editor.themeColors(xml), "fonts", editor.themeFonts(xml));
    }

    /** 지금 테마를 .thmx 로 내려받는다. 엑셀·파워포인트에서 그대로 쓸 수 있다 */
    @GetMapping("/{id}/theme.thmx")
    public ResponseEntity<byte[]> saveTheme(@PathVariable String id) throws IOException {
        DocStore.Doc d = store.find(id);
        byte[] body = editor.themeFile(d);
        String name = d.name().replaceAll("\\.[^.]+$", "") + ".thmx";
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/vnd.ms-officetheme"))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        org.springframework.http.ContentDisposition.attachment()
                                .filename(name, java.nio.charset.StandardCharsets.UTF_8).build().toString())
                .body(body);
    }

    @GetMapping("/list")
    public List<DocView> list(@RequestParam(defaultValue = "admin") String user) {
        List<DocView> out = new ArrayList<>();
        for (DocStore.Doc d : store.list()) {
            boolean ed = DocStore.editable(d.ext());
            out.add(new DocView(d.id(), d.name(), d.ext(), d.size(), ed,
                    ed ? editorUrl(d.id(), user) : null, DocEditor.canEdit(d.ext())));
        }
        return out;
    }

    @PostMapping("/upload")
    public DocView upload(@RequestParam MultipartFile file,
                          @RequestParam(defaultValue = "admin") String user) throws IOException {
        // 디스크에 쓰기 *전에* 검사한다. 쓰고 나서 지우면 그 사이에 누가 가져갈 수 있다
        VirusScanner.Result scan;
        try (java.io.InputStream in = file.getInputStream()) {
            scan = scanner.scan(in, file.getOriginalFilename());
        }
        if (!scan.clean()) {
            throw new Infected(file.getOriginalFilename()
                    + " 에서 " + scan.virus() + " 를 찾았습니다. 올리지 않았습니다.");
        }

        DocStore.Doc d = store.upload(file);
        boolean ed = DocStore.editable(d.ext());
        return new DocView(d.id(), d.name(), d.ext(), d.size(), ed,
                ed ? editorUrl(d.id(), user) : null, DocEditor.canEdit(d.ext()));
    }

    /**
     * Collabora 편집기 주소.
     * 주소 안의 해시는 버전마다 바뀌므로 /hosting/discovery 를 한 번 읽어서 쓴다.
     */
    private String editorUrl(String docId, String user) {
        String base = resolveEditor();
        String wopiSrc = selfForCollabora + "/wopi/files/" + docId;
        return base
                + "?WOPISrc=" + URLEncoder.encode(wopiSrc, StandardCharsets.UTF_8)
                + "&access_token=" + URLEncoder.encode(user, StandardCharsets.UTF_8)
                + "&lang=ko";
    }

    private String resolveEditor() {
        String cached = editorUrl;
        if (cached != null) {
            return cached;
        }
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(collabora + "/hosting/discovery"))
                    .timeout(Duration.ofSeconds(10)).GET().build();
            String xml = HttpClient.newHttpClient()
                    .send(req, HttpResponse.BodyHandlers.ofString()).body();
            Matcher m = Pattern.compile("urlsrc=\"[^\"]*?/browser/([0-9a-f]+)/").matcher(xml);
            if (m.find()) {
                editorUrl = collabora + "/browser/" + m.group(1) + "/cool.html";
                return editorUrl;
            }
        } catch (Exception ignored) {
        }
        return collabora + "/browser/dist/cool.html";
    }

    /** 파일 내용을 그대로 준다. PDF 뷰어가 읽는다 */
    @GetMapping("/{id}/raw")
    public ResponseEntity<byte[]> raw(@PathVariable String id) throws IOException {
        DocStore.Doc d = store.find(id);
        String type = switch (d.ext()) {
            case "pdf" -> "application/pdf";
            case "png" -> "image/png";
            case "jpg", "jpeg" -> "image/jpeg";
            case "txt" -> "text/plain;charset=UTF-8";
            default -> "application/octet-stream";
        };
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(type))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        org.springframework.http.ContentDisposition.inline()
                                .filename(d.name(), java.nio.charset.StandardCharsets.UTF_8).toString())
                .body(java.nio.file.Files.readAllBytes(d.path()));
    }

    /** 검사기가 살아 있는지. 화면 위에 띄운다 */
    @GetMapping("/scanner")
    public Map<String, Object> scanner() {
        return Map.of("alive", scanner.alive());
    }

    /**
     * 통합 검색.
     * 볼 수 있는 문서만 나오게 거른다. 열쇠는 화면이 보낸 값이 아니라
     * 서버가 들고 있는 로그인 정보로 만든다.
     */
    @GetMapping("/search")
    public Map<String, Object> search(@RequestParam String q, HttpServletRequest request) {
        var keys = SearchService.keysOf(auth.current(request));
        return Map.of("alive", search.alive(), "hits", search.search(q, keys));
    }

    /** 바이러스가 든 첨부 */
    public static class Infected extends RuntimeException {
        public Infected(String message) {
            super(message);
        }
    }

    @ExceptionHandler(Infected.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String, String> infected(Infected e) {
        return Map.of("message", e.getMessage());
    }
}
