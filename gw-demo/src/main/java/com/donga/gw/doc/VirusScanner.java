package com.donga.gw.doc;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

/**
 * 첨부 파일 검사 (ClamAV).
 *
 * ClamAV 는 GPL 이다. 우리 코드에 라이브러리로 넣으면 우리 소스도 GPL 이 된다.
 * 그래서 <b>별도 프로세스</b>로 띄워 두고 TCP 로 말만 건넨다 — 이러면 납품해도 걸리지 않는다.
 *
 * 쓰는 말은 두 개뿐이다.
 *   zPING\0      → "PONG"            살아 있나
 *   zINSTREAM\0  → [길이][내용]…[0]   이 파일 검사해라
 *                 ← "stream: OK" 또는 "stream: Eicar-Signature FOUND"
 *
 * 검사기가 꺼져 있으면 막지 않고 통과시킨다. 사내 문서함이 검사기 하나 때문에
 * 통째로 멈추는 편이 더 나쁘다. 대신 로그에 남긴다.
 */
@Service
public class VirusScanner {

    private static final Logger log = LoggerFactory.getLogger(VirusScanner.class);
    private static final int CHUNK = 8192;

    private final String host;
    private final int port;
    private final boolean enabled;

    public VirusScanner(@Value("${gw.clamav.host:localhost}") String host,
                        @Value("${gw.clamav.port:3310}") int port,
                        @Value("${gw.clamav.enabled:true}") boolean enabled) {
        this.host = host;
        this.port = port;
        this.enabled = enabled;
    }

    /** 검사 결과. clean 이 false 면 올리면 안 된다 */
    public record Result(boolean scanned, boolean clean, String virus) {

        public static Result skipped() {
            return new Result(false, true, null);
        }
    }

    public boolean alive() {
        if (!enabled) {
            return false;
        }
        try (Socket s = open()) {
            s.getOutputStream().write("zPING\0".getBytes(StandardCharsets.US_ASCII));
            s.getOutputStream().flush();
            return read(s.getInputStream()).startsWith("PONG");
        } catch (Exception e) {
            return false;
        }
    }

    public Result scan(InputStream in, String name) {
        if (!enabled) {
            return Result.skipped();
        }
        try (Socket s = open()) {
            OutputStream raw = s.getOutputStream();
            raw.write("zINSTREAM\0".getBytes(StandardCharsets.US_ASCII));

            DataOutputStream out = new DataOutputStream(raw);
            byte[] buf = new byte[CHUNK];
            try (BufferedInputStream src = new BufferedInputStream(in)) {
                int n;
                while ((n = src.read(buf)) > 0) {
                    out.writeInt(n);        // 길이는 4바이트 big-endian
                    out.write(buf, 0, n);
                }
            }
            out.writeInt(0);                // 0 이면 끝
            out.flush();

            String reply = read(s.getInputStream());
            if (reply.contains("FOUND")) {
                // "stream: Eicar-Signature FOUND"
                String virus = reply.replace("stream:", "").replace("FOUND", "").trim();
                log.warn("첨부 [{}] 에서 {} 를 찾았습니다. 올리지 않습니다", name, virus);
                return new Result(true, false, virus);
            }
            return new Result(true, true, null);

        } catch (Exception e) {
            log.warn("ClamAV 에 붙지 못했습니다 ({}). 검사 없이 통과시킵니다", e.getMessage());
            return Result.skipped();
        }
    }

    private Socket open() throws Exception {
        Socket s = new Socket();
        s.connect(new InetSocketAddress(host, port), 2000);
        s.setSoTimeout(30000);
        return s;
    }

    private String read(InputStream in) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        int c;
        while ((c = in.read()) != -1 && c != 0) {
            bos.write(c);
        }
        return bos.toString(StandardCharsets.US_ASCII).trim();
    }
}
