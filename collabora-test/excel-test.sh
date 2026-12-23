#!/usr/bin/env bash
# 엑셀 내려받기 확인
B=http://localhost:8912
H=/tmp/hong.txt; A=/tmp/admin.txt
rm -f $H $A
login() { curl -s -c "$2" -X POST $B/api/auth/login -H 'Content-Type: application/json' \
          -d "{\"loginId\":\"$1\",\"password\":\"1234\"}" > /dev/null; }
login hong $H; login admin $A

mkdir -p /tmp/xls && rm -f /tmp/xls/*

grab() {   # grab <쿠키> <경로> <설명>
  local hdr=/tmp/h.txt
  local code
  code=$(curl -s -D $hdr -o /tmp/xls/out.bin -w "%{http_code}" -b "$1" "$B$2")
  local name
  name=$(grep -i 'content-disposition' $hdr | sed "s/.*filename\*=UTF-8''//" | tr -d '\r')
  printf "   %-16s HTTP %s  " "$3" "$code"
  if [ "$code" = "200" ]; then
    local f="/tmp/xls/$3.xlsx"
    mv /tmp/xls/out.bin "$f"
    printf "%6s 바이트  파일명 %s\n" "$(stat -c%s "$f")" "$(printf '%b' "${name//%/\\x}")"
  else
    cat /tmp/xls/out.bin; echo
  fi
}

echo "=== 1. 내려받기 ==="
grab $H "/api/org/emps/excel"               조직도
grab $H "/api/board/excel"                  게시판
grab $H "/api/booking/excel"                예약
grab $A "/api/admin/user/excel"             사용자
grab $A "/api/admin/user/login-hist/excel"  접속이력

echo
echo "=== 2. 진짜 엑셀 파일인가 ==="
for f in /tmp/xls/*.xlsx; do
  printf "   %-28s %s\n" "$(basename "$f")" "$(file -b "$f")"
done

echo
echo "=== 3. 안에 든 내용 (조직도) ==="
python3 - <<'PY'
import zipfile, re
z = zipfile.ZipFile("/tmp/xls/조직도.xlsx")
xml = z.read("xl/worksheets/sheet1.xml").decode("utf-8")
# SXSSF 는 글자를 시트 안에 바로 적는다(inlineStr)
words = re.findall(r"<t[^>]*>(.*?)</t>", xml)
print("   제목 :", words[0] if words else "(없음)")
print("   칸   :", " | ".join(words[1:10]))
print("   첫 줄 :", " | ".join(words[10:17]))
PY

echo
echo "=== 4. 조건을 걸면 그만큼만 나오나 (전산팀) ==="
curl -s -b $H -o /tmp/xls/d110.xlsx "$B/api/org/emps/excel?deptCd=D110"
python3 - <<'PY'
import zipfile, re
for f, label in (('/tmp/xls/조직도.xlsx','전체'), ('/tmp/xls/d110.xlsx','전산팀')):
    z = zipfile.ZipFile(f)
    rows = re.findall(r'<row ', z.read('xl/worksheets/sheet1.xml').decode('utf-8'))
    print('   %-8s 줄 %d (제목·빈줄·칸이름 3줄 포함)' % (label, len(rows)))
PY

echo
echo "=== 5. 로그인 안 하면 ==="
printf "   HTTP %s\n" "$(curl -s -o /dev/null -w '%{http_code}' $B/api/org/emps/excel)"
echo "=== 6. 일반 사용자가 관리자 것을 받으면 ==="
printf "   HTTP %s  " "$(curl -s -o /tmp/o.txt -w '%{http_code}' -b $H $B/api/admin/user/excel)"
cat /tmp/o.txt; echo
