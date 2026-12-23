#!/usr/bin/env bash
# 일정 색상이 어떻게 정해지는지
B=http://localhost:8912
H=/tmp/hong.txt; J=/tmp/body.json; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null

post() { curl -s -o /tmp/out.txt -w "%{http_code}" -b $H -X POST "$1" \
         -H 'Content-Type: application/json' --data-binary @$J; }

D=$(date +%Y-%m-%d)

echo "=== 1. 색 있는 그룹을 하나 만든다 (초록 #2e9e5b) ==="
cat > $J <<'EOF'
{"name":"색 시험 그룹","color":"#2e9e5b","users":[],"viewers":[]}
EOF
printf "   HTTP %s  " "$(post $B/api/schedule/groups)"; cat /tmp/out.txt; echo
GID=$(python3 -c "import json;print(json.load(open('/tmp/out.txt'))['group_id'])")

echo
echo "=== 2. 그 그룹에 일정 3개 ==="
mk() { # mk <제목> <색>
  printf '{"title":"%s","kind_cd":"P","group_id":%s,"event_color":"%s","start_at":"%sT%s","end_at":"%sT%s"}\n' \
    "$1" "$GID" "$2" "$D" "$3" "$D" "$4" > $J
  post $B/api/schedule/save > /dev/null
}
mk "색 안 고름"     ""        "08:00" "09:00"
mk "색 고름(빨강)"  "#d94452" "09:00" "10:00"
mk "색 안 고름2"    ""        "10:00" "11:00"
echo "   넣었습니다"

echo
echo "=== 3. DB 에 뭐가 들어갔나 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select title, coalesce(event_color,'(null)') , group_id from gw_schedule where title like '색%' order by sched_id;" \
  | awk -F'|' '{printf "   %-16s event_color=%-9s group=%s\n", $1,$2,$3}'

echo
echo "=== 4. 화면이 받는 색 ==="
curl -s -b $H "$B/api/schedule/list?from=$D&to=$(date -d "+1 day" +%Y-%m-%d)" | python3 -c "
import sys, json
for s in json.load(sys.stdin):
    if not s['title'].startswith('색'): continue
    print('   %-16s 화면색 %-9s event_color=%r' % (s['title'], s['color'], s.get('event_color')))
"

echo
echo "   그룹 색은 #2e9e5b 입니다. 색을 안 고른 일정이 그 색으로 나와야 맞습니다."

echo
echo "=== 5. 뒷정리 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "delete from gw_schedule where title like '색%'; delete from gw_schedule_group where group_name='색 시험 그룹';" \
  | sed 's/^/   /'
