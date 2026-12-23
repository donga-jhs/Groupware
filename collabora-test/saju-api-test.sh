#!/usr/bin/env bash
# 그룹웨어에 붙인 사주 운세 확인
B=http://localhost:8912
H=/tmp/hong.txt; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null

echo "=== 1. 사주 창구가 살았나 ==="
printf "   "; curl -s -b $H $B/api/widget/saju-alive; echo

echo
echo "=== 2. 생년월일시를 주면 — 사주 ==="
curl -s -b $H "$B/api/widget/fortune?birthDate=1990-03-15&birthTime=09:00&gender=male&calendar=solar" \
 | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   방식 :', d['mode'])
print('   등급 : %s (%s점)' % (d['grade'], d['score']))
print('   총운 %s · 재물 %s · 직업 %s · 건강 %s · 애정 %s' %
      (d['overall'], d['wealth'], d['career'], d['health'], d['love']))
print('   행운 :', d['color'], '·', d['direction'])
p = d.get('palja') or {}
print('   사주 : %s %s %s %s' % (p.get('year',''), p.get('month',''), p.get('day',''), p.get('hour','')))
print('   풀이 :', d['advice'][:70], '…')
"

echo
echo "=== 3. 띠만 주면 — 띠 운세 (예전 방식) ==="
curl -s -b $H "$B/api/widget/fortune?zodiac=horse" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   방식 : %s · %s %s %s %s점' % (d['mode'], d['emoji'], d['zodiacNm'], d['grade'], d['score']))
print('   총운 :', d['overall'])
"

echo
echo "=== 4. 아무것도 안 주면 — 띠 고르기 ==="
curl -s -b $H "$B/api/widget/fortune" | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   고름 :', d['picked'], '· 고를 띠', len(d['zodiacList']), '개')
"

echo
echo "=== 5. 여자 · 음력 ==="
curl -s -b $H "$B/api/widget/fortune?birthDate=1988-07-07&birthTime=23:30&gender=female&calendar=lunar" \
 | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   방식 %s · %s %s점 · %s %s' % (d['mode'], d['grade'], d['score'], d['color'], d['direction']))
"

echo
echo "=== 6. 사주 창구가 죽으면 띠로 돌아가나 ==="
kill "$(cat /opt/gw/saju-rest/saju.pid)" 2>/dev/null
sleep 2
curl -s -b $H "$B/api/widget/fortune?birthDate=1990-03-15&birthTime=09:00&gender=male&calendar=solar" \
 | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('   방식 :', d['mode'], '· 돌아감', d.get('fallback'))
print('   안내 :', d.get('notice'))
print('   내용 : %s %s점 — %s' % (d.get('grade'), d.get('score'), str(d.get('overall'))[:40]))
"
echo "   (다시 띄웁니다)"
bash /mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/collabora-test/saju-run.sh > /dev/null 2>&1
sleep 1
printf "   "; curl -s -b $H $B/api/widget/saju-alive; echo
