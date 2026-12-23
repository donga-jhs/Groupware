# 그룹웨어 메신저 (Windows 실행본)

그룹웨어를 브라우저가 아니라 **창 하나로 띄우는 프로그램**입니다. Electron으로 만듭니다.

## 만들어 쓰는 법

실행 파일은 저장소에 올리지 않습니다. 180MB가 넘어 GitHub 가 받지 않고, 소스만 있으면 같은 것을 다시 만들 수 있기 때문입니다.

```bash
cd gw-desktop
npm install          # electron 33.2.1 을 이때 내려받습니다 (약 200MB)
npm start            # 바로 띄워 보기
npm run dist         # dist/ 에 Windows 실행본 만들기
```

`npm install` 이 끝나면 `node_modules` 안에 Electron 이 들어옵니다. 따로 받을 것은 없습니다.
`npm run dist` 를 돌리면 `dist/` 폴더가 새로 생기고 그 안에 실행 파일이 만들어집니다.

## 들어 있는 것

| 파일 | 하는 일 |
|---|---|
| `main.js` | 창을 만들고 그룹웨어 주소를 띄웁니다. 트레이 아이콘과 알림도 여기 |
| `package.json` | Electron 버전과 빌드 설정 |
| `make-icon.mjs` | `icon-256.png` 로 `icon.ico` 를 만듭니다 |
| `icon.ico` · `tray.png` | 프로그램과 트레이 아이콘 |

## 올리지 않는 것

| 경로 | 까닭 |
|---|---|
| `dist/` | 빌드 결과물. `npm run dist` 로 다시 만듭니다 |
| `node_modules/` | 받은 라이브러리. `npm install` 로 다시 받습니다 |

## 서버 주소

`main.js` 안에 그룹웨어 주소가 적혀 있습니다. 다른 서버를 보게 하려면 그 값을 고칩니다.
