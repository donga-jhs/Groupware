package com.donga.gw.message;

import com.donga.gw.common.Directory;
import com.donga.gw.common.auth.AuthService;
import com.donga.gw.notify.NotifyService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 쪽지.
 *
 * 한 통을 여러 명에게 보내면 읽음은 사람마다 다르다.
 * 그래서 쪽지(gw_message)와 받는 사람(gw_message_to)을 나눠 둔다.
 *
 * 지우기는 숨기기다. 받는 사람이 지워도 보낸 사람 보낸함에는 남아 있어야 한다.
 */
@RestController
@RequestMapping("/api/message")
public class MessageController {

    private final JdbcTemplate jdbc;
    private final AuthService auth;
    private final Directory directory;
    private final NotifyService notify;

    public MessageController(JdbcTemplate jdbc, AuthService auth,
                             Directory directory, NotifyService notify) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.directory = directory;
        this.notify = notify;
    }

    /** 받은 쪽지 */
    @GetMapping("/inbox")
    public List<Map<String, Object>> inbox(HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select m.msg_id, m.sender_id, m.title, m.sent_at,
                       t.read_yn, t.read_at
                  from gw_message_to t
                  join gw_message m on m.msg_id = t.msg_id
                 where t.receiver_id = ? and t.del_yn = 'N'
                 order by m.msg_id desc
                """, me.loginId());
        return rows.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>(r);
            m.put("who", directory.label(String.valueOf(r.get("sender_id"))));
            return m;
        }).toList();
    }

    /** 보낸 쪽지. 몇 명이 읽었는지 같이 센다 */
    @GetMapping("/sent")
    public List<Map<String, Object>> sent(HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select m.msg_id, m.title, m.sent_at,
                       (select count(*) from gw_message_to t where t.msg_id = m.msg_id) as to_cnt,
                       (select count(*) from gw_message_to t
                         where t.msg_id = m.msg_id and t.read_yn = 'Y') as read_cnt,
                       (select string_agg(t.receiver_id, ',' order by t.receiver_id)
                          from gw_message_to t where t.msg_id = m.msg_id) as receivers
                  from gw_message m
                 where m.sender_id = ? and m.del_yn = 'N'
                 order by m.msg_id desc
                """, me.loginId());
        return rows.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>(r);
            String ids = r.get("receivers") == null ? "" : String.valueOf(r.get("receivers"));
            m.put("who", ids.isBlank() ? "" :
                    java.util.Arrays.stream(ids.split(","))
                            .map(directory::label).reduce((a, b) -> a + ", " + b).orElse(""));
            return m;
        }).toList();
    }

    /** 안 읽은 쪽지 수. 왼쪽 메뉴에 띄운다 */
    @GetMapping("/unread")
    public Map<String, Object> unread(HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        Integer n = jdbc.queryForObject("""
                select count(*) from gw_message_to
                 where receiver_id = ? and read_yn = 'N' and del_yn = 'N'
                """, Integer.class, me.loginId());
        return Map.of("unread", n == null ? 0 : n);
    }

    /** 한 통 열기. 받는 사람이 열면 그 때 읽음이 된다 */
    @GetMapping("/{id}")
    @Transactional
    public Map<String, Object> one(@PathVariable Long id, HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);

        Map<String, Object> m = jdbc.queryForMap("""
                select m.msg_id, m.sender_id, m.title, coalesce(m.body,'') as body, m.sent_at
                  from gw_message m where m.msg_id = ?
                """, id);

        boolean mine = me.loginId().equals(m.get("sender_id"));
        // 먼저 읽음으로 바꾸고 나서 목록을 읽는다. 순서가 반대면 연 사람이 자기만 "안 읽음" 으로 보인다
        boolean toMe = jdbc.update("""
                update gw_message_to set read_yn = 'Y', read_at = now()
                 where msg_id = ? and receiver_id = ? and read_yn = 'N'
                """, id, me.loginId()) > 0;

        List<Map<String, Object>> tos = jdbc.queryForList("""
                select receiver_id, read_yn, read_at from gw_message_to
                 where msg_id = ? order by receiver_id
                """, id);

        if (!mine && !toMe
                && tos.stream().noneMatch(t -> me.loginId().equals(t.get("receiver_id")))) {
            throw new Denied("내게 오지 않은 쪽지입니다.");
        }

        Map<String, Object> out = new LinkedHashMap<>(m);
        out.put("sender_nm", directory.label(String.valueOf(m.get("sender_id"))));
        out.put("mine", mine);
        out.put("receivers", tos.stream().map(t -> {
            Map<String, Object> r = new LinkedHashMap<>(t);
            r.put("name", directory.label(String.valueOf(t.get("receiver_id"))));
            return r;
        }).toList());
        return out;
    }

    @PostMapping("/send")
    @Transactional
    public Map<String, Object> send(@RequestBody Map<String, Object> req, HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);

        String title = str(req, "title");
        if (title.isBlank()) {
            throw new Denied("제목을 비울 수 없습니다.");
        }
        @SuppressWarnings("unchecked")
        List<String> to = (List<String>) req.get("receivers");
        if (to == null || to.isEmpty()) {
            throw new Denied("받는 사람을 고르세요.");
        }

        Long id = jdbc.queryForObject("""
                insert into gw_message (sender_id, title, body) values (?, ?, ?) returning msg_id
                """, Long.class, me.loginId(), title, str(req, "body"));

        to.stream().distinct().forEach(r -> jdbc.update("""
                insert into gw_message_to (msg_id, receiver_id) values (?, ?)
                on conflict do nothing
                """, id, r));

        notify.send(to.stream().distinct().toList(), "쪽지", title,
                directory.label(me.loginId()) + " 님이 쪽지를 보냈습니다", "/msg");

        return Map.of("result", "ok", "msg_id", id);
    }

    /** 지우기는 숨기기. 내 쪽 목록에서만 사라진다 */
    @DeleteMapping("/{id}")
    @Transactional
    public Map<String, Object> hide(@PathVariable Long id,
                                    @RequestParam(defaultValue = "inbox") String box,
                                    HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        if ("sent".equals(box)) {
            jdbc.update("update gw_message set del_yn = 'Y' where msg_id = ? and sender_id = ?",
                    id, me.loginId());
        } else {
            jdbc.update("""
                    update gw_message_to set del_yn = 'Y'
                     where msg_id = ? and receiver_id = ?
                    """, id, me.loginId());
        }
        return Map.of("result", "ok");
    }

    public static class Denied extends RuntimeException {
        public Denied(String message) {
            super(message);
        }
    }

    @ExceptionHandler(Denied.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public Map<String, String> denied(Denied e) {
        return Map.of("message", e.getMessage());
    }

    @ExceptionHandler(AuthService.NotLoggedIn.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public Map<String, String> notLoggedIn(AuthService.NotLoggedIn e) {
        return Map.of("message", e.getMessage());
    }

    private static String str(Map<String, Object> m, String k) {
        Object v = m.get(k);
        return v == null ? "" : String.valueOf(v);
    }
}
