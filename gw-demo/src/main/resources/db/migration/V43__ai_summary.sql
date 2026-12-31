-- 결재 문서 요약을 보관한다.
--
-- CPU 로 돌면 요약 한 건에 몇 분이 걸린다. 결재자가 문서를 열 때마다 그만큼 기다리게 할 수 없다.
-- 한 번 만들어 두면 같은 문서를 여는 사람은 모두 바로 본다 — 결재선에 서너 명이 서 있으니
-- 만든 값을 나눠 쓰는 편이 이득이 크다.
--
-- 문서가 고쳐지면 본문 지문(hash)이 달라져 다시 만든다.
create table if not exists gw_ai_summary (
  process_id   varchar(64) primary key,
  body_hash    varchar(64) not null,      -- 본문이 바뀌었는지 보는 지문
  summary      text not null,
  model        varchar(120),
  made_at      timestamp not null default now()
);
