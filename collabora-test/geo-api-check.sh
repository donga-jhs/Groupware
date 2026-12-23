#!/usr/bin/env bash
echo "=== 돌고 있는 jar ==="
pgrep -af jar | grep -E 'gw-demo|schedule' | sed 's/^/   /'
echo
B=http://localhost:8912
H=/tmp/h.txt; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null
echo "=== 위경도로 부르기 ==="
for p in "35.1796 129.0756 부산" "33.4996 126.5312 제주" "37.5665 126.9780 서울"; do
  set -- $p
  printf "   %-5s " "$3"
  curl -s -b $H "$B/api/widget/weather?lat=$1&lon=$2" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('%s  %s°  %s' % (d['cityNm'], round(d.get('temp') or 0), '받음' if d['alive'] else d.get('message','')))
"
done
