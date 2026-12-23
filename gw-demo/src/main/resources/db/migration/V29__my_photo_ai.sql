-- 내 정보 — 프로필 사진과 AI 연결 키.

-- ─────────────────────────── 프로필 사진
-- 사진은 사람마다 한 장이다. 첨부처럼 파일 표를 따로 두지 않고 사원에 붙인다.
create table gw_emp_photo (
    emp_no       varchar(20) primary key references gw_emp(emp_no) on delete cascade,
    content      bytea       not null,
    content_type varchar(60) not null,
    updated_at   timestamp   not null default now()
);
comment on table gw_emp_photo is '프로필 사진. 서버에서 256x256 으로 줄여 저장한다';

-- ─────────────────────────── AI 연결
-- 사람마다 업체별로 키를 하나씩 둔다. 키는 돈이 나가는 자격증명이라 암호화해 둔다.
create table gw_ai_key (
    emp_no     varchar(20) not null references gw_emp(emp_no) on delete cascade,
    provider   varchar(20) not null,              -- chatgpt · gemini · claude
    api_key    text        not null,              -- 암호문
    updated_at timestamp   not null default now(),
    constraint pk_gw_ai_key primary key (emp_no, provider)
);
comment on table  gw_ai_key          is '사람별 AI 업체 키. 화면으로는 끝 네 자리만 돌려준다';
comment on column gw_ai_key.api_key  is '암호문. 평문 저장 금지';
comment on column gw_ai_key.provider is 'chatgpt · gemini · claude';
