# kista-ui 배포 일정

- 마지막 갱신: 2026-12-23 17:38 KST (맥북)
- 운영(origin/main): 80ae3fb6
- 여러 PC와 세션이 함께 고친다. 고치기 전에 반드시 최신본을 받는다(아래 "고치는 방법").
- 계좌, 전략 ID, 운영 조회 결과, 고치지 않은 결함의 자세한 내용은 적지 않는다.

읽는 방법: `git fetch origin && git show origin/docs/deploy-queue:DEPLOY_QUEUE.md`

고치는 방법:

1. `git fetch origin` 뒤 `git worktree add <임시 폴더> docs/deploy-queue`로 연다. 이미 열어 둔 폴더면 `git pull --ff-only`로 최신본을 받고, 그사이 바뀐 내용을 먼저 읽는다.
2. 자기 일정만 고치고 "마지막 갱신" 시각을 바꾼 뒤 커밋해 push한다. 이 브랜치에는 이 문서만 둔다.
3. push가 거절되면 force push하지 않는다. `git pull --rebase`로 다른 사람의 변경을 살려 합치고, 순서와 시각이 겹치지 않는지 다시 본 뒤 push한다.

api 일정: kista-api 저장소에서 `git fetch origin && git show origin/docs/deploy-queue:DEPLOY_QUEUE.md`. 이 문서의 "api #번호"는 그 문서 3절의 번호다.

모든 시각은 KST다.

## 0. 누가 하는가

- 이 문서는 각 PC가 자기 PC에서 한 작업을 직접 배포하되 서로 충돌하지 않게 하려고 둔다.
- 운영 배포는 아이맥, 맥북, Duet PC 등 어느 PC에서나 할 수 있다. 이름은 api 문서와 같게 적는다.
- 2절의 "배포 담당"에 적힌 PC만 그 배포를 한다. 각 PC가 자기 일정을 직접 추가한다. 담당을 바꾸려면 사용자가 정하고, 이 칸을 먼저 고친 뒤에 배포한다.
- 예정 시각이 지났는데 "완료"가 아니어도 담당이 아닌 PC가 대신 배포하지 않는다. 사용자에게 알린다.
- "ui-deploy"는 아이맥의 배포 세션이다.

## 1. 규칙

- main push가 곧 운영 배포다. 두 PC가 동시에 배포하지 않게 이 순서를 지킨다.
  1. 최신 문서를 받아 "배포 중"인 줄이 없는지 본다. 있으면 시작하지 않는다.
  2. 자기 줄을 "배포 중"으로 바꿔 이 문서를 먼저 push한다. 이 push가 거절되면 1부터 다시 한다.
  3. main에 push하고 서버 반영까지 확인한다. GitHub의 Server Deploy가 성공해도 서버 반영(kista-infra의 reconcile)은 1~2분 뒤에 끝난다.
  4. 줄을 "완료"로 바꾸고 6절에 시각과 운영 SHA를 적는다. 그만두면 "배포 중"을 되돌린다.
- main에는 배포할 것만 push한다.
- 짝 api가 있는 ui는 예정 시각이 아니라 api가 운영에 반영된 것을 확인한 뒤에 나간다(배포한 세션의 알림, 또는 api 문서의 "완료" 상태와 운영 SHA). api가 밀리면 ui도 밀린다.
- 다른 배포로 main이 바뀌었으면 다시 합친다. 배포 직전에 최신 origin/main과 합친 상태로 typecheck, lint, knip, 전체 테스트, build를 다시 돌린다. 앞선 통과 기록으로 대신하지 않는다.
- 아래 표의 브랜치에 커밋 추가, rebase, force push, 삭제를 하지 않는다. 바꿔야 하면 배포 담당에게 먼저 알리고 표의 SHA를 고친다.
- 배포가 끝난 브랜치는 배포한 PC가 지운다. 원격에서 사라졌으면 다시 push하지 않는다.
- 새 일정은 표에 직접 추가한다. 사용자 승인을 받았으면 "예정", 아직이면 "요청"으로 적는다. "요청"은 배포하지 않는다. 다른 PC에 배포를 맡기려면 그 PC를 담당으로 적고 "요청"으로 넣은 뒤 브랜치를 원격에 push해 둔다. 이미 있는 번호는 바꾸지 않고, 사이에 넣을 때는 5-1처럼 적는다.

