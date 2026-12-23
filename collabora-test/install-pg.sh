#!/usr/bin/env bash
# 그룹웨어용 PostgreSQL 16 (WSL, docker)
#   로케일은 C.UTF-8 로 두고, 한글 정렬·대소문자는 DB 에서 ICU 로 처리한다.
#   (postgres 공식 이미지에 ko_KR.utf8 로케일이 없다)
set -u
service docker start >/dev/null 2>&1
sleep 3

docker rm -f gw-pg >/dev/null 2>&1
docker volume rm gw-pgdata >/dev/null 2>&1

docker run -d --name gw-pg -p 5433:5432 \
  -e POSTGRES_USER=gw \
  -e POSTGRES_PASSWORD=gw \
  -e POSTGRES_DB=gwdb \
  -e TZ=Asia/Seoul \
  -e POSTGRES_INITDB_ARGS="--encoding=UTF8 --locale-provider=icu --icu-locale=ko-KR --locale=C.UTF-8" \
  -v gw-pgdata:/var/lib/postgresql/data \
  --restart unless-stopped \
  postgres:16 >/dev/null

echo "기다리는 중…"
for i in $(seq 1 40); do
  if docker exec gw-pg pg_isready -U gw -d gwdb >/dev/null 2>&1; then break; fi
  sleep 2
done

docker ps --filter name=gw-pg --format '{{.Names}} | {{.Status}} | {{.Ports}}'
docker exec gw-pg psql -U gw -d gwdb -tAc "select version();"
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select datname, pg_encoding_to_char(encoding), datcollate, daticulocale from pg_database where datname='gwdb';"
echo "--- 접속 정보 (DBeaver) ---"
echo "  host=localhost  port=5433  db=gwdb  user=gw  password=gw"
