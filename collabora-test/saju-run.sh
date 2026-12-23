#!/usr/bin/env bash
# 사주 어댑터 기동 (WSL)
SRC=/mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/gw-saju/server.mjs
DST=/opt/gw/saju-rest
mkdir -p $DST
cp -f "$SRC" $DST/server.mjs

if [ -f $DST/saju.pid ] && kill -0 "$(cat $DST/saju.pid)" 2>/dev/null; then
  kill "$(cat $DST/saju.pid)"
  sleep 1
fi

setsid nohup node $DST/server.mjs > $DST/saju.log 2>&1 &
echo $! > $DST/saju.pid

for i in $(seq 1 20); do
  grep -q "대기 중" $DST/saju.log 2>/dev/null && break
  sleep 1
done

echo "=== 기동 ==="
tail -2 $DST/saju.log
echo
echo "=== 확인 ==="
curl -s -o /dev/null -w "  /health  HTTP %{http_code}\n" http://localhost:3100/health
curl -s http://localhost:3100/health; echo
