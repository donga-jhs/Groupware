-- 아침 브리핑을 보관한다.
--
-- 홈 화면을 열 때마다 AI 를 부르면 하루에 수십 번이 된다. CPU 로 돌면 한 번에 몇십 초라
-- 그때마다 기다릴 수 없고, 같은 내용을 되풀이해 만들 이유도 없다.
-- 하루 한 번 만들어 두고, 날이 바뀌면 다시 만든다.
create table if not exists gw_ai_briefing (
  login_id   varchar(60) not null,
  on_day     date not null,
  summary    text not null,
  made_at    timestamp not null default now(),
  primary key (login_id, on_day)
);

insert into gw_ai_prompt (code, name, body) values
('BRIEFING', '아침 브리핑',
'출근한 직원에게 오늘 무엇을 해야 하는지 두 문장으로 알립니다.
주어진 건수와 일정만 쓰세요. 없는 일을 지어내지 마세요.
1문장 — 오늘 처리해야 할 일. 결재와 안 읽은 쪽지 건수를 함께 묶어 한 문장으로.
2문장 — 오늘 일정. 시각과 제목을 적고, 일정이 없으면 일정이 없다고 씁니다.
인사말이나 "오늘의 브리핑" 같은 머리말을 쓰지 마세요. 격려하는 말도 붙이지 마세요.
건수가 0 인 것은 굳이 적지 마세요.')
on conflict (code) do nothing;

insert into gw_ai_setting (code, name, value, note) values
('BRIEFING_TOKENS', '브리핑 길이', '200', '두 문장이면 되므로 짧게 끊는다.')
on conflict (code) do nothing;
