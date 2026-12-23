#!/usr/bin/env bash
# 위경도로 날씨가 나오는지 · 격자 변환이 맞는지
B=http://localhost:8912
H=/tmp/hong.txt; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null

one() {  # one <설명> <lat> <lon> <기대 nx,ny>
  printf "   %-14s " "$1"
  curl -s -b $H "$B/api/widget/weather?lat=$2&lon=$3" | python3 -c "
import sys, json
d = json.load(sys.stdin)
if not d['alive']:
    print('받지 못함 —', d.get('message')); raise SystemExit
day = (d.get('days') or [{}])[0]
print('%s  지금 %s°  %s  (오늘 %s° ~ %s°)' %
      (d['cityNm'], round(d['temp']), day.get('sky',''), round(day.get('min',0)), round(day.get('max',0))))
"
}

echo "=== 1. 위경도로 부르기 ==="
one "서울시청"   37.5665 126.9780
one "부산시청"   35.1796 129.0756
one "제주시청"   33.4996 126.5312
one "강릉시청"   37.7519 128.8761

echo
echo "=== 2. 도시로 부른 것과 같은 값이 나오나 (서울) ==="
printf "   위경도 : "; curl -s -b $H "$B/api/widget/weather?lat=37.5665&lon=126.9780" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('%s° 습도 %s%%' % (round(d['temp']), round(d['humidity'])))"
printf "   지역선택: "; curl -s -b $H "$B/api/widget/weather?city=seoul" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('%s° 습도 %s%%' % (round(d['temp']), round(d['humidity'])))"

echo
echo "=== 3. 바다 한가운데를 주면 ==="
printf "   동해 먼바다 : "
curl -s -b $H "$B/api/widget/weather?lat=37.0&lon=132.0" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('받음' if d['alive'] else '못 받음 — ' + str(d.get('message'))[:60])
"

echo
echo "=== 4. 위경도가 로그에 남나 (남으면 안 된다) ==="
if grep -qE "lat=|126\.97|37\.56" /opt/gw/gw.log 2>/dev/null; then
  echo "   !! 로그에 남아 있습니다"
else
  echo "   로그에 없습니다"
fi
