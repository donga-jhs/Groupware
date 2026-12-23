#!/usr/bin/env bash
# 확인하느라 들어간 데이터를 지운다
docker exec gw-pg psql -U gw -d gwdb -c \
  "delete from gw_schedule where title in ('전산팀 장비 점검','홍길동 비밀 일정','가로채기');"
docker exec gw-pg psql -U gw -d gwdb -c \
  "delete from gw_post where title in ('권한 시험 1','권한 되돌림 확인','막혀야 한다','토스트 글자 확인','서버 점검 안내');"
rm -f /opt/gw/docs/clean.txt /opt/gw/docs/eicar.txt
echo "문서함:"; ls /opt/gw/docs
