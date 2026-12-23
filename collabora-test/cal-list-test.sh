#!/usr/bin/env bash
B=http://localhost:8912
H=/tmp/hong.txt; J=/tmp/body.json; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null
post() { curl -s -o /tmp/out.txt -w "%{http_code}" -b $H -X POST "$1" \
         -H 'Content-Type: application/json' --data-binary @$J; }
D=$(date +%Y-%m-%d)

echo "=== 그룹 없이 개인 일정 하나 ==="
printf '{"title":"색시험A","kind_cd":"P","start_at":"%sT08:00","end_at":"%sT09:00"}\n' "$D" "$D" > $J
printf "   HTTP %s  " "$(post $B/api/schedule/save)"; cat /tmp/out.txt; echo

echo
echo "=== 그룹을 만들고 그 안에 하나 ==="
cat > $J <<'EOF'
{"name":"색시험그룹","color":"#2e9e5b","users":[],"viewers":[]}
EOF
post $B/api/schedule/groups > /dev/null
GID=$(python3 -c "import json;print(json.load(open('/tmp/out.txt'))['group_id'])")
printf '{"title":"색시험B","kind_cd":"P","group_id":%s,"start_at":"%sT10:00","end_at":"%sT11:00"}\n' "$GID" "$D" "$D" > $J
printf "   HTTP %s  (그룹 %s)\n" "$(post $B/api/schedule/save)" "$GID"

echo
echo "=== DB ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select sched_id, title, kind_cd, owner_id, coalesce(group_id::text,'-'), coalesce(event_color,'-'), start_at
     from gw_schedule where title like '색시험%' order by sched_id;" | sed 's/^/   /'

echo
echo "=== 목록 API 가 주는 것 (날것) ==="
curl -s -b $H "$B/api/schedule/list?from=$D&to=$(date -d "+1 day" +%Y-%m-%d)" -o /tmp/list.json
echo "   길이: $(stat -c%s /tmp/list.json) 바이트"
python3 - <<'PY'
import json
d = json.load(open('/tmp/list.json', encoding='utf-8'))
print('   건수:', len(d))
for s in d:
    print('    %-14s kind=%s group=%s color=%s' %
          (s.get('title'), s.get('kind_cd'), s.get('group_id'), s.get('color')))
PY

echo
echo "=== 뒷정리 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "delete from gw_schedule where title like '색시험%'; delete from gw_schedule_group where group_name='색시험그룹';" | sed 's/^/   /'
