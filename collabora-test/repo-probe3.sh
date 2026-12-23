#!/usr/bin/env bash
R=hjsh200219/fortuneteller
UA='Mozilla/5.0'
api() { curl -s -m 15 -H "Accept: application/vnd.github+json" -A "$UA" "https://api.github.com/repos/$R/contents/$1"; }
raw() { curl -sL -m 15 -A "$UA" "https://raw.githubusercontent.com/$R/main/$1"; }

for d in src/tools src/core src/lib; do
  echo "════ $d ════"
  api "$d" | python3 -c "
import json, sys
d = json.load(sys.stdin)
for e in d if isinstance(d, list) else []:
    print('   %-5s %-34s %s' % (e['type'], e['name'], e.get('size','')))
"
  echo
done

echo "════ cli.ts 가 무엇을 받나 ════"
raw src/cli.ts > /tmp/cli.ts
echo "   크기: $(stat -c%s /tmp/cli.ts) 바이트"
grep -nE "argv|command|case |usage|help|birth|생년|solar|lunar" /tmp/cli.ts | head -24 | sed 's/^/   /'

echo
echo "════ 도구 이름들 (index 에서) ════"
raw src/tools/index.ts > /tmp/ti.ts 2>/dev/null
if [ -s /tmp/ti.ts ]; then
  grep -nE "name:|export (const|function)" /tmp/ti.ts | head -24 | sed 's/^/   /'
fi
