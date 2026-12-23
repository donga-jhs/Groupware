-- 환경설정 — 바깥 API 키처럼 사람이 바꾸는 값을 담는다.
-- 스키마는 Flyway 로만 바꾼다 (ddl-auto = none).
--
-- 왜 DB 인가: 설정 파일에 키를 적으면 그 파일이 커밋에 섞여 나간다.
-- 여기 두면 키는 DB 에만 남고, 관리자가 화면에서 바꾼다.
-- 이 파일에는 <b>빈 값</b>만 넣는다. 실제 키를 여기 적으면 똑같은 문제가 된다.

create table gw_setting (
    setting_cd  varchar(50)  primary key,
    setting_nm  varchar(100) not null,
    setting_val text,
    secret_yn   char(1)      not null default 'N',   -- Y 면 화면에 가려서 보여 준다
    remark      varchar(300),
    sort_no     integer      not null default 0,
    updated_at  timestamp,
    updated_by  varchar(50)
);
comment on table gw_setting is '환경설정. 바깥 API 키 등';
comment on column gw_setting.secret_yn is 'Y 면 화면에서 가린다(뒤 4자리만)';

insert into gw_setting (setting_cd, setting_nm, setting_val, secret_yn, remark, sort_no) values
  ('weather.key', '기상청 인증키', '', 'Y',
   '공공데이터포털 기상청_단기예보 조회서비스. 일반 인증키(Encoding) 를 넣으세요. 무료·자동승인', 10),
  ('saju.url', '사주 풀이 주소', 'http://localhost:3100', 'N',
   '사주 운세를 풀어 주는 창구. 비우면 띠 운세로 돕니다', 20);

-- 메뉴
insert into gw_menu (menu_cd, menu_nm, up_menu_cd, url, icon, sort_no, api_pattern) values
  ('M950', '환경설정', 'M900', '/admin/setting', '⚙', 95, '/api/admin/setting/**');

insert into gw_menu_auth (role_cd, menu_cd, read_yn, write_yn) values
  ('ADMIN', 'M950', 'Y', 'Y');
