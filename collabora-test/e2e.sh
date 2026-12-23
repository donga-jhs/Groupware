#!/usr/bin/env bash
# 그룹웨어 데모 한 바퀴 : 기안 → 결재 → 문서함 → 검색
B=http://localhost:8912
tid() { curl -s "$B/api/approval/tasks/$1" | sed 's/.*"taskId":"\([^"]*\)".*/\1/'; }

echo "=== 1. 기안 상신 (홍길동 → 팀장 김부장, 합의 이과장·박차장, 참조 정사원)"
cat > /tmp/draft.json <<'JSON'
{
  "title": "전산 장비 구매 요청",
  "html": "<p>개발용 노트북 2대와 27인치 모니터 2대를 구매 요청합니다. 합계 3,240,000원</p>",
  "drafterId": "hong",
  "teamLeaderId": "kim",
  "deptHeadId": "choi",
  "agreeUserIds": ["lee", "park"],
  "referenceUserIds": ["jung"]
}
JSON
PID=$(curl -s -X POST $B/api/approval/draft -H 'Content-Type: application/json;charset=UTF-8' \
      --data-binary @/tmp/draft.json | sed 's/.*"processInstanceId":"\([^"]*\)".*/\1/')
echo "   문서 $PID"

echo "=== 2. 팀장 결재함"
curl -s $B/api/approval/tasks/kim; echo

echo "=== 3. 팀장 승인 → 합의 둘에게 동시에 갔나"
curl -s -X POST "$B/api/approval/tasks/$(tid kim)/approve?comment=ok" >/dev/null
echo "   lee  : $(curl -s $B/api/approval/tasks/lee | grep -c taskId)건"
echo "   park : $(curl -s $B/api/approval/tasks/park | grep -c taskId)건"

echo "=== 4. 합의 둘 동의 → 부서장 → 완료"
curl -s -X POST "$B/api/approval/tasks/$(tid lee)/approve" >/dev/null
curl -s -X POST "$B/api/approval/tasks/$(tid park)/approve" >/dev/null
curl -s -X POST "$B/api/approval/tasks/$(tid choi)/approve?comment=approved" >/dev/null
curl -s "$B/api/approval/status/$PID" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   완료 =', d['finished'])
for h in d['history']: print('   -', h)
"

echo
echo "=== 5. 문서함"
curl -s "$B/api/doc/list" | python3 -c "
import sys,json
for d in json.load(sys.stdin):
    print('   %-34s %-5s %7d bytes  편집=%s' % (d['name'], d['ext'], d['size'], d['editable']))
    if d['editorUrl']: print('     편집기 →', d['editorUrl'][:95], '...')
"

echo
echo "=== 6. 통합 검색"
for Q in 노트북 결산 회의실 쪽지; do
  curl -s "$B/api/doc/search?q=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$Q")" \
  | python3 -c "
import sys,json
d=json.load(sys.stdin)
hits=d['hits']
print('   %-6s → %d건  %s' % ('$Q', len(hits), ' / '.join(h['kind']+':'+h['title'][:22] for h in hits[:3])))
"
done
