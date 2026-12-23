#!/usr/bin/env bash
echo "=== 1. 컨테이너에서 WOPI 호스트가 보이나 ==="
docker exec collabora curl -s -o /dev/null -w "container -> wopi %{http_code}\n" \
  "http://172.17.0.1:8080/wopi/files/%EA%B2%B0%EC%9E%AC%EB%AC%B8%EC%84%9C_%EC%83%98%ED%94%8C.docx"

echo "=== 2. discovery 가 알려주는 편집기 주소 ==="
curl -s http://localhost:9980/hosting/discovery \
  | grep -o 'urlsrc="[^"]*"' | sort -u | head -3

echo "=== 3. Collabora 버전 ==="
docker exec collabora coolwsd --version 2>/dev/null | head -2
