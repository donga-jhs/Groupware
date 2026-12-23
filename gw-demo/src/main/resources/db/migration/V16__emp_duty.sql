-- 직책과 담당업무. 직급(title_nm)과는 다른 값이다.
--   직급  대리 · 과장 · 부장        — 호칭
--   직책  팀장 · 파트장 · 본부장    — 맡은 자리. 없는 사람이 더 많다
--   담당업무  일반업무 · 회계 · 인사 — 무슨 일을 하는 사람인지

alter table gw_emp add column duty_nm varchar(30);
alter table gw_emp add column job_nm  varchar(60);

comment on column gw_emp.duty_nm is '직책. 팀장·본부장 등, 없을 수 있다';
comment on column gw_emp.job_nm  is '담당업무';

update gw_emp set duty_nm = '본부장', job_nm = '경영 총괄'   where login_id = 'choi';
update gw_emp set duty_nm = '팀장',   job_nm = '전산 운영'   where login_id = 'kim';
update gw_emp set job_nm = '일반업무'                        where login_id in ('hong', 'jung');
update gw_emp set job_nm = '회계'                            where login_id = 'lee';
update gw_emp set job_nm = '총무'                            where login_id = 'park';
update gw_emp set job_nm = '광고 영업'                       where login_id = 'seo';
update gw_emp set job_nm = '시스템 관리'                     where login_id = 'admin';
