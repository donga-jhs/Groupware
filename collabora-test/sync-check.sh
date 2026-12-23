#!/usr/bin/env bash
echo "=== DB 에 적용된 마이그레이션 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select version || ' ' || description || ' ' || case when success then 'OK' else '실패' end
     from flyway_schema_history order by installed_rank;" | sed 's/^/   /'
echo
echo "=== 소스에 있는 마이그레이션 ==="
ls -1 /mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/gw-demo/src/main/resources/db/migration \
  | sed 's/^V//; s/__/ /; s/\.sql//' | sort -n | sed 's/^/   /'
echo
echo "=== 번호가 겹치는 게 있나 ==="
ls -1 /mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/gw-demo/src/main/resources/db/migration \
  | sed 's/^V\([0-9]*\)__.*/\1/' | sort -n | uniq -d | sed 's/^/   겹침 V/' || true
echo "   (위에 아무것도 없으면 안 겹칩니다)"
