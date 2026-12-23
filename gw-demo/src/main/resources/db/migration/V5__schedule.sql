-- 일정 (FullCalendar 화면)
-- 스키마는 Flyway 로만 바꾼다 (ddl-auto = none).

create table gw_schedule (
    sched_id     bigserial    primary key,
    title        varchar(200) not null,
    start_at     timestamp    not null,
    end_at       timestamp    not null,
    all_day      boolean      not null default false,
    kind_cd      varchar(20)  not null default 'P',   -- gw_code SCHED_KIND
    owner_id     varchar(50)  not null,               -- 만든 사람
    dept_cd      varchar(20),                         -- 부서 일정이면 그 부서
    place        varchar(200),
    content      text,
    created_at   timestamp    not null default now(),
    updated_at   timestamp
);
comment on table gw_schedule is '일정';
comment on column gw_schedule.kind_cd is 'P 개인 · D 부서 · C 전사';

create index ix_gw_sched_range on gw_schedule(start_at, end_at);
create index ix_gw_sched_owner on gw_schedule(owner_id, start_at);

-- 일정 종류 공통코드
insert into gw_code_group (group_cd, group_nm, remark) values
  ('SCHED_KIND', '일정 종류', '개인 · 부서 · 전사');

insert into gw_code (group_cd, code_cd, code_nm, sort_no, etc1) values
  ('SCHED_KIND', 'P', '개인 일정', 1, '#1b4ea8'),
  ('SCHED_KIND', 'D', '부서 일정', 2, '#12663a'),
  ('SCHED_KIND', 'C', '전사 일정', 3, '#b1342c');

-- 메뉴
insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no, api_pattern) values
  ('M016', '일정', null, '/cal', '▦', 16, '/api/schedule/**');

insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn) values
  ('USER',  'M016', 'Y', 'Y'),
  ('ADMIN', 'M016', 'Y', 'Y');
