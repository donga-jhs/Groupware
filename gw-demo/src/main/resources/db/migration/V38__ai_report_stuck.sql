-- 서버를 다시 띄우면서 끊긴 문서를 정리한다.
-- 만들던 작업은 서버 안에 있어 재기동하면 사라지는데 DB 에는 만드는 중으로 남아
-- 카드가 영원히 돌아간다. 지금 남아 있는 것을 실패로 적어 다시 요청하게 한다.
-- 앞으로는 서버가 뜰 때 이어서 만든다(ReportController.resumeUnfinished).

update gw_ai_report
   set status   = 'FAIL',
       fail_msg = '서버가 다시 떠서 멈췄습니다. 다시 요청해 주세요.',
       done_at  = now()
 where status = 'WORKING';
