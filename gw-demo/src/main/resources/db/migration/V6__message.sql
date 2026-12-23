-- 쪽지
-- 스키마는 Flyway 로만 바꾼다 (ddl-auto = none).

create table gw_message (
    msg_id     bigserial    primary key,
    sender_id  varchar(50)  not null,
    title      varchar(300) not null,
    body       text,
    sent_at    timestamp    not null default now(),
    del_yn     char(1)      not null default 'N'   -- 보낸 사람이 보낸함에서 지움
);
comment on table gw_message is '쪽지 한 통';

-- 한 통을 여러 명에게 보내면 읽음은 사람마다 다르다. 그래서 받는 사람을 따로 둔다.
create table gw_message_to (
    msg_id       bigint       not null references gw_message(msg_id) on delete cascade,
    receiver_id  varchar(50)  not null,
    read_yn      char(1)      not null default 'N',
    read_at      timestamp,
    del_yn       char(1)      not null default 'N',   -- 받은 사람이 받은함에서 지움
    primary key (msg_id, receiver_id)
);
comment on table gw_message_to is '쪽지 받는 사람. 읽음은 여기';

create index ix_gw_msg_to_user on gw_message_to(receiver_id, del_yn, msg_id desc);
create index ix_gw_msg_sender  on gw_message(sender_id, msg_id desc);

-- 메뉴
insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no, api_pattern) values
  ('M017', '쪽지', null, '/msg', '✉', 17, '/api/message/**');

insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn) values
  ('USER',  'M017', 'Y', 'Y'),
  ('ADMIN', 'M017', 'Y', 'Y');
