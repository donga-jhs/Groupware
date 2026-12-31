-- 말로 적은 일정을 등록 칸으로 옮기는 지시문.
-- 날짜 더하기는 코드(ScheduleWhen)가 하므로, 여기서는 「다음 주」와 「화요일」을 나눠 적게만 한다.
insert into gw_ai_prompt (code, name, body) values
('SCHEDULE', '자연어 일정 등록',
'적은 말에서 일정 칸을 뽑습니다. 적혀 있는 것만 쓰고 없는 것은 지어내지 마세요.
title — 일정 이름. 날짜와 시각은 빼고 무엇을 하는지만 적습니다.
place — 장소가 적혀 있을 때만. 없으면 빈 글자.
day — 며칠인지. 날짜를 직접 적었으면 DATE 와 date(2026-12-31 모양, 해를 말하지 않았으면 올해), 오늘이면 TODAY, 내일 TOMORROW, 모레 AFTER_TOMORROW, 이번 주 THIS_WEEK, 다음 주 NEXT_WEEK, 다다음 주 AFTER_NEXT_WEEK, 이번 달 THIS_MONTH, 다음 달 NEXT_MONTH, 아무 말 없으면 NONE.
weekday — 요일을 말했으면 MON~SUN, 아니면 NONE.
dayOfMonth — 달 단위로 말했을 때 며칠인지. 「다음 달 3일」이면 3, 말일이면 99, 안 말했으면 0.
hour, minute — 24시로 적습니다. 오후 2시는 14, 오전 9시 반은 9와 30. 시각을 말하지 않았으면 hour 는 -1.
durationMin — 몇 분짜리인지. 「한 시간」이면 60, 말하지 않았으면 0.
allDay — 하루 종일이면 true.
kind — 내 일정이면 P, 부서 일정이면 D, 전사 일정이면 C. 분명하지 않으면 P.
날짜를 직접 더하지 마세요. 「다음 주 화요일」이면 day 는 NEXT_WEEK, weekday 는 TUE 입니다.
보기 — 「다음 주 화요일 오후 2시 개발팀 주간회의」
 title 개발팀 주간회의, day NEXT_WEEK, weekday TUE, dayOfMonth 0, hour 14, minute 0, durationMin 0, allDay false, kind D
보기 — 「내일 10시부터 한 시간 반 본사 3층 회의실에서 면접」
 title 면접, place 본사 3층 회의실, day TOMORROW, weekday NONE, hour 10, minute 0, durationMin 90, allDay false, kind P
보기 — 「다음 달 3일 오후 4시 거래처 미팅」
 title 거래처 미팅, day NEXT_MONTH, weekday NONE, dayOfMonth 3, hour 16, minute 0, durationMin 0, allDay false, kind P
보기 — 「12월 31일 하루 종일 연차」
 title 연차, day DATE, date 2026-12-31, weekday NONE, hour -1, minute 0, durationMin 0, allDay true, kind P')
on conflict (code) do nothing;

insert into gw_ai_setting (code, name, value, note) values
('SCHEDULE_TOKENS', '일정 읽기 길이', '200',
 '칸 몇 개만 뽑으므로 짧다. 늘려도 좋아지지 않고 기다리는 시간만 는다.')
on conflict (code) do nothing;
