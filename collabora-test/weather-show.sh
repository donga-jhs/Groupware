#!/usr/bin/env bash
B=http://localhost:8912
H=/tmp/hong.txt; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null
for c in seoul busan jeju; do
  curl -s -b $H "$B/api/widget/weather?city=$c" | python3 -c "
import sys, json
d = json.load(sys.stdin)
if not d['alive']:
    print('  ', d.get('message')); raise SystemExit
print('  %s   지금 %s°  습도 %s%%  바람 %sm/s  %s   (%s 발표)' %
      (d['cityNm'], round(d['temp']), round(d['humidity']), d['wind'], d.get('pty') or '', d.get('baseTime')))
for x in d.get('days', []):
    print('     %-4s %-6s %3s° ~ %3s°   비 %s%%' %
          (x['label'], x['sky'], round(x['min']), round(x['max']), x['pop']))
"
done
