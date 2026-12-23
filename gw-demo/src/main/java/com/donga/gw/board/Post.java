package com.donga.gw.board;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/** 공지·게시글 */
@Entity
@Table(name = "gw_post")
public class Post {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String title;

    /** TipTap 이 만든 HTML */
    @Column(columnDefinition = "text")
    private String body;

    private String writer;

    @Column(name = "written_at", nullable = false)
    private LocalDateTime writtenAt;

    private boolean notice;

    private int hits;

    protected Post() {
    }

    public Post(String title, String body, String writer, boolean notice) {
        this.title = title;
        this.body = body;
        this.writer = writer;
        this.notice = notice;
        this.writtenAt = LocalDateTime.now();
    }

    public void read() {
        this.hits++;
    }

    /** 검색 색인에 넣을 글자. 태그를 떼고 본문만 */
    public String plainBody() {
        return body == null ? "" : body.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
    }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public String getBody() { return body; }
    public String getWriter() { return writer; }
    public LocalDateTime getWrittenAt() { return writtenAt; }
    public boolean isNotice() { return notice; }
    public int getHits() { return hits; }
}
