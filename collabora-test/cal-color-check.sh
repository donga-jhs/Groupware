#!/usr/bin/env bash
# 일정 색이 그룹·내 캘린더로만 정해지는지
B=http://localhost:8912
H=/tmp/hong.txt; J=/tmp/body.json; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null
post() { curl -s -o /tmp/out.txt -w "%{http_code}" -b $H -X POST "$1" \
         -H 'Content-Type: application/json' --data-binary @$J; }
D=$(date +%Y-%m-%d); T=$(date -d "+1 day" +%Y-%m-%d)

echo "=== 전에 넣어 둔 일정별 색이 남아 있나 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select count(*) from gw_schedule where event_color is not null;" | sed 's/^/   /'

echo
echo "=== 그룹(초록 #2e9e5b)을 만들고 일정 두 개 ==="
cat > $J <<'EOF'
{"name":"색확인그룹","color":"#2e9e5b","users":[],"viewers":[]}
EOF
post $B/api/schedule/groups > /dev/null
GID=$(python3 -c "import json;print(json.load(open('/tmp/out.txt'))['group_id'])")

printf '{"title":"그룹일정","kind_cd":"P","group_id":%s,"start_at":"%sT08:00","end_at":"%sT09:00"}\n' "$GID" "$D" "$D" > $J
post $B/api/schedule/save > /dev/null
printf '{"title":"내일정","kind_cd":"P","start_at":"%sT10:00","end_at":"%sT11:00"}\n' "$D" "$D" > $J
post $B/api/schedule/save > /dev/null

echo "   (색을 안 보냈습니다 — 화면에 칸이 없으니까)"

echo
echo "=== 일부러 색을 보내면 무시되나 ==="
printf '{"title":"색 보내봄","kind_cd":"P","group_id":%s,"event_color":"#ff0000","start_at":"%sT12:00","end_at":"%sT13:00"}\n' "$GID" "$D" "$D" > $J
printf "   HTTP %s\n" "$(post $B/api/schedule/save)"

echo
echo "=== DB ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select title, coalesce(event_color,'(null)'), coalesce(group_id::text,'-')
     from gw_schedule where title in ('그룹일정','내일정','색 보내봄') order by sched_id;" \
  | awk -F'|' '{printf "   %-10s event_color=%-9s group=%s\n", $1,$2,$3}'

echo
echo "=== 화면이 받는 색 ==="
curl -s -b $H "$B/api/schedule/list?from=$D&to=$T" | python3 -c "
import sys, json
for s in json.load(sys.stdin):
    if s['title'] in ('그룹일정','내일정','색 보내봄'):
        print('   %-10s 색 %-9s (그룹 %s)' % (s['title'], s['color'], s.get('group_id')))
"
echo "   그룹 일정은 #2e9e5b, 그룹 없는 개인 일정은 종류 기본색 → 화면에서 내 캘린더 색으로 덮습니다."

echo
echo "=== 뒷정리 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "delete from gw_schedule where title in ('그룹일정','내일정','색 보내봄');
   delete from gw_schedule_group where group_name='색확인그룹';" | sed 's/^/   /'
