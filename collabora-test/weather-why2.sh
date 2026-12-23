#!/usr/bin/env bash
B=http://localhost:8912
H=/tmp/h.txt; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null
curl -s -b $H "$B/api/widget/weather?city=seoul" -o /tmp/w.json
python3 - <<'PY'
import json
d = json.load(open('/tmp/w.json', encoding='utf-8'))
for k in ("cityNm","alive","needKey","message","temp","baseTime"):
    print("   %-9s %s" % (k, d.get(k)))
print("   days   ", len(d.get('days') or []))
PY
