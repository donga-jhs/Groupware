package com.donga.gw.common;

import org.apache.catalina.connector.Connector;
import org.apache.tomcat.util.net.SSLHostConfig;
import org.apache.tomcat.util.net.SSLHostConfigCertificate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.embedded.tomcat.TomcatServletWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.File;

/**
 * https 포트를 하나 더 연다.
 *
 * 8912(http) 는 그대로 둔다 — Collabora 가 그 주소로 우리를 다시 부르고,
 * 이 PC 에서 쓰는 것도 그쪽이다.
 * 8913(https) 는 폰에서 들어올 때 쓴다. 폰은 안전한 주소가 아니면
 * 「앱으로 설치」도 알림도 내주지 않는다.
 *
 * 인증서가 없으면 아무 일도 하지 않는다. 그냥 http 만 돈다.
 */
@Configuration
public class HttpsConfig {

    private static final Logger log = LoggerFactory.getLogger(HttpsConfig.class);

    @Value("${gw.https.port:8913}")
    private int httpsPort;

    @Value("${gw.https.keystore:/opt/gw/cert/server.p12}")
    private String keystore;

    @Value("${gw.https.password:groupware}")
    private String password;

    @Bean
    WebServerFactoryCustomizer<TomcatServletWebServerFactory> addHttpsConnector() {
        return factory -> {
            File p12 = new File(keystore);
            if (!p12.isFile()) {
                log.info("인증서가 없어 https 포트를 열지 않습니다 ({})", keystore);
                return;
            }

            Connector c = new Connector("org.apache.coyote.http11.Http11NioProtocol");
            c.setPort(httpsPort);
            c.setScheme("https");
            c.setSecure(true);
            c.setProperty("SSLEnabled", "true");

            SSLHostConfig ssl = new SSLHostConfig();
            SSLHostConfigCertificate cert =
                    new SSLHostConfigCertificate(ssl, SSLHostConfigCertificate.Type.UNDEFINED);
            cert.setCertificateKeystoreFile(p12.getAbsolutePath());
            cert.setCertificateKeystorePassword(password);
            cert.setCertificateKeystoreType("PKCS12");
            ssl.addCertificate(cert);
            c.addSslHostConfig(ssl);

            factory.addAdditionalTomcatConnectors(c);
            log.info("https 포트 {} 를 열었습니다 (인증서 {})", httpsPort, keystore);
        };
    }
}
