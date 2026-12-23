-- 정기 작업
-- 스키마는 Flyway 로만 바꾼다 (ddl-auto = none).

-- 같은 예약·일정을 두 번 알리지 않도록 「알렸다」를 적어 둔다.
-- 메모리에만 들고 있으면 서버를 다시 띄울 때마다 또 알린다.
alter table gw_booking  add column remind_at timestamp;
alter table gw_schedule add column remind_at timestamp;

comment on column gw_booking.remind_at  is '시작 전 알림을 보낸 시각. 비어 있으면 아직 안 보냈다';
comment on column gw_schedule.remind_at is '시작 전 알림을 보낸 시각. 비어 있으면 아직 안 보냈다';

-- 언제 무엇이 돌았는지. 「왜 알림이 안 왔지」를 여기서 본다
create table gw_job_log (
    log_id     bigserial    primary key,
    job_nm     varchar(60)  not null,
    started_at timestamp    not null default now(),
    ms         integer      not null default 0,
    result_cd  varchar(20)  not null,          -- OK / FAIL
    detail     varchar(500)
);
comment on table gw_job_log is '정기 작업 실행 이력';

create index ix_gw_job_log on gw_job_log(job_nm, log_id desc);

-- 메뉴
insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no, api_pattern) values
  ('M940', '정기 작업', 'M900', '/admin/job', '⏱', 94, '/api/admin/job/**');

insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn) values
  ('ADMIN', 'M940', 'Y', 'Y');
