#!/usr/bin/env bash
# 환경설정 화면으로 기상청 키를 넣고 날씨가 나오는지
B=http://localhost:8912
A=/tmp/admin.txt; H=/tmp/hong.txt; J=/tmp/body.json
rm -f $A $H
curl -s -c $A -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"admin","password":"1234"}' > /dev/null
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null
post() { curl -s -o /tmp/out.txt -w "%{http_code}" -b "$1" -X POST "$2" \
         -H 'Content-Type: application/json' --data-binary @$J; }

echo "=== 1. 넣기 전 설정 목록 ==="
curl -s -b $A $B/api/admin/setting/list | python3 -c "
import sys, json
for s in json.load(sys.stdin):
    print('   %-14s %-16s 값=%-14s 채워짐=%s' %
          (s['setting_cd'], s['setting_nm'], repr(s['setting_val']), s['filled']))
"

echo
echo "=== 2. 넣기 전 날씨 ==="
curl -s -b $H "$B/api/widget/weather?city=seoul" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('   받음', d['alive'], '·', d.get('message',''))
"

echo
echo "=== 3. 관리자가 키를 넣는다 (화면이 하는 일과 같은 호출) ==="
cat > $J <<'EOF'
{"setting_cd":"weather.key","setting_val":"a3bff1e853f8b60bd36cebd7fc1d8b8ee7b36144ee49452196022951b897a455"}
EOF
printf "   HTTP %s  " "$(post $A $B/api/admin/setting/save)"; cat /tmp/out.txt; echo

echo
echo "=== 4. 넣은 뒤 목록 (가려져야 한다) ==="
curl -s -b $A $B/api/admin/setting/list | python3 -c "
import sys, json
for s in json.load(sys.stdin):
    if s['setting_cd'] == 'weather.key':
        print('   화면에 보이는 값 :', s['setting_val'])
        print('   마지막 변경      :', (s['updated_at'] or '')[:16], s['updated_by'])
"

echo
echo "=== 5. 서버를 다시 띄우지 않고 날씨가 나오나 ==="
sleep 31   # 설정은 30초 동안 들고 있는다
curl -s -b $H "$B/api/widget/weather?city=seoul" | python3 -c "
import sys, json
d = json.load(sys.stdin)
if not d['alive']:
    print('   아직:', d.get('message')); raise SystemExit
print('   %s  지금 %s°  체감습도 %s%%  바람 %sm/s  %s' %
      (d['cityNm'], round(d['temp']), round(d['humidity']), d['wind'], d.get('pty') or ''))
for x in d.get('days', []):
    print('   %-4s %s  %s° ~ %s°  비올 확률 %s%%' %
          (x['label'], x['sky'], round(x['min']), round(x['max']), x['pop']))
print('   발표:', d.get('baseTime'))
"

echo
echo "=== 6. 일반 사용자가 설정을 보면 ==="
printf "   HTTP %s  " "$(curl -s -o /tmp/o -w '%{http_code}' -b $H $B/api/admin/setting/list)"; cat /tmp/o; echo

echo
echo "=== 7. 키가 설정 파일에 적혔나 (적히면 안 된다) ==="
if grep -q 'a3bff1e8' /opt/gw/src/src/main/resources/application.yml; then
  echo "   !! 파일에 적혀 있습니다"
else
  echo "   파일에는 없습니다 (DB 에만 있음)"
fi
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select setting_cd, left(setting_val, 8) || '…' from gw_setting where setting_cd='weather.key';" | sed 's/^/   DB: /'
