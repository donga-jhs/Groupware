-- AI 가 사내 문서를 읽고 답한 기록.
--
-- 남기는 이유는 두 가지다.
--   1) 누가 무엇을 물었는지 — 못 볼 문서를 캐내려 한 흔적이 여기 남는다.
--   2) AI 가 무엇을 근거로 답했는지 — 틀린 답이 나왔을 때 어느 문서 탓인지 따질 수 있다.
--
-- 답 자체를 같이 남긴다. 질문만 남기면 나중에 "그때 뭐라고 답했냐" 를 재현할 수 없다.
-- 모델은 같은 질문에 같은 답을 준다는 보장이 없다.
--
-- 보존연한 2 년. 지난 것을 지우는 일은 아직 자동이 아니다(아래 주석 참고).

create table gw_ai_ask_log (
    ask_id     bigserial    primary key,
    emp_no     varchar(20)  references gw_emp(emp_no),  -- 로그인 안 한 채 물었으면 비어 있다
    login_id   varchar(60),                             -- 사번이 바뀌어도 당시 계정이 남게
    question   text         not null,
    answer     text,                                    -- 답을 못 준 경우 비어 있다
    fail_msg   varchar(200),                            -- 못 준 사유
    sources    text,                                    -- 근거로 쓴 문서. 「종류|제목|링크」 를 줄바꿈으로
    model      varchar(100),
    took_ms    integer,                                 -- 질문부터 답까지
    created_at timestamp    not null default now()
);

comment on table  gw_ai_ask_log            is 'AI 사내문서 질의응답 기록. 보존연한 2년';
comment on column gw_ai_ask_log.login_id   is '물은 사람의 당시 로그인 계정. 사번 변경·퇴사 뒤에도 남는다';
comment on column gw_ai_ask_log.sources    is 'AI 가 답에 실제로 쓴 문서만. 검색이 모은 후보 전체가 아니다';
comment on column gw_ai_ask_log.fail_msg   is 'AI 서버가 못 답한 사유. 이 줄은 answer 가 비어 있다';

create index ix_gw_ai_ask_log_dt  on gw_ai_ask_log(created_at desc);
create index ix_gw_ai_ask_log_emp on gw_ai_ask_log(emp_no, created_at desc);

-- 2 년 지난 기록 지우기는 아직 사람이 돌린다.
--   delete from gw_ai_ask_log where created_at < now() - interval '2 years';
-- 자동으로 돌릴 자리는 GwJobs 이고, 지우기 전에 어디에 보관할지를 먼저 정해야 한다.
