#!/usr/bin/env bash
# 대화(메신저) 확인
B=http://localhost:8912
H=/tmp/hong.txt; K=/tmp/kim.txt; L=/tmp/lee.txt; P=/tmp/park.txt; J=/tmp/body.json
rm -f $H $K $L $P

login() { curl -s -c "$2" -X POST $B/api/auth/login -H 'Content-Type: application/json' \
          -d "{\"loginId\":\"$1\",\"password\":\"1234\"}" > /dev/null; }
login hong $H; login kim $K; login lee $L; login park $P

post() { curl -s -o /tmp/out.txt -w "%{http_code}" -b "$1" -X POST "$2" \
         -H 'Content-Type: application/json' --data-binary @$J; }
get()  { curl -s -b "$1" "$2"; }
val()  { python3 -c "import json;print(json.load(open('/tmp/out.txt'))['$1'])"; }

echo "=== 1. hong 이 kim 과 1:1 방을 연다 ==="
echo '{"members":["kim"]}' > $J
printf "   HTTP %s  " "$(post $H $B/api/chat/rooms)"; cat /tmp/out.txt; echo
R1=$(val room_id)

echo
echo "=== 2. 같은 사람을 다시 고르면 방이 또 생기나 ==="
printf "   HTTP %s  " "$(post $H $B/api/chat/rooms)"; cat /tmp/out.txt
python3 -c "
import json
d=json.load(open('/tmp/out.txt'))
print('   →', '새로 만들었다 (잘못)' if d['created'] else '있던 방을 열었다 (맞음)')
"

echo
echo "=== 3. 말을 주고받는다 ==="
for t in "내일 장비 들어옵니다" "자리 비우지 말아 주세요"; do
  printf '{"content":"%s"}\n' "$t" > $J
  printf "   hong: %-22s HTTP %s\n" "$t" "$(post $H $B/api/chat/rooms/$R1/send)"
done
printf '{"content":"몇 시쯤이요?"}\n' > $J
printf "   kim : %-22s HTTP %s\n" "몇 시쯤이요?" "$(post $K $B/api/chat/rooms/$R1/send)"

echo
echo "=== 4. 안 읽은 수 (세지 않고 뺀다) ==="
for u in hong kim; do
  printf "   %-5s " "$u"
  get /tmp/$u.txt $B/api/chat/rooms | python3 -c "
import sys,json
for r in json.load(sys.stdin):
    print('%s · 마지막 %s · 내가 읽은 %s · 안 읽은 %s' %
          (r['name'], r['last_seq'], r['read_seq'], r['unread']), end='  ')
print()
"
done

echo
echo "=== 5. hong 이 방을 열어 보면 ==="
get $H $B/api/chat/rooms/$R1/messages | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   방:', d['room']['name'], '· 내가 읽은 자리', d['read_seq'])
for m in d['messages']:
    print('    %2d %-6s %-22s %s' % (m['seq'], '나' if m['mine'] else m['sender_nm'][:4], m['content'], m['at']))
"
echo '{}' > $J
post $H $B/api/chat/rooms/$R1/read > /dev/null
printf "   읽고 난 뒤 안 읽은 수 : "
get $H $B/api/chat/unread; echo

echo
echo "=== 6. 그룹방 ==="
echo '{"members":["kim","lee"],"room_nm":"전산팀 장비 건"}' > $J
printf "   만들기 HTTP %s  " "$(post $H $B/api/chat/rooms)"; cat /tmp/out.txt; echo
R2=$(val room_id)
printf '{"content":"다들 확인 부탁드립니다"}\n' > $J
printf "   말하기 HTTP %s\n" "$(post $H $B/api/chat/rooms/$R2/send)"
echo "   lee 눈에 보이는 방:"
get $L $B/api/chat/rooms | python3 -c "
import sys,json
for r in json.load(sys.stdin):
    print('    - %-18s %s명  안 읽은 %s  마지막: %s' % (r['name'], r['member_cnt'], r['unread'], r['last_text']))
"

echo
echo "=== 7. 남의 방을 엿보면 ==="
printf "   park : HTTP %s  " "$(curl -s -o /tmp/out.txt -w '%{http_code}' -b $P $B/api/chat/rooms/$R2/messages)"
cat /tmp/out.txt; echo
printf '{"content":"끼어들기"}\n' > $J
printf "   park 말하기 : HTTP %s  " "$(post $P $B/api/chat/rooms/$R2/send)"; cat /tmp/out.txt; echo

echo
echo "=== 8. 사람 넣기 ==="
echo '{"members":["park"]}' > $J
printf "   HTTP %s\n" "$(post $H $B/api/chat/rooms/$R2/members)"
echo "   park 눈에:"
get $P $B/api/chat/rooms | python3 -c "
import sys,json
for r in json.load(sys.stdin):
    print('    - %-18s 안 읽은 %s' % (r['name'], r['unread']))
"
echo "   (넣기 전 말은 안 읽은 수에 안 들어간다)"

echo
echo "=== 9. 나가기 ==="
printf "   lee 나감 : HTTP %s\n" \
  "$(curl -s -o /dev/null -w '%{http_code}' -b $L -X DELETE $B/api/chat/rooms/$R2)"
echo -n "   남은 사람끼리 이어지나 : "
get $H $B/api/chat/rooms/$R2/messages | python3 -c "
import sys,json
d=json.load(sys.stdin)
print(len(d['messages']), '마디 ·', d['messages'][-1]['content'])
"

echo
echo "=== 10. 빈 말 ==="
printf '{"content":"   "}\n' > $J
printf "   HTTP %s  " "$(post $H $B/api/chat/rooms/$R1/send)"; cat /tmp/out.txt; echo

echo
echo "=== 11. Flyway ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select version, description, success from flyway_schema_history order by installed_rank;" | sed 's/^/   /'
