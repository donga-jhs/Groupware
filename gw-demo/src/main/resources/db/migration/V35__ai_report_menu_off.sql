-- 보고서 만들기는 따로 메뉴를 두지 않는다. 메인 오른쪽 아래 G 단추 안에서 쓴다.
-- V34 에서 넣은 메뉴를 다시 뺀다. 표(gw_ai_report)는 그대로 쓴다.

delete from gw_menu_auth where menu_cd = 'M085';
delete from gw_menu      where menu_cd = 'M085';
