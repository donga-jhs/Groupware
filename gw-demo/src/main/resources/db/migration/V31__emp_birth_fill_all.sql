-- 생년월일이 빈 사원을 모두 채운다 — 오늘의 운세가 사람마다 나오게 한다.
-- V27 에서 실제 인물 77명을 넣을 때 생년월일을 안 넣어 운세가 비었다.
-- 서버가 뜰 때 채우는 BirthBook 이 있지만, 재기동 전에는 비어 있어 여기서 같이 채운다.
-- 사번을 섞어 만든 값이라 같은 사번이면 늘 같은 날짜다. 임의 값이라 birth_made = true.

with r as (
  select emp_no,
         ('x' || substr(md5(emp_no), 1, 8))::bit(32)::bigint as h
    from gw_emp
   where birth_dt is null
)
update gw_emp e
   set birth_dt    = make_date(1965 + (r.h % 36)::int,
                               1 + ((r.h / 37) % 12)::int,
                               1 + ((r.h / 443) % 28)::int),
       birth_time  = lpad(((r.h / 7919) % 24)::text, 2, '0') || ':'
                     || lpad((((r.h / 104729) % 12) * 5)::text, 2, '0'),
       gender_cd   = case when (r.h % 2) = 0 then 'M' else 'F' end,
       calendar_cd = 'S',
       birth_made  = true,
       updated_at  = now()
  from r
 where e.emp_no = r.emp_no;

-- 관리자는 12월로 고정한다. 시연에서 이 달 생일자를 보여 주는 데 쓴다.
update gw_emp
   set birth_dt    = date '1980-12-03',
       birth_time  = '23:15',
       gender_cd   = 'M',
       calendar_cd = 'S',
       birth_made  = false,
       updated_at  = now()
 where login_id = 'admin';

-- 빠진 값 정리
update gw_emp set calendar_cd = 'S' where calendar_cd is null;
update gw_emp set gender_cd   = 'M' where gender_cd   is null;
