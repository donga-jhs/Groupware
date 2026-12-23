#!/usr/bin/env bash
# 그룹웨어 데모를 WSL 안에서 빌드한다.
# 한글 경로에서는 Flowable 이 BPMN 스키마를 못 읽으므로 소스를 /opt/gw/src 로 복사해 빌드한다.
set -e

SRC=/mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/gw-demo
DST=/opt/gw/src

mkdir -p /opt/gw/docs
rm -rf "$DST"
mkdir -p "$DST"
cp -r "$SRC/pom.xml" "$SRC/src" "$DST/"

# 확인용 문서 넣기 (한 번만)
if [ ! -f "/opt/gw/docs/전체화면명세_통합안(최종).xlsx" ]; then
  cp -f "/mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/전체화면명세_통합안(최종).xlsx" /opt/gw/docs/ 2>/dev/null || true
fi
if [ ! -f /opt/gw/docs/결재문서_샘플.docx ]; then
  cp -f "/mnt/c/Users/donga/Desktop/erp-web-nais-main/Groupware/collabora-test/결재문서_샘플.docx" /opt/gw/docs/ 2>/dev/null || true
fi

cd "$DST"
mvn -q -B package -DskipTests
ls -la target/*.jar
