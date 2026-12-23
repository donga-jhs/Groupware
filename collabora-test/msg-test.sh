#!/usr/bin/env bash
# 쪽지 확인
B=http://localhost:8912
H=/tmp/hong.txt; K=/tmp/kim.txt; L=/tmp/lee.txt; J=/tmp/body.json
rm -f $H $K $L

login() { curl -s -c "$2" -X POST $B/api/auth/login -H 'Content-Type: application/json' \
          -d "{\"loginId\":\"$1\",\"password\":\"1234\"}" > /dev/null; }
login hong $H; login kim $K; login lee $L

post() { curl -s -o /tmp/out.txt -w "%{http_code}" -b "$1" -X POST "$2" \
         -H 'Content-Type: application/json' --data-binary @$J; }
get()  { curl -s -b "$1" "$2"; }

echo "=== 1. hong 이 kim·lee 에게 한 통 보낸다 ==="
cat > $J <<'EOF'
{"title":"내일 장비 반입 건","body":"<p>내일 오전에 장비가 들어옵니다. 자리 비우지 말아 주세요.</p>","receivers":["kim","lee"]}
EOF
printf "   HTTP %s  " "$(post $H $B/api/message/send)"; cat /tmp/out.txt; echo
ID=$(python3 -c "import json;print(json.load(open('/tmp/out.txt'))['msg_id'])")

echo
echo "=== 2. 받는 사람이 비면 ==="
cat > $J <<'EOF'
{"title":"받는 사람 없음","body":"<p>x</p>","receivers":[]}
EOF
printf "   HTTP %s  " "$(post $H $B/api/message/send)"; cat /tmp/out.txt; echo

echo
echo "=== 3. 안 읽은 수 ==="
for u in kim lee hong; do
  printf "   %-5s " "$u"; get /tmp/$u.txt $B/api/message/unread; echo
done

echo
echo "=== 4. kim 받은함 ==="
get $K $B/api/message/inbox | python3 -c "
import sys,json
for m in json.load(sys.stdin):
    print('   [%s] %-18s %s  %s' % ('새' if m['read_yn']=='N' else '읽음', m['title'], m['who'], m['sent_at'][:16]))
"

echo
echo "=== 5. kim 이 열어 본다 ==="
get $K $B/api/message/$ID | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   제목 :', d['title'])
print('   보낸이:', d['sender_nm'])
for r in d['receivers']:
    print('   받는이: %-22s %s' % (r['name'], '읽음' if r['read_yn']=='Y' else '안 읽음'))
"

echo
echo "=== 6. 읽고 난 뒤 — 보낸 사람 눈에 몇 명이 읽었나 ==="
get $H $B/api/message/sent | python3 -c "
import sys,json
for m in json.load(sys.stdin):
    print('   %-18s 읽음 %s/%s  → %s' % (m['title'], m['read_cnt'], m['to_cnt'], m['who']))
"
printf "   kim 안 읽은 수 : "; get $K $B/api/message/unread; echo

echo
echo "=== 7. 내게 오지 않은 쪽지를 열면 ==="
login park /tmp/park.txt
printf "   park : HTTP %s  " "$(curl -s -o /tmp/out.txt -w '%{http_code}' -b /tmp/park.txt $B/api/message/$ID)"
cat /tmp/out.txt; echo

echo
echo "=== 8. 받는 사람이 지워도 보낸함에는 남나 ==="
printf "   kim 이 지움 : HTTP %s\n" \
  "$(curl -s -o /dev/null -w '%{http_code}' -b $K -X DELETE "$B/api/message/$ID?box=inbox")"
echo -n "   kim 받은함  : "
get $K $B/api/message/inbox | python3 -c "
import sys,json
d=json.load(sys.stdin); print(len(d),'통')
"
echo -n "   hong 보낸함 : "
get $H $B/api/message/sent | python3 -c "
import sys,json
d=json.load(sys.stdin); print(len(d),'통 —', d[0]['title'] if d else '없음')
"
echo -n "   lee 받은함  : "
get $L $B/api/message/inbox | python3 -c "
import sys,json
d=json.load(sys.stdin); print(len(d),'통')
"

echo
echo "=== 9. Flyway ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select version, description, success from flyway_schema_history order by installed_rank;" | sed 's/^/   /'
