-- 기안 내용에 붙여넣은 표를 칸 구조 그대로 보관한다.
-- 표를 글로 풀어 AI 에 넘기면 열이 뒤섞이고 숫자가 바뀐다. AI 에는 줄글만 주고
-- 표는 여기 보관한 값을 코드가 그대로 끼워 넣는다.
alter table gw_ai_report add column if not exists tables jsonb;