## 2. 배포 일정

| # | 예정 | 상태 | 대상 브랜치 (SHA) | 먼저 나가야 하는 api | 배포 담당 |
|---|---|---|---|---|---|
| 0-1 | 12-23(수) 14:17 api 뒤 | 완료 | fix/finance-account-no-masked (1f9db83f) | api #1-2 fix/list-account-no-masking (71bab31a2) | 맥북 |
| 0-2 | 12-23(수) 검증 통과 직후, #0-1보다 먼저 | 완료 | refactor/benchmark (5c27f5a1). 벤치마크 화면 정리 | 없음 | 맥북 |
| 1 | 12-24(목) 10:17 api 뒤 | 예정 | duet/fix/admin-privacy-form (77f328f7), fix/dca-shortfall-copy (73b42cf1). 통합본 integration/1224-admin (7396048f, 로컬) | api #2 관리자 | 아이맥 |
| 2 | 12-28(월) 10:17 api 뒤 | 예정 | duet/fix/stats-performance-review (1c726d61) | api #6 성과 | 아이맥 |
| 3 | 12-29(화) 10:17 api 뒤 | 예정 | fix/vr-start-boundary-copy (9bc9c4a7) | api #7 VR 시작 판정 | 아이맥 |
| 4 | 12-30(수) 10:17 api 뒤 | 예정 | duet/refactor/backtest-form (080090ba) | api #8 백테스트 | 아이맥 |
| 4-1 | 12-30(수) #4와 합쳐 push 한 번으로 | 예정 | fix/backtest-required-inputs (e51b2259). 백테스트 폼 입력 검사 보완 | api #8 백테스트 | 아이맥 |
| 5 | 12-30(수) #4 직후 | 예정 | duet/chore/spec-telegram-cleanup (42710933), duet/chore/spec-privacy-edit-validation (8471461f). 그대로 병합하지 않고 최신 main에서 다시 만든다 | api #1(12-23 10:23 반영됨), api #2 | 아이맥 |
| 6 | 12-30(수) 11:47 api 뒤 | 예정 | feat/notification-groups (80e76812) | api #8-0 알림 묶음 | 아이맥 |
| 7 | 12-31(목) 14:17 api 뒤 | 예정 | fix/next-order-unplaced-copy (87733205), duet/feat/reverse-inject-notice (eb749cfa) | api #9 매매 통합 | 아이맥 |
| 8 | 12-23(수) 13:10. api duet/fix/auth-access-ttl보다 먼저 | 완료 | fix/trade-stream-auth-refresh (023bdead). 체결 스트림 재연결 때 세션 갱신, 대시보드 계좌 조회 실패 처리 | 없음 | 아이맥 |
| 9 | 12-23(수) #0-1 완료 뒤 단독으로 | 완료 | feat/csp-enforce (0d63d599). CSP를 기록 전용에서 차단으로 바꾸고 nonce 정책을 기록 전용으로 더한다 | 없음 | 맥북 |
| 10 | 1-4(월) 오전 목표. #7이 밀리면 함께 연기 | 요청 | refactor/strategy-detail (SHA 미정, 원격에 없음). 전략 상세 화면 재구성. #1~#7이 main에 들어간 뒤 최신 main으로 옮겨 다시 검증하고 SHA를 적는다 | 없음 | 맥북 |
| 11 | 12-25(금) 11:47 api 뒤 | 예정 | fix/finance-bulk-ownership (e8ad70ad). 가계부 일괄 등록의 개인·그룹 구분, 기록 점검의 동명 계좌 구분 | **api 먼저:** api #4-1 duet/fix/finance-review (67c46bc71) | 아이맥 |
| 12 | 1-6(수) 10:30 목표. #10이 밀리면 함께 연기 | 요청 | refactor/form-controls (SHA 미정, 원격에 없음). 입력칸·폼 정리. #10 위에 쌓은 브랜치라 #10 뒤에만 나간다. 최신 main으로 옮겨 다시 검증하고 SHA를 적는다 | 없음 | 맥북 |
| 13 | 미정. api #18(1-20 10:17) 뒤 | 요청 | feat/fcm-fid (6cb9b284). 푸시 등록을 FCM 토큰에서 FID로 전환 | **api 먼저:** api #18 duet/feat/fcm-fid (c8dc0e14c) | 아이맥 |
| 14 | 1-8(금) 10:30 목표. #12가 밀리면 함께 연기 | 요청 | refactor/strategy-form-cards (SHA 미정, 원격에 없음). 전략 등록·수정 폼과 전략 카드 정리. #12 위에 쌓은 브랜치라 #12 뒤에만 나간다. 최신 main으로 옮겨 다시 검증하고 SHA를 적는다 | 없음 | 맥북 |
| 15 | 1-12(화) 10:30 목표. #14가 밀리면 함께 연기 | 요청 | refactor/stats-backtest (SHA 미정, 원격에 없음). 성과·백테스트 화면 정리(전략 등록 폼 일부 포함). #14 위에 쌓은 브랜치라 #14 뒤에만 나간다. 최신 main으로 옮겨 다시 검증하고 SHA를 적는다 | 없음 | 맥북 |

