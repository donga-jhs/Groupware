#!/usr/bin/env bash
# 첨부 본문 검색이 실제로 되는지 확인한다.
#   파일 → Tika 로 글자 추출 → OpenSearch 색인 → 검색
set -u
DOC="/opt/wopi/docs/전체화면명세_통합안(최종).xlsx"
DOC2="/opt/wopi/docs/결재문서_샘플.docx"

echo "=== 0. 서비스 확인 ==="
curl -s -o /dev/null -w "opensearch %{http_code}\n" http://localhost:9200
curl -s -o /dev/null -w "tika       %{http_code}\n" http://localhost:9998/tika

echo
echo "=== 1. Tika 로 엑셀에서 글자 뽑기 ==="
TXT=$(curl -s -T "$DOC" -H "Accept: text/plain" http://localhost:9998/tika)
echo "뽑아낸 글자 수: ${#TXT}"
echo "앞부분 미리보기:"
echo "$TXT" | tr -s ' \n' ' ' | cut -c1-200
echo

TXT2=$(curl -s -T "$DOC2" -H "Accept: text/plain" http://localhost:9998/tika)
echo "워드에서 뽑은 글자: $(echo "$TXT2" | tr -s ' \n' ' ' | cut -c1-120)"

echo
echo "=== 2. OpenSearch 에 색인 ==="
curl -s -X PUT "http://localhost:9200/gw-docs" -H 'Content-Type: application/json' -d '{
  "mappings": { "properties": {
    "title":   { "type": "text" },
    "content": { "type": "text" },
    "file":    { "type": "keyword" }
  }}
}' > /dev/null

python3 - "$DOC" <<'PY'
import json, os, sys, urllib.request
doc = sys.argv[1]
body = open(doc, 'rb').read()
req = urllib.request.Request('http://localhost:9998/tika', data=body, method='PUT',
                             headers={'Accept': 'text/plain'})
text = urllib.request.urlopen(req).read().decode('utf-8', 'replace')
payload = json.dumps({
    "title": "2026년 화면 명세서",
    "content": text,
    "file": os.path.basename(doc),
}).encode()
r = urllib.request.Request('http://localhost:9200/gw-docs/_doc/1?refresh=true',
                           data=payload, method='PUT',
                           headers={'Content-Type': 'application/json'})
print('색인 결과:', json.loads(urllib.request.urlopen(r).read())['result'])
PY

echo
echo "=== 3. 검색 ==="
for Q in 전자결재 쪽지 회의방 없는단어; do
  N=$(curl -s "http://localhost:9200/gw-docs/_search" -H 'Content-Type: application/json' \
      -d "{\"query\":{\"match\":{\"content\":\"$Q\"}}}" \
      | python3 -c "import sys,json;print(json.load(sys.stdin)['hits']['total']['value'])")
  printf "  '%s' → %s건\n" "$Q" "$N"
done

echo
echo "=== 4. 제목만 색인했다면 어떻게 되나 (비교) ==="
curl -s -X PUT "http://localhost:9200/gw-title/_doc/1?refresh=true" -H 'Content-Type: application/json' \
  -d '{"title":"2026년 화면 명세서"}' > /dev/null
N=$(curl -s "http://localhost:9200/gw-title/_search" -H 'Content-Type: application/json' \
    -d '{"query":{"match":{"title":"쪽지"}}}' \
    | python3 -c "import sys,json;print(json.load(sys.stdin)['hits']['total']['value'])")
echo "  제목만 색인 + '쪽지' 검색 → ${N}건"
