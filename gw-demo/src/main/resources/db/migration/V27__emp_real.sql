-- 실제 조직도에 맞춰 사람을 채운다.
--
-- 쓰던 데모 계정 넷은 실제 인물로 바꾸고(아이디까지), 나머지 넷은 없앤다.
-- 비밀번호는 모두 지금까지와 같은 1234 다.

-- ① 테크부 → 테크본부 (조직도 화면 표기에 맞춘다)
update gw_dept set dept_nm = '테크본부' where dept_cd = 'C101222';

-- ② 아이디가 바뀌므로, 그 아이디를 적어 둔 곳을 먼저 모두 옮긴다.
--    먼저 옮기지 않으면 지난 일정 · 문서 · 대화가 주인을 잃는다.
create temporary table id_move (old_id varchar(50), new_id varchar(50)) on commit drop;
insert into id_move values ('choi','sheankim'), ('kim','jso'), ('park','youn1052');

update gw_schedule              t set owner_id    = m.new_id from id_move m where t.owner_id    = m.old_id;
update gw_schedule_att          t set login_id    = m.new_id from id_move m where t.login_id    = m.old_id;
update gw_schedule_group        t set owner_id    = m.new_id from id_move m where t.owner_id    = m.old_id;
update gw_schedule_group_member t set login_id    = m.new_id from id_move m where t.login_id    = m.old_id;
update gw_booking               t set booker_id   = m.new_id from id_move m where t.booker_id   = m.old_id;
update gw_chat                  t set sender_id   = m.new_id from id_move m where t.sender_id   = m.old_id;
update gw_room                  t set created_by  = m.new_id from id_move m where t.created_by  = m.old_id;
update gw_room                  t set last_by     = m.new_id from id_move m where t.last_by     = m.old_id;
update gw_room_member           t set user_id     = m.new_id from id_move m where t.user_id     = m.old_id;
update gw_message               t set sender_id   = m.new_id from id_move m where t.sender_id   = m.old_id;
update gw_message_to            t set receiver_id = m.new_id from id_move m where t.receiver_id = m.old_id;
update gw_post                  t set writer      = m.new_id from id_move m where t.writer      = m.old_id;
update gw_doc                   t set owner_id    = m.new_id from id_move m where t.owner_id    = m.old_id;
update gw_approval_reference    t set user_id     = m.new_id from id_move m where t.user_id     = m.old_id;
update gw_login_hist            t set login_id    = m.new_id from id_move m where t.login_id    = m.old_id;
update gw_setting               t set updated_by  = m.new_id from id_move m where t.updated_by  = m.old_id;

-- 결재는 Flowable 이 제 표에 아이디를 적어 둔다
update act_ru_task         t set assignee_      = m.new_id from id_move m where t.assignee_      = m.old_id;
update act_hi_taskinst     t set assignee_      = m.new_id from id_move m where t.assignee_      = m.old_id;
update act_ru_identitylink t set user_id_       = m.new_id from id_move m where t.user_id_       = m.old_id;
update act_hi_identitylink t set user_id_       = m.new_id from id_move m where t.user_id_       = m.old_id;
update act_hi_procinst     t set start_user_id_ = m.new_id from id_move m where t.start_user_id_ = m.old_id;

-- ③ 쓰던 계정 넷을 실제 인물로
update gw_emp set login_id='sheankim', emp_nm='김승환', dept_cd='C100001',
       title_nm='대표이사', duty_nm='사장', email='user1@example.com',
       mobile='010-0000-1001', tel_no=null, updated_at=now()
 where login_id='choi';

update gw_emp set login_id='jso', emp_nm='오준선', dept_cd='C101222',
       title_nm='국장', duty_nm='본부장', email='user2@example.com',
       mobile='010-0000-1002', tel_no='02-0000-1001', updated_at=now()
 where login_id='kim';