- #0-1이 나간 뒤에는 API 스펙과 main이 바뀌므로 뒤의 배포를 다시 합쳐 검증한다. 완료되면 6절에 운영 SHA를 적는다.
- 12-24에는 10:17, 12:17, 14:17에 api가 재기동한다. #1은 이 시각들을 피한다.
- #1과 #7은 각각 두 브랜치를 합쳐 push 한 번으로 배포한다.
- #1 통합본에는 운영 설정을 저장하는 동안 편집을 잠그는 커밋이 더 들어 있다. api 스펙은 12-23에 api deploy/1224-admin(3f5a1f3c7)과 대조해 맞았다. #0-1과 #9가 나간 main(80ae3fb6)과 다시 합쳐 전체 검증을 통과했다.
- #3은 12-29 11:47 api 재기동(api #7-1)을 피한다.
- #5가 11:47 전에 끝나지 않으면 #6 뒤로 미룬다. 12-30에는 11:47과 14:17의 api 재기동 시각을 피한다.
- fix/dca-shortfall-copy는 api #12를 기다리지 않는다.
- #4-1: 맥북에서 만든 커밋이고 사용자가 아이맥에 배포를 맡겼다. #4(080090ba) 바로 위의 커밋 1개라 이 브랜치를 병합하면 #4가 함께 들어간다. **#4만 먼저 내지 않는다.** 스펙 변경은 없고, main과의 충돌은 #4의 openapi.json뿐이다. 080090ba 기준으로 typecheck, lint, knip, 전체 테스트, build, 스모크를 통과했다. 같은 변경을 다른 브랜치에서 리뷰했고, 옮긴 커밋은 다시 리뷰하지 않았다. e2e와 최신 main과 합친 검증은 하지 않았다.
- #8: **api duet/fix/auth-access-ttl(bf8b5547f)보다 먼저 나가야 한다.** api duet/fix/auth-token-lifetime(b2495790a)보다도 먼저 나가는 편이 안전하다. 기준은 62b10f7a이고 API 스펙 변경은 없다. typecheck, lint, knip, 전체 테스트, build, 스모크를 통과했고 별도 리뷰를 거쳤다. 실제 api와 연결한 확인은 하지 않았다(대역 api로 브라우저 확인). 12-23에 아이맥이 main 62b10f7a 기준으로 전체 검증을 다시 통과했고, 예약 브랜치와 새 충돌은 없다. 짝 api는 api #5-1이다.
- #11: **api duet/fix/finance-review(67c46bc71)가 운영에 먼저 나가야 한다.** 먼저 나가면 미리보기에 groupId가 없어 그룹 기록이 모두 개인 기록으로 등록된다. 기준은 80ae3fb6이다. API 스펙 변경이 있고, 짝 api 커밋의 변경만 얹었다. #1, #2, #4와는 openapi.json만 충돌한다(4절의 방법). typecheck, lint, knip, 전체 테스트, build, 스모크를 통과했다. 별도 리뷰를 거쳐 지적 5건을 고쳤고, 고친 부분은 테스트로 확인했으며 다시 리뷰하지는 않았다. 화면은 응답을 가로채 확인했고 실제 api와 연결한 확인은 하지 않았다.
- #13: **api duet/feat/fcm-fid(c8dc0e14c) 반영 뒤에만 가능하다. 이후 api를 되돌리면 ui도 함께 되돌린다.** 기준은 80ae3fb6이다. API 스펙 변경이 있고, 짝 api의 FCM 변경만 얹었다. #1, #2, #4, #4-1, #5, #11과는 openapi.json만 충돌한다(4절의 방법). typecheck, lint, knip, 전체 테스트, build, 스모크를 통과했다. 별도 리뷰를 세 번 거쳐 지적을 모두 고쳤고, 마지막 2건(끄자마자 다시 켜는 경우)을 고친 부분은 다시 리뷰하지 않았다. 실제 Chrome에서 임시 DB의 로컬 api로 전환, 되돌림, 끄기, 로그아웃의 등록 상태를 확인했다. **실제 푸시 수신은 확인하지 못했다**(로컬 Firebase 키가 유효하지 않음). 1-19 13:17 전에 확인하는 것이 목표다. 사용자 배포 승인은 아직 없다.

