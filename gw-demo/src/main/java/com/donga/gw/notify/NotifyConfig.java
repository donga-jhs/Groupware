package com.donga.gw.notify;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.support.HttpSessionHandshakeInterceptor;

/**
 * 알림 통로 하나. ws://…/ws/notify
 *
 * HttpSessionHandshakeInterceptor 가 로그인 세션의 내용을 WebSocket 쪽으로 넘겨 준다.
 * 그래야 "누가 붙었는지" 를 주소가 아니라 세션에서 확인할 수 있다.
 */
@Configuration
@EnableWebSocket
public class NotifyConfig implements WebSocketConfigurer {

    private final NotifyService notify;

    public NotifyConfig(NotifyService notify) {
        this.notify = notify;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(notify, "/ws/notify")
                .addInterceptors(new HttpSessionHandshakeInterceptor())
                .setAllowedOriginPatterns("*");
    }
}
