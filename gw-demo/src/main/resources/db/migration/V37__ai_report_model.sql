-- 어떤 모델이 쓴 문서인지 남긴다.
-- 두 문서를 다른 모델로 만들어 보고 견주려면 화면에 모델 이름이 보여야 한다.

alter table gw_ai_report add column model varchar(120);

comment on column gw_ai_report.model is '문서를 쓴 모델. 비어 있으면 기본 모델';
