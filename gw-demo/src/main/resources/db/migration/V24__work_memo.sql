-- 업무일지 구조 바꾸기 — 「일 하나에 날짜별 기록이 쌓인다」
--
-- 전에는 날마다 한 줄씩 새로 적었다. 그러면 같은 일을 사흘 적으면 주간보고에 세 번 나오고,
-- 한 줄 제목만 남아 무엇을 했는지 알 수 없었다.
-- 이제 gw_work_log 는 「일」 한 건이고, 날마다 적는 것은 gw_work_memo 로 그 밑에 붙는다.

alter table gw_work_log rename column work_dt to started_dt;
alter table gw_work_log rename column content to title;
alter table gw_work_log add column done_dt date;

comment on column gw_work_log.started_dt is '이 일을 시작한 날';
comment on column gw_work_log.title      is '일 제목. 날마다 적는 내용은 gw_work_memo 에';
comment on column gw_work_log.done_dt    is '끝난 날. 주간보고에서 완료로 가르는 기준';

alter index ix_gw_work_log_emp_dt rename to ix_gw_work_log_emp_started;

update gw_work_log set done_dt = started_dt where state_cd = 'D' and done_dt is null;

create table gw_work_memo (
    memo_id    bigserial    primary key,
    log_id     bigint       not null references gw_work_log(log_id) on delete cascade,
    memo_dt    date         not null,
    content    varchar(500) not null,
    src_nm     varchar(20),             -- 결재 · 일정 · 게시판에서 끌어온 것이면 그 이름
    created_at timestamp    not null default now()
);
comment on table  gw_work_memo        is '업무일지 — 그 일로 그날 한 것';
comment on column gw_work_memo.src_nm is '끌어온 곳. 직접 적었으면 비어 있다';

create index ix_gw_work_memo_log on gw_work_memo(log_id, memo_dt);
create index ix_gw_work_memo_dt  on gw_work_memo(memo_dt);

-- 이미 들어 있던 줄은 제목이자 그날의 기록이었다. 기록으로도 한 줄씩 넣어 준다.
insert into gw_work_memo (log_id, memo_dt, content)
select log_id, started_dt, title from gw_work_log;
