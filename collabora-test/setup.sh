#!/usr/bin/env bash
# WSL Ubuntu 안에서 실행한다. 확인용 문서를 두고 WOPI 호스트를 띄운다.
set -e

mkdir -p /opt/wopi/docs
cp -f /mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/collabora-test/wopi.py /opt/wopi/
cp -f "/mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/전체화면명세_통합안(최종).xlsx" /opt/wopi/docs/ 2>/dev/null || true

# Collabora 가 우리 쪽을 부를 때 쓸 주소 = docker 브리지 게이트웨이
GW=$(ip -4 addr show docker0 | awk '/inet /{print $2}' | cut -d/ -f1)
echo "docker gateway = $GW"
echo "$GW" > /opt/wopi/gw.txt

echo "--- docs ---"
ls -la /opt/wopi/docs
