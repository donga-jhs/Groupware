#!/usr/bin/env bash
# 3~6 단계가 실제로 도는지 확인한다.
B=http://localhost:8912
H=/tmp/hong.txt
A=/tmp/admin.txt
J=/tmp/body.json
rm -f $H $A

login() { curl -s -c "$2" -X POST $B/api/auth/login -H 'Content-Type: application/json' \
          -d "{\"loginId\":\"$1\",\"password\":\"1234\"}"; }

# code <쿠키> <메서드> <url>   — 본문은 $J 에 미리 써 둔다
post() {
  curl -s -o /tmp/out.txt -w "%{http_code}" -b "$1" -X POST "$2" \
       -H 'Content-Type: application/json' --data-binary @$J
}
get() { curl -s -o /tmp/out.txt -w "%{http_code}" -b "$1" "$2"; }
plain() { curl -s -o /tmp/out.txt -w "%{http_code}" "$1"; }

echo "=== 1. 메뉴가 역할대로 나오나 ==="
login hong $H | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('  hong  :', ', '.join(m['menu_nm'] for m in d['menus']))
"
login admin $A | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('  admin :', ', '.join(m['menu_nm'] for m in d['menus']))
"

echo
echo "=== 2. 조직도 트리 ==="
curl -s -b $H $B/api/org/tree | python3 -c "
import sys,json
def walk(ns, d=0):
    for n in ns:
        print('   ' + '  '*d + n['dept_nm'], '·', n['emp_cnt'], '명',
              ('· 부서장 ' + n['head_nm']) if n['head_nm'] else '')
        walk(n.get('children') or [], d+1)
walk(json.load(sys.stdin))
"

echo
echo "=== 3. 부서를 고르면 아래 부서까지 (경영지원본부 D100) ==="
curl -s -b $H "$B/api/org/emps?deptCd=D100" | python3 -c "
import sys,json
for e in json.load(sys.stdin):
    print('   %-6s %s %s / %s' % (e['login_id'], e['emp_nm'], e['title_nm'], e['dept_nm']))
"

echo
echo "=== 4. 사람 찾기 (대소문자 무시) — 'KIM' ==="
curl -s -b $H "$B/api/org/emps?q=KIM" | python3 -c "
import sys,json
for e in json.load(sys.stdin): print('   ', e['emp_nm'], '/', e['login_id'])
"

echo
echo "=== 5. 일반 사용자가 관리자 API 를 치면 ==="
printf "   사용자 관리 : HTTP %s  " "$(get $H $B/api/admin/user/list)"; cat /tmp/out.txt; echo
printf "   메뉴 관리   : HTTP %s  " "$(get $H $B/api/admin/menu/list)"; cat /tmp/out.txt; echo
printf "   관리자 본인 : HTTP %s\n" "$(get $A $B/api/admin/user/list)"

echo
echo "=== 6. 메뉴 권한을 끄면 서버가 막나 (게시판 쓰기) ==="
cat > $J <<'EOF'
{"title":"권한 시험 1","body":"<p>시험</p>","writer":"hong","notice":false}
EOF
printf "   끄기 전 글쓰기 : HTTP %s\n" "$(post $H $B/api/board)"

cat > $J <<'EOF'
{"role_cd":"USER","menu_cd":"M050","read_yn":"Y","write_yn":"N"}
EOF
post $A $B/api/admin/menu/auth > /dev/null

cat > $J <<'EOF'
{"title":"막혀야 한다","body":"<p>x</p>","writer":"hong","notice":false}
EOF
printf "   쓰기 끈 뒤     : HTTP %s  " "$(post $H $B/api/board)"; cat /tmp/out.txt; echo
printf "   읽기는 되나    : HTTP %s\n" "$(get $H $B/api/board/list)"

cat > $J <<'EOF'
{"role_cd":"USER","menu_cd":"M050","read_yn":"Y","write_yn":"Y"}
EOF
post $A $B/api/admin/menu/auth > /dev/null

cat > $J <<'EOF'
{"title":"권한 되돌림 확인","body":"<p>ok</p>","writer":"hong","notice":false}
EOF
printf "   되돌린 뒤      : HTTP %s\n" "$(post $H $B/api/board)"

echo
echo "=== 7. 공통코드에 회의실을 넣으면 예약 화면이 따라오나 ==="
cat > $J <<'EOF'
{"group_cd":"ROOM","code_cd":"R9","code_nm":"시험용 회의실","sort_no":9,"use_yn":"Y"}
EOF
post $A $B/api/admin/code/save > /dev/null
echo "   예약 자원 목록:"
curl -s -b $H $B/api/booking/resources | python3 -c "
import sys,json
for r in json.load(sys.stdin): print('    -', r['code_cd'], r['code_nm'])
"

