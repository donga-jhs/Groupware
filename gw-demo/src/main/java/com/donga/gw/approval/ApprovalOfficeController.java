package com.donga.gw.approval;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@RestController
public class ApprovalOfficeController {
    private static final int LIMIT = 10 * 1024 * 1024;
    private final ApprovalService approvals;
    private final AuthService auth;
    private final String collabora;
    private final String callback;
    private final Map<String, Ticket> tickets = new ConcurrentHashMap<>();
    private volatile String officePage;

    public ApprovalOfficeController(ApprovalService approvals, AuthService auth,
            @Value("${gw.collabora:http://localhost:9980}") String collabora,
            @Value("${gw.self-for-collabora:http://172.17.0.1:8912}") String callback) {
        this.approvals = approvals;
        this.auth = auth;
        this.collabora = collabora;
        this.callback = callback;
    }

    @PostMapping("/api/approval/attachments/{id}/office")
    public OfficeView openSaved(@PathVariable long id, HttpServletRequest request) {
        String user = auth.require(request).loginId();
        var file = approvals.attachment(id, user);
        return open(new Ticket(user, id, file.name(), approvals.canEditAttachment(id, user), null));
    }

    @PostMapping("/api/approval/office/draft")
    public OfficeView openDraft(@RequestParam MultipartFile file, HttpServletRequest request) throws IOException {
        if (file.getSize() > LIMIT) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "편집은 파일당 10MB까지 가능합니다.");
        return open(new Ticket(auth.require(request).loginId(), null, file.getOriginalFilename(), true, file.getBytes()));
    }

    @GetMapping("/api/approval/office/draft/{id}")
    public ResponseEntity<byte[]> draftResult(@PathVariable String id, HttpServletRequest request) {
        Ticket ticket = require(id);
        if (ticket.attachment != null || !ticket.user.equals(auth.require(request).loginId())) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return bytes(ticket.content);
    }

    @DeleteMapping("/api/approval/office/{id}")
    public void close(@PathVariable String id, HttpServletRequest request) {
        var ticket = tickets.get(id);
        if (ticket != null && ticket.user.equals(auth.require(request).loginId())) tickets.remove(id, ticket);
    }

    @GetMapping("/wopi/approval/{id}")
    public Map<String, Object> info(@PathVariable String id, @RequestParam("access_token") String token) {
        Ticket ticket = authorized(id, token);
        boolean writable = writable(ticket);
        return Map.of("BaseFileName", ticket.filename, "Size", content(ticket).length, "Version", ticket.version,
                "OwnerId", ticket.user, "UserId", ticket.user, "UserFriendlyName", ticket.user,
                "UserCanWrite", writable, "SupportsUpdate", writable, "UserCanNotWriteRelative", true, "SupportsLocks", false);
    }

    @GetMapping("/wopi/approval/{id}/contents")
    public ResponseEntity<byte[]> read(@PathVariable String id, @RequestParam("access_token") String token) {
        return bytes(content(authorized(id, token)));
    }

    @PostMapping("/wopi/approval/{id}/contents")
    public Map<String, String> put(@PathVariable String id, @RequestParam("access_token") String token,
                                   HttpServletRequest request) throws IOException {
        Ticket ticket = authorized(id, token);
        if (!writable(ticket)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        byte[] content = request.getInputStream().readNBytes(LIMIT + 1);
        if (content.length > LIMIT) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
        if (ticket.attachment == null) ticket.content = content;
        else approvals.saveAttachment(ticket.attachment, ticket.user, content);
        ticket.version = UUID.randomUUID().toString();
        return Map.of("Status", "Ok");
    }

    private synchronized OfficeView open(Ticket ticket) {
        if (ticket.filename == null || !ticket.filename.toLowerCase(java.util.Locale.ROOT)
                .matches(".+\\.(docx?|xlsx?|pptx?|odt|ods|odp)$")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "지원하지 않는 문서 형식입니다.");
        }
        if (ticket.attachment != null && ticket.editable && content(ticket).length > LIMIT) {
            ticket.editable = false;
        }
        tickets.entrySet().removeIf(entry -> entry.getValue().expires.isBefore(Instant.now()));
        if (tickets.size() >= 24) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        String base = editorPage();
        String id = UUID.randomUUID().toString();
        tickets.put(id, ticket);
        return new OfficeView(id, base + "?WOPISrc=" + encode(callback + "/wopi/approval/" + id)
                + "&access_token=" + encode(ticket.token) + "&lang=ko" + (ticket.editable ? "" : "&permission=readonly"), ticket.editable);
    }

    private String editorPage() {
        if (officePage != null) return officePage;
        try {
            var request = HttpRequest.newBuilder(URI.create(collabora + "/hosting/discovery"))
                    .timeout(Duration.ofSeconds(5)).build();
            var response = HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
            var path = Pattern.compile("/browser/[^/\"<>]+/cool\\.html").matcher(response.body());
            if (response.statusCode() == 200 && path.find()) return officePage = collabora + path.group();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (IOException ignored) { }
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "문서 편집 서비스에 연결하지 못했습니다.");
    }

    private Ticket require(String id) {
        Ticket ticket = tickets.get(id);
        if (ticket == null || ticket.expires.isBefore(Instant.now())) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return ticket;
    }

    private Ticket authorized(String id, String token) {
        Ticket ticket = require(id);
        if (!ticket.token.equals(token)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return ticket;
    }

    private boolean writable(Ticket ticket) {
        return ticket.editable && (ticket.attachment == null || approvals.canEditAttachment(ticket.attachment, ticket.user));
    }

    private byte[] content(Ticket ticket) {
        return ticket.attachment == null ? ticket.content : approvals.officeAttachment(ticket.attachment, ticket.user);
    }

    private static ResponseEntity<byte[]> bytes(byte[] value) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).body(value);
    }

    private static String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }

    public record OfficeView(String id, String url, boolean editable) {}

    private static final class Ticket {
        final String user;
        final Long attachment;
        final String filename;
        final String token = UUID.randomUUID().toString();
        final Instant expires = Instant.now().plus(Duration.ofMinutes(30));
        boolean editable;
        volatile byte[] content;
        volatile String version = "1";

        Ticket(String user, Long attachment, String filename, boolean editable, byte[] content) {
            this.user = user;
            this.attachment = attachment;
            this.filename = filename;
            this.editable = editable;
            this.content = content;
        }
    }
}
