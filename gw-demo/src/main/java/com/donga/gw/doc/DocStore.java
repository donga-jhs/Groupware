package com.donga.gw.doc;

import com.donga.gw.search.SearchService;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.stream.Stream;

/** 문서함. 파일은 서버 디스크에 두고 목록만 메모리에 들고 있는다. */
@Service
public class DocStore {

    private static final Logger log = LoggerFactory.getLogger(DocStore.class);

    public record Doc(String id, String name, String owner, long size,
                      long version, Path path, String ext) {
    }

    private final Map<String, Doc> docs = new LinkedHashMap<>();
    private final Path root;
    private final SearchService search;
    private final ExecutorService indexWorker = Executors.newSingleThreadExecutor();

    public DocStore(@Value("${gw.doc-dir:/opt/gw/docs}") String dir, SearchService search) {
        this.root = Paths.get(dir);
        this.search = search;
    }

    @PostConstruct
    void load() {
        try {
            Files.createDirectories(root);
            try (Stream<Path> s = Files.list(root)) {
                s.filter(Files::isRegularFile)
                        .filter(file -> !file.getFileName().toString().startsWith(".gw-edit-"))
                        .sorted().forEach(this::register);
            }
            log.info("문서함 {}건 ({})", docs.size(), root);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private Doc register(Path p) {
        String name = p.getFileName().toString();
        String id = UUID.nameUUIDFromBytes(name.getBytes()).toString().substring(0, 8);
        long size;
        try {
            size = Files.size(p);
        } catch (IOException e) {
            size = 0;
        }
        String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase() : "";
        Doc d = new Doc(id, name, "admin", size, Instant.now().getEpochSecond(), p, ext);
        docs.put(id, d);
        // 안 바뀐 파일은 다시 넣지 않는다. 조각마다 벡터를 새로 만드는 일이라
        // 띄울 때마다 전부 돌리면 큰 파일 몇 개로 몇 분이 간다.
        indexWorker.execute(() -> {
            if (search.indexedAlready(id, p)) {
                log.info("색인 그대로 {} — 넘어감", name);
                return;
            }
            log.info("색인 다시 {} — 파일이 바뀌었다", name);
            search.index(id, name, p, aclOf(d));
        });
        return d;
    }

    /**
     * 이 문서를 검색에서 볼 수 있는 사람.
     *
     * 문서함은 올린 사람만 본다. 부서 문서함이 생기면 {@code dept:부서코드} 를 더 넣으면 되고,
     * 색인 틀은 그대로 둬도 된다.
     */
    private List<String> aclOf(Doc d) {
        return List.of("user:" + d.owner());
    }

    public List<Doc> list() {
        return List.copyOf(docs.values());
    }

    public Doc find(String id) {
        Doc d = docs.get(id);
        if (d == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "문서가 없습니다: " + id);
        }
        return d;
    }

    public void save(String id, byte[] body) throws IOException {
        Doc d = find(id);
        Files.write(d.path(), body);
        docs.put(id, new Doc(d.id(), d.name(), d.owner(), body.length,
                Instant.now().getEpochSecond(), d.path(), d.ext()));
        log.info("저장 {} ({} bytes)", d.name(), body.length);
        indexWorker.execute(() -> search.index(d.id(), d.name(), d.path(), aclOf(d)));
    }

    /** 우리 화면에서 고쳐 저장한 뒤 크기·시각·색인을 다시 맞춘다 */
    public void touch(String id) {
        Doc d = find(id);
        long size;
        try {
            size = Files.size(d.path());
        } catch (IOException e) {
            size = d.size();
        }
        docs.put(id, new Doc(d.id(), d.name(), d.owner(), size,
                Instant.now().getEpochSecond(), d.path(), d.ext()));
        indexWorker.execute(() -> search.index(d.id(), d.name(), d.path(), aclOf(d)));
    }

    @PreDestroy
    void stopIndexWorker() {
        indexWorker.shutdownNow();
    }

    public Doc upload(MultipartFile file) throws IOException {
        String name = Objects.requireNonNullElse(file.getOriginalFilename(), "무제");
        Path p = root.resolve(Paths.get(name).getFileName().toString());
        Files.write(p, file.getBytes());
        return register(p);
    }

    /** Collabora 에서 편집 가능한 종류인가 */
    public static boolean editable(String ext) {
        return Set.of("docx", "doc", "xlsx", "xls", "pptx", "ppt",
                      "odt", "ods", "odp", "rtf", "csv", "txt").contains(ext);
    }
}
