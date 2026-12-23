#!/usr/bin/env bash
# 사람마다 오늘의 운세가 다르게 나오는지
B=http://localhost:8912

echo "=== 1. DB 에 들어간 생년월일 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select login_id, emp_nm, birth_dt, coalesce(birth_time,'(모름)'), gender_cd, calendar_cd, birth_made
     from gw_emp order by emp_no;" \
  | awk -F'|' '{printf "   %-6s %-6s %-11s %-7s %s %s  임의값=%s\n", $1,$2,$3,$4,$5,$6,$7}'

echo
echo "=== 2. 사람마다 로그인해서 오늘의 운세 ==="
for u in hong kim choi lee park jung seo admin; do
  C=/tmp/c_$u.txt; rm -f $C
  curl -s -c $C -X POST $B/api/auth/login -H 'Content-Type: application/json' \
    -d "{\"loginId\":\"$u\",\"password\":\"1234\"}" > /dev/null
  curl -s -b $C "$B/api/widget/fortune" | python3 -c "
import sys, json
d = json.load(sys.stdin)
if d.get('mode') != 'saju':
    print('   %-6s 사주 아님 (%s)' % ('$u', d.get('mode'))); raise SystemExit
print('   %-6s %-5s %-4s %3s점  재물%3s 직업%3s 건강%3s 애정%3s  %s %s%s' % (
    '$u', d.get('who',''), d['grade'], d['score'],
    d['wealth'], d['career'], d['health'], d['love'],
    d['color'], d['direction'],
    '  [시각모름]' if d.get('timeKnown') is False else ''))
"
done

echo
echo "=== 3. 같은 사람을 다시 부르면 같은가 ==="
for i in 1 2; do
  curl -s -b /tmp/c_hong.txt "$B/api/widget/fortune" \
   | python3 -c "import sys,json; d=json.load(sys.stdin); print('   %s %s점 %s' % (d['grade'], d['score'], d['color']))"
done

echo
echo "=== 4. 생년월일이 없는 사람을 만들면 서버가 채우나 ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "insert into gw_emp (emp_no, login_id, emp_nm, dept_cd, title_nm, password, role_cd)
   values ('E100','test1','시험사원','D110','사원','x','USER')
   on conflict (emp_no) do nothing;
   update gw_emp set birth_dt = null, birth_made = false where emp_no = 'E100';" > /dev/null
echo "   넣기 전:"
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select login_id, coalesce(birth_dt::text,'(없음)'), birth_made from gw_emp where emp_no='E100';" | sed 's/^/     /'
echo "   서버를 다시 띄웁니다"
bash /mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/collabora-test/run-gw.sh > /dev/null 2>&1
echo "   채운 뒤:"
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select login_id, birth_dt, birth_time, gender_cd, birth_made from gw_emp where emp_no='E100';" | sed 's/^/     /'

echo "   한 번 더 띄워도 그대로인가 (날짜가 바뀌면 안 된다)"
bash /mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/collabora-test/run-gw.sh > /dev/null 2>&1
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select birth_dt, birth_time from gw_emp where emp_no='E100';" | sed 's/^/     /'

echo
echo "   뒷정리"
docker exec gw-pg psql -U gw -d gwdb -tAc "delete from gw_emp where emp_no='E100';" | sed 's/^/     /'
