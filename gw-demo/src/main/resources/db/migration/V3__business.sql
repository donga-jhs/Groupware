-- 업무 테이블. 엔티티와 1:1 로 맞춘다.
-- 스키마는 Flyway 로만 바꾼다 (ddl-auto = none).

-- ─────────────────────────── 게시판
create table gw_post (
    id           bigserial    primary key,
    title        varchar(300) not null,
    body         text,
    writer       varchar(50)  not null,
    written_at   timestamp    not null default now(),
    notice       boolean      not null default false,
    hits         integer      not null default 0
);
comment on table gw_post is '게시글 · 공지';
comment on column gw_post.body is 'TipTap 이 만든 HTML';

create index ix_gw_post_notice on gw_post(notice desc, id desc);

-- ─────────────────────────── 결재 참조자
-- 참조자는 Flowable 의 태스크가 아니다. 태스크로 두면 참조자가 열어보기 전까지
-- 결재가 끝나지 않는다. 그래서 우리 테이블에 따로 둔다.
create table gw_approval_reference (
    id                  bigserial   primary key,
    process_instance_id varchar(64) not null,
    user_id             varchar(50) not null,
    read                boolean     not null default false,
    read_at             timestamp
);
comment on table gw_approval_reference is '결재 참조자 (엔진 밖)';

create index ix_gw_appr_ref_user on gw_approval_reference(user_id, id desc);
create index ix_gw_appr_ref_pid  on gw_approval_reference(process_instance_id);

-- ─────────────────────────── 문서함
create table gw_doc (
    doc_id       varchar(40)  primary key,
    doc_nm       varchar(300) not null,
    ext          varchar(10),
    file_path    varchar(500) not null,
    file_size    bigint       not null default 0,
    owner_id     varchar(50)  not null,
    created_at   timestamp    not null default now(),
    updated_at   timestamp
);
comment on table gw_doc is '문서함. 파일은 디스크, 목록은 여기';

-- ─────────────────────────── 예약 (회의실 · 차량)
create table gw_booking (
    booking_id   bigserial    primary key,
    resource_cd  varchar(30)  not null,      -- gw_code 의 ROOM 그룹
    title        varchar(200) not null,
    start_at     timestamp    not null,
    end_at       timestamp    not null,
    booker_id    varchar(50)  not null,
    created_at   timestamp    not null default now()
);
comment on table gw_booking is '회의실 · 차량 예약';

create index ix_gw_booking_res on gw_booking(resource_cd, start_at);
