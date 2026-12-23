-- 직급(title_nm)에 직책 값이 섞여 있었다. 「김부장」의 직급이 「팀장」이던 식.
-- 직급은 호칭(부장·과장), 직책은 맡은 자리(팀장·본부장)로 가른다.

update gw_emp set title_nm = '이사', duty_nm = '본부장' where login_id = 'choi';
update gw_emp set title_nm = '부장', duty_nm = '팀장'   where login_id = 'kim';
update gw_emp set title_nm = '과장', duty_nm = null     where login_id = 'lee';
update gw_emp set title_nm = '차장', duty_nm = null     where login_id = 'park';
update gw_emp set title_nm = '대리', duty_nm = null     where login_id = 'seo';
update gw_emp set title_nm = '사원', duty_nm = null     where login_id in ('hong', 'jung');
update gw_emp set title_nm = '차장', duty_nm = null     where login_id = 'admin';
