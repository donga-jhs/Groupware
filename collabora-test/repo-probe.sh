#!/usr/bin/env bash
# GitHub 저장소 hjsh200219/fortuneteller 를 들여다본다
R=hjsh200219/fortuneteller
UA='Mozilla/5.0'
A=(-H "Accept: application/vnd.github+json" -A "$UA")

echo "════ 저장소 정보 ════"
curl -s -m 15 "${A[@]}" "https://api.github.com/repos/$R" -o /tmp/r.json
python3 - <<'PY'
import json
d = json.load(open('/tmp/r.json', encoding='utf-8'))
if d.get('message'):
    print('   ', d['message']); raise SystemExit
lic = (d.get('license') or {})
for k, v in (("이름", d.get('full_name')), ("설명", d.get('description')),
             ("언어", d.get('language')), ("허가", lic.get('spdx_id') or lic.get('name') or '없음'),
             ("별", d.get('stargazers_count')), ("포크", d.get('forks_count')),
             ("만든날", (d.get('created_at') or '')[:10]),
             ("마지막", (d.get('pushed_at') or '')[:10]),
             ("기본가지", d.get('default_branch')), ("크기", str(d.get('size')) + ' KB')):
    print('   %-7s %s' % (k, v))
PY

echo
echo "════ 맨 위 파일·폴더 ════"
curl -s -m 15 "${A[@]}" "https://api.github.com/repos/$R/contents/" -o /tmp/c.json
python3 - <<'PY'
import json
d = json.load(open('/tmp/c.json', encoding='utf-8'))
if isinstance(d, dict):
    print('   ', d.get('message')); raise SystemExit
for e in d:
    print('   %-5s %-34s %s' % (e['type'], e['name'], e.get('size', '')))
PY

echo
echo "════ 언어 구성 ════"
curl -s -m 15 "${A[@]}" "https://api.github.com/repos/$R/languages"; echo

echo
echo "════ README ════"
for b in main master; do
  curl -sL -m 15 -A "$UA" "https://raw.githubusercontent.com/$R/$b/README.md" -o /tmp/rm.md
  if [ -s /tmp/rm.md ] && ! grep -q "404" /tmp/rm.md; then
    head -c 2500 /tmp/rm.md
    break
  fi
done
echo
