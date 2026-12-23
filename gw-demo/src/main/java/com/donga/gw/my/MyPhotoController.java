package com.donga.gw.my;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Map;

/**
 * 프로필 사진.
 *
 * 올린 그림을 서버에서 256x256 으로 줄여 PNG 로 저장한다.
 * 원본을 그대로 두면 몇 MB 짜리가 조직도 · 쪽지 · 결재선의 동그라미마다 내려간다.
 * 가운데를 정사각형으로 잘라 쓴다 — 동그라미에 들어가는 것은 어차피 가운데뿐이다.
 *
 * 올리고 지우는 것은 본인만. 보는 것은 로그인한 사람 모두 — 조직도에 쓰이기 때문이다.
 */
@RestController
@RequestMapping("/api/my/photo")
public class MyPhotoController {

    private static final int SIZE = 256;
    private static final long MAX = 5L * 1024 * 1024;

    private final AuthService auth;
    private final JdbcTemplate jdbc;

    public MyPhotoController(AuthService auth, JdbcTemplate jdbc) {
        this.auth = auth;
        this.jdbc = jdbc;
    }

    /** 누구의 사진이든 본다. 없으면 404 — 화면은 글자 동그라미로 되돌아간다 */
    @GetMapping("/{empNo}")
    public ResponseEntity<byte[]> read(@PathVariable String empNo, HttpServletRequest http) {
        auth.require(http);
        List<Map<String, Object>> rows = jdbc.queryForList(
                "select content, content_type from gw_emp_photo where emp_no = ?", empNo);
        if (rows.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(String.valueOf(rows.get(0).get("content_type"))))
                .cacheControl(CacheControl.noCache())
                .body((byte[]) rows.get(0).get("content"));
    }

    @PostMapping
    public Map<String, String> upload(@RequestParam("file") MultipartFile file,
                                      HttpServletRequest http) {
        String empNo = auth.require(http).empNo();
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("사진을 고르세요.");
        }
        if (file.getSize() > MAX) {
            throw new IllegalArgumentException("사진은 5MB 까지 올릴 수 있습니다.");
        }
        byte[] png;
        try {
            BufferedImage src = ImageIO.read(file.getInputStream());
            if (src == null) {
                throw new IllegalArgumentException("그림 파일이 아닙니다. JPG · PNG 로 올려 주세요.");
            }
            png = square(src);
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("사진을 읽지 못했습니다.");
        }

        jdbc.update("""
                insert into gw_emp_photo (emp_no, content, content_type)
                values (?, ?, 'image/png')
                on conflict (emp_no) do update
                   set content = excluded.content, content_type = excluded.content_type,
                       updated_at = now()
                """, empNo, png);
        return Map.of("message", "사진을 올렸습니다.");
    }

    @PostMapping("/delete")
    public Map<String, String> remove(HttpServletRequest http) {
        jdbc.update("delete from gw_emp_photo where emp_no = ?", auth.require(http).empNo());
        return Map.of("message", "사진을 지웠습니다.");
    }

    /** 가운데를 정사각형으로 잘라 256x256 PNG 로 */
    private static byte[] square(BufferedImage src) throws Exception {
        int side = Math.min(src.getWidth(), src.getHeight());
        BufferedImage cut = src.getSubimage((src.getWidth() - side) / 2,
                (src.getHeight() - side) / 2, side, side);

        BufferedImage out = new BufferedImage(SIZE, SIZE, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g.drawImage(cut, 0, 0, SIZE, SIZE, null);
        g.dispose();

        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        ImageIO.write(out, "png", bytes);
        return bytes.toByteArray();
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String, String> bad(IllegalArgumentException e) {
        return Map.of("message", e.getMessage());
    }

    @ExceptionHandler(AuthService.NotLoggedIn.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public Map<String, String> notLoggedIn(AuthService.NotLoggedIn e) {
        return Map.of("message", e.getMessage());
    }
}
