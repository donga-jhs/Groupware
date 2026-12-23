-- 메신저 (대화)
-- 스키마는 Flyway 로만 바꾼다 (ddl-auto = none).

-- ─────────────────────────── 대화방
create table gw_room (
    room_id     bigserial    primary key,
    room_nm     varchar(200),                       -- 그룹방 이름. 1:1 은 비운다
    room_tp     char(1)      not null default 'O',  -- O 1:1 · G 그룹
    created_by  varchar(50)  not null,
    created_at  timestamp    not null default now(),
    -- 방 목록을 그릴 때마다 말 테이블을 뒤지지 않도록 마지막 상태를 방에 들고 있는다
    last_seq    integer      not null default 0,
    last_text   varchar(300),
    last_by     varchar(50),
    last_at     timestamp
);
comment on table gw_room is '대화방';
comment on column gw_room.last_seq is '이 방의 마지막 말 순번. 안 읽은 수는 이 값에서 뺀다';

-- ─────────────────────────── 방에 든 사람
create table gw_room_member (
    room_id     bigint       not null references gw_room(room_id) on delete cascade,
    user_id     varchar(50)  not null,
    read_seq    integer      not null default 0,    -- 내가 어디까지 읽었나
    joined_at   timestamp    not null default now(),
    primary key (room_id, user_id)
);
comment on table gw_room_member is '대화방 사람. 읽은 자리는 여기';
comment on column gw_room_member.read_seq is '안 읽은 수 = gw_room.last_seq - read_seq. 따로 세지 않는다';

create index ix_gw_room_member_user on gw_room_member(user_id);

-- ─────────────────────────── 말
create table gw_chat (
    room_id     bigint       not null references gw_room(room_id) on delete cascade,
    seq         integer      not null,              -- 방 안에서만 1,2,3…
    sender_id   varchar(50)  not null,
    content     text         not null,
    sent_at     timestamp    not null default now(),
    primary key (room_id, seq)
);
comment on table gw_chat is '대화 한 마디';

-- 메뉴
insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no, api_pattern) values
  ('M018', '대화', null, '/chat', '💬', 18, '/api/chat/**');

insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn) values
  ('USER',  'M018', 'Y', 'Y'),
  ('ADMIN', 'M018', 'Y', 'Y');
