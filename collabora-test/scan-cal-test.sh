#!/usr/bin/env bash
# 첨부 검사(ClamAV) 와 일정(API) 확인
B=http://localhost:8912
H=/tmp/hong.txt
K=/tmp/kim.txt
J=/tmp/body.json
rm -f $H $K

login() { curl -s -c "$2" -X POST $B/api/auth/login -H 'Content-Type: application/json' \
          -d "{\"loginId\":\"$1\",\"password\":\"1234\"}" > /dev/null; }
login hong $H
login kim  $K

post() { curl -s -o /tmp/out.txt -w "%{http_code}" -b "$1" -X POST "$2" \
         -H 'Content-Type: application/json' --data-binary @$J; }

echo "=== 1. 검사기가 살아 있나 ==="
curl -s -b $H $B/api/doc/scanner; echo

echo
echo "=== 2. 바이러스 흉내 파일(EICAR)을 올려 본다 ==="
# 전 세계 백신이 '바이러스로 치기로' 약속한 68글자. 실제로 해롭지 않다.
printf 'X5O!P%%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*' > /tmp/eicar.txt
printf "   HTTP %s  " \
  "$(curl -s -o /tmp/out.txt -w '%{http_code}' -b $H -F "file=@/tmp/eicar.txt" "$B/api/doc/upload?user=hong")"
cat /tmp/out.txt; echo
echo "   문서함에 들어갔나:"
curl -s -b $H "$B/api/doc/list?user=hong" | python3 -c "
import sys,json
for d in json.load(sys.stdin): print('    -', d['name'])
"

echo
echo "=== 3. 멀쩡한 파일은 올라가나 ==="
printf '그룹웨어 첨부 검사 확인용 문서입니다. 결산 자료 초안.\n' > /tmp/clean.txt
printf "   HTTP %s  " \
  "$(curl -s -o /tmp/out.txt -w '%{http_code}' -b $H -F "file=@/tmp/clean.txt" "$B/api/doc/upload?user=hong")"
head -c 90 /tmp/out.txt; echo

echo
echo "=== 4. 일정 — 종류 ==="
curl -s -b $H $B/api/schedule/kinds | python3 -c "
import sys,json
for k in json.load(sys.stdin): print('   ', k['code_cd'], k['code_nm'], k['color'])
"

echo
echo "=== 5. 일정 — 누가 무엇을 보나 ==="
F=$(date -d '-1 day' +%Y-%m-%d); T=$(date -d '+30 day' +%Y-%m-%d)
for u in hong kim; do
  C=/tmp/$u.txt
  echo "   [$u]"
  curl -s -b $C "$B/api/schedule/list?from=$F&to=$T" | python3 -c "
import sys,json
for s in json.load(sys.stdin):
    print('     %-4s %-16s %s (%s)' % (s['kind_cd'], s['title'], s['start_at'][:16], s['owner_nm']))
"
done

echo
echo "=== 6. 개인 일정은 남에게 안 내려가나 ==="
printf '{"title":"홍길동 비밀 일정","kind_cd":"P","start_at":"%sT20:00:00","end_at":"%sT21:00:00"}\n' \
  "$(date +%Y-%m-%d)" "$(date +%Y-%m-%d)" > $J
printf "   hong 이 개인 일정 넣기 : HTTP %s  " "$(post $H $B/api/schedule/save)"; cat /tmp/out.txt; echo
ID=$(python3 -c "import json;print(json.load(open('/tmp/out.txt'))['sched_id'])" 2>/dev/null)
echo -n "   kim 눈에 보이나       : "
curl -s -b $K "$B/api/schedule/list?from=$F&to=$T" | python3 -c "
import sys,json
hit=[s for s in json.load(sys.stdin) if s['title']=='홍길동 비밀 일정']
print('보임 (잘못)' if hit else '안 보임 (맞음)')
"

echo
echo "=== 7. 남의 일정은 못 고치나 ==="
printf '{"sched_id":%s,"title":"가로채기","kind_cd":"P","start_at":"%sT20:00:00","end_at":"%sT21:00:00"}\n' \
  "$ID" "$(date +%Y-%m-%d)" "$(date +%Y-%m-%d)" > $J
printf "   kim 이 고치면 : HTTP %s  " "$(post $K $B/api/schedule/save)"; cat /tmp/out.txt; echo
printf "   끝이 더 빠르면: HTTP %s  " \
  "$(printf '{"title":"거꾸로","kind_cd":"P","start_at":"%sT20:00:00","end_at":"%sT19:00:00"}\n' \
      "$(date +%Y-%m-%d)" "$(date +%Y-%m-%d)" > $J; post $H $B/api/schedule/save)"; cat /tmp/out.txt; echo
printf "   본인이 지우면 : HTTP %s\n" \
  "$(curl -s -o /dev/null -w '%{http_code}' -b $H -X DELETE $B/api/schedule/$ID)"

echo
echo "=== 8. 지금 붙어 있는 사람 (WebSocket) ==="
curl -s -b $H $B/api/notify/online; echo

echo
echo "=== 9. Flyway ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select version, description, success from flyway_schema_history order by installed_rank;" | sed 's/^/   /'
