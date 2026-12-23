package com.donga.gw.notify;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notify")
public class NotifyController {

    private final NotifyService notify;

    public NotifyController(NotifyService notify) {
        this.notify = notify;
    }

    /** 지금 들어와 있는 사람 */
    @GetMapping("/online")
    public Map<String, List<String>> online() {
        return Map.of("online", notify.online());
    }
}
