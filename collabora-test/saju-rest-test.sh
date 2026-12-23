#!/usr/bin/env bash
S=http://localhost:3100
echo "════ 1. 오늘 운세 ════"
curl -s "$S/daily?birthDate=1990-03-15&birthTime=09:00&gender=male&calendar=solar&targetDate=2026-12-01" \
 | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   날짜 :', d['date'])
print('   총운 %s · 재물 %s · 직업 %s · 건강 %s · 애정 %s' %
      (d['overallLuck'], d['wealthLuck'], d['careerLuck'], d['healthLuck'], d['loveLuck']))
print('   행운 :', d['luckyColor'], '·', d['luckyDirection'])
print('   풀이 :', d['advice'])
"

echo
echo "════ 2. 사주팔자 ════"
curl -s "$S/saju?birthDate=1990-03-15&birthTime=09:00&gender=male&calendar=solar" \
 | python3 -c "
import sys,json
d=json.load(sys.stdin)
for k in ('year','month','day','hour'):
    p=d.get(k) or {}
    print('   %-6s %s%s  (%s)' % (k, p.get('stem',''), p.get('branch',''), p.get('stemElement','')))
print('   도시 :', d.get('birthCity'), '· 달력', d.get('calendar'))
"

echo
echo "════ 3. 빠른가 ════"
for i in 1 2 3; do
  t0=$(date +%s%N)
  curl -s -o /dev/null "$S/daily?birthDate=1990-03-15&birthTime=09:00&gender=male&calendar=solar"
  t1=$(date +%s%N)
  printf "   %s 번째 %s ms\n" "$i" "$(( (t1-t0)/1000000 ))"
done

echo
echo "════ 4. 값이 모자라면 ════"
printf "   생년월일만: "; curl -s "$S/daily?birthDate=1990-03-15" | head -c 120; echo
printf "   아무것도  : HTTP %s  " "$(curl -s -o /tmp/x -w '%{http_code}' "$S/daily")"; head -c 100 /tmp/x; echo
printf "   없는 주소 : HTTP %s\n" "$(curl -s -o /dev/null -w '%{http_code}' "$S/nope")"

echo
echo "════ 5. 바깥에서는 막혔나 ════"
printf "   127.0.0.1 : HTTP %s\n" "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/health)"
IP=$(hostname -I | awk '{print $1}')
printf "   %s : HTTP %s (000 이면 막힌 것)\n" "$IP" "$(curl -s -m 3 -o /dev/null -w '%{http_code}' "http://$IP:3100/health")"
