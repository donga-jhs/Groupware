-- 일정 세 가지 보강
--   1. 반복 일정   : 같은 rep_id 를 가진 줄이 한 묶음이다
--   2. 참여자      : 「이 일정에 참석한다」 — 사람과 그 대답
--   3. 알림 시각   : 몇 분 전에 알릴지 일정마다 고른다
--
-- 반복은 규칙만 두고 읽을 때 펼치지 않고, 저장할 때 줄을 실제로 만든다.
-- 그래야 한 회차만 옮기거나 지우는 일이 그냥 된다.

alter table gw_schedule
  add column remind_min int,
  add column rep_id     bigint,
  add column rep_fg     varchar(1),
  add column rep_until  date;

comment on column gw_schedule.remind_min is '몇 분 전에 알릴지. null 이면 알리지 않는다';
comment on column gw_schedule.rep_id     is '반복 묶음. 묶음의 첫 줄 sched_id 를 쓴다';
comment on column gw_schedule.rep_fg     is 'D 매일 · W 매주 · M 매월';
comment on column gw_schedule.rep_until  is '반복이 끝나는 날(그날 포함)';

create index ix_gw_sched_rep on gw_schedule(rep_id) where rep_id is not null;

-- 전에 있던 줄은 지금까지의 동작(10분 전 알림)을 그대로 유지한다
update gw_schedule set remind_min = 10 where remind_min is null;

create table gw_schedule_att (
    sched_id   bigint      not null references gw_schedule(sched_id) on delete cascade,
    login_id   varchar(50) not null,
    reply_cd   varchar(1)  not null default 'W',
    replied_at timestamp,
    primary key (sched_id, login_id)
);
comment on table  gw_schedule_att is '일정 참여자';
comment on column gw_schedule_att.reply_cd is 'W 대기 · Y 참석 · N 불참';

create index ix_gw_sched_att_user on gw_schedule_att(login_id);
