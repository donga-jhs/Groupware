#!/usr/bin/env bash
echo "=== /opt/gw/releases ==="
ls -la --time-style=+%m-%d\ %H:%M /opt/gw/releases/ 2>/dev/null || echo "   없음"
echo
echo "=== 내가 만든 jar ==="
ls -la --time-style=+%m-%d\ %H:%M /opt/gw/src/target/gw-demo-1.0.0.jar
echo
echo "=== 돌고 있는 jar 안에 환경설정이 들어 있나 ==="
for j in /opt/gw/releases/schedule.jar /opt/gw/src/target/gw-demo-1.0.0.jar; do
  [ -f "$j" ] || continue
  printf "   %-40s " "$(basename $j)"
  if unzip -l "$j" 2>/dev/null | grep -q "SettingService"; then echo "환경설정 있음"; else echo "환경설정 없음 (옛 버전)"; fi
done
echo
echo "=== /opt/gw 안에 기동 스크립트가 더 있나 ==="
ls -la /opt/gw/*.sh 2>/dev/null | sed 's/^/   /' || echo "   없음"
