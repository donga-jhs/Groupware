# 그룹웨어 — 자체 개발

WSL(Ubuntu) 위에서 도는 실제 동작물. 화면은 React, 서버는 Spring Boot, 데이터는 PostgreSQL.

## 주소

| 무엇 | 어디 |
|---|---|
| 화면 | http://localhost:8912 |
| DB (DBeaver) | `localhost:5433` / `gwdb` / `gw` / `gw` |
| Collabora | http://localhost:9980 |
| OpenSearch | http://localhost:9200 |
| Tika | http://localhost:9998 |
| ClamAV | `localhost:3310` |

계정은 `hong` `kim` `choi` `lee` `park` `jung` `seo` `admin`, 비밀번호는 모두 `1234`.
`admin` 만 시스템 관리 메뉴가 보인다.

## 만들고 띄우기

```bash
# 1. 화면 (Windows 에서)
cd front && npm install && npm run build      # 결과가 src/main/resources/static 으로 간다

# 2. 서버 (WSL 에서 — 한글 경로에서는 Flowable 이 BPMN 을 못 읽는다)
wsl -d Ubuntu -u root bash /mnt/c/.../Groupware/collabora-test/build-gw.sh
wsl -d Ubuntu -u root bash /mnt/c/.../Groupware/collabora-test/run-gw.sh
```

화면만 고칠 때는 `cd front && npm run dev` (5273 번, `/api` 는 8912 로 넘어간다).

## 개발 AI 서비스

그룹웨어는 Ollama에서 A.X-3.1-Light를 호출한다. 기본 주소는 http://127.0.0.1:11434이며 GW_AI_URL로 지정할 수 있다.

AI 작성에서 PDF·JPG·PNG 한 개를 첨부하면 Docling이 본문과 표를 추출한다. OCR에는 RapidOCR의 ONNX Runtime과 한국어 PP-OCR 인식 모델을 사용한다. 첨부에서 읽은 본문은 작성 요청과 함께 A.X에 전달한다.

개발 환경에서는 CPU용 PyTorch가 설치된 Python 가상환경에 `docling==2.159.0 rapidocr==3.10.1 onnxruntime==1.32.0`을 설치한다. 기본 실행 경로는 `/opt/gw/docling-venv/bin/python`이며 `GW_DOCLING_PYTHON`으로 지정할 수 있다. 첫 실행에서 문서 분석과 OCR 모델 파일을 내려받는다. 첨부는 10MB·12쪽까지 받고, AI에 전달하는 본문은 6,000자로 제한한다.

## 확인

```bash
bash collabora-test/login-test.sh       # 로그인 · 권한 · 이력
bash collabora-test/step3456-test.sh    # 조직 · 권한 · 공통코드 · 예약 · 화면
bash collabora-test/scan-cal-test.sh    # 첨부 검사(ClamAV) · 일정
bash collabora-test/msg-test.sh         # 쪽지
bash collabora-test/chat-test.sh        # 대화 (메신저)
bash collabora-test/excel-test.sh       # 엑셀 내려받기
bash collabora-test/job-test.sh         # 정기 작업
node front/e2e.mjs admin                # 브라우저로 전 화면을 눌러 본다
node front/e2e-notify.mjs               # 창 세 개로 실시간 알림을 확인한다
node front/e2e-msg.mjs                  # 쪽지를 화면에서 써 보낸다
node front/e2e-chat.mjs                 # 창 두 개로 실제로 대화한다
node front/e2e-excel.mjs                # 엑셀 버튼이 파일을 떨구는지
node front/e2e-pdf.mjs                  # 문서함에서 PDF 가 열리는지
```

## 구성

