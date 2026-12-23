package com.donga.gw.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/ai")
public class DocumentExtractionController {
    private static final Set<String> EXTENSIONS = Set.of("pdf", "jpg", "jpeg", "png");
    private final Semaphore slot = new Semaphore(1);
    private final ObjectMapper json;
    private final String python;

    public DocumentExtractionController(ObjectMapper json,
            @Value("${GW_DOCLING_PYTHON:/opt/gw/docling-venv/bin/python}") String python) {
        this.json = json;
        this.python = python;
    }

    @PostMapping("/extract")
    public ResponseEntity<?> extract(@RequestParam("file") MultipartFile file) {
        String name = file.getOriginalFilename();
        String extension = name == null ? "" : name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        if (!EXTENSIONS.contains(extension) || file.isEmpty() || file.getSize() > 10L * 1024 * 1024) {
            return error(400, "PDF, JPG, PNG 파일 한 개를 선택하세요. 최대 10MB입니다.");
        }
        if (!slot.tryAcquire()) return error(429, "다른 첨부를 읽고 있습니다. 잠시 뒤 다시 시도하세요.");
        Path directory = null;
        Process worker = null;
        try {
            directory = Files.createTempDirectory("gw-ai-extract-");
            Path source = directory.resolve("input." + extension);
            Path script = directory.resolve("extract.py");
            Path output = directory.resolve("result.json");
            file.transferTo(source);
            try (var in = new ClassPathResource("ai/extract_document.py").getInputStream()) {
                Files.copy(in, script);
            }
            worker = new ProcessBuilder(python, script.toString(), source.toString(), output.toString())
                    .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                    .redirectError(ProcessBuilder.Redirect.DISCARD).start();
            if (!worker.waitFor(180, TimeUnit.SECONDS)) return error(504, "첨부를 읽는 데 시간이 초과됐습니다.");
            if (worker.exitValue() != 0 || !Files.isRegularFile(output)) {
                return error(422, "첨부를 읽지 못했습니다. 파일 형식과 페이지 수(최대 12쪽)를 확인하세요.");
            }
            var result = json.readTree(output.toFile());
            if (result.path("text").asText().isBlank()) return error(422, "첨부에서 읽을 글자를 찾지 못했습니다.");
            return ResponseEntity.ok(result);
        } catch (IOException ex) {
            return error(503, "문서 읽기 서비스에 연결하지 못했습니다.");
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return error(503, "첨부 읽기가 중단됐습니다.");
        } finally {
            if (worker != null && worker.isAlive()) worker.destroyForcibly();
            if (directory != null) {
                for (String child : Set.of("input." + extension, "extract.py", "result.json")) {
                    try { Files.deleteIfExists(directory.resolve(child)); } catch (IOException ignored) {}
                }
                try { Files.deleteIfExists(directory); } catch (IOException ignored) {}
            }
            slot.release();
        }
    }

    private ResponseEntity<Map<String, String>> error(int status, String message) {
        return ResponseEntity.status(status).body(Map.of("message", message));
    }
}
