#!/usr/bin/env bash
# WOPI 호스트 기동 (WSL Ubuntu 안에서 실행)
cd /opt/wopi || exit 1

if [ -f wopi.pid ] && kill -0 "$(cat wopi.pid)" 2>/dev/null; then
  kill "$(cat wopi.pid)"
  sleep 1
fi

WOPI_HOST=172.17.0.1:8080 setsid nohup python3 /opt/wopi/wopi.py > /opt/wopi/wopi.log 2>&1 &
echo $! > /opt/wopi/wopi.pid
sleep 3

echo "pid=$(cat /opt/wopi/wopi.pid)"
curl -s -o /dev/null -w "index %{http_code}\n" http://localhost:8080/
curl -s -o /dev/null -w "checkfileinfo %{http_code}\n" \
  "http://localhost:8080/wopi/files/$(python3 -c "import urllib.parse;print(urllib.parse.quote('결재문서_샘플.docx'))")"
head -3 /opt/wopi/wopi.log
