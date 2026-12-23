package com.donga.gw.doc;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.util.Map;

/**
 * Collabora Online 연동 (WOPI).
 *
 * Collabora 는 파일을 직접 읽지 않는다. 우리에게 세 가지를 물어본다.
 *   1. 그 파일 정보 줘        GET  /wopi/files/{id}
 *   2. 그 파일 내용 줘        GET  /wopi/files/{id}/contents
 *   3. 고친 내용 받아 저장해   POST /wopi/files/{id}/contents
 *
 * 실제 그룹웨어도 이 세 개면 된다. 파일은 끝까지 우리 서버에 있고
 * Collabora 는 화면만 그린다.
 */
@RestController
@RequestMapping("/wopi/files")
public class WopiController {

    private final DocStore store;
    private final com.donga.gw.common.Directory directory;

    public WopiController(DocStore store, com.donga.gw.common.Directory directory) {
        this.directory = directory;
        this.store = store;
    }

    /** 1. CheckFileInfo — 파일 정보와 이 사용자가 고칠 수 있는지 */
    @GetMapping("/{id}")
    public Map<String, Object> fileInfo(@PathVariable String id,
                                        @RequestParam(defaultValue = "admin") String access_token) {
        DocStore.Doc doc = store.find(id);
        return Map.of(
                "BaseFileName", doc.name(),
                "Size", doc.size(),
                "Version", String.valueOf(doc.version()),
                "OwnerId", doc.owner(),
                "UserId", access_token,
                "UserFriendlyName", directory.label(access_token),
                "UserCanWrite", true,
                "UserCanNotWriteRelative", true,
                "SupportsUpdate", true,
                "SupportsLocks", false);
    }

    /** 2. GetFile — 파일 내용 */
    @GetMapping("/{id}/contents")
    public ResponseEntity<byte[]> contents(@PathVariable String id) throws IOException {
        DocStore.Doc doc = store.find(id);
        byte[] body = Files.readAllBytes(doc.path());
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(body);
    }

    /** 3. PutFile — 고친 내용을 받아 저장. 저장되면 검색 색인도 다시 만든다 */
    @PostMapping("/{id}/contents")
    public Map<String, String> save(@PathVariable String id,
                                    HttpServletRequest request) {
        try {
            byte[] body = request.getInputStream().readAllBytes();
            store.save(id, body);
            return Map.of("Status", "Ok");
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "저장 실패", e);
        }
    }
}
