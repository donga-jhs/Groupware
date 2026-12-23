package com.donga.gw.board;

import com.donga.gw.common.Directory;
import com.donga.gw.common.excel.ExcelWriter;
import org.springframework.http.ResponseEntity;
import com.donga.gw.notify.NotifyService;
import com.donga.gw.search.SearchService;
import jakarta.annotation.PostConstruct;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

interface PostRepository extends JpaRepository<Post, Long> {
    List<Post> findAllByOrderByNoticeDescIdDesc();
}

@RestController
@RequestMapping("/api/board")
public class BoardController {

    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final PostRepository repo;
    private final SearchService search;
    private final Directory directory;
    private final NotifyService notify;

    public BoardController(PostRepository repo, SearchService search, Directory directory,
                           NotifyService notify) {
        this.notify = notify;
        this.directory = directory;
        this.repo = repo;
        this.search = search;
    }

    @PostConstruct
    @Transactional
    void seed() {
        if (repo.count() > 0) {
            return;
        }
        save(new Post("2026년 연말 결산 일정 안내",
                "<p>회계팀입니다. 2026년 결산 일정을 안내드립니다.</p>"
                + "<ul><li>전표 마감 — 12월 28일</li><li>부서 비용 정산 — 12월 30일</li>"
                + "<li>결산 보고 — 1월 10일</li></ul>"
                + "<p>기한 내 처리 부탁드립니다.</p>", "iamhappy", true));
        save(new Post("그룹웨어 자체 개발 착수",
                "<p>전산팀입니다. 그룹웨어를 자체 개발하기로 하였습니다.</p>"
                + "<p>전자결재는 Flowable, 문서 편집은 Collabora Online, 검색은 OpenSearch 를 씁니다. "
                + "라이선스는 모두 납품이 가능한 것으로 골랐습니다.</p>", "jso", true));
        save(new Post("회의실 예약 방법이 바뀝니다",
                "<p>총무팀입니다. 다음 주부터 회의실 예약을 그룹웨어에서 합니다.</p>"
                + "<p>예약 현황표에서 빈 시간을 눌러 바로 잡으시면 됩니다. "
                + "차량도 같은 화면에서 예약합니다.</p>", "youn1052", false));
        save(new Post("전산 장비 교체 신청 받습니다",
                "<p>노트북·모니터 교체 신청을 받습니다. 기안으로 올려 주세요.</p>"
                + "<p>예산 범위는 1인 150만원입니다.</p>", "admin", false));
    }

    private void save(Post p) {
        Post saved = repo.save(p);
        // 게시판은 전원이 본다
        search.indexText("post-" + saved.getId(), saved.getTitle(), saved.plainBody(),
                "게시판", "/board/" + saved.getId(), List.of(SearchService.PUBLIC));
    }

    @GetMapping("/list")
    public List<Map<String, Object>> list() {
        return repo.findAllByOrderByNoticeDescIdDesc().stream().map(this::view).toList();
    }

    /** 글 목록을 엑셀로 */
    @GetMapping("/excel")
    public ResponseEntity<byte[]> excel() {
        byte[] body = ExcelWriter.write("게시판 — 글 목록", List.of(
                new ExcelWriter.Col("id", "번호", 8),
                new ExcelWriter.Col("notice", "공지", 8),
                new ExcelWriter.Col("title", "제목", 40),
                new ExcelWriter.Col("writer", "작성자", 22),
                new ExcelWriter.Col("writtenAt", "작성일", 19),
                new ExcelWriter.Col("hits", "조회", 8)), list());
        return ExcelWriter.download("게시판.xlsx", body);
    }

    @GetMapping("/{id}")
    @Transactional
    public Map<String, Object> one(@PathVariable Long id) {
        Post p = repo.findById(id).orElseThrow();
        p.read();
        Map<String, Object> m = new java.util.LinkedHashMap<>(view(p));
        m.put("body", p.getBody());
        return m;
    }

    @PostMapping
    @Transactional
    public Map<String, Object> write(@RequestBody Map<String, Object> req) {
        Post p = new Post(
                String.valueOf(req.getOrDefault("title", "무제")),
                String.valueOf(req.getOrDefault("body", "")),
                String.valueOf(req.getOrDefault("writer", "admin")),
                Boolean.TRUE.equals(req.get("notice")));
        save(p);
        if (p.isNotice()) {
            // 공지는 지금 들어와 있는 사람 모두에게. 쓴 사람 본인은 뺀다
            notify.broadcast("공지", p.getTitle(),
                    directory.label(p.getWriter()) + " 님이 공지를 올렸습니다", "/board", p.getWriter());
        }
        return view(p);
    }

    private Map<String, Object> view(Post p) {
        return Map.of(
                "id", p.getId(),
                "title", p.getTitle(),
                "writer", directory.label(p.getWriter()),
                "writtenAt", p.getWrittenAt().format(FMT),
                "notice", p.isNotice(),
                "hits", p.getHits());
    }
}
