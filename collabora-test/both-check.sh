#!/usr/bin/env bash
# 양쪽 작업이 한 서버에서 같이 도는지
B=http://localhost:8912
H=/tmp/h.txt; A=/tmp/a.txt; rm -f $H $A
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null
curl -s -c $A -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"admin","password":"1234"}' > /dev/null

echo "=== 돌고 있는 jar ==="
pgrep -af jar | grep -E 'gw-demo|schedule' | sed 's/^/   /'

echo
echo "=== 내 쪽 ==="
printf "   날씨(서울)   "
curl -s -b $H "$B/api/widget/weather?city=seoul" | python3 -c "
import sys,json; d=json.load(sys.stdin)
print('%s°  %s' % (round(d.get('temp') or 0), '받음' if d['alive'] else d.get('message','')[:40]))
"
printf "   날씨(부산좌표) "
curl -s -b $H "$B/api/widget/weather?lat=35.1796&lon=129.0756" | python3 -c "
import sys,json; d=json.load(sys.stdin)
print('%s  %s°' % (d['cityNm'], round(d.get('temp') or 0)))
"
printf "   오늘의 운세  "
curl -s -b $H "$B/api/widget/fortune" | python3 -c "
import sys,json; d=json.load(sys.stdin)
print('%s %s %s점' % (d.get('who',''), d.get('grade',''), d.get('score','')))
"
printf "   환경설정     "
curl -s -b $A "$B/api/admin/setting/list" | python3 -c "
import sys,json
for s in json.load(sys.stdin):
    if s['setting_cd']=='weather.key': print('기상청 키', s['setting_val'])
"

echo
echo "=== 그쪽 작업 ==="
printf "   일정 그룹    "
curl -s -b $H "$B/api/schedule/groups" | python3 -c "
import sys,json; d=json.load(sys.stdin)
print(len(d), '개 —', ', '.join(g['group_name'] for g in d[:4]) if d else '없음')
"
printf "   일정 목록    "
D=$(date +%Y-%m-%d); T=$(date -d '+1 day' +%Y-%m-%d)
curl -s -b $H "$B/api/schedule/list?from=$D&to=$T" | python3 -c "
import sys,json; d=json.load(sys.stdin)
print(len(d), '건')
"
printf "   세션 테이블  "
docker exec gw-pg psql -U gw -d gwdb -tAc "select count(*) from spring_session;" | tr -d '\n'
echo " 행"
