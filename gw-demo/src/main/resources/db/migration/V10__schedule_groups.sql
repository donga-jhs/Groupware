CREATE TABLE gw_schedule_group (
    group_id BIGSERIAL PRIMARY KEY,
    owner_id VARCHAR(100) NOT NULL,
    group_name VARCHAR(40) NOT NULL,
    UNIQUE (owner_id, group_name)
);
ALTER TABLE gw_schedule ADD COLUMN group_id BIGINT REFERENCES gw_schedule_group(group_id);
