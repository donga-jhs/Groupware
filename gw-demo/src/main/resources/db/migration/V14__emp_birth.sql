-- 사원 생년월일 — 오늘의 운세가 사람마다 다르게 나오게 한다.
-- 스키마는 Flyway 로만 바꾼다 (ddl-auto = none).

alter table gw_emp add column birth_dt    date;
alter table gw_emp add column birth_time  varchar(5);    -- HH:mm. 모르면 비운다
alter table gw_emp add column calendar_cd char(1) default 'S';  -- S 양력 · L 음력
alter table gw_emp add column gender_cd   char(1);       -- M 남 · F 여

comment on column gw_emp.birth_dt    is '생년월일. 운세에 쓴다';
comment on column gw_emp.birth_time  is '태어난 시각. 비면 한낮(12:00)으로 본다';
comment on column gw_emp.calendar_cd is 'S 양력 · L 음력';

-- 데모 사원 8명. 실제 값이 아니라 보여 주려고 임의로 넣은 것이다.
-- 해·달·날·시각을 흩어 놓아 사람마다 다른 운세가 나오게 했다.
update gw_emp set birth_dt = date '1990-03-15', birth_time = '09:00', gender_cd = 'M' where login_id = 'hong';
update gw_emp set birth_dt = date '1975-11-02', birth_time = '14:30', gender_cd = 'M' where login_id = 'kim';
update gw_emp set birth_dt = date '1968-06-21', birth_time = '07:10', gender_cd = 'M' where login_id = 'choi';
update gw_emp set birth_dt = date '1983-09-08', birth_time = '21:40', gender_cd = 'F' where login_id = 'lee';
update gw_emp set birth_dt = date '1979-01-27', birth_time = null,    gender_cd = 'M' where login_id = 'park';
update gw_emp set birth_dt = date '1996-05-30', birth_time = '11:50', gender_cd = 'F' where login_id = 'jung';
update gw_emp set birth_dt = date '1992-08-12', birth_time = '18:05', gender_cd = 'F' where login_id = 'seo';
update gw_emp set birth_dt = date '1980-12-03', birth_time = '23:15', gender_cd = 'M' where login_id = 'admin';

-- park 은 시각을 비워 뒀다. 「시각을 몰라 한낮 기준」이 어떻게 보이는지 확인용이다.

update gw_emp set calendar_cd = 'S' where calendar_cd is null;
update gw_emp set gender_cd   = 'M' where gender_cd   is null;

-- 지어낸 값인지 표시. 화면에서 「임의로 넣은 값」이라고 알려 주는 데 쓴다
alter table gw_emp add column birth_made boolean not null default false;
comment on column gw_emp.birth_made is '서버가 임의로 채운 생년월일이면 true';
