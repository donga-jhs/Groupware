-- 왼쪽 레일이 길어져 글자가 접혔다.
-- 관리 메뉴 다섯이 레일에 각각 아이콘으로 서 있었기 때문이다.
--
-- 전자결재 · 게시판처럼 레일에서는 하나로 묶고, 안에서 탭으로 가른다.
-- 이름도 「시스템 관리」에서 「시스템설정」으로 바꾸고, 자리는 조직도 위로 올린다.

update gw_menu set menu_nm = '시스템설정', sort_no = 12 where menu_cd = 'M900';

-- 하위 다섯의 순서를 탭 순서로 쓴다
update gw_menu set sort_no = 1 where menu_cd = 'M910';   -- 메뉴 · 권한 관리
update gw_menu set sort_no = 2 where menu_cd = 'M920';   -- 공통코드 관리
update gw_menu set sort_no = 3 where menu_cd = 'M930';   -- 사용자 관리
update gw_menu set sort_no = 4 where menu_cd = 'M940';   -- 정기 작업
update gw_menu set sort_no = 5 where menu_cd = 'M950';   -- 환경설정
