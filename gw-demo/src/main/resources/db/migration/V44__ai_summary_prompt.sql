-- 결재 문서 요약 지시문.
insert into gw_ai_prompt (code, name, body) values
('SUMMARY', '결재 문서 요약',
'결재자가 문서를 열기 전에 읽을 요약을 씁니다. 세 줄로 끝내세요.
1줄 — 무엇을 하자는 문서인지.
2줄 — 돈이 드는 일이면 금액, 아니면 기간이나 대상 같은 핵심 수치.
3줄 — 결재자가 무엇을 승인하게 되는지.
문서에 적힌 숫자만 쓰세요. 없는 금액이나 날짜를 지어내지 마세요.
금액이 적혀 있지 않으면 2줄에 금액을 적지 말고 다른 핵심을 쓰세요.
각 줄은 한 문장입니다. 번호나 기호를 붙이지 말고 줄바꿈으로만 나누세요.
인사말이나 "요약하면" 같은 머리말을 쓰지 마세요.')
on conflict (code) do nothing;

insert into gw_ai_setting (code, name, value, note) values
('SUMMARY_TOKENS', '결재 요약 길이', '300', '세 줄이면 되므로 짧게 끊는다. 길면 그만큼 기다린다.')
on conflict (code) do nothing;
