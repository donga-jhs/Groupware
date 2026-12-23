#!/usr/bin/env bash
# 정기 작업 확인
B=http://localhost:8912
H=/tmp/hong.txt; A=/tmp/admin.txt; J=/tmp/body.json
rm -f $H $A
login() { curl -s -c "$2" -X POST $B/api/auth/login -H 'Content-Type: application/json' \
          -d "{\"loginId\":\"$1\",\"password\":\"1234\"}" > /dev/null; }
login hong $H; login admin $A

post() { curl -s -o /tmp/out.txt -w "%{http_code}" -b "$1" -X POST "$2" \
         -H 'Content-Type: application/json' --data-binary @$J; }

echo "=== 1. 잡혀 있는 작업 ==="
curl -s -b $A $B/api/admin/job/list | python3 -c "
import sys,json
for j in json.load(sys.stdin):
    print('   %-20s %-12s 다음 %s  (%s)' % (j['job_nm'], j['when'], (j['next'] or '')[:19], j['state']))
"

echo
echo "=== 2. 일반 사용자가 보면 ==="
printf "   HTTP %s  " "$(curl -s -o /tmp/o.txt -w '%{http_code}' -b $H $B/api/admin/job/list)"
cat /tmp/o.txt; echo

echo
echo "=== 3. 10분 안에 시작하는 예약을 하나 넣는다 ==="
S=$(date -d '+6 minute' '+%Y-%m-%dT%H:%M:00')
E=$(date -d '+66 minute' '+%Y-%m-%dT%H:%M:00')
printf '{"resource_cd":"R3","title":"알림 시험 회의","start_at":"%s","end_at":"%s"}\n' "$S" "$E" > $J
printf "   예약 HTTP %s  " "$(post $H $B/api/booking/save)"; cat /tmp/out.txt; echo
BID=$(python3 -c "import json;print(json.load(open('/tmp/out.txt'))['booking_id'])")
echo "   시작 시각: $S (지금부터 6분 뒤)"

echo
echo "=== 4. 지금 돌려 본다 — 아직 10분 밖이라 안 알려야 정상 ==="
curl -s -b $A -X POST "$B/api/admin/job/%ED%9A%8C%EC%9D%98%2010%EB%B6%84%20%EC%A0%84%20%EC%95%8C%EB%A6%BC/run" > /dev/null
sleep 2
curl -s -b $A "$B/api/admin/job/log?limit=1" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   →', d[0]['detail'] if d else '(이력 없음)')
"

echo
echo "=== 5. 시작 시각을 3분 뒤로 당긴다 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "update gw_booking set start_at = now() + interval '3 minute' where booking_id = $BID;" | sed 's/^/   /'

echo "   다시 돌린다"
curl -s -b $A -X POST "$B/api/admin/job/%ED%9A%8C%EC%9D%98%2010%EB%B6%84%20%EC%A0%84%20%EC%95%8C%EB%A6%BC/run" > /dev/null
sleep 2
curl -s -b $A "$B/api/admin/job/log?limit=1" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   →', d[0]['detail'] if d else '(이력 없음)')
"

echo
echo "=== 6. 두 번 알리지 않나 (같은 작업을 또 돌린다) ==="
curl -s -b $A -X POST "$B/api/admin/job/%ED%9A%8C%EC%9D%98%2010%EB%B6%84%20%EC%A0%84%20%EC%95%8C%EB%A6%BC/run" > /dev/null
sleep 2
curl -s -b $A "$B/api/admin/job/log?limit=1" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   →', d[0]['detail'] if d else '(이력 없음)')
"
echo "   DB 에 적힌 알림 시각:"
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select title, to_char(remind_at,'HH24:MI:SS') from gw_booking where booking_id = $BID;" | sed 's/^/     /'

echo
echo "=== 7. 나머지 두 작업도 돌려 본다 ==="
for j in "%EB%AF%B8%EC%B2%98%EB%A6%AC%20%EA%B2%B0%EC%9E%AC%20%EB%8F%85%EC%B4%89" \
         "%EC%95%BC%EA%B0%84%20%EC%83%89%EC%9D%B8%20%EB%8B%A4%EC%8B%9C%20%EB%A7%8C%EB%93%A4%EA%B8%B0"; do
  curl -s -b $A -X POST "$B/api/admin/job/$j/run" > /dev/null
done
sleep 3
curl -s -b $A "$B/api/admin/job/log?limit=6" | python3 -c "
import sys,json
for l in json.load(sys.stdin):
    print('   %-22s %-6s %5sms  %s' % (l['job_nm'], l['result_cd'], l['ms'], l['detail']))
"

echo
echo "=== 8. 멈췄다 다시 ==="
for a in pause resume; do
  printf "   %-7s HTTP %s  " "$a" \
    "$(curl -s -o /tmp/o.txt -w '%{http_code}' -b $A -X POST "$B/api/admin/job/%EC%95%BC%EA%B0%84%20%EC%83%89%EC%9D%B8%20%EB%8B%A4%EC%8B%9C%20%EB%A7%8C%EB%93%A4%EA%B8%B0/$a")"
  cat /tmp/o.txt; echo
done

echo
echo "=== 9. 뒷정리 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc "delete from gw_booking where booking_id = $BID;" | sed 's/^/   /'

echo
echo "=== 10. Flyway ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select version, description, success from flyway_schema_history order by installed_rank;" | sed 's/^/   /'