update gw_emp set login_id='youn1052', emp_nm='박정연', dept_cd='C101187',
       title_nm='국장', duty_nm='실장', email='user3@example.com',
       mobile='010-0000-1003', tel_no='02-0000-1002', updated_at=now()
 where login_id='park';

-- 관리자는 이름 그대로, 자리만 비즈테크팀으로
update gw_emp set dept_cd='C101225', updated_at=now() where login_id='admin';

-- ④ 남은 데모 계정 넷을 없앤다. 그 사람들이 남긴 것부터 지워야 지워진다
create temporary table gone (login_id varchar(50), emp_no varchar(20)) on commit drop;
insert into gone select login_id, emp_no from gw_emp where login_id in ('lee','seo','jung','hong');

delete from gw_work_log      where emp_no in (select emp_no from gone) or from_emp_no in (select emp_no from gone);
delete from gw_week_report   where emp_no in (select emp_no from gone);
delete from gw_schedule_att  where login_id in (select login_id from gone);
delete from gw_schedule_att  where sched_id in (select sched_id from gw_schedule where owner_id in (select login_id from gone));
delete from gw_schedule      where owner_id in (select login_id from gone);
delete from gw_schedule_group_member where login_id in (select login_id from gone);
delete from gw_schedule_group_member where group_id in (select group_id from gw_schedule_group where owner_id in (select login_id from gone));
update gw_schedule set group_id = null where group_id in (select group_id from gw_schedule_group where owner_id in (select login_id from gone));
delete from gw_schedule_group where owner_id in (select login_id from gone);
delete from gw_booking       where booker_id in (select login_id from gone);
delete from gw_chat          where sender_id in (select login_id from gone);
delete from gw_room_member   where user_id   in (select login_id from gone);
delete from gw_message_to    where receiver_id in (select login_id from gone);
delete from gw_message_to    where msg_id in (select msg_id from gw_message where sender_id in (select login_id from gone));
delete from gw_message       where sender_id in (select login_id from gone);
delete from gw_post          where writer    in (select login_id from gone);
delete from gw_room_member   where room_id in (select room_id from gw_room where created_by in (select login_id from gone));
delete from gw_chat          where room_id in (select room_id from gw_room where created_by in (select login_id from gone));
delete from gw_room          where created_by in (select login_id from gone);
delete from gw_doc           where owner_id  in (select login_id from gone);
delete from gw_approval_reference where user_id in (select login_id from gone);
delete from gw_login_hist    where login_id in (select login_id from gone);
delete from gw_emp           where login_id in (select login_id from gone);

