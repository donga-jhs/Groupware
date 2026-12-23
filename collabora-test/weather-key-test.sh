#!/usr/bin/env bash
# 받은 인증키가 어느 창구 것인지 눌러서 확인한다
K="a3bff1e853f8b60bd36cebd7fc1d8b8ee7b36144ee49452196022951b897a455"
D=$(date +%Y%m%d)
H=$(date +%H)00

echo "키 길이: ${#K} 글자"
echo

echo "════ 1. 공공데이터포털 (apis.data.go.kr) ════"
curl -s -m 15 -o /tmp/w1.out \
  "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst?serviceKey=$K&dataType=JSON&numOfRows=10&pageNo=1&base_date=$D&base_time=$H&nx=60&ny=127"
head -c 300 /tmp/w1.out; echo

echo
echo "════ 2. 기상청 API허브 (apihub.kma.go.kr) ════"
curl -s -m 15 -o /tmp/w2.out \
  "https://apihub.kma.go.kr/api/typ01/url/kma_sfctm2.php?tm=${D}${H}&stn=108&help=0&authKey=$K"
head -c 300 /tmp/w2.out; echo

echo
echo "════ 3. API허브 — 단기예보 ════"
curl -s -m 15 -o /tmp/w3.out \
  "https://apihub.kma.go.kr/api/typ02/openApi/VilageFcstInfoService_2.0/getUltraSrtNcst?pageNo=1&numOfRows=10&dataType=JSON&base_date=$D&base_time=$H&nx=60&ny=127&authKey=$K"
head -c 400 /tmp/w3.out; echo
