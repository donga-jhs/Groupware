#!/usr/bin/env bash
SRC=/mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/collabora-test/wopi.py
cp -f "$SRC" /opt/wopi/wopi.py

if [ -f /opt/wopi/wopi.pid ]; then
  kill "$(cat /opt/wopi/wopi.pid)" 2>/dev/null
  sleep 1
fi

cd /opt/wopi || exit 1
WOPI_HOST=172.17.0.1:8080 setsid nohup python3 /opt/wopi/wopi.py > /opt/wopi/wopi.log 2>&1 &
echo $! > /opt/wopi/wopi.pid
sleep 3

head -3 /opt/wopi/wopi.log
curl -s -o /dev/null -w "wopi index %{http_code}\n" http://localhost:8080/
echo "--- 문서를 고른 화면이 만들어내는 iframe 주소 ---"
curl -s "http://localhost:8080/?f=%EA%B2%B0%EC%9E%AC%EB%AC%B8%EC%84%9C_%EC%83%98%ED%94%8C.docx" \
  | grep -o 'src="[^"]*cool.html[^"]*"' | head -1
