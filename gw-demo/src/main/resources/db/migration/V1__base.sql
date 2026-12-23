-- 그룹웨어 기반 테이블
-- PostgreSQL 16. 따옴표 없는 식별자는 소문자로 접힌다 — DDL·SQL 모두 따옴표를 쓰지 않는다.

-- ─────────────────────────── 부서
create table gw_dept (
    dept_cd      varchar(20)  primary key,
    dept_nm      varchar(100) not null,
    up_dept_cd   varchar(20),
    sort_no      integer      not null default 0,
    use_yn       char(1)      not null default 'Y',
    created_at   timestamp    not null default now()
);
comment on table gw_dept is '부서';

-- ─────────────────────────── 사원 (= 로그인 사용자)
create table gw_emp (
    emp_no       varchar(20)  primary key,
    login_id     varchar(50)  not null unique,
    emp_nm       varchar(50)  not null,
    dept_cd      varchar(20)  references gw_dept(dept_cd),
    title_nm     varchar(30),
    email        varchar(120),
    mobile       varchar(30),
    password     varchar(100) not null,
    role_cd      varchar(20)  not null default 'USER',   -- USER / ADMIN
    retire_yn    char(1)      not null default 'N',
    created_at   timestamp    not null default now(),
    updated_at   timestamp
);
comment on table gw_emp is '사원 · 로그인 사용자';
comment on column gw_emp.password is 'BCrypt 해시. 평문 저장 금지';

create index ix_gw_emp_dept on gw_emp(dept_cd);

-- ─────────────────────────── 메뉴
create table gw_menu (
    menu_cd      varchar(20)  primary key,
    menu_nm      varchar(60)  not null,
    up_menu_cd   varchar(20),
    url          varchar(200),
    icon         varchar(20),
    sort_no      integer      not null default 0,
    use_yn       char(1)      not null default 'Y'
);
comment on table gw_menu is '메뉴';

-- ─────────────────────────── 역할별 메뉴 권한
create table gw_menu_auth (
    role_cd      varchar(20)  not null,
    menu_cd      varchar(20)  not null references gw_menu(menu_cd),
    read_yn      char(1)      not null default 'Y',
    write_yn     char(1)      not null default 'N',
    primary key (role_cd, menu_cd)
);
comment on table gw_menu_auth is '역할별 메뉴 권한';

-- ─────────────────────────── 공통코드
create table gw_code_group (
    group_cd     varchar(30)  primary key,
    group_nm     varchar(100) not null,
    use_yn       char(1)      not null default 'Y'
);

create table gw_code (
    group_cd     varchar(30)  not null references gw_code_group(group_cd),
    code_cd      varchar(30)  not null,
    code_nm      varchar(100) not null,
    sort_no      integer      not null default 0,
    use_yn       char(1)      not null default 'Y',
    etc1         varchar(100),
    primary key (group_cd, code_cd)
);
comment on table gw_code is '공통코드';

-- ─────────────────────────── 접속 이력 (감사)
create table gw_login_hist (
    hist_id      bigserial    primary key,
    login_id     varchar(50)  not null,
    result_cd    varchar(20)  not null,     -- OK / FAIL
    ip           varchar(50),
    logged_at    timestamp    not null default now()
);
comment on table gw_login_hist is '로그인 이력';

create index ix_gw_login_hist_id on gw_login_hist(login_id, logged_at desc);
