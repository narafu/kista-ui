# a11y-check

접근성 회귀 점검 도구. 이미 떠 있는 dev 서버를 Playwright로 열어 아래를 확인하고, 위반이 하나라도 있으면 exit 1.

- **axe**: 경로 표(`../shared/routes.mjs`, visual-diff와 공용)의 비회원·user·admin 화면을 PC(1440)·모바일(390) × 라이트·다크 4조합으로 검사한다. 태그는 `wcag2a/aa`, `wcag21a/aa`, `wcag22aa`, `best-practice`.
- **포커스 링**: 라이트 모드에서 Tab으로 페이지를 순회하며, 포커스 전과 스타일(outline·box-shadow·border-color)이 달라지지 않는 요소를 잡는다. `outline-style: none`인 outline 변화는 보이지 않으므로 무시하고, 컨테이너가 `focus-within`으로 링을 그리는 입력을 위해 부모 2단계까지 비교한다.
- **다이얼로그**: `[data-slot=alert-dialog-trigger|dialog-trigger|sheet-trigger]`를 키보드로 열어 이름, 모달 전달(`aria-modal`, 또는 다이얼로그 밖 `main`의 보이는 글자가 전부 `aria-hidden`/`inert` 아래 — base-ui는 후자이고 `aria-live` 요소와 그 조상 줄기는 일부러 가리지 않아 판정에서 뺀다), 초기 포커스, Tab·Shift+Tab 트랩, 모달 내부 axe, ESC로 닫힘, 같은 트리거 요소로 포커스 복귀를 본다.
- **전략 등록 폼**: MOCK 시드 계좌(`/accounts/{MOCK id}/strategies/new`, 예수금 입력칸 SeedAmountInput)와 TOSS 시드 계좌(`/accounts/{TOSS id}/strategies/new`, 가용 예수금 힌트와 25·50·75·100% 채우기 버튼)를 둘 다 본다. 로컬 등록 검증의 `derived.availableCash`는 항상 null이라 user 페이지에서 `stubSeedCash`(`scripts/shared/seed.mjs`, visual-diff와 공용)가 가용 예수금 5000을 덮어쓴다.
- **계좌 등록 위저드**: `/accounts/new`에서 TOSS를 골라 2~4단계(API 키·계좌 정보·확인)마다 axe와 포커스 링을 본다.
- **폼 다이얼로그**: `FormDialog`(투자금 추가, 예산 추가)를 PC·모바일에서 다이얼로그와 같은 기준으로 본다. 트리거가 `data-slot=dialog-trigger`가 아니라 따로 연다.

```bash
npm run a11y-check -- --url http://localhost:3000                  # 전체 (수 분 걸림)
npm run a11y-check -- --url http://localhost:3000 --only '^/finance' # 경로 정규식 필터
npm run a11y-check -- --url http://localhost:3000 --skip tab,dialog  # 점검 종류 제외(axe,tab,dialog,modal)
```

Git Bash에서는 `--only '^/accounts'`의 `/`로 시작하는 인자가 Windows 경로(`^C:/Program Files/Git/accounts`)로 바뀌어 아무 페이지도 걸리지 않는다. 앞에 `MSYS_NO_PATHCONV=1`을 붙인다(PowerShell은 해당 없음).

```bash
MSYS_NO_PATHCONV=1 npm run a11y-check -- --url http://localhost:3000 --only '^/accounts'
```

규칙의 근거는 `docs/agents/a11y.md`이다.

## 경로 표

점검할 화면은 `scripts/shared/routes.mjs` 표가 정한다(행: 경로 틀·역할·시드 키·`status`·`setup`·`dialogs`·`formDialog`). `app/**/page.tsx`와 표가 어긋나면 `npm run lint`(`scripts/shared/check-routes.mjs`)가 실패하므로 새 화면은 표에 행을 추가해야 한다. 시드·데이터가 없어 경로를 못 채운 행(예: 가계부 자산 스냅샷이 없는 `/finance/[id]/edit`)은 실패가 아니라 끝에 "건너뜀"으로 출력한다. `/pending`·`/rejected`는 토큰의 `status` 클레임을 바꿔야 열려(`withStatus`), 상태별로 컨텍스트를 나눠 돈다. 앱 화면이 아니라 상태 변형이 필요한 것(전략 등록 TOSS 계좌, 위저드 2~4단계)은 같은 행·코드에서 처리한다.

## 전제와 안전장치

