#!/usr/bin/env bash
# 태어난 시각 없이도 되는지
B=http://localhost:8912
H=/tmp/hong.txt; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null

show() {
  python3 -c "
import sys, json
d = json.load(sys.stdin)
if d.get('mode') != 'saju':
    print('   방식', d.get('mode'), '— 사주가 아님'); raise SystemExit
print('   방식 %s · 시각 앎 %s · %s %s점' %
      (d['mode'], d.get('timeKnown'), d['grade'], d['score']))
print('   총운 %s · 재물 %s · 직업 %s · 건강 %s · 애정 %s · 행운 %s %s' %
      (d['overall'], d['wealth'], d['career'], d['health'], d['love'], d['color'], d['direction']))
"
}

echo "=== 1. 시각 없이 (생년월일만) ==="
curl -s -b $H "$B/api/widget/fortune?birthDate=1990-03-15&gender=male&calendar=solar" | show

echo
echo "=== 2. 시각을 09:00 으로 ==="
curl -s -b $H "$B/api/widget/fortune?birthDate=1990-03-15&birthTime=09:00&gender=male&calendar=solar" | show

echo
echo "=== 3. 시각을 23:00 으로 ==="
curl -s -b $H "$B/api/widget/fortune?birthDate=1990-03-15&birthTime=23:00&gender=male&calendar=solar" | show

echo
echo "   → 시각에 따라 달라지는 게 맞습니다. 모르면 한낮(12:00)으로 봅니다."

echo
echo "=== 4. 시각 없이 여러 번 — 늘 같은가 ==="
for i in 1 2; do
  curl -s -b $H "$B/api/widget/fortune?birthDate=1990-03-15&gender=male&calendar=solar" \
   | python3 -c "import sys,json; d=json.load(sys.stdin); print('   %s %s점 %s' % (d['grade'], d['score'], d['color']))"
done

echo
echo "=== 5. 음력 · 여자 · 시각 없이 ==="
curl -s -b $H "$B/api/widget/fortune?birthDate=1988-07-07&gender=female&calendar=lunar" | show
