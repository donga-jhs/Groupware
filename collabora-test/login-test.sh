#!/usr/bin/env bash
# 로그인과 권한이 실제로 도는지 확인
B=http://localhost:8912
J=/tmp/ck.txt
rm -f $J

echo "=== 1. 로그인 안 한 상태로 /api/auth/me ==="
curl -s $B/api/auth/me | head -c 200; echo

echo
echo "=== 2. 틀린 비밀번호 ==="
curl -s -o /tmp/r.txt -w "HTTP %{http_code}  " -X POST $B/api/auth/login \
  -H 'Content-Type: application/json' -d '{"loginId":"hong","password":"0000"}'
cat /tmp/r.txt; echo

echo
echo "=== 3. 맞는 비밀번호 (hong / 1234) ==="
curl -s -c $J -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"hong","password":"1234"}' \
| python3 -c "
import sys,json
d=json.load(sys.stdin)
u=d['user']
print('  로그인:', u['empNm'], u['titleNm'], '/', u['deptNm'], '/ 역할', u['roleCd'])
print('  보이는 메뉴:', ', '.join(m['menu_nm'] for m in d['menus']))
"

echo
echo "=== 4. 관리자 (admin / 1234) 메뉴 비교 ==="
curl -s -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginId":"admin","password":"1234"}' \
| python3 -c "
import sys,json
d=json.load(sys.stdin)
print('  보이는 메뉴:', ', '.join(m['menu_nm'] for m in d['menus']))
"

echo
echo "=== 5. 세션 유지 확인 (쿠키로 me 호출) ==="
curl -s -b $J $B/api/auth/me | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('  세션 사용자:', d['user']['empNm'] if d['user'] else '없음')
"

echo
echo "=== 6. 사람 목록 (결재선 고르기) ==="
curl -s $B/api/auth/users | python3 -c "
import sys,json
for u in json.load(sys.stdin):
    print('   %-6s %s %s (%s)' % (u['loginId'], u['empNm'], u['titleNm'] or '', u['deptNm'] or ''))
"

echo
echo "=== 7. DB 에 평문 비밀번호가 남아 있나 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select login_id, left(password, 7) from gw_emp order by emp_no limit 3;"

echo
echo "=== 8. 로그인 이력 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select login_id, result_cd, to_char(logged_at,'HH24:MI:SS') from gw_login_hist order by hist_id desc limit 5;"

echo
echo "=== 9. Flyway 적용 내역 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select version, description, success from flyway_schema_history order by installed_rank;"
