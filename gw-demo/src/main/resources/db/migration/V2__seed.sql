-- 기본 데이터. 비밀번호는 모두 1234 로 넣어 두고,
-- 앱이 처음 뜰 때 BCrypt 로 바꿔 저장한다(PasswordInitializer). 평문은 DB 에 남지 않는다.

insert into gw_dept (dept_cd, dept_nm, up_dept_cd, sort_no) values
  ('D000', '동아닷컴',        null,   0),
  ('D100', '경영지원본부',    'D000', 10),
  ('D110', '전산팀',          'D100', 11),
  ('D120', '회계팀',          'D100', 12),
  ('D130', '총무팀',          'D100', 13),
  ('D140', '인사팀',          'D100', 14),
  ('D200', '영업본부',        'D000', 20),
  ('D210', '영업1팀',         'D200', 21),
  ('D220', '영업2팀',         'D200', 22);

insert into gw_emp (emp_no, login_id, emp_nm, dept_cd, title_nm, email, password, role_cd) values
  ('E001', 'hong', '홍길동', 'D110', '사원',   'hong@example.com', '1234', 'USER'),
  ('E002', 'kim',  '김부장', 'D110', '팀장',   'kim@example.com',  '1234', 'USER'),
  ('E003', 'choi', '최이사', 'D100', '본부장', 'choi@example.com', '1234', 'USER'),
  ('E004', 'lee',  '이과장', 'D120', '과장',   'lee@example.com',  '1234', 'USER'),
  ('E005', 'park', '박차장', 'D130', '차장',   'park@example.com', '1234', 'USER'),
  ('E006', 'jung', '정사원', 'D110', '사원',   'jung@example.com', '1234', 'USER'),
  ('E007', 'seo',  '서대리', 'D210', '대리',   'seo@example.com',  '1234', 'USER'),
  ('E999', 'admin','관리자', 'D110', '관리자', 'admin@example.com','1234', 'ADMIN');

insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no) values
  ('M010', '메인',        null, '/home',     '⌂', 10),
  ('M020', '기안 작성',   null, '/draft',    '✎', 20),
  ('M030', '결재함',      null, '/inbox',    '✓', 30),
  ('M040', '문서함',      null, '/docs',     '▤', 40),
  ('M050', '게시판',      null, '/board',    '▦', 50),
  ('M060', '예약',        null, '/book',     '▭', 60),
  ('M070', '통합 검색',   null, '/search',   '⌕', 70),
  ('M080', '통계',        null, '/stat',     '▣', 80),
  ('M900', '시스템 관리', null, '/admin',    '⚙', 90);

insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn)
  select 'USER', menu_cd, 'Y', 'Y' from gw_menu where menu_cd <> 'M900';
insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn)
  select 'ADMIN', menu_cd, 'Y', 'Y' from gw_menu;

insert into gw_code_group (group_cd, group_nm) values
  ('APPR_ST', '결재 상태'),
  ('DOC_KIND', '문서 종류'),
  ('ROOM', '회의실·자원');

insert into gw_code (group_cd, code_cd, code_nm, sort_no) values
  ('APPR_ST', 'ING',  '진행',  1),
  ('APPR_ST', 'DONE', '완료',  2),
  ('APPR_ST', 'REJ',  '반려',  3),
  ('DOC_KIND', 'DOC',  '워드',   1),
  ('DOC_KIND', 'XLS',  '엑셀',   2),
  ('DOC_KIND', 'PPT',  '슬라이드', 3),
  ('DOC_KIND', 'PDF',  'PDF',    4),
  ('ROOM', 'R1', '대회의실 (20인)',  1),
  ('ROOM', 'R2', '소회의실 A (6인)', 2),
  ('ROOM', 'R3', '소회의실 B (6인)', 3),
  ('ROOM', 'R4', '세미나실 (40인)',  4),
  ('ROOM', 'C1', '업무차량 1호',     5),
  ('ROOM', 'C2', '업무차량 2호',     6);
