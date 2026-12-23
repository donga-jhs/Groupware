#!/usr/bin/env bash
J=/opt/gw/src/target/gw-demo-1.0.0.jar
echo "=== jar 안의 우리 클래스 ==="
unzip -l $J 2>/dev/null | grep -oE "BOOT-INF/classes/com/donga/gw/[a-z]+/[A-Za-z]+\.class" | sed 's|.*/||' | sort | head -30
echo
echo "=== 복사된 소스에 SettingService 가 있나 ==="
ls -la /opt/gw/src/src/main/java/com/donga/gw/common/ | sed 's/^/   /'
echo
echo "=== 윈도 쪽 원본 ==="
ls -la /mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/gw-demo/src/main/java/com/donga/gw/common/ | sed 's/^/   /'
