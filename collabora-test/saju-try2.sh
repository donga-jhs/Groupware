#!/usr/bin/env bash
cd /opt/gw/saju || exit 1

echo "════ analyze_saju 가 받는 analysisType ════"
grep -oE "analysisType[^;]{0,300}" dist/tools/analyze_saju.js | head -4 | sed 's/^/   /'
echo "   ── 소스에서 ──"
grep -oE "'[a-z_]+'" src/tools/analyze_saju.ts | sort -u | head -20 | tr '\n' ' ' | sed 's/^/   /'
echo

echo
echo "════ 되는 것들 돌려 보기 ════"
for t in basic saju palja full ten_gods yong_sin sin_sal; do
  out=$(node dist/cli.js analyze_saju "{\"birthDate\":\"1990-03-15\",\"birthTime\":\"09:00\",\"gender\":\"male\",\"calendar\":\"solar\",\"analysisType\":\"$t\"}" 2>&1 | head -c 200)
  printf "   %-10s %s\n" "$t" "$out"
done

echo
echo "════ 여자·음력도 되나 ════"
node dist/cli.js get_daily_fortune '{"birthDate":"1988-07-07","birthTime":"23:30","gender":"female","calendar":"lunar","targetDate":"2026-12-01"}' 2>&1 | head -c 400
echo

echo
echo "════ 시간을 모르면? ════"
node dist/cli.js get_daily_fortune '{"birthDate":"1990-03-15","gender":"male","calendar":"solar","targetDate":"2026-12-01"}' 2>&1 | head -c 300
echo

echo
echo "════ 같은 사람·같은 날이면 늘 같은가 ════"
for i in 1 2; do
  node dist/cli.js get_daily_fortune '{"birthDate":"1990-03-15","birthTime":"09:00","gender":"male","calendar":"solar","targetDate":"2026-12-01"}' 2>&1 \
    | python3 -c "import sys,json; d=json.load(sys.stdin); print('   총운 %s · 색 %s · %s' % (d['overallLuck'], d['luckyColor'], d['advice'][:24]))"
done

echo
echo "════ 한 번 부르는 데 걸리는 시간 ════"
t0=$(date +%s%N)
node dist/cli.js get_daily_fortune '{"birthDate":"1990-03-15","birthTime":"09:00","gender":"male","calendar":"solar","targetDate":"2026-12-01"}' > /dev/null 2>&1
t1=$(date +%s%N)
echo "   $(( (t1-t0)/1000000 )) ms  (노드를 새로 띄우는 시간 포함)"
