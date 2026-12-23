#!/usr/bin/env bash
B=http://localhost:8912
H=/tmp/h.txt; rm -f $H
curl -s -c $H -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' > /dev/null
echo "=== 날씨 응답 ==="
curl -s -b $H "$B/api/widget/weather?city=seoul" | head -c 400; echo
echo
echo "=== DB 설정 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select setting_cd || ' | 길이 ' || coalesce(length(setting_val),0) || ' | ' || coalesce(left(setting_val,10),'') from gw_setting;"
echo
echo "=== 설정 테이블이 존재하나 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select count(*) from information_schema.tables where table_name='gw_setting';"
echo
echo "=== Flyway ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select version from flyway_schema_history order by installed_rank desc limit 3;"
