-- 업무관리 — 업무일지와 주간보고.
--
-- 핵심은 「한 번 적은 것을 다시 안 적는 것」이다.
-- 평일에 일지를 한 줄씩 적으면, 금요일 주간보고는 그 주 일지로 채워져 있다.
-- 그래서 주간보고를 따로 저장하되, 안 적었으면 일지에서 만들어 보여 준다.

create table gw_work_log (
    log_id      bigserial    primary key,
    emp_no      varchar(20)  not null references gw_emp(emp_no),  -- 이 일을 하는 사람
    work_dt     date         not null,
    content     varchar(500) not null,
    state_cd    char(1)      not null default 'T',   -- T 할 일 · I 하는 중 · D 끝남
    due_dt      date,
    from_emp_no varchar(20)  references gw_emp(emp_no),  -- 남이 걸어 준 일이면 그 사람
    created_at  timestamp    not null default now(),
    updated_at  timestamp
);
comment on table  gw_work_log            is '업무일지 한 줄. 업무 현황판의 카드이기도 하다';
comment on column gw_work_log.emp_no     is '담당자. 남의 일지에 걸면 그 사람 사번이 들어간다';
comment on column gw_work_log.state_cd   is 'T 할 일 · I 하는 중 · D 끝남';
comment on column gw_work_log.from_emp_no is '일을 건 사람. 내가 적은 내 일이면 비어 있다';

create index ix_gw_work_log_emp_dt on gw_work_log(emp_no, work_dt);

create table gw_week_report (
    report_id    bigserial    primary key,
    emp_no       varchar(20)  not null references gw_emp(emp_no),
    week_start   date         not null,            -- 그 주 월요일
    done_txt     text,
    plan_txt     text,
    note_txt     text,
    submit_yn    char(1)      not null default 'N',
    submitted_at timestamp,
    created_at   timestamp    not null default now(),
    updated_at   timestamp,
    constraint uq_gw_week_report unique (emp_no, week_start)
);
comment on table  gw_week_report           is '주간보고. 없으면 그 주 일지로 초안을 만들어 보여 준다';
comment on column gw_week_report.week_start is '그 주 월요일';

-- ─────────────────────────── 메뉴
insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no, api_pattern) values
  ('M200', '업무관리', null, '/work', '☑', 65, '/api/work/**');

insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn) values
  ('USER',  'M200', 'Y', 'Y'),
  ('ADMIN', 'M200', 'Y', 'Y');
