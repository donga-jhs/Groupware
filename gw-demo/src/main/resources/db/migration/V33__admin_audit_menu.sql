-- 관리자 감사 메뉴 셋.
--
-- 전자결재·AI 질문·접속 — 평소에는 당사자만 보는 것들이라 통합검색에 안 나온다.
-- 전체를 보는 길을 여기 하나로 모은다. 길이 하나여야 누가 언제 들여다봤는지도 따질 수 있다.
--
-- ADMIN 에게만 준다. api_pattern 이 없으면 MenuAuthInterceptor 가 안 걸러
-- 일반 사용자가 주소를 쳐서 들어온다 — 세 줄 모두 넣는다.

insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no, api_pattern) values
  ('M960', '전자결재 문서', 'M900', '/admin/approval', '⎙', 96, '/api/admin/audit/approval/**'),
  ('M970', 'AI 질의응답',   'M900', '/admin/ai',       '◈', 97, '/api/admin/audit/ai/**'),
  ('M980', '접속 기록',     'M900', '/admin/login',    '⚑', 98, '/api/admin/audit/login/**');

insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn) values
  ('ADMIN', 'M960', 'Y', 'N'),
  ('ADMIN', 'M970', 'Y', 'N'),
  ('ADMIN', 'M980', 'Y', 'N');
