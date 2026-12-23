#!/usr/bin/env bash
# fortuneteller 의 허가·HTTP 모드·도구 목록을 본다
R=hjsh200219/fortuneteller
UA='Mozilla/5.0'
raw() { curl -sL -m 15 -A "$UA" "https://raw.githubusercontent.com/$R/main/$1"; }

echo "════ LICENSE 파일이 있나 ════"
for f in LICENSE LICENSE.md LICENSE.txt COPYING; do
  code=$(curl -sL -o /tmp/l.out -m 10 -w '%{http_code}' -A "$UA" \
    "https://raw.githubusercontent.com/$R/main/$f")
  printf "   %-14s %s\n" "$f" "$code"
  if [ "$code" = "200" ]; then head -3 /tmp/l.out | sed 's/^/      /'; fi
done

echo
echo "════ package.json ════"
raw package.json -o /tmp/p.json
raw package.json > /tmp/p.json
python3 - <<'PY'
import json
d = json.load(open('/tmp/p.json', encoding='utf-8'))
print('   이름   :', d.get('name'), d.get('version'))
print('   허가   :', d.get('license'))
print('   만든이 :', d.get('author'))
print('   노드   :', (d.get('engines') or {}).get('node'))
print('   스크립트:')
for k, v in (d.get('scripts') or {}).items():
    if any(x in k for x in ('start', 'http', 'build', 'dev')):
        print('      %-14s %s' % (k, v))
print('   의존   :', ', '.join(list((d.get('dependencies') or {}).keys())))
PY

echo
echo "════ HTTP 서버 모드 소스 ════"
for f in src/http-server.ts src/server-http.ts src/httpServer.ts src/index-http.ts; do
  code=$(curl -sL -o /tmp/h.ts -m 10 -w '%{http_code}' -A "$UA" \
    "https://raw.githubusercontent.com/$R/main/$f")
  if [ "$code" = "200" ]; then
    echo "   찾음: $f ($(stat -c%s /tmp/h.ts) 바이트)"
    grep -nE "app\.(get|post)|\.listen\(|PORT|endpoint|/mcp|/health" /tmp/h.ts | head -14 | sed 's/^/      /'
    break
  fi
done

echo
echo "════ src 안 ════"
curl -s -m 15 -H "Accept: application/vnd.github+json" -A "$UA" \
  "https://api.github.com/repos/$R/contents/src" | python3 -c "
import json, sys
d = json.load(sys.stdin)
for e in d if isinstance(d, list) else []:
    print('   %-5s %s' % (e['type'], e['name']))
"
