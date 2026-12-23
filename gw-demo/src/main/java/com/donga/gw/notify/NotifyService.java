package com.donga.gw.notify;

import com.donga.gw.common.auth.AuthService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 실시간 알림.
 *
 * 결재가 와도 새로고침해야 보이면 쓰는 사람은 결재함을 계속 눌러 본다.
 * 서버가 먼저 말을 거는 길이 하나 있어야 한다.
 *
 * 한 사람이 여러 창을 열 수 있으므로 아이디 하나에 연결 여러 개를 들고 있는다.
 * 누구인지는 <b>세션</b>에서 꺼낸다 — 주소로 받으면 남의 알림을 구독할 수 있다.
 */
@Service
public class NotifyService extends TextWebSocketHandler {

    private static final Logger log = LoggerFactory.getLogger(NotifyService.class);
    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");

    private final Map<String, Set<WebSocketSession>> sessions = new ConcurrentHashMap<>();
    private final ObjectMapper json = new ObjectMapper();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        String id = who(session);
        if (id == null) {
            close(session);
            return;
        }
        sessions.computeIfAbsent(id, k -> ConcurrentHashMap.newKeySet()).add(session);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        String id = who(session);
        if (id != null) {
            Set<WebSocketSession> set = sessions.get(id);
            if (set != null) {
                set.remove(session);
                if (set.isEmpty()) {
                    sessions.remove(id);
                }
            }
        }
    }

    private String who(WebSocketSession session) {
        Object u = session.getAttributes().get(AuthService.SESSION_KEY);
        return u instanceof AuthService.LoginUser lu ? lu.loginId() : null;
    }

    private void close(WebSocketSession s) {
        try {
            s.close(CloseStatus.POLICY_VIOLATION);
        } catch (Exception ignored) {
        }
    }

    /** 한 사람에게 */
    public void send(String loginId, String kind, String title, String body, String url) {
        push(sessions.get(loginId), kind, title, body, url);
    }

    /** 여러 사람에게 */
    public void send(List<String> loginIds, String kind, String title, String body, String url) {
        loginIds.forEach(id -> send(id, kind, title, body, url));
    }

    /** 지금 붙어 있는 모두에게 (공지) */
    public void broadcast(String kind, String title, String body, String url, String except) {
        sessions.forEach((id, set) -> {
            if (!id.equals(except)) {
                push(set, kind, title, body, url);
            }
        });
    }

    private void push(Set<WebSocketSession> set, String kind, String title, String body, String url) {
        if (set == null || set.isEmpty()) {
            return;
        }
        String text;
        try {
            text = json.writeValueAsString(Map.of(
                    "kind", kind, "title", title, "body", body == null ? "" : body,
                    "url", url == null ? "" : url,
                    "at", LocalDateTime.now().format(HM)));
        } catch (Exception e) {
            return;
        }
        for (WebSocketSession s : set) {
            try {
                if (s.isOpen()) {
                    synchronized (s) {
                        s.sendMessage(new TextMessage(text));
                    }
                }
            } catch (Exception e) {
                log.debug("알림을 못 보냈습니다: {}", e.getMessage());
            }
        }
    }

    /**
     * 알림 모양이 아닌 것을 그대로 보낸다. 대화가 쓴다.
     * 알림은 kind/title/body/url 로 정해져 있는데 대화는 방 번호·순번 같은 것이 더 필요하다.
     */
    public void sendData(List<String> loginIds, Map<String, Object> payload) {
        String text;
        try {
            text = json.writeValueAsString(payload);
        } catch (Exception e) {
            return;
        }
        for (String id : loginIds) {
            Set<WebSocketSession> set = sessions.get(id);
            if (set == null) {
                continue;
            }
            for (WebSocketSession s : set) {
                try {
                    if (s.isOpen()) {
                        synchronized (s) {
                            s.sendMessage(new TextMessage(text));
                        }
                    }
                } catch (Exception e) {
                    log.debug("대화를 못 보냈습니다: {}", e.getMessage());
                }
            }
        }
    }

    /** 지금 누가 붙어 있나 */
    public List<String> online() {
        return sessions.keySet().stream().sorted().toList();
    }
}
