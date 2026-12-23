-- 집 주소. 본인이 「내 정보」에서 적는다.
-- 우편번호와 기본주소는 주소 찾기가 넣어 주는 값, 상세주소만 직접 친다.

alter table gw_emp add column zip_cd varchar(10);
alter table gw_emp add column addr1  varchar(200);
alter table gw_emp add column addr2  varchar(100);

comment on column gw_emp.zip_cd is '우편번호';
comment on column gw_emp.addr1  is '기본주소';
comment on column gw_emp.addr2  is '상세주소';

-- 데모 사원 몇 명만 채운다. 실제 주소가 아니다.
update gw_emp set zip_cd = '03172', addr1 = '서울 종로구 세종대로 175', addr2 = '101동 1001호'
 where login_id = 'kim';
update gw_emp set zip_cd = '06236', addr1 = '서울 강남구 테헤란로 152', addr2 = '7층'
 where login_id = 'hong';
