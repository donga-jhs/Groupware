#!/usr/bin/env bash
# 날씨 API 후보를 실제로 찔러 본다
UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64)'

try() {
  local name="$1"; shift
  local url="$1"; shift
  local code size
  code=$(curl -s -m 12 -o /tmp/w.out -w '%{http_code}' -A "$UA" "$@" "$url" 2>/dev/null)
  size=$(stat -c%s /tmp/w.out 2>/dev/null || echo 0)
  printf "  %-36s %-4s %7s바이트  " "$name" "$code" "$size"
  head -c 170 /tmp/w.out | tr -d '\n' | tr -s ' '
  echo
}

echo "════ 키 없이 되는 곳 ════"
try "기상청 동네예보 RSS (서울 종로)" "https://www.kma.go.kr/wid/queryDFSRSS.jsp?zone=1111051500"
try "Open-Meteo (서울)"              "https://api.open-meteo.com/v1/forecast?latitude=37.5665&longitude=126.9780&current=temperature_2m,weather_code&timezone=Asia%2FSeoul"
try "wttr.in (서울)"                 "https://wttr.in/Seoul?format=j1"

echo
echo "════ 공식 (키 필요) ════"
try "공공데이터포털 단기예보"  "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst?dataType=JSON&numOfRows=1"
try "기상청 API허브"           "https://apihub.kma.go.kr/api/typ01/url/kma_sfctm2.php?tm=202612010900"

echo
echo "════ Open-Meteo 자세히 ════"
curl -s -m 12 -A "$UA" "https://api.open-meteo.com/v1/forecast?latitude=37.5665&longitude=126.9780&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=3" -o /tmp/om.json
python3 - <<'PY' 2>/dev/null || echo "   (못 읽음)"
import json
d = json.load(open('/tmp/om.json', encoding='utf-8'))
c = d.get('current', {})
print('   지금 :', c.get('temperature_2m'), d['current_units']['temperature_2m'],
      '· 체감', c.get('apparent_temperature'),
      '· 습도', c.get('relative_humidity_2m'), '%',
      '· 코드', c.get('weather_code'),
      '· 바람', c.get('wind_speed_10m'))
print('   시각 :', c.get('time'))
dd = d.get('daily', {})
for i, day in enumerate(dd.get('time', [])):
    print('   %s  %s°~%s°  강수확률 %s%%  코드 %s' % (
        day, dd['temperature_2m_min'][i], dd['temperature_2m_max'][i],
        dd['precipitation_probability_max'][i], dd['weather_code'][i]))
PY

echo
echo "════ 기상청 RSS 안을 들여다보면 ════"
curl -s -m 12 -A "$UA" "https://www.kma.go.kr/wid/queryDFSRSS.jsp?zone=1111051500" -o /tmp/kma.xml
head -c 600 /tmp/kma.xml | tr -d '\n' | tr -s ' '
echo
