-- AI 설정값을 코드에서 DB 로 옮긴다.
--
-- 모델 이름과 분량·제한 시간은 장비가 바뀌면 같이 바뀐다. GPU 가 들어오면 지금 3600초로 잡은
-- 제한 시간도, 10분으로 둔 모델 상주 시간도 전부 다시 잡아야 한다.
-- 코드에 두면 그때마다 빌드하고 서버를 내렸다 올려야 하므로 여기로 옮긴다.
--
-- 표를 찾아내는 기준이나 식 문법은 옮기지 않는다. 값만 바꿔서는 소용없고 구현이 따라가야 한다.
create table if not exists gw_ai_setting (
  code        varchar(40) primary key,
  name        varchar(100) not null,
  value       varchar(300) not null,
  note        varchar(300),
  updated_at  timestamp not null default now(),
  updated_by  varchar(60)
);

insert into gw_ai_setting (code, name, value, note) values
('DEFAULT_MODEL', '기본 모델', 'qwen3:8b',
 '글 초안을 맡는 모델. 같은 기안서를 모델별로 돌려 표와 대조한 결과로 골랐다.'),
('POLISH_MODEL', '다듬기 모델', 'hf.co/mykor/Midm-2.0-Mini-Instruct-gguf:Q4_K_M',
 '한국어를 다듬는 모델. 2.3B 로 충분하고 1.4GB 라 기본 모델 옆에 같이 올라간다.'),
('SELECTABLE_MODELS', '화면에서 고를 모델', 'qwen3:8b,hf.co/mykor/Midm-2.0-Base-Instruct-gguf:Q4_K_M,hf.co/mykor/A.X-3.1-Light-gguf:Q4_K_M',
 '쉼표로 나눈다. 설치된 것을 전부 보여주면 시험용까지 섞인다.'),
('DOCUMENT_TOKENS', '문서 한 편 분량', '4000',
 '한 번에 쓸 수 있는 분량. 모자라면 문단 중간에서 끊긴다.'),
('SHORT_TOKENS', '짧은 답 분량', '1500', '대화창 답변용.'),
('INPUT_LIMIT', '넣을 수 있는 글자 수', '12000', '표를 통째로 넣는 일이 있어 넉넉히 둔다.'),
('CONTEXT_TOKENS', '모델이 한 번에 보는 길이', '12288',
 '기본값 4096 이면 긴 표가 잘린 채 들어간다. 늘리면 메모리를 더 쓴다.'),
('KEEP_ALIVE', '모델 상주 시간', '10m',
 '내렸다 올리면 5GB 를 다시 읽는다. 메모리가 빠듯하면 줄인다.'),
('DOCUMENT_TIMEOUT_SEC', '문서 만들기 제한 시간', '3600',
 'CPU 로 돌면 긴 표가 섞인 기안서가 30분을 넘긴다. GPU 가 들어오면 줄여도 된다.'),
('SHORT_TIMEOUT_SEC', '짧은 답 제한 시간', '900', '대화창 답변용.')
on conflict (code) do nothing;
