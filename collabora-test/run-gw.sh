#!/usr/bin/env bash
# 그룹웨어 데모 기동 (WSL)
cd /opt/gw/src || exit 1

if [ -f /opt/gw/gw.pid ] && kill -0 "$(cat /opt/gw/gw.pid)" 2>/dev/null; then
  kill "$(cat /opt/gw/gw.pid)"
  sleep 2
fi

setsid nohup java -jar /opt/gw/src/target/gw-demo-1.0.0.jar > /opt/gw/gw.log 2>&1 &
echo $! > /opt/gw/gw.pid

for i in $(seq 1 45); do
  if grep -q "Started GwApp" /opt/gw/gw.log 2>/dev/null; then break; fi
  if grep -q "Application run failed" /opt/gw/gw.log 2>/dev/null; then break; fi
  sleep 2
done

grep -E "Started GwApp|Application run failed|문서함" /opt/gw/gw.log | tail -3
echo "--- 확인 ---"
curl -s -o /dev/null -w "index    %{http_code}\n" http://localhost:8912/
curl -s -o /dev/null -w "docs     %{http_code}\n" http://localhost:8912/api/doc/list
curl -s -o /dev/null -w "board    %{http_code}\n" http://localhost:8912/api/board/list
