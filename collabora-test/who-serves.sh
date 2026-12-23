#!/usr/bin/env bash
echo "=== 자바 프로세스 ==="
pgrep -af java | sed 's/^/   /' || echo "   없음"
echo
echo "=== 8912 를 물고 있는 것 ==="
ss -tlnp 2>/dev/null | grep 8912 | sed 's/^/   /' || echo "   없음"
echo
echo "=== gw.log 마지막 ==="
tail -4 /opt/gw/gw.log
echo
echo "=== gw.pid ==="
cat /opt/gw/gw.pid 2>/dev/null
