#!/usr/bin/env bash
# 사주 라이브러리(hjsh200219/fortuneteller)를 받아 빌드한다.
# 남의 코드이므로 /opt/gw/saju 한 곳에만 둔다. 우리 소스와 섞지 않는다.
set -e

DIR=/opt/gw/saju
REPO=https://github.com/hjsh200219/fortuneteller.git

if ! command -v node > /dev/null; then
  echo "node 가 없습니다"; exit 1
fi
echo "node $(node -v) · npm $(npm -v)"

if [ -d "$DIR/.git" ]; then
  echo "[1/3] 이미 받아 둠 — 최신으로"
  cd "$DIR" && git fetch --depth 1 origin main && git reset --hard origin/main
else
  echo "[1/3] 받는 중"
  rm -rf "$DIR"
  git clone --depth 1 "$REPO" "$DIR"
fi

cd "$DIR"
echo
echo "[2/3] 의존 설치"
npm ci --no-audit --no-fund 2>&1 | tail -3

echo
echo "[3/3] 빌드"
npm run build 2>&1 | tail -5

echo
echo "=== 만들어진 것 ==="
ls -la dist/ 2>/dev/null | head -8
echo
echo "=== 도구 ==="
ls dist/tools/*.js 2>/dev/null | sed 's|.*/|   |'