## 3. 따로 배포하지 않는 브랜치

- **#1에 포함(배포 뒤 삭제):** duet/fix/admin-ui-logic, duet/fix/admin-ui-api-sync, duet/refactor/admin-ui-simplify, duet/refactor/admin-ui-structure
- **일정 없음:** dependabot 브랜치 4개

## 4. 알려진 충돌

- **openapi.json:** #1, #2, #4, #5가 main과 충돌한다. #0-1도 같은 파일을 바꾼다. 파일이 한 줄이라 생기는 충돌이다. 한쪽을 통째로 고르지 않고 JSON 구조로 3-way 병합한 뒤, `npm run gen:types` 결과가 병합된 `shared/lib/api-types.ts`와 같은지 확인한다.
- 그 밖의 충돌은 없다. 2026-12-23에 #1, #2, #3, #4, #7을 순서대로 쌓아 전체 검증을 통과했다. #5는 다시 만들 것이고 #6은 그 뒤에 추가돼 빠졌다.

## 5. 새 작업을 시작할 때

- origin/main에서 시작한다. 예약된 브랜치 위에 쌓으면 그 브랜치보다 먼저 배포할 수 없다.
- #5가 나가면 openapi.json이 여러 줄 형식으로 바뀐다. 그 전에 openapi.json을 고친 브랜치는 그때 충돌하므로 12-30 전후에는 스펙 변경 일정을 이 문서에 먼저 적는다.
- 배포를 요청할 때는 브랜치, HEAD SHA, 짝 api 브랜치와 SHA, 스펙 변경 여부, 돌린 검증, 리뷰 여부, 확인하지 않은 것을 적는다.

## 6. 배포 기록

| 일시 | 내용 | 운영 SHA | 배포한 곳 |
|---|---|---|---|
| 12-22 14:31 | 가계부 화면 정리와 일괄 등록 계약 변경 | 4f7c977e | 아이맥 |
| 12-23 08:59 | UI 품질 리팩토링 단위 1~6 | 4251b883 | 아이맥 |
| 12-23 12:12 | #0-2 벤치마크 화면 정리 | 62b10f7a | 맥북 |
| 12-23 13:17 | #8 체결 스트림 세션 갱신과 대시보드 계좌 조회 반복 수정 | 2b43a8a0 | 아이맥 |
| 12-23 14:34 | #0-1 가계부 계좌번호 표시 | 85b7647d | 맥북 |
| 12-23 14:43 | #9 CSP 차단 적용 | 80ae3fb6 | 맥북 |
