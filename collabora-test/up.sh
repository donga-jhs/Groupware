#!/usr/bin/env bash
# Collabora + WOPI 호스트 둘 다 올린다. (WSL Ubuntu 안에서 root 로 실행)
service docker start >/dev/null 2>&1
sleep 3

if ! docker ps --filter name=collabora --format '{{.Names}}' | grep -q collabora; then
  docker rm -f collabora >/dev/null 2>&1
  docker run -d --name collabora -p 9980:9980 \
    -e 'extra_params=--o:ssl.enable=false --o:ssl.termination=false --o:logging.level=warning' \
    -e username=admin -e password=admin \
    --restart unless-stopped \
    collabora/code:latest >/dev/null
fi

if [ ! -f /opt/wopi/wopi.pid ] || ! kill -0 "$(cat /opt/wopi/wopi.pid 2>/dev/null)" 2>/dev/null; then
  cd /opt/wopi || exit 1
  WOPI_HOST=172.17.0.1:8080 setsid nohup python3 /opt/wopi/wopi.py > /opt/wopi/wopi.log 2>&1 &
  echo $! > /opt/wopi/wopi.pid
fi

sleep 12
echo "--- 상태 ---"
docker ps --filter name=collabora --format '{{.Names}} | {{.Status}} | {{.Ports}}'
curl -s -o /dev/null -w "collabora discovery %{http_code}\n" http://localhost:9980/hosting/discovery
curl -s -o /dev/null -w "wopi index        %{http_code}\n" http://localhost:8080/
docker exec collabora curl -s -o /dev/null -w "container -> wopi  %{http_code}\n" \
  "http://172.17.0.1:8080/wopi/files/%EA%B2%B0%EC%9E%AC%EB%AC%B8%EC%84%9C_%EC%83%98%ED%94%8C.docx"
echo "--- 편집기 주소 ---"
curl -s http://localhost:9980/hosting/discovery | grep -o 'urlsrc="[^"]*"' | sort -u | head -2