-- ⑤ 실제 인물을 넣는다 (77명)
insert into gw_emp (emp_no, login_id, emp_nm, dept_cd, title_nm, duty_nm, email, mobile, tel_no, password, role_cd) values
  ('E101', 'user1', '김민준', 'C100001', '대표이사', '전무', 'user4@example.com', '010-0000-1004', '02-0000-1003', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E102', 'user2', '이민준', 'C101188', '차장', '팀장', 'user5@example.com', '010-0000-1005', '02-0000-1004', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E103', 'user3', '박민준', 'C101188', '차장', null, 'user6@example.com', '010-0000-1006', '02-0000-1005', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E104', 'user4', '최민준', 'C101188', '사원', null, 'user7@example.com', '010-0000-1007', '02-0000-1006', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E105', 'user5', '정민준', 'C101189', '부장', '팀장', 'user8@example.com', '010-0000-1008', '02-0000-1007', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E106', 'user6', '강민준', 'C101189', '차장', null, 'user9@example.com', '010-0000-1009', '02-0000-1008', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E107', 'user7', '조민준', 'C101189', '대리', null, 'user10@example.com', '010-0000-1010', '02-0000-1009', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E108', 'user8', '윤민준', 'C101189', '사원', null, 'user11@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E109', 'user9', '장민준', 'C101222', '과장', null, 'user12@example.com', '010-0000-1011', '02-0000-1010', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E110', 'user10', '임민준', 'C101222', '과장', null, 'user13@example.com', '010-0000-1012', '02-0000-1011', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E111', 'user11', '한민준', 'C101222', '대리', null, 'user14@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E112', 'user12', '오민준', 'C101224', '차장', '팀장', 'user15@example.com', '010-0000-1013', '02-0000-1012', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E113', 'user13', '서민준', 'C101224', '부장', null, 'user16@example.com', '010-0000-1014', '02-0000-1013', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E114', 'user14', '신민준', 'C101224', '부장', null, 'user17@example.com', '010-0000-1015', '02-0000-1014', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E115', 'user15', '권민준', 'C101224', '과장', null, 'user18@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E116', 'user16', '황민준', 'C101224', '대리', null, 'user19@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E117', 'user17', '안민준', 'C101225', '부장', '팀장', 'user20@example.com', '010-0000-1016', '02-0000-1015', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E118', 'user18', '송민준', 'C101225', '부장', null, 'user21@example.com', '010-0000-1017', '02-0000-1016', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E119', 'user19', '전민준', 'C101225', '부장', null, 'user22@example.com', '010-0000-1018', '02-0000-1017', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E120', 'user20', '홍민준', 'C101225', '차장', null, 'user23@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E121', 'user21', '김서연', 'C101225', '대리', null, 'user24@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E122', 'user22', '이서연', 'C101225', '대리', null, 'user25@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E123', 'user23', '박서연', 'C101226', '부장', '팀장', 'user26@example.com', '010-0000-1019', '02-0000-1018', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E124', 'user24', '최서연', 'C101226', '부장', null, 'user27@example.com', '010-0000-1020', '02-0000-1019', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E125', 'user25', '정서연', 'C101226', '차장', null, 'user28@example.com', '010-0000-1021', '02-0000-1020', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E126', 'user26', '강서연', 'C101226', '사원', null, 'user29@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E127', 'user27', '조서연', 'C101227', '부장', '팀장', 'user30@example.com', '010-0000-1022', '02-0000-1021', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E128', 'user28', '윤서연', 'C101227', '차장', null, 'user31@example.com', '010-0000-1023', '02-0000-1022', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E129', 'user29', '장서연', 'C101227', '대리', null, 'user32@example.com', '010-0000-1024', '02-0000-1023', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E130', 'user30', '임서연', 'C101227', '대리', null, 'user33@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E131', 'user31', '한서연', 'C101228', '차장', '팀장', 'user34@example.com', '010-0000-1025', '02-0000-1024', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E132', 'user32', '오서연', 'C101228', '부장', null, 'user35@example.com', '010-0000-1026', '02-0000-1025', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E133', 'user33', '서서연', 'C101228', '차장', null, 'user36@example.com', '010-0000-1027', '02-0000-1026', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E134', 'user34', '신서연', 'C101228', '과장', null, 'user37@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E135', 'user35', '권서연', 'C101191', '차장', null, 'user38@example.com', '010-0000-1028', '02-0000-1027', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E136', 'user36', '황서연', 'C101212', '차장', '팀장', 'user39@example.com', '010-0000-1029', '02-0000-1028', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E137', 'user37', '안서연', 'C101212', '대리', null, 'user40@example.com', '010-0000-1030', '02-0000-1029', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E138', 'user38', '송서연', 'C101214', '부장', '팀장', 'user41@example.com', '010-0000-1031', '02-0000-1030', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E139', 'user39', '전서연', 'C101214', '부장', null, 'user42@example.com', '010-0000-1032', '02-0000-1031', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E140', 'user40', '홍서연', 'C101214', '대리', null, 'user43@example.com', '010-0000-1033', '02-0000-1032', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E141', 'user41', '김도윤', 'C101214', '대리', null, 'user44@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E142', 'user42', '이도윤', 'C101215', '국장', '본부장', 'user45@example.com', '010-0000-1034', '02-0000-1033', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E143', 'user43', '박도윤', 'C101230', '부장', '팀장', 'user46@example.com', '010-0000-1035', '02-0000-1034', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E144', 'user44', '최도윤', 'C101230', '부장', null, 'user47@example.com', '010-0000-1036', '02-0000-1035', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E145', 'user45', '정도윤', 'C101230', '부장', null, 'user48@example.com', '010-0000-1037', '02-0000-1036', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E146', 'user46', '강도윤', 'C101230', '차장', null, 'user49@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E147', 'user47', '조도윤', 'C101230', '차장', null, 'user50@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E148', 'user48', '윤도윤', 'C101230', '차장', null, 'user51@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E149', 'user49', '장도윤', 'C101217', '부장', '팀장', 'user52@example.com', '010-0000-1038', '02-0000-1037', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E150', 'user50', '임도윤', 'C101217', '부장', null, 'user53@example.com', '010-0000-1039', '02-0000-1038', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E151', 'user51', '한도윤', 'C101217', '부장', null, 'user54@example.com', '010-0000-1040', '02-0000-1039', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E152', 'user52', '오도윤', 'C101217', '차장', null, 'user55@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E153', 'user53', '서도윤', 'C101217', '과장', null, 'user56@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E154', 'user54', '신도윤', 'C101217', '대리', null, 'user57@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E155', 'user55', '권도윤', 'C101218', '차장', '팀장', 'user58@example.com', '010-0000-1041', '02-0000-1040', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E156', 'user56', '황도윤', 'C101218', '과장', null, 'user59@example.com', '010-0000-1042', '02-0000-1041', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E157', 'user57', '안도윤', 'C101218', '과장', null, 'user60@example.com', '010-0000-1043', '02-0000-1042', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E158', 'user58', '송도윤', 'C101218', '과장', null, 'user61@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E159', 'user59', '전도윤', 'C101218', '과장', null, 'user62@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E160', 'user60', '홍도윤', 'C101218', '사원', null, 'user63@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E161', 'user61', '김지우', 'C101219', '차장', '팀장', 'user64@example.com', '010-0000-1044', '02-0000-1043', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E162', 'user62', '이지우', 'C101219', '부장', null, 'user65@example.com', '010-0000-1045', '02-0000-1044', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E163', 'user63', '박지우', 'C101219', '차장', null, 'user66@example.com', '010-0000-1046', '02-0000-1045', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E164', 'user64', '최지우', 'C101219', '차장', null, 'user67@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E165', 'user65', '정지우', 'C101219', '과장', null, 'user68@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E166', 'user66', '강지우', 'C101219', '과장', null, 'user69@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E167', 'user67', '조지우', 'C101220', '대리', '팀장', 'user70@example.com', '010-0000-1047', '02-0000-1046', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E168', 'user68', '윤지우', 'C101220', '사원', null, 'user71@example.com', '010-0000-1048', null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E169', 'user69', '장지우', 'C101220', '사원', null, 'user72@example.com', '010-0000-1049', '02-0000-1047', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E170', 'user70', '임지우', 'C101220', '사원', null, 'user73@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E171', 'user71', '한지우', 'C101220', '사원', null, 'user74@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E172', 'user72', '오지우', 'C101221', '부장', null, 'user75@example.com', '010-0000-1050', '02-0000-1048', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E173', 'user73', '서지우', 'C101221', '차장', null, 'user76@example.com', '010-0000-1051', '02-0000-1049', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E174', 'user74', '신지우', 'C101221', '차장', null, 'user77@example.com', '010-0000-1052', '02-0000-1050', '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E175', 'user75', '권지우', 'C101221', '차장', null, 'user78@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E176', 'user76', '황지우', 'C101221', '차장', null, 'user79@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER'),
  ('E177', 'user77', '안지우', 'C101221', '과장', null, 'user80@example.com', null, null, '$2a$10$CDiZCTQ7hyQF3cLOIdXSD.gkW9Z1H8RLYadgtI0X9XwI02SIFNN9m', 'USER')
on conflict (emp_no) do nothing;
