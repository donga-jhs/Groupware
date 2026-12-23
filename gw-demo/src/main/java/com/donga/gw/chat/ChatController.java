package com.donga.gw.chat;

import com.donga.gw.common.Directory;
import com.donga.gw.common.auth.AuthService;
import com.donga.gw.notify.NotifyService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 대화 (메신저).
 *
 * 안 읽은 수는 세어서 저장하지 않는다. <b>방의 마지막 순번 − 내가 읽은 순번</b>이다.
 * 따로 세면 창을 여러 개 열거나 서버가 잠깐 끊겼을 때 반드시 어긋난다.
 *
 * 말을 <b>보내는 길은 평범한 HTTP</b>, <b>받는 길만 WebSocket</b>이다.
 * 보내기까지 소켓으로 하면 로그인 확인·트랜잭션을 그 위에 다시 만들어야 한다.
 * 슬랙도 같은 방식이다.
 */
@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");

    private final JdbcTemplate jdbc;
    private final AuthService auth;
    private final Directory directory;
    private final NotifyService notify;

    public ChatController(JdbcTemplate jdbc, AuthService auth,
                          Directory directory, NotifyService notify) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.directory = directory;
        this.notify = notify;
    }

    // ───────────────────────────────── 방

    /** 내 대화방. 안 읽은 수까지 */
    @GetMapping("/rooms")
    public List<Map<String, Object>> rooms(HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                select r.room_id, r.room_nm, r.room_tp, r.last_seq, r.last_text, r.last_by, r.last_at,
                       m.read_seq, (r.last_seq - m.read_seq) as unread,
                       (select count(*) from gw_room_member x where x.room_id = r.room_id) as member_cnt,
                       (select string_agg(x.user_id, ',' order by x.user_id)
                          from gw_room_member x where x.room_id = r.room_id) as members
                  from gw_room_member m
                  join gw_room r on r.room_id = m.room_id
                 where m.user_id = ?
                 order by coalesce(r.last_at, r.created_at) desc
                """, me.loginId());

        return rows.stream().map(r -> view(r, me.loginId())).toList();
    }

    /** 왼쪽 메뉴에 띄울 전체 안 읽은 수 */
    @GetMapping("/unread")
    public Map<String, Object> unread(HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        Integer n = jdbc.queryForObject("""
                select coalesce(sum(r.last_seq - m.read_seq), 0)
                  from gw_room_member m join gw_room r on r.room_id = m.room_id
                 where m.user_id = ?
                """, Integer.class, me.loginId());
        return Map.of("unread", n == null ? 0 : n);
    }

    /**
     * 방 열기. 1:1 은 <b>두 사람 짝으로 하나만</b> 둔다.
     * 들어갈 때 있으면 그 방을 열고 없을 때만 만든다 — 아니면 같은 사람과의 방이 계속 늘어난다.
     */
    @PostMapping("/rooms")
    @Transactional
    public Map<String, Object> openRoom(@RequestBody Map<String, Object> req, HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);

        @SuppressWarnings("unchecked")
        List<String> picked = (List<String>) req.get("members");
        if (picked == null || picked.isEmpty()) {
            throw new Denied("대화할 사람을 고르세요.");
        }
        List<String> members = java.util.stream.Stream
                .concat(picked.stream(), java.util.stream.Stream.of(me.loginId()))
                .distinct().sorted().toList();
        if (members.size() < 2) {
            throw new Denied("자기 자신과는 대화할 수 없습니다.");
        }

        boolean one = members.size() == 2;
        if (one) {
            List<Long> found = jdbc.queryForList("""
                    select r.room_id from gw_room r
                     where r.room_tp = 'O'
                       and (select count(*) from gw_room_member m where m.room_id = r.room_id) = 2
                       and (select count(*) from gw_room_member m
                             where m.room_id = r.room_id and m.user_id in (?, ?)) = 2
                     limit 1
                    """, Long.class, members.get(0), members.get(1));
            if (!found.isEmpty()) {
                return Map.of("room_id", found.get(0), "created", false);
            }
        }

        String name = str(req, "room_nm");
        Long roomId = jdbc.queryForObject("""
                insert into gw_room (room_nm, room_tp, created_by) values (nullif(?, ''), ?, ?)
                returning room_id
                """, Long.class, one ? "" : name, one ? "O" : "G", me.loginId());

        members.forEach(u -> jdbc.update(
                "insert into gw_room_member (room_id, user_id) values (?, ?)", roomId, u));

        return Map.of("room_id", roomId, "created", true);
    }

    /** 방에 사람 더 넣기 */
    @PostMapping("/rooms/{roomId}/members")
    @Transactional
    public Map<String, Object> addMembers(@PathVariable Long roomId,
                                          @RequestBody Map<String, Object> req,
                                          HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        mustBeMember(roomId, me.loginId());

        @SuppressWarnings("unchecked")
        List<String> add = (List<String>) req.get("members");
        if (add == null || add.isEmpty()) {
            throw new Denied("넣을 사람을 고르세요.");
        }

        // 1:1 방에 사람을 넣으면 그 순간부터 그룹방이다
        jdbc.update("update gw_room set room_tp = 'G' where room_id = ? and room_tp = 'O'", roomId);

        int seq = jdbc.queryForObject(
                "select last_seq from gw_room where room_id = ?", Integer.class, roomId);
        add.stream().distinct().forEach(u -> jdbc.update("""
                insert into gw_room_member (room_id, user_id, read_seq) values (?, ?, ?)
                on conflict do nothing
                """, roomId, u, seq));

        String names = add.stream().distinct().map(directory::label)
                .reduce((a, b) -> a + ", " + b).orElse("");
        say(roomId, "SYSTEM", directory.label(me.loginId()) + " 님이 " + names + " 님을 넣었습니다");
        return Map.of("result", "ok");
    }

    /** 방 나가기. 남은 사람끼리는 그대로 이어진다 */
    @DeleteMapping("/rooms/{roomId}")
    @Transactional
    public Map<String, Object> leave(@PathVariable Long roomId, HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        mustBeMember(roomId, me.loginId());

        jdbc.update("delete from gw_room_member where room_id = ? and user_id = ?",
                roomId, me.loginId());

        Integer left = jdbc.queryForObject(
                "select count(*) from gw_room_member where room_id = ?", Integer.class, roomId);
        if (left != null && left == 0) {
            jdbc.update("delete from gw_room where room_id = ?", roomId);   // 말도 같이 지워진다
            return Map.of("result", "ok", "removed", true);
        }
        say(roomId, "SYSTEM", directory.label(me.loginId()) + " 님이 나갔습니다");
        return Map.of("result", "ok", "removed", false);
    }

    // ───────────────────────────────── 말

    /** 말 가져오기. 최근 것부터 한 묶음씩 */
    @GetMapping("/rooms/{roomId}/messages")
    public Map<String, Object> messages(@PathVariable Long roomId,
                                        @RequestParam(defaultValue = "0") int before,
                                        @RequestParam(defaultValue = "50") int size,
                                        HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        mustBeMember(roomId, me.loginId());

        List<Map<String, Object>> rows = jdbc.queryForList("""
                select seq, sender_id, content, sent_at from gw_chat
                 where room_id = ? and (? = 0 or seq < ?)
                 order by seq desc limit ?
                """, roomId, before, before, Math.min(size, 200));

        List<Map<String, Object>> out = rows.stream()
                .sorted((a, b) -> (int) a.get("seq") - (int) b.get("seq"))
                .map(r -> {
                    Map<String, Object> m = new LinkedHashMap<>(r);
                    String who = String.valueOf(r.get("sender_id"));
                    m.put("sender_nm", "SYSTEM".equals(who) ? "" : directory.label(who));
                    m.put("mine", me.loginId().equals(who));
                    m.put("at", ((java.sql.Timestamp) r.get("sent_at")).toLocalDateTime().format(HM));
                    return m;
                }).toList();

        Map<String, Object> room = jdbc.queryForMap("""
                select r.room_id, r.room_nm, r.room_tp, r.last_seq,
                       (select string_agg(x.user_id, ',' order by x.user_id)
                          from gw_room_member x where x.room_id = r.room_id) as members
                  from gw_room r where r.room_id = ?
                """, roomId);

        Integer readSeq = jdbc.queryForObject(
                "select read_seq from gw_room_member where room_id = ? and user_id = ?",
                Integer.class, roomId, me.loginId());

        return Map.of("room", view(room, me.loginId()),
                "read_seq", readSeq == null ? 0 : readSeq,
                "messages", out);
    }

    @PostMapping("/rooms/{roomId}/send")
    @Transactional
    public Map<String, Object> send(@PathVariable Long roomId,
                                    @RequestBody Map<String, Object> req,
                                    HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        mustBeMember(roomId, me.loginId());

        String text = str(req, "content").trim();
        if (text.isEmpty()) {
            throw new Denied("보낼 말이 없습니다.");
        }
        int seq = say(roomId, me.loginId(), text);

        // 보낸 사람은 그 자리에서 읽은 것으로
        jdbc.update("update gw_room_member set read_seq = ? where room_id = ? and user_id = ?",
                seq, roomId, me.loginId());

        return Map.of("result", "ok", "seq", seq);
    }

    /** 여기까지 읽었다고 적는다 */
    @PostMapping("/rooms/{roomId}/read")
    @Transactional
    public Map<String, Object> read(@PathVariable Long roomId,
                                    @RequestBody(required = false) Map<String, Object> req,
                                    HttpServletRequest http) {
        AuthService.LoginUser me = auth.require(http);
        mustBeMember(roomId, me.loginId());

        // 준 값이 없으면 방의 마지막까지 읽은 것으로. 뒤로 가지는 않는다
        jdbc.update("""
                update gw_room_member m set read_seq = greatest(m.read_seq,
                        case when ? > 0 then ? else (select last_seq from gw_room where room_id = ?) end)
                 where m.room_id = ? and m.user_id = ?
                """, num(req, "seq"), num(req, "seq"), roomId, roomId, me.loginId());
        return Map.of("result", "ok");
    }

    // ───────────────────────────────── 속

    /** 말 한 마디를 넣고 방에 든 사람에게 밀어 준다 */
    private int say(Long roomId, String sender, String text) {
        // 방 줄을 잠그고 순번을 하나 올린다. 두 사람이 동시에 보내도 번호가 겹치지 않는다
        Integer seq = jdbc.queryForObject("""
                update gw_room set last_seq = last_seq + 1, last_text = left(?, 300),
                       last_by = ?, last_at = now()
                 where room_id = ? returning last_seq
                """, Integer.class, text, sender, roomId);

        jdbc.update("insert into gw_chat (room_id, seq, sender_id, content) values (?, ?, ?, ?)",
                roomId, seq, sender, text);

        List<String> members = jdbc.queryForList(
                "select user_id from gw_room_member where room_id = ?", String.class, roomId);

        Map<String, Object> push = new LinkedHashMap<>();
        push.put("kind", "대화");
        push.put("room_id", roomId);
        push.put("seq", seq);
        push.put("sender_id", sender);
        push.put("sender_nm", "SYSTEM".equals(sender) ? "" : directory.label(sender));
        push.put("content", text);
        push.put("at", LocalDateTime.now().format(HM));
        push.put("title", roomTitle(roomId, sender));
        push.put("body", ("SYSTEM".equals(sender) ? "" : directory.label(sender) + ": ") + text);
        push.put("url", "/chat");
        notify.sendData(members, push);

        return seq;
    }

    /** 알림에 띄울 방 이름 */
    private String roomTitle(Long roomId, String sender) {
        Map<String, Object> r = jdbc.queryForMap(
                "select room_nm, room_tp from gw_room where room_id = ?", roomId);
        if ("G".equals(r.get("room_tp"))) {
            Object nm = r.get("room_nm");
            return nm == null || String.valueOf(nm).isBlank() ? "그룹 대화" : String.valueOf(nm);
        }
        return "SYSTEM".equals(sender) ? "대화" : directory.label(sender);
    }

    /**
     * 화면에 줄 방 한 줄.
     * 1:1 방은 이름이 없다. 상대방 이름으로 보여 준다 — 사람마다 다르게 보인다.
     */
    private Map<String, Object> view(Map<String, Object> r, String meId) {
        Map<String, Object> m = new LinkedHashMap<>(r);
        String ids = r.get("members") == null ? "" : String.valueOf(r.get("members"));
        List<String> others = java.util.Arrays.stream(ids.split(","))
                .filter(s -> !s.isBlank() && !s.equals(meId)).toList();

        boolean group = "G".equals(r.get("room_tp"));
        String nm = r.get("room_nm") == null ? "" : String.valueOf(r.get("room_nm"));
        if (!group) {
            nm = others.isEmpty() ? "나와의 대화" : directory.label(others.get(0));
        } else if (nm.isBlank()) {
            nm = others.stream().map(directory::label).limit(3)
                    .reduce((a, b) -> a + ", " + b).orElse("그룹 대화");
        }

        m.put("name", nm);
        m.put("others", others.stream().map(directory::label).toList());
        m.put("member_ids", others);
        if (r.get("last_by") != null) {
            m.put("last_by_nm", directory.label(String.valueOf(r.get("last_by"))));
        }
        if (r.get("last_at") instanceof java.sql.Timestamp ts) {
            m.put("last_hm", ts.toLocalDateTime().format(HM));
        }
        return m;
    }

    private void mustBeMember(Long roomId, String userId) {
        Integer n = jdbc.queryForObject(
                "select count(*) from gw_room_member where room_id = ? and user_id = ?",
                Integer.class, roomId, userId);
        if (n == null || n == 0) {
            throw new Denied("이 대화방에 들어 있지 않습니다.");
        }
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
        Object v = m == null ? null : m.get(k);
        return v == null ? "" : String.valueOf(v);
    }

    private static int num(Map<String, Object> m, String k) {
        Object v = m == null ? null : m.get(k);
        if (v instanceof Number n) {
            return n.intValue();
        }
        try {
            return Integer.parseInt(String.valueOf(v));
        } catch (RuntimeException e) {
            return 0;
        }
    }
}
