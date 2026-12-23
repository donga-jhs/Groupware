CREATE TABLE gw_schedule_group_member (
    group_id BIGINT NOT NULL REFERENCES gw_schedule_group(group_id) ON DELETE CASCADE,
    login_id VARCHAR(100) NOT NULL,
    can_view BOOLEAN NOT NULL,
    PRIMARY KEY (group_id, login_id)
);
ALTER TABLE gw_schedule ADD COLUMN event_color VARCHAR(7);
