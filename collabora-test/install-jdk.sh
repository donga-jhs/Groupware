#!/usr/bin/env bash
# 자동 업데이트가 dpkg 잠금을 놓을 때까지 기다렸다가 JDK 21 + Maven 설치
export DEBIAN_FRONTEND=noninteractive

for i in $(seq 1 90); do
  if ! fuser /var/lib/dpkg/lock-frontend >/dev/null 2>&1; then break; fi
  sleep 10
done

apt-get install -y openjdk-21-jdk-headless maven > /tmp/jdk.log 2>&1
echo "apt exit=$?"
tail -3 /tmp/jdk.log
java -version 2>&1 | head -1
mvn -v 2>&1 | head -1
