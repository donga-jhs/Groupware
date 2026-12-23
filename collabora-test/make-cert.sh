#!/usr/bin/env bash
# 사설 인증서를 만든다.
#
#   ca.crt     폰에 깔 「발급기관」. 이걸 믿게 해 두면 아래 인증서도 믿는다
#   server.p12 서버가 쓸 인증서 (스프링이 읽는 모양)
#
# 공인 인증서와 하는 일은 같다. 다른 점은 "누가 보증하느냐" 뿐이다.
# 진짜 도메인이 생기면 server.p12 만 갈아 끼우면 된다.
set -e

DIR=/opt/gw/cert
PW=groupware
mkdir -p "$DIR"
cd "$DIR"

# 이 PC 가 가진 주소를 전부 인증서에 적는다. 적히지 않은 주소로 들어오면 폰이 거부한다
IPS="IP:127.0.0.1,IP:10.20.7.235,IP:10.65.24.8,IP:192.168.137.1"
SAN="DNS:localhost,$IPS"

if [ ! -f ca.crt ]; then
  echo "[1/3] 발급기관 만들기"
  openssl req -x509 -newkey rsa:2048 -nodes -days 3650 \
    -keyout ca.key -out ca.crt \
    -subj "/CN=Groupware Demo CA/O=DongA.com" \
    -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
    -addext "keyUsage=critical,keyCertSign,cRLSign"
else
  echo "[1/3] 발급기관 이미 있음 — 그대로 씀"
fi

echo "[2/3] 서버 인증서 만들기"
openssl req -newkey rsa:2048 -nodes -keyout server.key -out server.csr \
  -subj "/CN=groupware.local/O=DongA.com"

# 안드로이드는 CN 을 안 본다. subjectAltName 에 적힌 주소만 본다
cat > ext.cnf <<EOF
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=$SAN
EOF

openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial \
  -out server.crt -days 365 -sha256 -extfile ext.cnf

echo "[3/3] 스프링이 읽는 모양(p12)으로 묶기"
openssl pkcs12 -export -out server.p12 -inkey server.key -in server.crt \
  -certfile ca.crt -name gw -passout pass:$PW

chmod 644 server.p12 ca.crt
rm -f server.csr ext.cnf

echo
echo "=== 만든 것 ==="
ls -la "$DIR"
echo
echo "=== 서버 인증서가 보증하는 주소 ==="
openssl x509 -in server.crt -noout -text | grep -A1 "Subject Alternative Name"
echo
echo "=== 기간 ==="
openssl x509 -in server.crt -noout -dates
