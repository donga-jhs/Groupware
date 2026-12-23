package com.donga.gw.approval;

import com.donga.gw.common.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/approval/forms")
public class ApprovalForms {
    private final JdbcTemplate jdbc;
    private final AuthService auth;

    public ApprovalForms(JdbcTemplate jdbc, AuthService auth) {
        this.jdbc = jdbc;
        this.auth = auth;
    }

    @GetMapping
    public List<Form> list(HttpServletRequest request) {
        auth.require(request);
        return jdbc.query("select * from gw_approval_form order by category, name, id",
                (row, index) -> new Form(row.getLong("id"), row.getString("name"), row.getString("category"),
                        row.getString("description"), row.getString("body"), row.getBoolean("featured")));
    }

    @PostMapping
    public void save(@RequestBody Form form, HttpServletRequest request) {
        requireAdmin(request);
        String name = required(form.name(), 100);
        String category = required(form.category(), 60);
        String description = form.description() == null ? "" : form.description().strip();
        if (description.length() > 300) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "설명은 300자까지 입력하세요.");
        String body = form.body() == null ? "" : form.body();
        if (form.id() == null) {
            jdbc.update("insert into gw_approval_form(name, category, description, body, featured) values(?,?,?,?,?)",
                    name, category, description, body, form.featured());
        } else if (jdbc.update("update gw_approval_form set name=?, category=?, description=?, body=?, featured=? where id=?",
                name, category, description, body, form.featured(), form.id()) == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable long id, HttpServletRequest request) {
        requireAdmin(request);
        jdbc.update("delete from gw_approval_form where id=?", id);
    }

    String nameFor(Long id) {
        if (id == null) return "일반 기안";
        return jdbc.query("select name from gw_approval_form where id=?", (row, index) -> row.getString(1), id)
                .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "양식을 다시 선택하세요."));
    }

    private void requireAdmin(HttpServletRequest request) {
        if (!"ADMIN".equals(auth.require(request).roleCd())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    private String required(String value, int maxLength) {
        if (value == null || value.isBlank() || value.strip().length() > maxLength) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "양식명과 분류를 확인하세요.");
        }
        return value.strip();
    }

    public record Form(Long id, String name, String category, String description, String body, boolean featured) {}
}
