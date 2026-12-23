# 전자결재 Flowable 예제

Flowable 이 전자결재에서 실제로 무엇을 해주고 무엇을 안 해주는지 보기 위한 최소 예제.

## 흐름

```
상신 → 팀장 결재 → 합의(여러 명 동시) → 부서장 결재 → 완료
              └ 반려 ─→ 기안 보완 ─→ 다시 팀장부터
```

- 결재선은 BPMN 에 박지 않고 **상신할 때 변수로 넘긴다.** 사람이 바뀌어도 모델을 고칠 일이 없다.
- 합의는 `multiInstanceLoopCharacteristics` 로 **동시에** 뜬다. 한 명이 반려하면 나머지 합의도 즉시 끝난다.
- 참조자는 **엔진 밖**이다. `gw_approval_reference` 테이블에 따로 넣는다.
  태스크로 만들면 참조자가 열어보기 전까지 결재가 안 끝난다.

## 실행

```bash
mvn package -DskipTests
java -jar target/flowable-approval-sample-1.0.0.jar     # 8910 포트
./test.sh                                                # ì ì²´ íë¦ í ë°í´
./test2.sh                                               # í©ìì í ëªì´ ë°ë ¤íë ê²½ì°
```

> **경로에 한글이 있으면 안 된다.** Flowable 이 BPMN 스키마를 못 읽어 기동 중 죽는다.
> (`src-resolve: Cannot resolve the name 'extension'`)
> 그래서 상위 폴더 이름을 `Groupware` 로 바꿔 두었다. 서버 배포 경로에도 한글을 쓰지 말 것.

H2 메모리 DB 라 껐다 켜면 초기화된다.

## API

| 메서드 | 경로 | 용도 |
|---|---|---|
| POST | `/api/approval/draft` | 상신. 결재선·합의자·참조자를 함께 넘김 |
| GET | `/api/approval/tasks/{userId}` | 개인 결재함 |
| POST | `/api/approval/tasks/{taskId}/approve` | 승인 |
| POST | `/api/approval/tasks/{taskId}/reject` | 반려 |
| GET | `/api/approval/status/{processInstanceId}` | 진행 현황 + 결재 이력 |
| GET | `/api/approval/references/{userId}` | 참조 문서함 |
| POST | `/api/approval/references/{id}/read` | 참조 열람 표시 |

## 이 예제로 확인되는 것

**Flowable 이 해주는 것**

- 지금 이 문서가 어느 단계에 있는지
- 누가 언제 승인·반려했는지 (히스토리 테이블이 자동으로 쌓인다)
- 내가 처리할 문서 목록 (태스크 조회)
- 병렬 합의의 동시 진행과 종료 판정

**우리가 만드는 것**

- 결재 양식, 양식 디자이너, 기안 화면, 결재함 화면 — 전부
- 전결 금액 기준, 대결 규정, 부재 처리 규칙
- 참조·공람·수신처
- 직인, 전자서명, 문서 보관함, 통계

화면 명세의 전자결재 66본 중 Flowable 이 밑단을 대주는 건 14본 정도이고,
그 14본도 화면은 전부 직접 만든다. **본수는 줄지 않고, 줄어드는 건 상태 관리 코드와 버그다.**