echo
echo "=== 8. 예약 — 저장 · 겹침 · 남의 예약 ==="
D=$(date +%Y-%m-%d)

printf '{"resource_cd":"R9","title":"시험 예약","start_at":"%sT15:00:00","end_at":"%sT16:00:00"}\n' "$D" "$D" > $J
printf "   새 예약        : HTTP %s  " "$(post $H $B/api/booking/save)"; cat /tmp/out.txt; echo
NEW=$(python3 -c "import json;print(json.load(open('/tmp/out.txt'))['booking_id'])" 2>/dev/null)

printf '{"resource_cd":"R9","title":"겹침","start_at":"%sT15:30:00","end_at":"%sT16:30:00"}\n' "$D" "$D" > $J
printf "   겹치게 또      : HTTP %s  " "$(post $H $B/api/booking/save)"; cat /tmp/out.txt; echo

printf '{"resource_cd":"R9","title":"거꾸로","start_at":"%sT18:00:00","end_at":"%sT17:00:00"}\n' "$D" "$D" > $J
printf "   끝이 더 빠르면 : HTTP %s  " "$(post $H $B/api/booking/save)"; cat /tmp/out.txt; echo

printf '{"booking_id":%s,"resource_cd":"R9","title":"관리자가 옮김","start_at":"%sT17:00:00","end_at":"%sT18:00:00"}\n' "$NEW" "$D" "$D" > $J
printf "   관리자가 옮김  : HTTP %s  " "$(post $A $B/api/booking/save)"; cat /tmp/out.txt; echo

echo "   kim 으로 로그인해 남의 예약을 건드려 본다"
login kim /tmp/kim.txt > /dev/null
printf '{"booking_id":%s,"resource_cd":"R9","title":"가로채기","start_at":"%sT19:00:00","end_at":"%sT20:00:00"}\n' "$NEW" "$D" "$D" > $J
printf "   남이 고치면    : HTTP %s  " "$(post /tmp/kim.txt $B/api/booking/save)"; cat /tmp/out.txt; echo

printf "   본인이 취소    : HTTP %s\n" \
  "$(curl -s -o /tmp/out.txt -w '%{http_code}' -b $H -X DELETE $B/api/booking/$NEW)"
curl -s -b $A -X DELETE "$B/api/admin/code/ROOM/R9" > /dev/null
echo "   시험용 회의실 코드는 지웠습니다."

echo
echo "=== 9. 사용자 관리 ==="
curl -s -b $A $B/api/admin/user/list | python3 -c "
import sys,json
for u in json.load(sys.stdin)[:4]:
    print('   %-6s %-5s %-8s %-6s 마지막접속 %s' % (u['login_id'], u['emp_nm'],
          u['dept_nm'], u['role_cd'], (u['last_login'] or '—')[:16]))
"
printf "   비밀번호 초기화: HTTP %s  " \
  "$(curl -s -o /tmp/out.txt -w '%{http_code}' -b $A -X POST $B/api/admin/user/E006/reset-password)"
cat /tmp/out.txt; echo
echo "   DB 에 들어간 모양:"
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select login_id, left(password,7) from gw_emp where emp_no='E006';" | sed 's/^/    /'
echo "   초기화한 비밀번호로 로그인되나:"
curl -s -o /tmp/out.txt -w '    HTTP %{http_code}\n' -X POST $B/api/auth/login \
  -H 'Content-Type: application/json' -d '{"loginId":"jung","password":"1234"}'

echo
echo "=== 10. React 화면이 서빙되나 ==="
printf "   /            : HTTP %s\n" "$(plain $B/)"
printf "   /org (직접)  : HTTP %s " "$(plain $B/org)"
grep -o '<title>[^<]*</title>' /tmp/out.txt | sed 's/^/ /'
printf "   /admin/menu  : HTTP %s\n" "$(plain $B/admin/menu)"
echo "   내려받는 파일:"
curl -s $B/ | grep -o 'assets/[^"]*' | sed 's/^/    /'
printf "   없는 API     : HTTP %s  " "$(get $A $B/api/nope)"
head -c 60 /tmp/out.txt; echo

echo
echo "=== 11. Flyway ==="
docker exec gw-pg psql -U gw -d gwdb -tAc \
  "select version, description, success from flyway_schema_history order by installed_rank;" | sed 's/^/   /'