- dev 서버와 로컬 kista-api(:8080, local 프로파일)가 떠 있어야 한다. 이 도구는 아무것도 기동하지 않는다. 다른 세션의 dev 서버를 쓰면 그 세션의 작업 중 변경까지 함께 점검된다는 점에 주의한다.
- 로컬 DB에는 실데이터가 있다. 브라우저에서 나가는 요청 중 GET/HEAD가 아닌 것은 전부 abort한다. 예외 하나는 저장 없는 전략 검증 POST 3경로(`READ_ONLY_POST`, `scripts/shared/browser.mjs` — 서버가 저장·이벤트·주문 취소 없이 판정만 한다)로 서버에 그대로 보낸다. 다른 예외는 계좌 등록 위저드의 브로커 연결 테스트(`POST /api/accounts/connection-tests`)로, 3단계 이후 화면에 들어가려고 브라우저 안에서 가짜 204를 돌려준다. 이 요청은 서버에 도달하지 않는다. 마지막 단계의 "계좌 연결" 버튼은 누르지 않는다. 가용 예수금 stub(`stubSeedCash`)은 등록 검증 POST를 서버에 그대로 보내고 응답의 `derived.availableCash`만 브라우저 안에서 덮어쓴다(읽기 전용). 서버 쪽에서 GET 요청을 받아 upstream에 쓰기 요청을 보내는 Route Handler는 없다(추가되면 이 방식으로는 막히지 않으니 visual-diff의 GET 전용 프록시로 바꿔야 한다).
- 쓰기성 호출은 dev 토큰 발급(`../shared/browser.mjs`의 `devToken`) 하나뿐이다.
- 계좌·전략 ID는 `scripts/shared/seed.mjs`(dev 시드, visual-diff와 공용)가 실행 시 로컬 API에서 MOCK 시드 계좌(`[시드] 모의계좌`)·전략과 TOSS 시드 계좌(`[시드] 토스 계좌`)·PAUSED 전략을 조회해 정한다(seed.sh가 API로 등록해 ID가 DB마다 다름). a11y-check는 MOCK 쪽(`infinite`·`vr`)과 TOSS 계좌 ID(`toss`, 전략 등록 폼)를 쓴다. 조회 실패 시 하드코딩 기본값, `KISTA_DEV_SEED=<json>`을 주면 그 파일이 우선한다. VR 전략이 없으면 경고가 뜨고 VR 화면 점검은 실패한다 — trading-core에 MOCK 시세용 toss 관리자 키가 없으면 seed.sh의 전략 등록이 422로 실패한다. 조회가 실패해 기본값으로 떨어지면(`[seed] ... 기본 ID 사용` 경고) 전략 상세가 404 에러 페이지로 떠서 엉뚱한 axe 위반이나 폼 다이얼로그 "트리거 없음"이 나온다. 이때나 다른 계좌·전략으로 점검하려면 실제 ID를 `docker exec kista-api-postgres-1 psql -U kista -d kistadb -Atc "select account_id, id, type, ticker, status from trading.strategy where deleted_at is null"`로 확인해 `seed.mjs`와 같은 키 구조의 JSON(예: `{"infinite":{"accountId":"…","strategyId":"…"}}`)을 만들고 `KISTA_DEV_SEED=<json 경로>`로 지정한다.

## 판정에서 일부러 빼는 것

오탐으로 확인된 것만 뺀다. 새로 뺄 때는 실제 사례와 이유를 코드 주석에 남긴다.

- 다이얼로그 내부 axe의 `region`: 포털로 `body` 직속에 렌더되는 다이얼로그는 랜드마크 밖이 정상이다.
- 탭 순서의 "이름 없음"·"24px 미만"은 보지 않는다. `<label for>`나 svg `<title>`로 붙은 이름, 스위치의 `after:-inset` 확장 터치 영역을 bbox만으로 판단할 수 없어 오탐이 많다. 이름은 axe가 정확히 본다.

## 결과 해석

- Tab 후 150ms를 기다린다. base-ui 포커스 가드가 비동기로 포커스를 되돌려서, 바로 읽으면 가드 요소를 잡는다.
- SSE(`/api/trades/stream`) 때문에 `networkidle`에 도달하지 않아 `load` + 고정 대기를 쓴다. 첫 Turbopack 컴파일이 느리면 리다이렉트·빈 화면으로 보일 수 있다. 한 번 더 돌리거나 `--only`로 해당 경로만 다시 본다.
- `ERR_CONNECTION_REFUSED`로 중단되면 실행 도중 dev 서버가 재기동된 것이다. 동시 세션이 재기동하는 경우가 있다.
