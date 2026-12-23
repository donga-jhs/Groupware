#!/usr/bin/env bash
# 증시가 지워졌는지 · 날씨가 붙었는지
B=http://localhost:8912
H=/tmp/hong.txt; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null

echo "=== 1. 증시 API 가 지워졌나 ==="
printf "   /api/widget/market   HTTP %s  (404 여야 맞다)\n" \
  "$(curl -s -o /dev/null -w '%{http_code}' -b $H $B/api/widget/market)"
printf "   /api/widget/fortune  HTTP %s\n" \
  "$(curl -s -o /dev/null -w '%{http_code}' -b $H $B/api/widget/fortune)"
printf "   /api/widget/weather  HTTP %s\n" \
  "$(curl -s -o /dev/null -w '%{http_code}' -b $H "$B/api/widget/weather?city=seoul")"

echo
echo "=== 2. 날씨 — 키가 없을 때 ==="
curl -s -b $H "$B/api/widget/weather?city=seoul" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('   출처   :', d['source'])
print('   지역   :', d['cityNm'], '· 고를 수 있는 곳', len(d['cities']), '곳')
print('   받음   :', d['alive'])
print('   키 필요:', d.get('needKey'))
print('   안내   :', d.get('message', ''))
print('   지역들 :', ' '.join(c['nm'] for c in d['cities']))
"

echo
echo "=== 3. 키를 넣으면 어떻게 부르는지 (주소만 확인) ==="
echo "   https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst"
echo "     ?serviceKey=<키>&dataType=JSON&base_date=$(date +%Y%m%d)&base_time=$(date +%H)00&nx=60&ny=127"
printf "   지금 키 없이 부르면: "
curl -s -m 10 -o /tmp/kma.out -w '%{http_code}  ' \
  "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst?dataType=JSON&nx=60&ny=127"
python3 -c "
import json
try:
    d = json.load(open('/tmp/kma.out', encoding='utf-8'))
    h = d['OpenAPI_ServiceResponse']['cmmMsgHeader']
    print(h['errMsg'], '-', h['returnAuthMsg'])
except Exception:
    print(open('/tmp/kma.out', encoding='utf-8', errors='replace').read()[:100])
"

echo
echo "=== 4. 운세는 그대로인가 ==="
curl -s -b $H "$B/api/widget/fortune?zodiac=horse" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('   %s %s %s %s점 — %s' % (d['emoji'], d['zodiacNm'], d['grade'], d['score'], d['overall'][:30]))
"
