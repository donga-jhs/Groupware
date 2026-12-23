#!/usr/bin/env bash
# One full round of the approval flow.
# draft -> team leader rejects -> drafter fixes -> team leader approves
#       -> two agreements in parallel -> dept head approves -> done
set -e
B=http://localhost:8910/api/approval
tid() { curl -s "$B/tasks/$1" | sed 's/.*"taskId":"\([^"]*\)".*/\1/'; }

echo "== 1. draft (drafter hong / leader kim / agree lee,park / head choi / ref jung,seo)"
PID=$(curl -s -X POST $B/draft \
  -H 'Content-Type: application/json;charset=UTF-8' \
  --data-binary @draft.json | sed 's/.*"processInstanceId":"\([^"]*\)".*/\1/')
echo "   doc = $PID"

echo "== 2. kim inbox"
curl -s $B/tasks/kim; echo

echo "== 3. kim rejects"
curl -s -X POST "$B/tasks/$(tid kim)/reject?comment=need-evidence" >/dev/null
echo "   -> back to drafter hong:"
curl -s $B/tasks/hong; echo

echo "== 4. hong fixes and resubmits"
curl -s -X POST "$B/tasks/$(tid hong)/approve?comment=fixed" >/dev/null

echo "== 5. kim approves"
curl -s -X POST "$B/tasks/$(tid kim)/approve?comment=ok" >/dev/null

echo "== 6. agreement step - both must be open at the same time"
echo "   lee  : $(curl -s $B/tasks/lee)"
echo "   park : $(curl -s $B/tasks/park)"

echo "== 7. both agree"
curl -s -X POST "$B/tasks/$(tid lee)/approve" >/dev/null
curl -s -X POST "$B/tasks/$(tid park)/approve" >/dev/null

echo "== 8. dept head choi"
echo "   choi : $(curl -s $B/tasks/choi)"
curl -s -X POST "$B/tasks/$(tid choi)/approve?comment=approved" >/dev/null

echo "== 9. status + history"
curl -s $B/status/$PID; echo

echo "== 10. reference inbox (jung)"
curl -s $B/references/jung; echo
