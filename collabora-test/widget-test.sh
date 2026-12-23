#!/usr/bin/env bash
# 증시 · 운세 위젯 확인
B=http://localhost:8912
H=/tmp/hong.txt; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null

echo "=== 1. 증시 ==="
curl -s -b $H $B/api/widget/market | python3 -c "
import sys,json
d=json.load(sys.stdin)
print("   출처:", d["source"], "· 기준", d["at"], "·", d.get("status",""), "·", "받아옴" if d["alive"] else "못 받음")
for q in d['items']:
    sign = '▲' if q['diff']>0 else ('▼' if q['diff']<0 else '-')
    print("   %-5s %-9s %12s  %s %-9s %7s%%  %s" % (q["group"], q["name"], format(q["price"], ","), sign, abs(q["diff"]), q["rate"], q.get("tradedAt","")))
"

echo
echo "=== 2. 두 번째 호출은 받아 둔 값을 쓰나 ==="
t0=$(date +%s%N); curl -s -b $H -o /dev/null $B/api/widget/market; t1=$(date +%s%N)
echo "   걸린 시간: $(( (t1-t0)/1000000 )) ms  (처음엔 1초 넘게 걸린다)"

echo
echo "=== 3. 운세 — 띠를 안 고르면 ==="
curl -s -b $H $B/api/widget/fortune | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   고름:', d['picked'], '· 고를 수 있는 띠', len(d['zodiacList']), '개')
print('   예:', ', '.join(z['nm'] for z in d['zodiacList'][:6]), '…')
"

echo
echo "=== 4. 운세 — 1990년생(말띠) ==="
curl -s -b $H "$B/api/widget/fortune?birthYear=1990" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   %s %s  %s  %s점' % (d['emoji'], d['zodiacNm'], d['grade'], d['score']))
print('   총운:', d['overall'])
print('   일  :', d['work'])
print('   돈  :', d['money'])
print('   건강:', d['health'])
print('   행운: %s · %s번' % (d['color'], d['number']))
print('  ', d['notice'])
"

echo
echo "=== 5. 같은 날 같은 띠면 늘 같은가 (세 번 호출) ==="
for i in 1 2 3; do
  curl -s -b $H "$B/api/widget/fortune?birthYear=1990" | python3 -c "
import sys,json; d=json.load(sys.stdin); print('   %s %s %s' % (d['grade'], d['score'], d['overall'][:22]))
"
done

echo
echo "=== 6. 띠가 다르면 달라지나 ==="
for z in rat ox tiger dragon horse pig; do
  curl -s -b $H "$B/api/widget/fortune?zodiac=$z" | python3 -c "
import sys,json; d=json.load(sys.stdin); print('   %-5s %-3s %3s점  %s' % (d['zodiacNm'], d['grade'], d['score'], d['overall'][:26]))
"
done

echo
echo "=== 7. 로그인 안 하면 ==="
printf "   증시 HTTP %s · 운세 HTTP %s\n" \
  "$(curl -s -o /dev/null -w '%{http_code}' $B/api/widget/market)" \
  "$(curl -s -o /dev/null -w '%{http_code}' $B/api/widget/fortune)"
