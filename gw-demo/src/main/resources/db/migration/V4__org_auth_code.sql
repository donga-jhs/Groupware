-- 3~6 단계. 조직 · 권한 · 공통코드 · 화면 메뉴
-- 스키마는 Flyway 로만 바꾼다 (ddl-auto = none).

-- ─────────────────────────── 역할
create table gw_role (
    role_cd   varchar(20)  primary key,
    role_nm   varchar(60)  not null,
    sort_no   integer      not null default 0
);
comment on table gw_role is '역할. 메뉴 권한을 이 단위로 준다';

insert into gw_role (role_cd, role_nm, sort_no) values
  ('USER',  '일반 사용자', 1),
  ('ADMIN', '시스템 관리자', 2);

-- ─────────────────────────── 메뉴에 API 경로를 붙인다
-- 메뉴 권한이 화면에서만 걸리면 주소를 직접 치는 것을 못 막는다.
-- 메뉴마다 담당 API 경로를 적어 두고, 서버가 요청마다 이 표를 본다.
alter table gw_menu add column api_pattern varchar(200);
comment on column gw_menu.api_pattern is '이 메뉴가 책임지는 API 경로. 서버 권한 검사의 기준';

update gw_menu set api_pattern = '/api/approval/draft' where menu_cd = 'M020';
update gw_menu set api_pattern = '/api/approval/**'    where menu_cd = 'M030';
update gw_menu set api_pattern = '/api/doc/**'         where menu_cd = 'M040';
update gw_menu set api_pattern = '/api/board/**'       where menu_cd = 'M050';
update gw_menu set api_pattern = '/api/booking/**'     where menu_cd = 'M060';
update gw_menu set api_pattern = '/api/doc/search'      where menu_cd = 'M070';

-- 조직도
insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no, api_pattern) values
  ('M015', '조직도', null, '/org', '⚭', 15, '/api/org/**');

-- 시스템 관리 하위
update gw_menu set url = null where menu_cd = 'M900';
insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no, api_pattern) values
  ('M910', '메뉴 · 권한 관리', 'M900', '/admin/menu', '≡', 91, '/api/admin/menu/**'),
  ('M920', '공통코드 관리',    'M900', '/admin/code', '#', 92, '/api/admin/code/**'),
  ('M930', '사용자 관리',      'M900', '/admin/user', '☗', 93, '/api/admin/user/**');

-- 일반 사용자는 새 조직도만, 관리자는 전부
insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn) values
  ('USER',  'M015', 'Y', 'N'),
  ('ADMIN', 'M015', 'Y', 'Y'),
  ('ADMIN', 'M910', 'Y', 'Y'),
  ('ADMIN', 'M920', 'Y', 'Y'),
  ('ADMIN', 'M930', 'Y', 'Y');

-- ─────────────────────────── 공통코드 그룹에 설명
alter table gw_code_group add column remark varchar(200);

update gw_code_group set remark = '결재 문서의 진행 상태'      where group_cd = 'APPR_ST';
update gw_code_group set remark = '문서함에서 다루는 파일 종류' where group_cd = 'DOC_KIND';
update gw_code_group set remark = '예약할 수 있는 회의실과 차량' where group_cd = 'ROOM';

insert into gw_code_group (group_cd, group_nm, remark) values
  ('TITLE', '직위', '사원 직위'),
  ('DOC_ST', '문서 상태', '문서함 문서의 상태');

insert into gw_code (group_cd, code_cd, code_nm, sort_no) values
  ('TITLE', 'T1', '사원',   1),
  ('TITLE', 'T2', '대리',   2),
  ('TITLE', 'T3', '과장',   3),
  ('TITLE', 'T4', '차장',   4),
  ('TITLE', 'T5', '팀장',   5),
  ('TITLE', 'T6', '본부장', 6),
  ('DOC_ST', 'D1', '작성중', 1),
  ('DOC_ST', 'D2', '확정',   2),
  ('DOC_ST', 'D3', '폐기',   3);

-- ─────────────────────────── 사원에 입사일 · 내선
alter table gw_emp add column hire_dt date;
alter table gw_emp add column tel_no  varchar(30);

update gw_emp set hire_dt = date '2019-03-02', tel_no = '02-2020-0110' where login_id = 'hong';
update gw_emp set hire_dt = date '2011-01-03', tel_no = '02-2020-0101' where login_id = 'kim';
update gw_emp set hire_dt = date '2005-07-01', tel_no = '02-2020-0100' where login_id = 'choi';
update gw_emp set hire_dt = date '2014-09-01', tel_no = '02-2020-0120' where login_id = 'lee';
update gw_emp set hire_dt = date '2012-04-01', tel_no = '02-2020-0130' where login_id = 'park';
update gw_emp set hire_dt = date '2023-01-02', tel_no = '02-2020-0111' where login_id = 'jung';
update gw_emp set hire_dt = date '2018-06-01', tel_no = '02-2020-0210' where login_id = 'seo';
update gw_emp set hire_dt = date '2010-01-04', tel_no = '02-2020-0119' where login_id = 'admin';

-- 부서장
alter table gw_dept add column head_emp_no varchar(20);
update gw_dept set head_emp_no = 'E003' where dept_cd = 'D100';
update gw_dept set head_emp_no = 'E002' where dept_cd = 'D110';
update gw_dept set head_emp_no = 'E004' where dept_cd = 'D120';
update gw_dept set head_emp_no = 'E005' where dept_cd = 'D130';
