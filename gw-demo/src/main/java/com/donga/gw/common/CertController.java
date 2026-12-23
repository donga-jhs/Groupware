package com.donga.gw.common;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * 폰에 깔 발급기관 인증서를 내려받게 한다.
 *
 * <b>안드로이드는 DER 을 쓴다.</b> PEM(글자로 된 것)을 주면 이름을 못 읽어
 * 「null 인증서가…」 라고 뜬다. 그래서 기본은 DER 로 준다.
 *
 * 비밀이 아니다 — 공개키뿐이다. 개인키(ca.key)는 서버 밖으로 나가지 않는다.
 */
@RestController
public class CertController {

    @Value("${gw.https.ca:/opt/gw/cert/ca.crt}")
    private String caPem;

    @Value("${gw.https.ca-der:/opt/gw/cert/ca.der}")
    private String caDer;

    /** 안드로이드·아이폰이 받는 것 */
    @GetMapping("/ca.crt")
    public ResponseEntity<byte[]> der() throws Exception {
        return file(caDer, "groupware-ca.crt", "application/x-x509-ca-cert");
    }

    /** 윈도·맥·리눅스에서 쓰는 글자 형식 */
    @GetMapping("/ca.pem")
    public ResponseEntity<byte[]> pem() throws Exception {
        return file(caPem, "groupware-ca.pem", "application/x-pem-file");
    }

    private ResponseEntity<byte[]> file(String path, String name, String type) throws Exception {
        Path p = Paths.get(path);
        if (!Files.isRegularFile(p)) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(type))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name + "\"")
                .body(Files.readAllBytes(p));
    }
}