```
front/                     React + Vite. 빌드하면 static 으로 떨어진다
  src/components/          Layout · PersonPicker · Grid · RichEditor  — 화면이 공유하는 것
  src/pages/               화면 18본
src/main/java/com/donga/gw/
  common/auth/             로그인 · 세션 · 메뉴 권한 검사기
  common/Directory.java    사람 이름 표기 (gw_emp 를 본다)
  org/                     조직도 · 사람 찾기
  admin/                   메뉴·권한 / 공통코드 / 사용자
  approval/                전자결재 (Flowable)
  booking/                 회의실·차량 예약
  schedule/                일정 (FullCalendar)
  message/                 쪽지
  chat/                    대화 (메신저)
  notify/                  실시간 알림 (WebSocket)
  job/                     정기 작업 (Quartz)
  common/excel/            엑셀 내려받기 (POI)
  board/ doc/ search/      게시판 · 문서함(Collabora) · 검색(Tika+OpenSearch)
src/main/resources/db/migration/   스키마는 Flyway 로만 바꾼다 (ddl-auto = none)
```

## 데스크톱 앱 (.exe)

`Groupware/gw-desktop/` — 같은 웹 화면을 창에 감싼 것. 화면 코드는 한 줄도 다르지 않다.

```bash
cd Groupware/gw-desktop
node make-icon.mjs                                # 아이콘 (puppeteer-core 필요)
npx electron-packager . 그룹웨어 --platform=win32 --arch=x64 --icon=icon.ico --out=dist --overwrite
```

- 서버 주소는 `GW_URL` 로 바꾼다. 납품 때는 그 값만 바꿔 다시 뽑는다
- **창을 닫아도 트레이에 남아** 알림을 계속 받는다. 끄려면 트레이 아이콘 › 종료
- 서명하지 않았으므로 설치할 때 「알 수 없는 게시자」 경고가 뜬다. 사내 배포하려면 인증서가 필요하다
- `electron-builder` 의 NSIS 설치본은 심볼릭 링크 권한이 없어 이 PC 에서 못 만든다 —
  관리자 권한이나 개발자 모드가 켜지면 `npm run dist` 로 설치본도 나온다

## 규칙

- **스키마는 Flyway 로만.** 엔티티가 테이블을 만들지 않는다 (`ddl-auto: none`).
- **권한은 서버에서 건다.** 메뉴마다 담당 API 경로(`gw_menu.api_pattern`)를 적어 두고
  `MenuAuthInterceptor` 가 요청마다 `gw_menu_auth` 를 본다. 메뉴를 감추는 것만으로는
  주소를 직접 치는 것을 못 막는다.
- **비밀번호는 BCrypt 만.** 시드 SQL 에는 평문으로 넣고 앱이 처음 뜰 때 한 번 바꾼다.
  해시를 소스에 박으면 그 값이 무엇인지 아무도 확신하지 못한다.
- **사람 고르는 자리는 `PersonField` 하나.** 결재선·합의자·참조자가 같은 팝업을 쓴다.
- **첨부는 디스크에 쓰기 전에 검사한다.** 쓰고 나서 지우면 그 사이에 가져갈 수 있다.
  ClamAV 는 GPL 이라 라이브러리로 넣지 않고 **딴 프로세스**로 띄워 TCP 로만 말한다.
- **쓰는 오픈소스는 전부 MIT / Apache 2.0 / MPL 2.0.** GPL·AGPL 은 라이브러리로 못 쓴다.
- **주소 찾기는 「카카오 우편번호 서비스」** (옛 다음 우편번호, <https://postcode.map.kakao.com/>).
  키를 발급받지 않고, 사용량 제한이 없고, **기업용·상업용 모두 무료**다. 행정안전부 도로명주소
  DB 를 받아 쓴다. 조건은 하나 — **창 아래 카카오 로고를 가리면 안 된다.**
  스크립트(`t1.kakaocdn.net`)는 「주소 찾기」를 누를 때 한 번만 받아 오므로, 평소에는 바깥을
  부르지 않는다. **옛 주소 `t1.daumcdn.net` 은 2026-12-20 까지만** 쓸 수 있다 — 안 바꾸면
  2027년부터 검색이 막힌다. **바깥 인터넷이 막힌 곳에 납품하면 이 창이 안 뜬다** — 그때는 직접 입력하거나,
  행정안전부 도로명주소 API(승인키 발급, 무료)를 서버에서 불러 쓰는 쪽으로 바꾼다.
