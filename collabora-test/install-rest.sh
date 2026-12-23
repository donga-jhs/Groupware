#!/usr/bin/env bash
# 남은 서버 부품 설치 : OpenSearch(검색) · Tika(첨부 본문 추출) · ClamAV(악성코드 검사)
# WSL Ubuntu 안에서 root 로 실행
set -u

service docker start >/dev/null 2>&1
sleep 3

echo "=== 이미지 내려받기 ==="
docker pull opensearchproject/opensearch:2.19.1 2>&1 | tail -1
docker pull apache/tika:latest-full                2>&1 | tail -1
docker pull clamav/clamav:latest                   2>&1 | tail -1

echo
echo "=== OpenSearch (9200) ==="
docker rm -f opensearch >/dev/null 2>&1
docker run -d --name opensearch -p 9200:9200 \
  -e discovery.type=single-node \
  -e DISABLE_SECURITY_PLUGIN=true \
  -e DISABLE_INSTALL_DEMO_CONFIG=true \
  -e "OPENSEARCH_JAVA_OPTS=-Xms512m -Xmx512m" \
  --restart unless-stopped \
  opensearchproject/opensearch:2.19.1 >/dev/null
echo started

echo
echo "=== Tika Server (9998) ==="
docker rm -f tika >/dev/null 2>&1
docker run -d --name tika -p 9998:9998 --restart unless-stopped \
  apache/tika:latest-full >/dev/null
echo started

echo
echo "=== ClamAV (3310) ==="
docker rm -f clamav >/dev/null 2>&1
docker run -d --name clamav -p 3310:3310 --restart unless-stopped \
  -e CLAMAV_NO_FRESHCLAMD=false \
  clamav/clamav:latest >/dev/null
echo "started (바이러스 패턴 내려받는 데 몇 분 걸린다)"

echo
echo "=== 올라오길 기다리는 중 ==="
sleep 45
docker ps --format '{{.Names}} | {{.Status}}' | grep -E 'opensearch|tika|clamav|collabora'
