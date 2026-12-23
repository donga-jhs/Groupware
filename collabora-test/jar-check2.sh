#!/usr/bin/env bash
J=/opt/gw/src/target/gw-demo-1.0.0.jar
echo "=== unzip 이 있나 ==="
command -v unzip || echo "   unzip 없음 — jar 명령으로 본다"
echo
echo "=== jar 안 (앞 12줄) ==="
if command -v unzip > /dev/null; then unzip -l "$J" | head -12; else jar tf "$J" 2>/dev/null | head -12; fi
echo
echo "=== 우리 클래스 세 개 ==="
for c in SettingService WeatherService GwApp; do
  printf "   %-16s " "$c"
  if command -v unzip > /dev/null; then
    unzip -l "$J" | grep -c "$c" 
  else
    jar tf "$J" 2>/dev/null | grep -c "$c"
  fi
done
