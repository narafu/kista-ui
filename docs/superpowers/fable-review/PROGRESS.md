# Fable 전면 검토 진행 원장 (kista-ui)

공통 기준: `../kista-api/docs/superpowers/fable-review/CHARTER.md`. 새 세션은 CHARTER → 이 파일 → `guides/00-roadmap.md`(실행 순서, Fable 없이 실행하는 규칙) → 실행할 지침서의 맨 끝 "실행 전 보정" 절 → 본문 순으로 읽는다. `findings/`는 지침서가 인용하는 근거다. **실행 순서와 규칙은 로드맵이 기준이다. 아래 실행 기록은 그때의 사실이고 규칙이 아니다.**

추가 기준(사용자 지시, fable-api 경유):
- `kista-api/docs/agents/ui-api-contract.md` — 기본값은 API, UI는 화면 상태·표시·상호작용만.
- `kista-api/docs/superpowers/fable-review/guides/10-ui-contract.md` — 서버 쪽 규약(required 정확화, BigDecimal number, 목록은 전량형 `{items}` / 커서 페이지형 둘, 메타 통합, 상태 플래그, `fieldErrors`, 검증 전용 엔드포인트).
- UI 세션은 UI 코드철학 + UI/UX 관점. context7 MCP 적극 활용, 필요하면 Playwright CLI.

## 상태 (2026-11-12)

1단계 측정, 2단계 판단, 3단계 지침서 작성 **완료**. 구현은 하지 않았다(산출물은 분석과 지침서).
핵심 결정 4건 확정(아래). 남은 일: 실행은 Opus/Sonnet 세션이 지침서로. 서버 차단 조건이 없는 것부터 — 08 1단계, 09 태스크 2~4, 07 태스크 2·3·5.

## 핵심 진단

기준선: 제품 코드 약 41,400줄(생성 `api-types.ts` 9,564줄 별도), 테스트 30,240줄, 테스트 제외 파일 709개.

- 화면 하나는 평균 97파일 5,300줄 + 테스트 4,096줄이다. 순수 전달층(barrel·프록시·래퍼)은 줄 수의 4~7%뿐이라 "간접층이 두껍다"는 줄 수로는 기각됐다.
- 비대의 본체는 넷이다.
  1. 서버가 이미 아는 것을 UI가 다시 적는다: 타입 74쌍(일치율 99.3%), 정규화, 코드값 19집합 110곳, 업무 규칙·상태 판정·집계 사본.
  2. URL과 타입을 다른 이름으로 다시 부르는 데이터 층: api 함수 130개, 키·옵션 21파일, hook 125개.
  3. 같은 상황을 화면마다 다시 그린다: 목록 이중 마크업, 로딩 5종, 실패 5종, 확인 3종, 폼 구현 2벌, 폼 형태 6종.
  4. 기술 역할로 자른 5계층: 슬라이스 89개 중 features 68%·widgets 71%가 소비처 1곳, barrel 105개, 30줄 미만 파일 46%.
- 테스트는 케이스 수가 아니라 무대 비용이 크다: 모듈 mock 395개, wrapper 21개, 인라인 픽스처 1,386줄, 문구 리터럴 단언 1,219건.

## 지침서

| # | 주제 | 파일 | 제품 감량(추정) | 선행 |
|---|---|---|---:|---|
| 01 | 타입 SSOT | `guides/01-type-ssot.md` | 약 1,050줄 | api T1·T2 |
| 02 | 데이터 층 | `guides/02-data-layer.md` | 약 2,900줄, 45파일 | 01 |
| 05 | UI·API 책임 분담 | `guides/05-ui-api-responsibility.md` | 약 1,900줄 | 01·02, api T3~T8·T10~T12 |
| 04 | 라우트와 폼 | `guides/04-routes-and-forms.md` | 약 2,550줄, 55파일 | 02·05 |
| 06 | UX 프리미티브 | `guides/06-ux-primitives.md` | 약 2,100~2,600줄 | 02, api T4 |
| 10 | 기능 재심(유지·보완·추가) | `guides/10-feature-review.md` | 결정 전(승인 시 계산) | 사용자 결정 D1~D18 |
| 11 | 01~09 미덮임 영역(인증·SSE·오류 수집·차트·토큰·도구) | `guides/11-uncovered-areas.md` | 약 1,100~1,300줄 | 태스크별(02·06, api U1·U2) |
| 03 | 계층 구조 | `guides/03-layer-structure.md` | 약 700줄, 150파일 | 01·02·04·05·06 |
| 07 | 테스트 | `guides/07-tests.md` | 테스트 약 9,300줄 | 인프라 태스크는 02 직후, 전환은 03 직후 |
| 08 | 문서 정리 | `guides/08-docs.md` | 자동 로드 약 250~330줄, archive 31,400줄 | 1단계 독립, 2단계는 각 코드 지침서 뒤 |
| 09 | 불필요 파일·배포 자산 | `guides/09-unused-files-and-deploy.md` | 소량 | 일부 infra·api와 동시 |
| 12 | 코인 제거(2026-11-14 추가, api 15 대응) | `guides/12-crypto-removal.md` | 제품 약 1,800~2,300줄, 테스트 약 1,500줄 | push 전 운영 코인 계좌 0건. **가장 먼저 실행** |
| 00 | 로드맵: 실행 순서, 충돌 정리, Fable 없이 실행하는 규칙 | `guides/00-roadmap.md` | — | — |

합계(추정): 제품 약 11,000~12,000줄(41,400의 27~29%), 테스트 제외 파일 709 → 약 500, 테스트 30,240 → 약 21,000.

실행 순서: **01 → 02 → (07 인프라) → 05 → 04 → 06 → 03 → 07 전환**. 08의 1단계와 09의 독립 태스크는 언제든.

실행 방식: 각 지침서의 "태스크 분해" 표가 태스크별 대상·권장 모델·완료 판정 명령을 갖는다. 지침서 하나를 한 세션(또는 SDD 루프 한 번)으로 실행한다. 01·05는 서버 태스크가 차단 조건이라 `kista-api/docs/superpowers/fable-review/cross-repo.md`의 상태를 먼저 확인한다.

## 사용자 결정

확정(2026-11-12):

| 결정 | 지침서 | 결과 |
|---|---|---|
| 인터셉트 라우트를 없애고 "작은 폼은 다이얼로그, 큰 폼은 페이지"로 | 04 결정 1 | 폐지 승인 |
| `openapi-fetch`·`openapi-react-query` 도입 | 02 | 도입 승인 |
| FSD 5계층 → `app/screens/domains/shared` 대이동 | 03 | 실행 승인(코드 지침서 중 마지막, 전용 worktree) |
| archive 71파일·감사 보고서 삭제 | 08 | 삭제 완료 — 커밋 `be6d886a`(복구: `git show be6d886a^:<경로>`). 감사 미해결 P2는 코드에서 이미 해소 확인(하드코딩 팔레트 0건, 사이드바 활성 토큰 사용, `--rose-50` 다크 오버라이드 존재). memory의 archive 경로 참조 3건 정정 |

추가 확정(2026-11-12):

| 결정 | 지침서 | 결과 |
|---|---|---|
| REJECTED 라벨 | 05 결정 2 | "반려"로 통일 |
| 관리자 목록·전략 주문 내역의 번호 페이지네이션 | 06 | "더 보기"로 전환 |
| `reject-reason` 미구현 spec | 08 | 폐기, 삭제함(spec 문서만. 서버는 이미 구현돼 있었다 — 2026-11-13 확인, 지침서 10 D7로 다시 묻는다) |
| 검토 중 발견한 버그·드리프트 | 05·08·09 | 지금 수정(아래) |

추가 확정(2026-12-29):

| 결정 | 지침서 | 결과 |
|---|---|---|
| api 메타 필수 필드 `manualRunRejectReasons` 짝 브랜치 범위 | 05 | 스펙·타입·테스트 메타만 반영하고 화면은 바꾸지 않는다(수동 실행 화면은 만들지 않는다). 브랜치 `duet/fix/meta-manual-run-reject-reasons`, api #22 뒤(2026-12-29 사용자 결정) |
| 끝난 계획·설계 문서 | 08 | 끝난 계획·설계 10개를 지운다(복구: `git show 057ae772:<경로>`). UI 품질 리팩토링 설계(2026-12-22)만 둔다. 단위 7~10은 main에 들어갔고, 남은 일은 보안 S3(`unsafe-inline`을 nonce로 바꾸기, nonce 정책은 아직 Report-Only)뿐이다(2026-12-29 사용자 결정) |

아직 묻지 않은 것(해당 지침서 실행 전에 묻는다): `.claude` 나머지 도구 사용 여부와 전역 CLAUDE.md 중복 4곳(08), `.prettierrc` 처리·수동 스크립트 사용 여부·배포 workflow 변경 시점(09). → 2026-12-29 모두 답함(08 결정 5 기본값 확정, 결정 4는 도구 3개 삭제로 재결정, 09 B2 반영, B4는 삭제·B7은 유지로 재결정, B1은 2026-12-28 해소, workflow 시점은 2026-12-06 S12에서 닫힘).

## 이 세션에서 실행한 것 (지침서 밖 코드 변경은 이것뿐)

- archive 71파일 + 감사 보고서 삭제(08 태스크 4).
- 잘못된 결과를 내던 `.claude` 도구 3개 삭제(`fsd-boundary-checker`, `fsd-scaffold`, `dto-sync-check`), 폐기된 spec 삭제(08 태스크 3).
- 문서의 코드와 어긋난 서술 D1~D7 정정, memory 참조 정정(08 태스크 2).
- `listAdminPrivacyBases`의 죽은 `days` 인자 삭제. 호출부가 없어 실제로 보내진 적은 없었다(처음 보고한 "기간이 무시된다"는 과장이었다).
- 루트 `docker-compose.yml`에 `TRADING_API_BASE_URL` 추가(09 태스크 4).
- 남은 것: `deploy/server/required-env`의 `TRADING_API_BASE_URL` 누락은 infra 변경과 같은 묶음(09 C2).

## 다른 레포 결정 반영 (2026-11-12, fable-api 전달)

- api 지침서 05 개정: 서버는 kista-web·kista-worker 두 role이 경로로 나눠 받고 Caddy가 분기한다. UI 진입점은 Caddy 내부 리스너(`API_BASE_URL=http://caddy:8080`) 하나. `TRADING_API_BASE_URL`·경로 표·스펙 병합 스크립트는 api 05 단계 M 직후 02 태스크 8로 지운다. 내부 리스너의 `X-Forwarded-Proto: http`·`Host` 변화는 UI 쿠키·리다이렉트에 영향 없음을 코드로 확인(02에 근거). worker 배포 중 502/503과 `WRONG_ROLE`은 06의 "서버 재시작 안내"로 묶는다.
- 토스 주문 유지, `brokers[].tradable` 메타 없음. KIS·업비트 삭제는 그대로.
- 매매 공식 변경 예정(api 지침서 08): `priceOffsetRate`·`currentRound`의 소수 자릿수가 늘어난다. UI 확인 결과 — `currentRound`는 3곳에서 `toFixed(1)`로 표시(`StrategyCard.tsx:98,150`, `StrategyMetaSection.tsx:182`), `priceOffsetRate`는 타입·정규화에만 있고 화면 표시·비교 코드가 없다. 소수 2자리를 가정한 비교는 없다. fable-api에 회신함.

## 서버 변경 없이 먼저 구현할 수 있는 것 (2026-11-12 선별)

01(타입)·05(책임 분담)와 02의 도메인 전환은 api T1·T2 등이 나와야 한다. 아래는 지금 바로 가능한 태스크다. 세션 하나에 묶음 하나.

| 순서 | 묶음 | 태스크 | 모델 | 왜 먼저인가 |
|---|---|---|---|---|
| A | 테스트 무대 | 07-1 기준선, 07-2 `mockApi`·`renderApp`·전역 대역, 07-3 도메인 빌더, 07-5 소스 패턴 테스트 → ESLint | Opus(07-2), 나머지 Sonnet·Haiku | 이후 모든 리팩토링이 테스트를 덜 깨뜨린다. 제품 코드를 안 건드려 위험이 가장 낮다. `mockApi`는 지금의 `fetch`(Route Handler 경로 = OpenAPI 경로)에도 그대로 걸린다 |
| B | 폼 형태 | 04-1 폼 전수표, 04-2 `FormDialog`, 04-3 작은 폼을 다이얼로그로 옮기고 `@modal` 라우트·`RouteModal`·`dismiss`·`FormBody` 삭제 | Opus(04-2), Sonnet(04-1·3) | 사용자 승인 완료. 약 900줄·35파일이 사라지고 03 이동량이 준다. 모바일 뒤로 가기·iOS 키보드는 실기기 확인 필요 |
| C | 폼 구현 | 04-4 `useAppForm`·`FormField`, 04-5a 가계부 폼 5개, 04-5b 관리자·그 외 수동 폼, 04-5c 투자금 추가·인출 병합 | Opus(04-4), Sonnet(전환) | 기존 mutation hook을 그대로 받게 만들면 02 전에 가능. 서버 `fieldErrors` 매핑은 꺼 두고 T7 뒤에 켠다. 전략 폼 통합(04-6)은 제외 — T5·T7·T10 필요 |
| D | 화면 프리미티브 | 06-1 `DataList`(전량형 + 이미 커서인 `CycleHistoryTable`로 시범, 감량 실측), 06-3 `AsyncSection`·스켈레톤 프리셋, 06-4 `ConfirmDialog`, 06-5 `AmountInput`, 06-6 `Surface`·`SectionTitle`, 06-7 포매터·lint | Opus(06-1, 06-3 프리미티브), Sonnet(전환) | 서버와 무관한 UI 일관성 작업. 페이지형 표 전환(06-2 일부)과 페이지네이션 삭제(06-8)는 api T4와 같은 날이라 제외 |
| E | 프록시 단일화 | 02-2 `resolveUpstream` 한 함수 + 프록시 Route Handler 13개 → 1개 | Opus | 인증·프록시 경로라 Opus. 01과 무관. 나중의 진입점 단일화(02-8)가 한 줄 변경이 된다 |
| F | 문서·배포 | 08-5 중복 정리, 08-6 문단형 줄 분해(이유 보존), 08-7 memory, 09-2·3 죽은 심볼·knip 예외, 09-5·6 workflow·`NEXT_PUBLIC_*` 원본 통합 | Opus(08-6, 09-6), 나머지 Sonnet·Haiku | 독립. 09-5·6은 push가 있어야 검증된다 |

권장 순서: **A → B → C → D → E**, F는 틈날 때. **A·B·C 완료(A·B 2026-11-12, C 2026-11-13, 아래 실행 기록)** — 다음은 D. A는 다른 묶음의 테스트 비용을 줄이고, B·C는 승인된 결정 중 서버와 무관한 가장 큰 감량이다.

(2026-11-14 개정) 실행 중 지침서의 전제가 코드와 맞지 않으면 실행 세션이 보정하고 지침서를 고친다. 중단 조건은 "되돌린다 → 지침서의 대체 경로 → 없으면 사용자" 순이다. 규칙은 `guides/00-roadmap.md` 4절, `questions.md`는 결정 기록이다. Fable 세션의 답을 기다리지 않는다.

Opus가 직접 맡을 핵심 태스크만 추리면: 07-2, 04-2, 04-4, 06-1, 06-3, 02-2 (+ 08-6, 09-6).

## 묶음 A 실행 기록 (2026-11-12)

### 07-1 기준선 (변경 전 `main` 11600a19)

- `vitest run`: 260파일, 1,887케이스. 커버리지를 켠 전체 실행은 약 540~585초 걸린다. 부하 때문에 timeout으로 실패하는 케이스가 1~20건 생긴다(`cacheArchitecture.test.ts`의 15초 timeout 등). 실패한 9파일을 커버리지 없이 따로 돌리면 117케이스가 모두 통과했다. 그래서 실제 실패는 0건으로 본다.
- 커버리지 측정 명령: `npx vitest run --coverage --coverage.reportOnFailure --coverage.reporter=json-summary --testTimeout=60000`. `reportOnFailure`가 없으면 timeout 하나만 나도 리포트를 쓰지 않는다.
- 집계 기준: `entities/*`·`features/*`는 슬라이스(2단계 디렉토리)로, 나머지는 최상위 디렉토리로 묶는다.
- 전체: 줄 85.66%, 분기 79.39%.

| 묶음 | 줄 % | 분기 % |
|---|---:|---:|
| app | 88.6 | 68.8 |
| widgets | 86.3 | 77.2 |
| shared | 92.9 | 87.1 |
| components | 98.4 | 96.7 |
| proxy.ts | 91.6 | 73.8 |
| entities/account | 80.5 | 84.6 |
| entities/admin | 87.6 | 77.6 |
| entities/admin-settings | 91.7 | 100.0 |
| entities/backtest | 100.0 | 50.0 |
| entities/error-log | 100.0 | 62.5 |
| entities/fcm | 59.2 | 38.5 |
| entities/finance | 74.5 | 83.7 |
| entities/market | 75.0 | 53.8 |
| entities/meta | 88.5 | 84.6 |
| entities/order | 85.0 | 94.2 |
| entities/privacy | 43.5 | 87.5 |
| entities/runtime-config | 100.0 | - |
| entities/stats | 85.1 | 81.0 |
| entities/strategy | 85.2 | 82.0 |
| entities/trade | 91.7 | 83.3 |
| entities/user | 68.1 | 50.0 |
| features/account | 87.6 | 82.1 |
| features/admin | 90.4 | 84.4 |
| features/asset | 91.6 | 72.7 |
| features/auth | 96.7 | 77.5 |
| features/backtest | 89.3 | 77.4 |
| features/finance | 67.3 | 57.7 |
| features/settings | 81.3 | 69.7 |
| features/strategy | 94.0 | 88.5 |

### 07-2 테스트 무대

- `testing/mockApi.ts`: 전역 `fetch`를 대체한다. 키(`'GET /api/...'`)와 응답 모양은 `paths` 타입으로 검사한다. 2xx가 아닌 응답은 `apiError(status, body)`로 주고, `undefined`를 돌려주면 204가 된다. 등록하지 않은 요청은 기록해 뒀다가 테스트가 끝날 때 실패시킨다. React Query가 reject를 삼켜도 놓치지 않는다(`it.fails`로 자체 검증).
- `testing/renderApp.tsx`: `QueryClientProvider`(`createQueryClient`)와 `MetaProvider(testMeta)`로 감싼다.
- 위치: `shared/testing`이 아니라 루트 `testing/`(alias `@testing/*`)에 둔다. `renderApp`이 `entities/meta`를 써야 하는데, `shared`에서 `entities`를 import하는 것은 금지라서다. 03 이동의 영향도 받지 않는다.
- `vitest.setup.ts`에 전역 대역 3개를 둔다.
  - `next/navigation`: 원본을 펼치고 `useRouter`·`usePathname`·`useSearchParams`·`useParams`만 대역으로 바꾼다.
  - `next/link`: `<a>`로 렌더한다.
  - `sonner`: `toast`는 spy, `Toaster`는 null이다.
  - 파일별 `vi.mock`을 두면 그쪽이 이긴다(커스텀 대역을 쓰는 4파일로 확인).
- **sonner 결정**: 지침서는 "setup에 대역"과 "`renderApp`이 `Toaster`를 감싼다"를 둘 다 적고 있는데, 둘은 함께 쓸 수 없다. spy 쪽을 골랐다. 실제 `Toaster`를 렌더하는 테스트가 0건이고, 기존 39파일이 `toast.*` 호출을 단언하는 방식이라서다.
- 파일럿: `widgets/account-detail/AccountDetailContent.test.tsx`. 모듈 mock 2개와 손으로 만든 `QueryClient`를 `mockApi` + `renderApp`으로 바꿨다. 변이 확인 2건이 모두 실패를 냈다(크립토 분기 제거, 원장 실패 플래그 고정).

### 07-5 소스 패턴 테스트 → ESLint

- `cacheArchitecture.test.ts`(282줄)와 `metadata.test.ts`(26줄)의 규칙을 `eslint.config.mjs`의 `no-restricted-syntax`·`no-restricted-imports`로 1:1로 옮기고, 두 테스트 파일을 지웠다.
- 고의 위반 파일로 11건이 모두 잡히고, 테스트 경로는 제외되는 것을 확인했다.
- 차이: `next/cache` namespace import(`import * as`)는 이제 import 자체가 금지된다. 기존 테스트는 금지 export를 호출할 때만 잡았다.

### 07-3 도메인 빌더

- 빌더 파일:
  - `entities/strategy/model/fixtures.ts`: `strategy`, `vrSummary`, `dcaRule`
  - `entities/order/model/fixtures.ts`: `nextOrderPreview`
  - `entities/meta/__fixtures__/testMeta.ts`: `strategyTypeMeta`
- 기본값은 캐스트 없는 완전한 객체이고, 변형은 `over`로만 준다.
- 테스트의 `as unknown as`는 29건에서 5건이 됐다.
  - `createProxyRoute.test.ts`의 7건은 빌더가 아니라 `Handler` 타입을 그대로 써서 없앴다.
  - 남은 5건은 의도된 것이다.
    - `assetSort.test.ts`(2건): null·undefined를 string 자리에 넣는 견고성 케이스다.
    - `BacktestForm.test.tsx`: 부분 hook 결과 stub이다.
    - `strategyFormHelpers.test.ts`: 부분 RuntimeConfig stub이다.
    - `MarketChartCardInner.test.tsx`: canvas stub이다.

## 묶음 B 실행 기록 (2026-11-12)

커밋: `eaf98591`(04-1) → `60ea8f11`(04-2) → `e2ddf7cc`(04-3). 별도 수정 `cc80c297`.

### 04-1 폼 전수표

- `findings/m-form-inventory.md`. 폼은 31개가 아니라 28행이다(지침서 수치는 추정).
- 다이얼로그로 옮길 폼: 투자금 추가·인출, 예산 추가·복제·수정. 페이지로 남는 폼: 전략 등록·수정, VR 재설정, 자산 기록, 계좌 등록·수정, 일괄 등록, 관리자 설정. 나머지 17개는 이미 다이얼로그 또는 인라인이라 그대로 둔다.
- 지침서와 달랐던 점: 닉네임은 다이얼로그가 아니라 인라인 편집이다.
- 사용자 확정(전수표 5절):
  - 예산 목록 `/finance/budgets/[type]`은 일반 페이지로 남긴다. 설정 화면으로 옮길지는 03에서 판단한다.
  - `FormDialog`는 처음부터 이력 한 칸을 쌓는다.
  - 투자금 확인 AlertDialog는 다이얼로그 안에 그대로 둔다.
  - 인터셉트 관련 문서는 04-3과 같은 커밋에서 정리한다.

### 04-2 `FormDialog`

- `shared/ui/FormDialog.tsx`: PC(sm 이상)는 가운데 다이얼로그, 모바일은 전체 화면 시트다(하단 safe-area 여백 포함).
- 기존 `useSubviewHistory`를 재사용해 열 때 이력 한 칸을 쌓는다. X·ESC·배경·취소·제출 성공이 모두 `history.back()`을 거쳐 popstate에서 닫힌다. 폼은 children 함수가 넘기는 `close`로만 닫는다. 연타로 두 칸을 되돌아가지 않도록 막는 장치가 있다.
- **지침서와 다른 점**: `subviewHistory`는 지우지 않는다. 페이지로 남는 DCA 규칙 편집 하위 뷰와 `FormDialog`가 함께 쓴다. 그래서 태스크 3 완료 판정의 grep에서 `subviewHistory`는 뺀다.
- 확인한 것:
  - 단위 테스트 6건. 연타 방지와 이력 쌓기는 변이 확인을 했다.
  - `a11y-check` 폼 다이얼로그 점검(투자금 추가, 예산 추가)이 PC·모바일 모두 위반 0건이다.
  - 390px 모바일 스크린샷에서 전체 화면 시트로 뜬다.
  - Chromium 에뮬레이션에서 뒤로 가기를 누르면 폼만 닫히고 URL은 그대로다.

### 04-3 전환과 삭제

- `app/(main)/@modal` 전체, `RouteModal`, `ModalFormSkeleton`, `shared/lib/dismiss.ts`, 투자금 추가·인출 라우트, 예산 등록·수정 라우트, `FormBody` 9개를 지웠다. 예산 링크 헬퍼 `newBudgetHref`·`editBudgetHref`도 지웠다.
- 화면별 처리:
  - 투자금 추가·인출: 전략 상세 헤더의 버튼이 `FormDialog`를 연다.
  - 예산: 목록 페이지 안에서 추가·복제·수정을 다이얼로그로 연다. 복제는 URL 대신 행 데이터를 넘긴다.
  - 수입·소비·저축 탭의 예산 빠른 등록: 그 자리에서 다이얼로그로 연다.
- 함께 정리한 것:
  - `FinanceHeader`의 모달 배경 경로 보정과 `SectionTabBar` `activePathname`. 쓰는 곳이 없어졌다.
  - a11y-check의 "라우트 모달" 점검을 "폼 다이얼로그" 점검으로 바꿨다.
  - `docs/agents/app.md`의 인터셉트 4문단을 폼 형태 기준(다이얼로그 아니면 페이지) 2문단으로 바꾸고, strategy·finance 문서를 고쳤다.
- 테스트: 고친 테스트는 `mockApi`·`renderApp`으로 바꿨다. 남은 모듈 mock은 서버 컴포넌트 쿠키를 대신하는 `next/headers` 하나뿐이다(`strategies/[sid]/edit/page.test.tsx`). 기존 mock 4개에서 줄었다.
- 변이 확인(폼마다 1회, 전략 상세의 버튼 노출 조건 2개 포함 — `supportsCapitalAdjustment`·`canWithdrawCapital` 제거 시 각각 실패):
  - 투자금 추가: `onDone` 제거 → 실패.
  - 투자금 인출: 요청 바디 변경 → 실패.
  - 예산 복제: `duplicateFrom` 제거 → 실패.
  - 예산 수정: create로 고정 → 실패.
  - 예산 닫기: `onDone`을 아무 일도 안 하게 바꿈 → 실패.
  - 빠른 등록: `defaultCategoryId` 제거 → 실패.
- 검증 결과:
  - `typecheck`·`lint`·`knip` 0건.
  - 전체 vitest: 259파일, 1,877건 통과. 5건이 timeout으로 실패했는데, 모두 이번에 건드리지 않은 파일이고 단독으로 돌리면 24/24 통과했다. 묶음 A 기준선에 적은 부하성 timeout과 같다.
  - e2e(worktree, 로컬 api): chromium 14건 통과, 1건 skip(VR 시드 없음).
  - e2e의 `account-cache` 2건은 실행마다 결과가 흔들렸고(5초 이동 timeout 등) 한 번은 2/2 통과했다. 계좌 생성·삭제 흐름이라 이번 변경과 관계없다.

### 함께 고친 것 (`cc80c297`)

- Tailwind v4 자동 소스 탐지가 `docs/`의 md까지 스캔한다. 그래서 `findings/g-ux-pattern-variance.md`의 `text-[var(--…)]`가 유틸리티로 생성돼 dev 서버 CSS 파싱이 깨졌다(e2e webServer가 모든 화면 실패).
- `app/globals.css`에 `@source not "../docs"`를 넣었다.
- 운영 Docker 빌드는 이 상태에서도 통과하고 있었다(최근 배포 성공).

### 미검증 (실기기 필요)

- 모바일 하드웨어·제스처 뒤로 가기(Android, iOS PWA)가 `FormDialog`만 닫는지.
- iOS 키보드가 올라온 상태에서 전체 화면 시트(`h-dvh`)의 입력칸·버튼 가림과 스크롤. 노치 상단 safe-area는 넣지 않았다(앱 헤더도 쓰지 않음).
- 재무 계좌 다이얼로그(필드 7개)처럼 긴 폼은 모바일에서 X 버튼이 스크롤과 함께 올라간다. 닫기는 취소 버튼과 뒤로 가기로 가능하다.

### 남긴 것

- 다이얼로그가 열린 채 부모가 unmount되면(예: 화면 전환) 같은 URL의 이력 칸이 하나 남는다. 뒤로 가기 한 번이 아무 일도 하지 않는다. DCA 하위 뷰와 같은 한계다.
- 지침서 04의 태스크 7(문서)은 이번에 앞당겨 했다. 08에서 다시 하지 않는다.

## 묶음 C 실행 기록 (2026-11-13)

커밋: `1d8858c1`(04-4) → `e2eb96a6`(04-5c) → `c9da8857`(04-5a) → `77249aab`(04-5b). 5c는 파일이 겹치지 않아 5a·5b 위임과 병렬로 먼저 끝냈다.

### 04-4 `useAppForm`·`FormField`

- 위치: `shared/ui/form/useAppForm.ts`, `shared/ui/form/FormField.tsx`. `FormActions`는 `shared/ui`에 그대로 두고 `form` prop을 더했다.
- `useAppForm({ schema, defaultValues, mutation, toPayload?, successMessage?, onDone? })`
  - 기존 entities mutation hook 결과를 그대로 받는다. 02의 `$api.useMutation`도 같은 모양이다.
  - 생성·수정은 호출부가 mode로 hook 하나를 골라 넘긴다. 생성 전용 값(`shareToGroup`)은 `toPayload`에서 붙인다.
- 실패 토스트는 `useAppForm`이 띄우지 않는다. 모든 mutation hook이 이미 `onError`에서 `apiMsg`로 detail을 띄우므로, 여기서도 띄우면 두 번 뜬다.
  - 그래서 "api T7 전에는 detail을 토스트로만"은 hook이 이미 하고 있다.
  - 서버 `fieldErrors` → `setError`는 `serverFieldErrors()` 순수 함수와 `MAP_SERVER_FIELD_ERRORS = false`로 꺼 두었다.
  - **T7 뒤 켤 때 할 일**: 필드에 붙은 오류를 hook 토스트가 또 띄우지 않게 hook `onError`도 고친다. → **정정(2026-11-14)**: 이 문장은 Q-02 답 이전 기록이다. 확정은 "전역 토스트는 `fieldErrors`가 있어도 항상 `detail`을 띄운다"(지침서 04 "서버 오류의 분담"). hook `onError`를 이 목적으로 고치지 않는다.
- 진행 상태는 RHF `isSubmitting`이 아니라 `mutation.isPending`이다. hook의 async `onSuccess`(무효화)가 끝날 때까지 pending이 이어진다.
- 확인 단계가 있는 폼은 `<form onSubmit={form.handleSubmit(열기)}>`로 열고, 확인 버튼에서 `form.submit()`을 부른다.
- 표기:
  - 필수는 `*`다. label 밖에 두고 `aria-hidden`, 입력에 `aria-required`를 단다(접근 이름에 `*`가 섞이지 않게).
  - " (선택)" 꼬리는 지웠다.
  - 제출 중 문구는 `{label} 중…`이다. 전략 폼 버튼도 기본값을 따라 '저장 중...'에서 '등록 중…'·'수정 중…'으로 바뀌었다(파일은 건드리지 않았다).
- 단위 테스트 6건: 제출 바디, 진행, 형식 오류·aria, 서버 실패, `serverFieldErrors` 2건. 변이 확인 2건(`onDone` 제거, `isPending` 고정)이 모두 실패했다.
- `submitFormDialog`는 5a에서 소비처를 옮긴 뒤 지웠다.

### 04-5a 가계부 (Sonnet 위임)

- 전환: 거래내역, 재무계좌, 카테고리, 예산, 초대 코드 입력. 거래내역·재무계좌·카테고리 Dialog는 `FormDialog` 셸로 옮겼다.
  - 지침서 04에 기본값 절이 없어, 결정 1의 목표 표(가계부 폼 = 폼 다이얼로그)를 근거로 정했다.
- `CategoryFormDialog`가 `system` prop으로 시스템 카테고리를 겸한다.
  - system 모드는 그룹 목록을 조회하지 않는다. `useCanShareToGroup({ enabled })`를 추가했다(리뷰 지적).
- `submitFormDialog`와 `SaveButton`을 지웠다.
- 그대로 둔 것: `InviteDialog`. Select 하나와 결과 화면 2상태라 RHF로 얻는 것이 없다.
- 비활성 제출 버튼으로만 막던 조건(월 마감, 기간 등)은 `onSubmit` 가드로 Enter 제출도 막는다(리뷰 지적, 자산 기록도 같다).

### 04-5b 관리자 개인정보·그 외 (Sonnet 2개 병렬 위임)

- 관리자 개인정보:
  - 주문 추가·수정 → `PrivacyOrderFormDialog`.
  - 기준 등록·수정 → `PrivacyBaseFormDialog`. 주문 행은 `useFieldArray`다.
  - 제출 버튼은 항상 활성이고, 형식 오류는 제출할 때 필드에 표시한다. 그래서 빈 값·평단가 오류 문구가 새로 생겼다.
- 전환한 폼: `EditAccountForm`, `CredentialsCard`, `AssetForm`(등록·복제·수정), `NicknameEditor`, 텔레그램 연결(설정·승인 대기가 같은 훅을 쓴다).
- 그대로 둔 것:
  - `AdminSettingsForm`: 런타임 설정 전체의 초안 편집기다(서버값 따라가기, `validateAdminSettings`).
  - 계좌 삭제 타이핑 확인: 폼이 아니라 확인 단계다.
  - 완료 판정 grep에는 `deleteConfirm` 1건만 남았다.
- 자산 기록은 경로로 풀리지 않는 `categoryId`면 전처럼 제출을 잠근다(리뷰 지적).
- `ApiKeyExpiryField`(계좌 등록)의 " (선택)"도 지웠다. 같은 필드인데 계좌 수정 화면과 표기가 갈리지 않게 했다.

### 04-5c 투자금 추가·인출

- `features/strategy/adjust-capital/CapitalForm`(`kind`)으로 합쳤다. `inject-capital`·`withdraw-capital` 슬라이스는 지웠다.
  - 차이(요청 필드 `depositAmount`·`amount`, 문구, 인출 한도 스키마)는 `KIND` 표 하나에 둔다.
- AlertDialog 확인 단계는 유지했다(사용자 결정).
- 전략 상세는 `FormDialog` 하나에 마지막으로 연 종류를 띄운다. 닫히는 중에 다른 종류를 열어도 폼 상태가 섞이지 않게 `key={kind}`를 준다(리뷰 지적).
- 테스트 두 파일을 `describe.each` 하나로 합쳤다.

### 테스트·검증

- 선행 테스트: 폼마다 "채우고 제출하면 나가는 요청"을 `mockApi`로 고정했다. 전환 전 코드에서 통과를 확인한 뒤 바꿨다. 손댄 테스트의 모듈 mock과 파일별 wrapper는 걷었다.
  - 예외: 예산 shareToGroup 단언은 전환 뒤에 추가했다.
  - 예외: 5c는 기존 묶음 B 테스트가 이미 바디를 고정하고 있었다.
- 변이 확인: 옮긴 폼마다 1회 했고 모두 실패를 냈다. 기록은 위임 로그에 있다(세션 scratchpad라 남지 않는다).
- 리뷰: 태스크마다 Sonnet 리뷰어로 검수했다. 실제 결함 지적 5건은 커밋 전에 고쳤다.
- `typecheck`·`lint`·`knip` 0건.
- 전체 vitest: 262파일, 1,911건 통과(+ `it.fails` 1건). timeout 없음.
- e2e: worktree, 로컬 api, `--project=setup --project=chromium --workers=1`. 18/18 통과했다.
  - account-cache 2건은 chromium의 의존 프로젝트로 같이 돌았고 이번엔 통과했다.
  - VR 시드 skip도 없었다.
  - 이 환경은 macOS라 `cp -cR`와 `.env`(`.env.local` 없음)를 썼다.

### 남긴 것

- `next/headers` 모듈 mock은 2건이다: `strategies/[sid]/edit/page.test.tsx`, `app/api/auth/refresh/route.test.ts`(Route Handler, 묶음 B 집계에서 빠졌다). **사용자 확정(2026-11-13)**: 파일별 mock으로 둔다. `next/headers`를 쓰는 테스트가 3건 이상이 되면 `vitest.setup.ts` 전역 대역(기본 토큰 + 테스트별 덮어쓰기)으로 옮긴다. 2건 중 `route.test.ts`는 테스트마다 쿠키를 바꿔 전역화 이득이 없다.
- 미검증(실기기 필요): 새로 `FormDialog`로 옮긴 가계부·관리자 다이얼로그의 모바일 전체 화면과 키보드.
- 바뀐 화면 모양:
  - `TelegramSection`의 작은 muted 라벨이 `FormField` 기본 라벨로 바뀌었다.
  - 힌트 글씨가 `text-sm`에서 `text-xs`로 바뀐 곳이 있다(계좌·자산).
  - 화면 확인은 하지 않았다.
- 다음: 묶음 D(06). 04-6은 api T5·T7·T10 뒤.

## 묶음 C 질문 답변 (2026-11-13, Fable)

`questions.md` Q-01~Q-05에 답했다. 답의 원본은 지침서 04다(커밋 `e9e1000e`).

- 04에 추가된 태스크: 5d(제출 버튼 규칙 통일), 5e(`AdminSettingsForm` 전환), 5f(계좌 등록 스테퍼 전환), 5g(서버 필드 오류 켜기, api T7·02 뒤). 5d·5e·5f는 서버 선행 조건이 없다.
- api 쪽 반영됨(지침서 10의 2-5절·T7, api 커밋 `3cdbdedca`. 코드 실행은 api T7): `fieldErrors` 응답의 `detail` 요약 규약(`cross-repo.md` B "fable-ui 요청 (2026-11-13)", api 커밋 `79c363f30`).
- **사용자 승인(2026-11-13)**: 화면 동작이 바뀌는 두 결정 — 제출 버튼은 빈 값에서도 활성이고 제출 시 필드 오류 표시(5d), 관리자 설정은 서버값이 바뀔 때 편집한 필드만 보존(5e).
- 헌장이 말하는 "판단이 갈릴 때의 기본값" 절은 04에만 만들었다. 나머지 지침서 8개는 질문이 나올 때 추가한다.

## 추가 지침서 10 — 기능 재심 (2026-11-13, Fable)

- 산출물: `guides/10-feature-review.md`, 측정 `findings/n-feature-inventory.md`·`findings/o-usage-evidence.md`.
- 화면 35개·기능 36단위를 유지 애매(A1~A9)·보완(B1~B10)·추가(C1~C7)로 갈랐다. 항목마다 근거 종류(코드·사용 흔적·제품 판단)를 적었다.
- **결정 전 상태다.** 삭제·축소·병합·신규는 지침서 끝의 사용자 결정 목록 D1~D18에 있다. 태스크 분해는 승인된 항목만, 승인 뒤에 한다.
- 사용 흔적의 한계: 운영 사용자 2명, 접근 로그 없음(kista-ui·Caddy). 화면별 사용 여부는 측정하지 못했다. 그래서 삭제 권고는 대부분 제품 판단이다.
- 결정 없이 반영할 것 3건(B1·B2·B3)은 02 태스크 6, 05 4절·태스크 3·태스크 9의 판정에 한 줄씩 더한다. 아직 그 지침서들을 고치지 않았다(다음 Fable 세션 또는 해당 지침서 실행 전에).
- memory "완료 작업 재작업 금지" 재심: 4건 유지(바이낸스, 빗썸 안 함, 대시보드 KPI, DCA), 2건 가드 폐기 제안(가계부 탭, admin Phase 2 — D18).
- 바로 다음 할 일: 사용자가 D1~D18에 답하면 승인 항목의 태스크 분해를 지침서 10에 추가한다.

## 추가 지침서 11 — 미덮임 영역 (2026-11-13, Fable)

- 산출물: `guides/11-uncovered-areas.md`, 측정 `findings/p-uncovered-runtime.md`·`findings/q-uncovered-assets.md`.
- 01~09가 덮는 범위를 표로 만들고 남은 영역을 쟀다. 손대는 곳 10절(인증·세션, SSE, 푸시, 오류 수집, 금액 가림, 기간 선택, 차트, 디자인 토큰, 개발 도구, 설정), 검토 후 유지 1절(관리자 화면, 앱 셸, shared 잡동사니 등).
- 감량은 약 1,100~1,300줄로 작다. 값은 인증의 사본 제거와 사각지대(화면 밖 오류, a11y 점검에서 빠진 화면 9개, 꺼진 미사용 lint 억제 감지)를 메우는 데 있다.
- 태스크 13개. 태스크 1(도구 준비 코드·경로 표 통합)은 독립이고 03·06의 회귀 확인 수단이라 묶음 D 앞에 넣는다.
- 사용자 결정 E1~E5(금액 숨김 범위, react-doctor, 승인 대기 SSE, 토큰 클레임, 보안 헤더).
- api 요청은 `cross-repo.md` B절 "fable-ui 요청 (2026-11-13, 2차)" U1~U7(api 커밋은 kista-api 로그 참고). infra 요청 2건(접근 로그, 보안 헤더)은 fable-infra에 전달했다.
- 지침서 10이 다른 지침서에 더하라고 한 3건(02 태스크 6, 05 4절·태스크 3·9의 판정 보강)과 이 지침서가 바꾸는 완료 판정(02 태스크 2의 route 수 10 → 8, 09 B6에 `axe-core`)은 아직 해당 지침서에 반영하지 않았다. 해당 지침서 실행 전에 반영한다.
- fable-infra 답 반영(2026-11-13, `cross-repo.md` F절): 보안 헤더는 infra Caddy 공용 스니펫 `(site)`, ui는 `kista-ui.caddy`에 import 한 줄(infra 배포 뒤). 접근 로그는 프리페치까지 잡히는 한계가 있어 D17 선택지를 셋으로 고쳤다. F5·F6(infra 문서 링크·서술 정정)은 08 태스크 5에 넣는다.
- fable-api 답 반영(2026-11-13, `cross-repo.md` B절 "api 답", api 커밋 `650314de3`):
  - U1 수용: AT에 `status` 클레임 추가(`role`은 이미 있다). api 먼저 배포 → 지침서 11 태스크 3. 역할 캐시 쿠키는 태스크 2에서 먼저 지울 수 있다.
  - U2: `status-stream`은 ui가 구독을 지운 뒤 api가 지운다.
  - U3: T6가 미지원과 차단을 구분한다 → 지침서 10 B2 확정.
  - U4: PRIVACY 기준표는 서버 산출 불가(FIDA 원천 데이터). 화면 축소 판정은 api 지침서 12 B5 뒤로 보류.
  - U5: `trade-dates`·계좌별 `daily-trades`·`manual-fills` 삭제 방향. 계좌별 `daily-trades`의 ui 호출부는 없다고 회신했다.
  - U6: 서버가 `range` 프리셋 코드를 받는다 → 지침서 11의 6절 목표를 줄였다(ui 날짜 계산 삭제).
  - U7: **정정.** 반려 사유는 서버에 이미 구현돼 있었다. 2026-11-12의 "폐기"는 ui의 미구현 spec 문서 삭제 결정이었고, 그때 서버 구현 여부를 확인하지 않았다. 지침서 10 B4·D7을 "양쪽 삭제 / ui를 마저 만듦"으로 고쳤다. 사용자 결정 전까지 api는 지우지 않는다.
- **사용자 결정(2026-11-13): "모두 권장대로".**
  - 승인: D1(`/strategies` 병합), D2(`/admin/pending` 병합), D4(크립토 지표 조건부), D8(보관 이름 변경), D9(VR 투자금 경로 통일), D10(DCA 다음 실행 예정), D11 검색, D13(CSV 내보내기), D14(삭제 실행 취소), D16(반복 거래 안 함), D17(접근 로그), D18(memory 가드 폐기), E1(금액 숨김을 매매 화면까지), E3(승인 대기 주기 조회), E4(상태 클레임), E5(보안 헤더, 실행은 infra).
  - 아직 열림(권고가 "답에 따름"이었거나 승인 직전에 바뀜): D3(주택 벤치마크), D5(대시보드 오늘의 주문), D6(스케줄러 수동 실행 화면), D7(반려 사유 — 양쪽 삭제 / ui 마저 만듦), D11의 다중 선택, D12(비회원 화면), D15(CSV 가져오기), E2(react-doctor).
  - **D10 보류**: api 지침서 12 D4의 사용자 답("코인 DCA 주문 미리보기는 추가하지 않는다")과 겹칠 수 있어 api가 요청으로 올리지 않았다. 사용자 확인 전까지 지침서 10 태스크 6을 만들지 않는다.
  - api 반영: `cross-repo.md` B절 "ui 결정에서 온 요청"(D2·D8·D9·D13·D14·E3·E4, api 커밋 `fa745a32f`). 반려 사유 서버 구현은 D7 답까지 그대로 둔다.
  - 지침서 10에 "태스크 분해" 절(태스크 11개)을 추가했다. memory 가드 2건을 지웠다(D18).
- **사용자 결정(2026-11-13, 2차)**: D3 유지, D5 추가, D6 스케줄러 수동 실행 화면 추가, D7 양쪽에서 삭제, D15 만들지 않음. 지침서 10에 태스크 12~14를 추가했다. 남은 열림: D10(api 12 D4와의 관계), D11 다중 선택, D12, E2.
- api 확인(2026-11-13, api 커밋 `1e9bc3d97`): 스케줄러 수동 실행은 지금 202·본문 없음·감사 로그 없음 → 지침서 10 태스크 13을 api 06 뒤로 묶었다. D7 서버 삭제는 api 13 U1 묶음(컬럼 드롭은 다음 배포).
- **사용자 결정(2026-11-13, 3차, "추천대로")**: D11 자산 기록 다중 선택은 그대로, D12 비회원 메뉴는 대시보드·로그인만(지침서 10 태스크 15), E2 react-doctor 걷어냄(지침서 11 태스크 12를 삭제 태스크로 바꿈, 서버 무관하게 지금 가능).
- D10(2026-11-13, 4차): 다음 실행일만 표시. 예정 금액·조건은 만들지 않는다(api 12 D4와 맞춤). **정정**: 다음 실행일은 이미 화면에 있다(`DcaStrategyDetail.tsx:146`, `DcaStrategyCard.tsx:39-44`, 서버 `rules[].nextExecution`). B7의 처음 서술이 틀렸고 태스크 6은 없앴다. api 변경 없음(fable-api 확인). 05 7절이 지우겠다고 한 `dcaFormat.ts:73-93`은 서버 값 중 고르는 표시 코드라 05에서 대상에서 뺀다(다음 Fable 세션).
- **지침서 10·11의 사용자 결정은 전부 닫혔다.**
- 서버와 무관하게 지금 실행 가능: 지침서 10 태스크 3, 지침서 11 태스크 1·7·12. 승인 태스크 중 서버와 무관한 것은 지침서 10 태스크 3, 지침서 11 태스크 1·7이다.

## 추가 요청 3차 (2026-11-14, 사용자, fable-api 경유) — 완료

배경: Fable 한도가 끝나면 `questions.md`에 답할 세션이 없다. 실행 세션(Opus/Sonnet)이 묻지 않고 진행하도록 지침서에 답을 미리 넣는다. api에서 한 것(`../kista-api/docs/superpowers/fable-review/PROGRESS.md` "추가 요청 3차")을 ui에도 똑같이 했다.

| 항목 | 산출물 |
|---|---|
| 1 질문 일반화 | 유형 9개(V1 코드 전제, V2 기준 없음, V3 "모든 X"의 범위, V4 지침서 간 충돌, V5 문서 위치, V6 서버 계약 없음, V7 실기기·로컬 api, V8 코인·KIS, V9 화면 변화). 공통 규칙은 `guides/00-roadmap.md` 4절(api 로드맵 9절을 참조하고 ui에서 다른 것만 적었다). 유형 표는 `questions.md` 머리. `questions.md`는 결정 기록으로 바꿨다 |
| 2 구현 평가 | `findings/r-implementation-review.md` |
| 3 미구현 지침 보완 | 지침서 01~11 전부의 맨 끝에 "실행 전 보정" 절과 머리의 안내 한 줄. 전제 전수는 `findings/s-guide-premises-01-06.md`·`findings/t-guide-premises-07-11.md` |
| 추가 | `guides/12-crypto-removal.md`(신규). api의 코인 전체 삭제(15)에 대응하는 ui 태스크가 어느 지침서에도 없었다 |

- 구현 평가 요지: 끝난 태스크 11개(04의 1~5c, 07의 1·2·3·5). 제품 41,933 → 40,600줄(−1,333, 파일 −43), 테스트 30,240줄 그대로. 04 묶음 B·C의 감량은 예상의 73%이고 선행 테스트 때문에 테스트는 +287줄. 지침서와 다르게 구현된 13건은 전부 지침서가 틀렸거나 비어 있던 곳이다. 틀린 전제 15건 중 9건은 착수 전 grep 한 줄로 걸러진다. 위 "기준선"의 "제품 약 41,400줄"은 41,934줄이 맞다(`findings/e`의 세는 법).
- 지침서 본문을 뒤집은 정정(각 보정 절과 로드맵 3절에 있다): ① 10의 태스크 3·D4(크립토 지표 조건부)는 없앤다 — 뒤에 나온 코인 삭제 결정이 우선 ② 05 태스크 9는 KIS만, 코인은 12 ③ 05의 `dcaFormat.ts:73-93` 삭제 철회 ④ 09 A1(`fmtCompactUsdNarrow`) 삭제 철회 — 제품이 쓴다 ⑤ 09·04의 `subviewHistory`는 파일을 남긴다 ⑥ 06 `ConfirmDialog`에 `onConfirm` 방식 추가(폼 안 확인 단계), `AmountInput`의 자릿수는 메타가 아니라 `CURRENCY_SCALE` ⑦ 01 태스크 1의 판정 명령 교체(2,200 이하) ⑧ 04의 5d 대상에 `canSubmit` 6곳 추가, 잠금 조건의 `onSubmit` 가드는 남긴다, 5f는 코인·KIS 삭제 뒤 ⑨ 02의 단건 요청은 `GET /api/accounts/{id}` 하나(전략 단건은 이미 있다), `TRADING_API_BASE_URL` 대상 7곳 추가, `useAppForm` 소비 15파일 ⑩ 10의 태스크 14(반려 사유)·11의 태스크 4(`status-stream`)는 ui가 먼저 지운다 — 판정에서 생성물을 뺀다 ⑪ 11의 태스크 2: PENDING 토큰에 `role`이 없어진다 ⑫ 완료 판정은 `git grep`으로 바꿔 돌린다(생성물·docs 제외, `\b` 금지).
- 이번 세션에서 직접 확인한 것: `canSubmit` 사용처 전수, `GET /api/trading-cycles/{id}`가 스펙에 있음, `<AlertDialog` 14파일, 프록시 route 13개·전체 22개(서브에이전트의 "12개"는 `backtest`를 빠뜨린 오보였다), 비회원 대시보드가 `MarketChartCard`로 `/api/market/candles`를 부름, `CURRENCY_SCALE`의 위치, `.claude/settings.json:4`.
- 확인하지 못한 것(보정 절에 기본값을 적었다): 운영의 코인 계좌 잔존 여부(12의 T0), api 13 U1(status 클레임)의 구현 여부, infra의 `(site)` 스니펫 배포 여부, 03의 번들 크기 기준.
- api에 회신한 것(`cross-repo.md` G절 "ui 회신 (2026-11-14)"): G5(비회원 대시보드가 차트를 쓴다), 계좌 범위 `daily-trades` 호출 0건, HTTP 400에 기대는 분기 0건, 승인 대기 사용자가 부르는 경로 9개, G4·G7·G9, 그리고 코인 화면 제거는 아직 미실행(지침서 12)이라는 것.
- **G5 닫힘(2026-11-14, 사용자 확정, fable-api 전달)**: 비회원 차트는 나와야 한다. `GET /api/market/candles`는 공개로 유지하고 api는 인증 전환을 하지 않는다(api `cross-repo.md` G절, api 14의 11절, api 커밋 `03f6d25b3`·`dd822394e`). **ui는 할 일이 없다. 비회원에게서 차트를 빼는 태스크를 만들지 않는다.** api는 ui 회신의 나머지(15 T4 착수 조건, 13 U1·U8, 10 T8)도 지침서 보정 절에 넣었고, 13 U8에 "502 본문에 `ErrorCode`가 없으면 배포하지 않는다"를 조건으로 적었다.
- memory: "완료 작업 재작업 금지"의 코인 항목에 2026-11-14 삭제 결정을 적었다.
- 서브에이전트 3개(Sonnet)가 측정했다. 진행 중 서브에이전트: 없음.
- **남은 Fable 작업: 없음.** 다음은 실행이다. 순서는 로드맵 2절: S1(코인 제거, 지침서 12) → S2(11의 12·1, 09의 2·3) → S3(04의 5d·5e) → S4(06 프리미티브) → S5(02의 2). 01은 사용자가 로컬 api를 띄운 세션에서.

### e2e 대기 (로드맵 4-5의 2)

실행 세션이 로컬 api 없이 커밋한 화면 변경이 생기면 커밋 해시와 돌릴 명령을 여기 적는다.

- `6a3e0a14`(S1 코인 제거): 시드 의존 e2e 5건(`ledger-budget.spec.ts:9`, `strategy.spec.ts:8·15·32·51`)이 로컬 DB가 비어 단언까지 가지 못했다. 시드를 넣은 뒤 `npm run test:e2e`(worktree 절차)와 `npm run visual-diff -- 190caf90`(계좌 상세·전략 등록·`stock-dca-strategy`)을 돌린다.
  - 2026-11-20: 시드가 들어간 로컬 DB에서 `strategy.spec.ts` 4건 모두 통과했다(`f224bc5c` 기준). 32·51(투자금 추가·인출)은 시드 무한매수 전략이 사이클 대기 중(`cycleInProgress=false`)이라 버튼이 없어 실패했고, `f224bc5c`에서 진행 중 사이클 전략을 고르는 `seed.capital`로 고쳤다. 남은 것: visual-diff.
  - 2026-11-20(S2): `ledger-budget.spec.ts`를 포함한 chromium 15건과 setup이 통과했다(`--project=setup --project=chromium --no-deps`). 남은 것은 visual-diff(`npm run visual-diff -- 190caf90`)뿐이다.
- `265247be`(S3)와 `01782862`("바로 주문" 제거, kista-api 요청, 2026-11-21): **해소(2026-11-21)**. api 세션이 로컬 api를 main `38c44f09b`(local, `KISTA_ROLE=all`)로 다시 띄우고 시드를 넣은 뒤 돌렸다.
  - 읽기 전용 e2e(`--project=setup --project=chromium --no-deps`) 16건 통과.
  - `a11y-check` 위반 0건.
  - 운영 설정과 API 키 재등록(`CredentialsCard`) 화면을 확인했다(후 스크린샷만).
  - 함정: 셸 환경변수 `TRADING_API_BASE_URL=http://localhost:8081`이 `.env`를 덮어쓴다. 그래서 그냥 띄운 dev 서버의 `/api/accounts`가 ECONNREFUSED로 500이 됐고, 첫 a11y-check가 대시보드 h1 누락으로 위반 6건을 냈다. dev 서버는 `TRADING_API_BASE_URL=http://localhost:8080 npm run dev`로 띄운다. e2e는 `playwright.config.ts`가 주소를 주입해 영향이 없다.
- `309d6046`·`9c7d8557`(S4 1차): **해소(2026-11-21)**. 로컬 api(`KISTA_ROLE=all`)에서 돌렸다.
  - 읽기 전용 e2e 15건 통과, a11y-check 위반 0건.
  - 함정: `--project=setup --project=chromium --no-deps`를 한 번에 돌리면 병렬로 시작해 `admin.json`이 없다는 실패가 날 수 있다. `--project=setup --no-deps`를 먼저 돌리고 `--project=chromium --no-deps`를 돌린다.
  - visual-diff(`20982123` 대 `9c7d8557`) 116샷 중 16샷이 다르다. 14샷은 잔고 이력이 든 모바일 화면의 높이 차이다(카드 한 장 약 +20px, 8건이면 +165px, 티커 배지가 굵은 글자로, 금액이 보통 굵기로). `/stats` 모바일은 전략 유형 비교 카드, PC는 12×14px 글자 영역이다. 잔고 이력 카드는 뒤 커밋에서 촘촘한 모양으로 되돌렸고 높이가 전환 전과 같다(`account-detail` 1848px, `detail-vr` 2332px).
  - 집계할 때 `diff > 0`만 세면 크기 불일치(`diff`가 `"SIZE …"` 문자열)를 놓친다. `diff !== 0`으로 센다.
- `6a3e0a14`(S1)의 visual-diff: **해소(2026-11-21)**. 대상 화면만(`--only '^(account-detail|account-new|create-strategy|stock-dca)'`) `190caf90` 대 `6a3e0a14`로 돌렸다. 22샷 중 2샷만 다르고, 계좌 등록의 "증권사·거래소" → "증권사" 문구로 의도한 변경이다. 전체 시나리오를 돌린 실행은 옛 커밋 worktree의 폰트 모듈 오류로 판정에 쓰지 않았다.

- `b1adbb12`~`fb5d91cb`(S4 3차, 2026-11-25): 로컬 api 무응답으로 못 돌렸다. api(`KISTA_ROLE=all`)가 응답하면 차례로 돌린다.
  - visual-diff 단계별(백그라운드, `diff !== 0`으로 센다): `npm run visual-diff -- 252cc6ae`를 `b1adbb12`에서(차이 0 기대), `b1adbb12` 대 `dc88ce0e`(모서리만), `dc88ce0e` 대 `e55da6c0`(조회 실패 화면이 없으면 차이 없음), `e55da6c0` 대 `fb5d91cb`(모서리·테두리·그림자·여백 의도분만, 위 "사용자 확인 대기" 목록). 의도하지 않은 간격 차이는 되돌린다.
  - `npm run a11y-check -- --url http://localhost:3000`(dev 서버는 `TRADING_API_BASE_URL=http://localhost:8080 npm run dev`).
  - e2e(worktree 절차): `--project=setup --no-deps` 다음 `--project=chromium --no-deps`.
- S4 3차 후속(카드·제목 통일, 2026-11-25): 로컬 api 무응답으로 못 돌렸다. 응답하면 `npm run visual-diff -- 65c9102e`를 새 커밋에서(백그라운드, `diff !== 0`으로 센다. 의도분은 아래 후속 기록의 "화면에 보이는 차이"만) + 위 S4 3차 항목과 같은 실행으로 a11y-check·e2e를 돌린다. 해시는 후속 커밋(`git log --oneline -1`)으로 채운다.
- `6b861b66`(S7 후속 A): 읽기 전용 e2e를 s7 api(:8081, `role=web`)에 돌렸으나 setup이 `trading 경로 확인 실패(503)`로 막혀 나머지도 실패했다(환경 문제, 화면 회귀 아님). `KISTA_ROLE=all`로 s7(`b52c5b807`)을 띄운 뒤 `E2E_API_BASE=http://localhost:<포트> E2E_TRADING_API_BASE=<같은 포트> npx playwright test --project=setup --project=chromium --no-deps`(worktree 절차)로 다시 돌린다. 볼 것: 로그인 승인 안내, 계좌 등록 브로커 단계, 계좌 상세·수정(단건 조회), 대시보드 차트(서버 sma·rsi), 만료일 입력.
- `72ff7d9d`·`90432a39`(S7 후속 C, T10): **해소(2026-11-25)**. 사용자가 api main(`c072319e7`, `KISTA_ROLE=all`, :8080)을 띄운 뒤 돌렸다.
  - 실화면(읽기 전용 컨텍스트 — 검증 POST 외 쓰기 abort, 실제로 나간 쓰기 0건): 등록 INFINITE(입력 멈춘 뒤 검증 1회, 최소 시드 도착 시 시드 1회 채움, 중복 종목 서버 거절이 하단에), 종목 변경(TQQQ — 거절 없음, 버튼 활성), VR(로컬 사유 "거치식/인출식은 수량 또는 예수금…"이 서버 거절보다 먼저, 인출식 최소 자산 $20,000.00), PRIVACY(MOCK, "P 매매표가 없어 등록할 수 없습니다."), 막힌 제출의 포커스 이동(`data-submit-reason`), 수정(시드 수정 가능 INFINITE — 서버 "종료된 사이클은 예수금을 수정할 수 없습니다…" 하단, 최소 $1,304.00), VR 재설정(무변경 바디 통과, 인출 주식 수 초과 거절 문장). 404는 curl로 ProblemDetail 확인.
  - e2e(`--project=setup --no-deps` → `--project=chromium --no-deps`): setup 1건 + 15건 통과. 같은 api라 A(`6b861b66`)·B(`ff00efd2`) 변경도 이 실행에 포함된다.
  - a11y-check: 첫 실행 위반 1건(출력을 필터해 내용 미기록), 재실행 위반 0건.
  - 남은 것: visual-diff(검증 POST 허용 프록시로 등록 화면 재촬영).
- `176d394e`(S5, 11 태스크 6 — 푸시 등록 통일): **실기기 대기(로드맵 4-5의 3)**. 서비스 워커·알림 권한은 실브라우저·실기기에서만 확인된다. 확인 방법: 운영(또는 HTTPS 로컬)에서 계정 설정 → 알림 수단 "푸시 알림" 선택 → 권한 허용 → `POST /api/fcm/tokens` 204 → 테스트 알림 수신(포그라운드·백그라운드 각 1회) → "끄기" 선택 → `DELETE /api/fcm/tokens/{token}` 204. iOS Safari(홈 화면 PWA)에서 권한 팝업이 뜨는지(사용자 제스처 보존)와, 팝업을 그냥 닫으면 "차단" 대신 "토큰 발급 실패" 토스트가 뜨는지도 본다.
  - 2026-12-29: 그 뒤에도 푸시 코드가 바뀌었다(12-25 FID 등록 `39c201ae`, 12-28 ui 일정 #24의 `fix/fcm-bridge-hydration`). 확인은 지금 운영본으로 한다.
  - 2026-12-18: 사용자 확인 대기, 해소 기록 없음. `d0a00478`(미지원 브라우저 FCM rejection 차단)이 FCM 초기화를 바꿨으므로 이 커밋이 들어간 빌드(2026-12-18 배포)로 확인한다.
- B·C·S3 다이얼로그 모바일(`FormDialog`): **실기기 대기, 사용자 확인 대기(2026-12-18 기준 해소 기록 없음)**. ① 하드웨어·제스처 뒤로 가기(Android, iOS PWA)가 `FormDialog`만 닫는지, iOS 키보드가 올라온 전체 화면 시트(`h-dvh`)에서 입력칸·버튼이 가리는지("묶음 B 실행 기록"의 "미검증 (실기기 필요)") ② `FormDialog`로 옮긴 가계부·관리자 다이얼로그의 모바일 전체 화면과 키보드("묶음 C 실행 기록"의 "남긴 것") ③ 바뀐 다이얼로그 오류 표시와 모바일 키보드 겹침("S3 실행 기록"). 로드맵 2절 상태 요약과 같은 항목이다.
- `b102b8c8`(S6b, 11 태스크 7 — 오류 경계 화면): **해소(2026-11-29)**. 로컬 api(`7b017d621`, `KISTA_ROLE=all`)에서 HEAD(`59afbbea`) worktree로 e2e setup 1건 + chromium 15건이 통과했다. 아래는 원래 기록이다. 판정 쓰기 때 로컬 api를 web 역할로만 띄웠고 쓰기 뒤 바로 내려 e2e를 돌리지 못했다. api(`KISTA_ROLE=all`)가 뜨면 worktree 절차로 `--project=setup --no-deps` 다음 `--project=chromium --no-deps`를 돌린다. 오류 경계 화면은 이미 전후 스크린샷으로 확인했다(`S6b 실행 기록`).
- `87c45641`(S4b, 2026-11-29): **해소(같은 날)**. 로컬 api를 다시 띄워 HEAD(`b7972bd9`) worktree에서 e2e setup 1 + chromium 15건 통과, 계정 설정 `#preferences` 토글 배치를 스크린샷으로 확인했다. 아래 원래 기록: e2e는 돌리지 않았다(검증 뒤 api를 바로 내림). 가계부 설정 탭에서 토글이 빠지고 계정 설정에 생겼으며 금액 텍스트가 `Amount`로 바뀌었다. e2e와 함께 계정 설정 `#preferences`의 토글 배치를 눈으로 본다(아래 기록의 "보지 못한 것"). 같은 세션에서 a11y-check 다이얼로그 위반 3건의 회귀 범위(`36ad2bb8`..`41b30749`)를 bisect한다. api(`KISTA_ROLE=all`)가 뜨면 worktree 절차로 `--project=setup --no-deps` 다음 `--project=chromium --no-deps`를 돌린다.
- S4 3차(`b1adbb12`~`bca7b4eb`)·S4 3차 후속·S7 후속 A·B·C·T7·K1: **해소(2026-11-28, 일부는 갈음)**. ui 28커밋을 push(23:28Z)·배포한 뒤 운영(api `9ffa48504`)에서 확인했다.
  - 운영 계정 브라우저에서 `fetch` 가드로 GET·HEAD·`*-validations` POST만 통과시켰고 차단된 쓰기는 0건이다.
  - T7: 서버 400이 `fieldErrors`를 주고 UI가 폼에 붙인다(UI 렌더는 같은 호출에 가짜 400 주입). S7 후속 C: 등록 폼 검증 POST 200, 서버 문구 표시. A·B: 등록 폼 meta, 계좌 상세·수정, 전략 상세 정상. login은 `/api/runtime-config` 호출 0건.
  - K1: 401+refresh 504 주입 시 로그아웃 없이 세션 유지(가짜 응답). 실제 `POST /api/auth/refresh` 1회 200. 운영에서 실제 갱신 실패는 재현하지 못했다.
  - visual-diff(`252cc6ae` 대 `bca7b4eb`): 판정 가능한 화면은 높이 차이 1~6px 중심이고 의도 변경(모서리 20→16px, 모바일 여백 24→16px)과 맞다. `admin-accounts`·`pending`·`rejected`·`not-found`는 차이 0. `finance-settings` 모바일 −139px·`finance-new` 모바일 −24px는 여백·줄바꿈 감소로 확인했고, `reconfigure-vr` PC +19px는 이유를 확인하지 못했다. `account-new`·`account-new-toss`·`account-new-mock`·`create-strategy`·`create-strategy-vr`·`create-strategy-vr-advanced`·`create-strategy-seed-cash`·`create-strategy-seed-fill`·`benchmark-etf`·`benchmark-apt` 10개 시나리오(PC·모바일)는 비회원 대시보드로 튕겨 판정하지 못했다. 구 UI가 `/api/runtime-config`를 부르는데 로컬 api(main, `09f5c3588`에서 이 엔드포인트 삭제)에서 401이 난 것으로 추정한다(`proxy.log`의 UPSTREAM 401, 직접 재현은 안 함). 벤치마크 카드는 S4 3차(`f3b9eaf2`)가 직접 바꾼 화면이라 판정에서 빠진 것이다.
  - 위 10개 시나리오의 visual-diff는 하지 않고 닫는다(사용자 결정, 2026-11-28). 이 화면들은 S7 후속 C 시점 e2e·실화면 확인으로 갈음한다. S7 후속 A의 볼 것(로그인 승인 안내·브로커 단계·대시보드 sma·rsi)은 운영 확인에서 보지 않았고, S7 C 시점 e2e 16건과 실화면으로 갈음했다.
- `60c53e93`(S7 세션 2, 01의 3c): **해소(2026-11-30)**. 사용자가 로컬 api(`KISTA_ROLE=all`, :8080)를 띄운 뒤 `npm run visual-diff -- addd1084`(head `87f36caf`)를 돌렸다. 112샷 중 1샷만 다르다(`detail-vr` PC). base 쪽 잔고 이력·주문 내역 카드가 촬영 시점에 아직 "불러오는 중…"이었던 로딩 타이밍 차이이고, 전략 정보·다음 주문 표의 숫자는 같다. 화면 흐름·문구 변경이 없어 e2e는 대상이 아니다.
- `2dd1937e`·`493b026c`·`18b9a1b1`(S8 세션 1, 인증·세션 쿠키·`$api`): **대부분 해소(2026-11-30, 세션 3)** — 로컬 api `8b07d5f3b`(`KISTA_ROLE=all`)에서 dev 토큰의 RT로 실제 Route Handler를 거쳐 확인(사용자 승인): 갱신 200(`kista-token` 7일·HttpOnly·Lax, RT 회전, `kista-user-status` 삭제, http라 Secure 없음), 로그아웃 세 쿠키 삭제·무효 RT 갱신 401, 관리자만 `/admin`·메뉴 링크(일반 사용자는 `/dashboard`로 307), `kista-user-role` 쿠키 없음, 상태 캐시 1시간. 이 확인에서 로그아웃이 AT를 블랙리스트에 올리지 못하던 기존 결함을 찾아 `6596acbc`로 고쳤다(수정 뒤 같은 AT가 `TOKEN_BLACKLISTED` 401). 실제 카카오 로그인도 **해소(같은 날)** — push·배포(`97917d6d`) 뒤 운영에서 사용자가 로그인: `kista-token` 7일·`kista-user-status` 1시간(ACTIVE)·둘 다 HttpOnly·Secure·Lax, `refresh_token` 5일·HttpOnly·Secure·None(api relay), `kista-user-role` 없음, 로그아웃 뒤 세 쿠키 삭제. 아래는 원래 기록: 실제 로그인·토큰 갱신·로그아웃 1회씩(쓰기가 따르므로 사용자 확인 뒤, 또는 push 뒤 운영 계정으로) — 볼 것: 로그인 뒤 `kista-token`·`kista-user-status`(1시간)·`refresh_token` 쿠키 속성, `kista-user-role` 쿠키가 더 이상 생기지 않음, 관리자 계정의 관리자 메뉴·`/admin` 접근, 로그아웃 뒤 세 쿠키 삭제. 인증 코드라 이 확인 전에는 push를 요청하지 않는다(11 보정 절).
- `10387f31`·`665c1693`·`c9224571`(S8 세션 3)과 `b4efe521`·`f05dfb60`(S8 세션 2): **해소(2026-11-30)**. 로컬 api `8b07d5f3b`(`KISTA_ROLE=all`, api 세션 기동)에서 HEAD `74cea9d3` worktree로 e2e setup 1 + chromium 15 + account-cache 2(쓰기, 사용자 승인 — 생성 뒤 대시보드·삭제 뒤 목록이 리로드 없이 바뀜) 통과. `npm run visual-diff -- 0d73a4b5`(head `74cea9d3`) 112쌍 차이 0, 상태 코드 전부 같음(`not-found` 404/404 포함) — 계좌·전략 상세(INFINITE·VR·일시정지)·DCA·가계부·관리자·통계 포함. 보지 못한 것: 없는 계좌·전략 URL의 새 not-found 안내(시나리오 없음, 단위 테스트만), 30초 넘게 가렸다 돌아올 때 체결 스트림 재연결(실브라우저). 아래는 원래 기록: 로컬 api 무응답(2026-11-30)으로 못 돌렸다. 아래 세션 2 항목과 한 번에 돌린다 — `npm run test:e2e`(worktree 절차, `account-cache` 프로젝트 포함: 계좌 생성 뒤 대시보드·삭제 뒤 목록이 리로드 없이 바뀌는지), `npm run visual-diff -- 0d73a4b5`(백그라운드, `diff !== 0`으로 센다). 볼 것: 계좌 상세(배치 미리보기 심기), 전략 상세·수정·VR 재설정(단건 GET), 없는 계좌·전략 URL의 not-found 안내, DCA 상세(픽스처 단건 응답), 주문 취소 뒤 미리보기 갱신, 탭을 30초 넘게 가렸다 돌아올 때 체결 스트림 재연결.
- `b4efe521`·`f05dfb60`(S8 세션 2, 가계부·참조·통계·관리자·사용자 `$api` 전환): 화면이 같은 리팩토링이지만 조회·저장 경로가 전부 바뀌었다. 세션 3 끝에 `npm run test:e2e`(worktree 절차, 로컬 api `KISTA_ROLE=all`)와 `npm run visual-diff -- 0d73a4b5`를 돌린다. 볼 것: 가계부 자산·수입·소비·저축·설정 탭 첫 진입에 집계가 한 번만 받히는지(prefetch 키 일치), 저장 뒤 목록·집계 갱신, 실패 토스트 1회, 관리자 사용자·설정·privacy, 통계·대시보드 공휴일.

### S4 3차 후속 — 카드·제목 통일 (2026-11-25, 기준 `65c9102e`)

- 손수 카드 셸 `rounded-[1.25rem]`(CredentialsCard·AssetForm·AccountManager·GroupManager)을 `Surface default`로, `DashboardEmpty` 모바일 알림 카드를 `Surface compact`로 옮겼다. `git grep "rounded-\[1.25rem\]"` 0건. form이 셸이던 곳(CredentialsCard·EditAccountForm·AssetForm)은 `<Surface><form>`로 중첩했고 폼 로직·요청 바디는 그대로다.
- h2 → `SectionTitle`: `HideAmountsToggle`·`AccountManager`·`GroupManager`(id 유지), `AdminSettingsForm` 4개, `ReconfigureVrSections` 4개, `AllStrategiesList`.
- 그대로 둔 것(shared.md에 한 줄 기록): 상태색 "위험 구역", 계좌 등록 `steps/*` h2 4개(전부 마법사 단계 제목), sr-only, id·ref 제목(`HousingBenchmarkInfo`, `DcaRuleEditor`). `ReconfigureVrSections`의 `rounded-sm` 외곽선 section 2개와 `AdminSettingsForm`의 `rounded-lg` 셸은 20px 셸이 아니라 범위 밖이다. `HousingBenchmarkSummary`의 `text-sm font-medium` h2는 표 카드 안 소제목이라 두었다(통일하려면 별도 결정).
- 화면에 보이는 차이(의도): 카드 모서리 20→16px, 여백 `py-7 px-6`(28·24px) → `p-4 sm:p-6`(모바일 16px, sm 이상 24px — 세로는 28→24), 제목 14px bold → 16px(lg 18px) medium, 가계부 설정 탭은 `Surface`로 그림자·테두리 체계가 `SectionTitle` 구역과 같아진다. `DashboardEmpty` 모바일 알림 카드는 여백 14→16px에 그림자가 붙는다. `AllStrategiesList` 계좌 별명은 14px semibold → 16px medium(`truncate` 없음, 긴 별명은 줄바꿈 가능).
- visual-diff·a11y·e2e는 못 돌렸다(위 "e2e 대기").

## S7 후속 A 실행 기록 — T5·T11·T12·만료일 (2026-11-25, 커밋 `6b861b66`)

- 기준 api는 `s7-ui-contract`(`b52c5b807`, 미배포·미merge)다. 스펙은 사용자 요청으로 api 세션이 :8081에 `role=web`으로 띄운 서버에서 받았다. web role은 `admin/scheduler` 경로 6개를 빼서 기존 `openapi.json`에서 그 6개만 보존해 합쳤다(ui가 쓰지 않는 경로). 다음에 `role=all`로 받으면 이 합침은 필요 없다.
- T5: `/api/meta` 소비로 전환(승인 필요 여부·브로커·전략 `enabled`/`fields`·벤치마크 ETF·VR 램프 기본값). 백테스트의 램프 사본은 걷었다. 메타 fetch는 `no-store`다. Next 16.2.6 `patch-fetch.js`가 응답의 `Cache-Control`을 보지 않고 fetch 옵션만 봐서, `revalidate: 3600`을 두면 관리자 설정이 최대 1시간 늦는다. 로그인 페이지는 서버에서 `approvalRequired`를 받는다.
- 남긴 것(T10 세션 몫): `entities/runtime-config`·`/api/runtime-config` 라우트, `RAMP_DEFAULTS_BY_MODE`(`vrDerived`·`strategyFormSchema`가 쓴다), `useTypeDefaults`·`strategyFormGuards`, 관리자 설정 편집 타입(`RuntimeConfig`). 저장 뒤 `router.refresh()`로 메타를 갱신한다.
- 라벨: s7이 메타에 enum 목록 17개를 더했다. 교체한 것은 `USER_ROLE_LABEL`뿐이다. `userStatuses`는 copy.md의 의도적 분리라 그대로 뒀고, `recurringModes`·`notificationChannels`·`benchmarkAssetTypes`·`etfBenchmarkSymbols`·`nextOrdersSkipReasons`는 문구·용도가 달라 뒀다. `strategyActions` 등 5개는 T6·T10 몫이다.
- T11: `accountDetailQueryOptions`가 `GET /api/accounts/{id}`(`getAccount`, 404는 null)를 쓴다. queryKey와 `setQueryData`·`removeQueries` 호출부는 그대로다. `detailFromList`는 지웠다.
- T12: `indicators.ts` 삭제, 캔들 `sma20·50·120·200`·`rsi14`를 쓴다. **차트 표시 전용**이다(`MarketChartCardInner`만 사용, DCA 판정에는 안 쓰인다). 서버 값은 원 종가 기준·RSI는 최근 250개 창이라 클라이언트 계산·수정주가 기반 DCA 판정과 분할·배당 뒤에 다를 수 있다. 재신청 쿨다운은 localStorage 대신 `reapplyAvailableAt`(`useMeQuery`)이다.
- 만료일: 입력 `min`과 등록 다음 버튼을 KST 내일로 맞췄다(`kstTomorrow`).
- 검증: typecheck·lint·knip 통과, vitest 260파일 1847건 통과. e2e는 위 "e2e 대기".
- 리뷰(`/code-review medium`) 6건, 코드는 고치지 않았다. 관리자 설정 변경이 열린 화면에 반영되지 않는 것(이전 runtime-config는 포커스 때 다시 받았다. 지금은 새로고침·이동 때 반영, 서버가 400으로 막는다), `getMetaBundle`에 시간 제한이 없어 로그인 페이지가 api 지연에 묶이는 것, 요청마다 `no-store` 호출 비용, ETF 허용 목록이 비었을 때의 폴백 부재, `/me` 로딩 중 재신청 버튼 활성, 램프 기본값이 없을 때 안내 부재. 사용자 판단이 필요하면 후속으로 다룬다.
- 다음: 세션 B(T6 서버 판정 전환, T10 검증 엔드포인트). 그 뒤에 `entities/runtime-config`와 `RAMP_DEFAULTS_BY_MODE`를 지운다.

## S7 후속 C 실행 기록 — T10 서버 검증 연결 (2026-11-25, 커밋 `72ff7d9d`)

- 기준 api: s7은 api main `7b8463ba0`에 머지됐다(`b52c5b807` 포함, worktree 없음). 미배포 — api 먼저 배포한다. 그 전 api에 붙으면 검증 엔드포인트가 404라 검증 결과 없이 제출되고(서버가 제출에서 거른다), PRIVACY 등록은 최소 시드를 판정하지 못해 "확인하지 못했습니다"로 막힌다.
- 연결: 등록·수정·VR 재설정 폼이 `useStrategyValidationQuery`(entities/strategy)로 400ms 디바운스해 부른다. Route Handler는 추가하지 않았다(기존 `app/api/accounts`·`app/api/trading-cycles` catch-all 프록시). 바디 = 제출 바디(`buildStrategyPayload`·`buildDcaCreatePayload`·`toReconfigureVrRequest`). 쿼리 키가 바디라 늦게 온 이전 입력의 응답은 최신 결과가 되지 못한다. 같은 입력은 기본 staleTime(30초) 안에서 재사용한다.
- 실패 처리(사용자 결정): 검증 대기·실패(404·429/503·네트워크)는 제출을 막지 않는다. 429·503만 1회 재시도. 예외로 서버가 검증하지 않는 PRIVACY 최소 시드·NO_PRIVACY_BASE(등록)는 `derived`가 없으면 "최소 투자금을 확인하는 중입니다."·"…확인하지 못했습니다. 다시 시도해주세요." + 다시 시도 버튼으로 막는다. 서버가 거절해 `derived`가 빈 응답은 서버 사유를 보인다. 등록·VR 검증의 Bean Validation 400은 `detail`만 와서 필드 없는 거절로 받는다.
- 우선순위: 로컬 guard → 지금 입력의 서버 `fieldErrors`(→ 보유·시작예정일·적립금 칸, 수정이거나 그 밖의 필드는 하단). 경고는 서버 문장 그대로(`StrategyValidationWarnings`), 막지 않는다.
- 제출 버튼: 진행 중·등록 가능 유형 없음일 때만 비활성(a11y.md). 전에는 guard 위반이면 `locked`였다. 막힌 제출은 사유로 포커스(등록·수정 폼은 `aria-invalid` 칸 또는 하단 사유, DCA·VR 재설정은 서버 거절 문장).
- 삭제와 대체: `vrDerived`(램프 "자동" 값 → 메타 `vrRampDefaults[적립 방향]`, 없으면 같은 값의 `RAMP_DEFAULTS_BY_MODE` — 서버 `VrRampInput.withDefaults` 표와 대조해 같음. 부호 정규화 → `signedRecurringAmount`. 자산 계산 → guard의 `computeVrAssets`, 서버와 겹치는 규칙을 남기기로 해서 그대로 옮김), `useTypeDefaults`(유형 기본값 → 메타 `fields`로 폼 초기값과 `setType`에서 채움, eslint-disable effect 제거), `useStrategySeedPreviewQuery`·`getStrategySeedPreview`·`StrategySeedPreview`·`strategyKeys.seedPreview`(→ 검증 `derived`). 사용처는 각각 useStrategyForm·guards·payload·helpers / useStrategyForm / useStrategyForm·DcaStrategyForm이 전부였다. `useSeedModel`의 최소 시드 판정은 순수 함수 `isBelowMinSeed`로 뺐다(시드가 검증 바디에 들어가 순환).
- 시드 자동 채움: 전에는 최소 시드 값이 바뀔 때마다 채웠다. 이제 범위(유형·종목·분할 수)마다 지금 입력의 응답이 처음 올 때 한 번 — 시드가 바디라 입력마다 재검증되며, 시세 변동으로 최소 시드가 바뀌어도 사용자가 고친 시드를 덮지 않는다.
- 같은 화면 상태가 아닌 것: ① 수정 화면은 `update-validations`가 INFINITE `minSeed`만 줘서 가용 예수금·비율 버튼·기준가 표시와 PRIVACY 최소 시드·기준표 판정이 없다(사용자 결정 — api에 수정 derived 보강 요청 후보). ② INFINITE 등록은 기준가가 없어도 "기준 가격을 불러오는 중입니다."로 막지 않는다(서버가 INFINITE 최소 시드를 검증). ③ 가용 예수금 초과는 기존 "추가 입금 필요"와 서버 경고 문장이 함께 보인다.
- `strategyFormGuards`의 서버 중복 규칙(사용자 결정으로 유지): 보유 평단가·수량 5건, 시작예정일, VR 주기·밴드·적립금 정수, VR 거치·인출 자산>0·인출식 최소 자산, 램프 교차 3건, `isRuntimeValueInvalid`. UI 전용 4건(비VR 예수금>0·PRIVACY 최소 시드·NO_PRIVACY_BASE·VR 금액 0)도 유지.
- 테스트: 기존 제출 바디 단언 기대값 변경 0건(`git diff`로 확인 — 바뀐 단언은 seed-preview API·`isBelowMinSeed` 반환값·제출 버튼 비활성 기대뿐). 새로 고정: 검증 바디 = 제출 바디(등록 INFINITE·VR, 수정, VR 재설정), 디바운스·늦은 응답·범위 밖 이전 결과 숨김·재조회 실패 시 결과 유지·429/503 재시도·404 무재시도(훅), 서버 거절 차단·로컬 우선·검증 중/실패 시 제출·PRIVACY 대기/실패/거절·시드 채움 1회·메타 램프값·수정 하단 배치(폼). 변이 확인 19건 모두 실패로 잡힘(처음 놓친 VR 재설정 1건은 비동기 판정을 기다리게 고쳐 잡음, 훅의 범위 밖 결과 노출은 테스트가 실제 결함을 잡아 고침).
- 리뷰(`/code-review high`) 7건 모두 고침: PRIVACY 거절이 "확인 실패"로 가려짐, DCA 빈 규칙 거절이 손대기 전부터 뜸(규칙 없을 땐 숨김 — 가용 예수금 때문에 검증은 계속 부름), 재조회 실패 시 거절이 풀림, 수정에서 안 보이는 칸에 사유가 붙음, DCA·VR 막힌 제출 포커스, 400 `fieldErrors` 파싱 죽은 코드, 경고 key 중복.
- 후속(같은 날, 다음 커밋): ① 승인안의 "404는 안내"가 빠져 있어 검증 실패 시 "입력값 사전 확인을 불러오지 못했습니다. 제출하면 서버가 다시 확인합니다."를 세 폼에 더했다(막지 않음). ② a11y-check(브라우저 POST abort)·visual-diff 프록시(GET 전용)가 검증 POST를 막아 등록 화면이 달라지던 것을 `READ_ONLY_POST`(`scripts/shared/browser.mjs`, 검증 3경로만 — 저장 없는 POST) 허용으로 고쳤다. `stubSeedCash`·`e2e/ledger-budget.spec.ts`의 seed-preview stub은 등록 검증 응답 stub으로 옮겼다. ③ DCA·VR 재설정 서버 거절 문장은 `role="alert"` 대신 상시 `aria-live="polite"` 영역(디바운스마다 재낭독 방지). ④ 재검토(Sonnet) 지적으로 `staleTime: Infinity`를 빼 기본 30초로 둔다(서버 상태가 바뀐 뒤에도 같은 입력의 거절이 고정되지 않게). 수정·VR 재설정은 마운트 직후 무변경 바디로 검증하는데, 서버 `StrategyUpdateWriter`·`VrReconfigureService.plan`에 "변경 없음" 거절은 없다(보관·사이클 종료·현재가 조회 실패 거절은 제출도 같은 이유로 실패하므로 그대로 보인다).
- 검증: typecheck·lint·knip 통과, vitest 261파일 1868건 통과(기존 expected fail 1 포함). 실서버·e2e·a11y-check는 못 돌렸다(위 "e2e 대기").
- 후속 2(사용자 확인 뒤): 가용 예수금 초과 중복 표시를 서버 경고 하나로 줄였다(`SeedAmountInput`의 "추가 입금 필요" 삭제 — 화면의 가용 예수금도 같은 서버 `derived.availableCash`라 서버가 모르면 둘 다 안 뜬다). `useRuntimeConfigQuery`·`getRuntimeConfig`·`/api/runtime-config` 라우트를 지웠다(타입은 관리자 설정이 계속 씀). visual-diff DCA 모드는 `/api/meta`의 DCA `enabled`를 켠다. api 후속 요청(수정 검증 derived 보강·금액 통화 기호·`/api/runtime-config` 삭제·T7 fieldErrors 일정)은 프롬프트로 전달. `RAMP_DEFAULTS_BY_MODE`는 zod 스키마 교차 검증과 메타 없을 때 대체값으로 남았다. 등록 폼의 `useAppForm`·`FormField` 전환(04-6)은 별도 세션(사용자 결정).
- 후속 3(api 요청 1·2·3 반영 뒤, 2026-11-25): api `3b13d6c8f`(수정 검증 derived·`Currency.display`)·`5a6173d7c`(`/api/runtime-config` 삭제)에 맞춰 `gen:types`를 재생성했다. 수정 화면은 `derived`를 이미 그대로 받아 쓰고 있어(가용 예수금 힌트·비율 버튼·기준가·`AVAILABLE_CASH_EXCEEDED` 경고) 코드 변경은 `seedCheck`의 `initial ||`를 `!judgesSeed ||`로 바꾼 것이다 — 시드를 실제로 바꾸는 수정(보유 0)도 PRIVACY 최소 시드 확인·NO_PRIVACY_BASE를 판정한다. 시드를 그대로 두고 다른 설정만 바꾸는 저장은 검증 실패·기준표 없음으로 막지 않는다(`/code-review medium` 지적 — 수정 바디는 보유 0이면 시드를 늘 실어 보내 모든 저장이 시드 수정으로 보였다). 최소 시드 미만은 시드를 그대로 둬도 막는다(INFINITE 수정과 같은 기존 동작, 보유 0이라 아직 매매 전이다). 함께 찾은 결함: NO_PRIVACY_BASE 사유가 `cannotSubmit`에 없어 등록에서도 사유만 보이고 제출이 나갔다(`72ff7d9d`부터, 서버도 거절하지 않음 — Q-35). `handleSubmit`이 사유가 하나라도 있으면 막도록 고쳤다. 로컬 api에서 `update-validations`가 시드가 있으면 `basePrice`·`minSeed`를 채우고 없으면 전부 null임을 확인했다(MOCK 계좌라 `availableCash`는 null). 배포 순서: api 먼저(N19 관찰 뒤), ui는 그 뒤. T7 fieldErrors는 api 미착수라 `validateStrategy`의 400 처리는 그대로다. **남은 api 의존**: 수정 검증의 `availableCash`가 계좌 미배정 현금만이라 이 전략에 이미 배정된 시드가 빠진다 — 수정 화면의 가용 예수금 힌트·비율 버튼이 그만큼 낮고, 시드를 그대로 둬도 `AVAILABLE_CASH_EXCEEDED`가 뜰 수 있다. api가 `6f897f0ad`로 고쳤다(수정 검증만 "미배정 현금 + 이 전략 원장", 경고도 같은 값과 비교, 계약 형태 그대로 — ui 변경 없음). 배포 순서: api(`3b13d6c8f`·`5a6173d7c`·`6f897f0ad`) 먼저, ui는 그 뒤.

## T7 fieldErrors 반영 — 04의 5g (2026-11-25, api `490e8cf9b`·cross-repo L절)

- 필드 거절 400은 `detail`이 요약("입력값을 확인해 주세요.")이고 필드 문장은 `fieldErrors[{field, detail}]`에만 온다. 수기 타입·파서는 `shared/lib/api-client`의 `ApiFieldError`·`apiFieldErrors`·`apiFieldMsg`·`apiInlineMsg`.
- `useAppForm`: `MAP_SERVER_FIELD_ERRORS`를 지우고 항상 켰다. `[0]`→`.0`으로 바꾼 이름이 등록된 필드(`control._names.mount`)면 그 칸에 붙이고 첫 칸 포커스, 아니면(field null·`buyQuantityValid`처럼 요청에만 있는 이름) `root.server`로 모아 `FormActions`(쓰지 않는 폼 4개는 `form/FormServerError`)가 버튼 위 한 줄로 그린다. root는 RHF `handleSubmit`이 다음 제출 때 지운다. 토스트는 hook `onError`의 요약 `detail` 그대로(PROGRESS 묶음 C의 "hook onError도 고친다"는 따르지 않음, 로드맵 3절).
- 전략 폼: `validateStrategy`의 400은 `fieldErrors`가 있으면 그대로 쓴다(없으면 `detail`을 필드 없는 거절). 검증 실패·대기 중 제출해 받은 400의 필드 문장은 `StrategyForm`·`DcaStrategyForm`·`ReconfigureVrForm` 하단에 표시 전용으로 보인다(제출 차단에 넣지 않음).
- 인라인 실패 문구(백테스트 `errorMessage`·계좌 등록 `ConfirmStep`·`brokerErrorMessage`)는 `apiInlineMsg`로 필드 문장을 우선한다. 백테스트 VR 주기 거절(`intervalWeeks`)은 이 한 줄로 보인다. `CredentialsCard`는 필드 거절이면 인라인 문구를 숨긴다(`useAppForm`이 칸에 붙여 중복).
- 남긴 것: 05의 4(`BROKER_ERROR_MESSAGE`·mutation 폴백 문구 정리)는 02 선행이라 손대지 않았다 — 필드 거절과 무관한 `ErrorCode` → 문구 맵이고, api 확인(2026-11-25): 두 코드 모두 인자 없는 예외의 고정 한국어 detail이다 — `BROKER_PERMISSION_DENIED`(422) "증권사 API 키에 필요한 권한이 없습니다."(api `388a39893`, T7과 같은 묶음 배포 — 예전 "거래소"), `BROKER_RATE_LIMITED`(429) "증권사 API 호출 한도를 초과했습니다. 잠시 후 다시 시도해주세요."(trading-core `ExceptionResponseTableTest`가 고정). 05의 4에서 맵을 지우고 detail을 쓴다.
- 검증: typecheck·lint·knip 통과, vitest 전체 1884건 통과, 새 테스트 변이 확인 3곳(매핑·400 파싱·포커스). T7 빌드 로컬 api에서 400 `fieldErrors` 실응답 모양과 e2e 18건을 확인했다.
- S7 후속 C visual-diff 재촬영(기준 `72ff7d9d~1`, 전략 등록·VR 재설정·DCA 16쌍): 차이 10건은 모두 의도한 것이다 — 하단 서버 거절 문장, "추가 입금 필요" 박스 삭제, 막힌 제출에도 버튼 활성, 가용 예수금·비율 채우기. `create-strategy-seed-fill`의 STEP ERR는 base가 stub 대상(검증 응답)을 부르지 않아 50% 버튼이 없는 도구 비대칭이다. 첫 실행의 TOSS 검증 `fetch failed`는 api 재기동과 겹친 일시 실패였다(재실행 0건).

## S7 후속 B 실행 기록 — T6 클라이언트 판정 삭제 (2026-11-25)

- 기준 api는 `s7-ui-contract`(`b52c5b807`, 미배포·미merge). api 먼저 배포해야 한다 — 그 전 api에 붙으면 아래 "서버 값 없음" 동작이 된다.
- 삭제: `computeOrderReadiness`·`OrderReadiness`·`DirectionReadiness`(소스 3곳·테스트 2곳), `supportsCapitalAdjustment`·`canWithdrawCapital`(소스 2곳), `apiKeyExpiryState`·`API_KEY_EXPIRY_LABEL`(소스 3곳·테스트 1곳). `floorToCents`는 CapitalForm이 써서 남겼다.
- 그대로 둔 것: `isScheduledStart`(시작예정 배지는 표시용이고 서버에 대응 필드가 없다), 투자금 외 버튼(VR 재설정·수정·일시중지·재개·보관·삭제의 노출 조건은 이번 범위 밖 — `allowedActions`로 옮기는 것은 후속 후보), `ledgerCheck.trimmed` 정보 안내(서버 원 필드를 그대로 읽는다).
- 버튼 상태(투자금 추가=INJECT_CAPITAL, 인출=WITHDRAW_CAPITAL):

| | 전 | 후 |
|---|---|---|
| 추가 | `cycleInProgress` && 유형 PRIVACY·INFINITE·DCA이면 보임 | allowed → 활성, blocked → 비활성(`focusableWhenDisabled`)+사유 라벨(메타 `strategyActionBlockReasons`, 눈에 보이는 텍스트 + `aria-describedby`), 둘 다 없음 → 숨김 |
| 인출 | 위 + 장부 예수금(센트 절사) > 0 (값 모르면 허용) | 위와 같은 3상태. 예수금 0이면 `NO_WITHDRAWABLE_BALANCE`로 비활성+사유 |

  차이: 사이클 없음·예수금 0이던 "숨김"이 "비활성+사유"로 바뀐다(U3). VR·유형 미지원은 계속 숨김.
- 서버 값이 없는 응답(구버전·누락): `allowedActions`·`blockedActions`는 `[]`로 정규화 → 두 버튼 모두 숨김(돈이 움직이는 액션이 안 보이는 쪽이 안전한 기본값. 대가: api 전 배포 상태에선 버튼이 사라진다). `apiKeyExpiry` 누락 → 배지 없음. `warnings` 누락 → 경고 배지·배너·미접수 줄 없음. 이쪽은 안전한 기본값이 아니다 — 원장·예수금 부족 경고가 사라지면 사용자가 주문이 안 나간다는 걸 모른다(주문 자체는 서버가 판정). api를 먼저 배포하면 발생하지 않으므로 배포 순서로 막는다.
- 계좌 만료 배지: 서버 `apiKeyExpiry.status`(EXPIRED=error, EXPIRING=warn, OK·NONE=없음). 경계가 바뀐다 — 기존은 ms 기준(만료 시각), 지금은 KST 일수(`daysLeft≤0` EXPIRED, 1~30 EXPIRING). 만료 당일은 EXPIRING에서 EXPIRED로 바뀐다.
- 미리보기: 서버 `warnings` 코드로 카드 배지 판정(우선순위·색 유지), 상세 배너는 서버 `detail` 그대로. 문구 변화: 카드 "예수금 부족"→"전략 원장 예수금 부족", "미접수 주문"→"매수 미접수"/"매도 미접수"(둘 다면 매수만). 배너 문장이 서버 문장으로 바뀌고 보유 수량의 "주" 단위가 빠진다. 방향별 미접수 줄은 코드 분기만 바꾸고 문구는 유지(서버 `BUY_UNPLACED`·`SELL_UNPLACED` detail은 어디에도 표시하지 않는다 — 배너와 겹침).
- 서버 400 `detail` 3건(마감 리포트 창·당일 주문 반영 전 보관·재개 시 1주 미만 잔액): 프록시가 4xx body를 그대로 중계하고 `apiMsg`가 detail을 쓴다. 수정·투자금은 훅 레벨 토스트, 보관·재개는 호출부 `withActionFeedback` 토스트 한 곳뿐이라 중복이 없어 코드는 고치지 않고 테스트만 추가했다. 위치가 갈리므로 보관·재개 훅에 `onError`를 두면 중복된다.
- 검증: typecheck·lint·knip 통과, vitest 261파일 1839건 통과(리뷰 수정 라운드 뒤 재실행). e2e·실화면은 못 돌렸다(위 "e2e 대기"와 같은 이유, s7 api `role=all` 필요). 볼 것: 전략 상세의 투자금 버튼 3상태(비활성 사유 텍스트), 전략 카드 경고 배지(라벨이 "전략 원장 예수금 부족"으로 길어져 모바일 한 줄 배지가 넘치는지), 계좌 카드 만료 배지.
- api 세션 확인(2026-11-25, s7은 로컬 main `7b8463ba0`에 머지됨): ① 서버에 시작예정 판정 필드·사유 코드가 없다(`TradingCycleResponse.startDate`뿐) — `isScheduledStart`는 삭제 대상이 아니라 유지가 맞다. ② `BUY_UNPLACED`·`SELL_UNPLACED`의 detail은 사유 없는 고정 문장("접수 시점이 지난 매수 주문이 오늘 접수되지 않았습니다.")이고 "장 마감 시 접수 예정" 뜻이 없다(마감 전엔 미접수 경고 자체가 안 난다). 서버 detail로 방향별 줄을 대체하면 사유·예정 안내가 사라지므로 기존 클라 문구를 유지한다(코드 분기만 warnings).
- 리뷰(`/code-review medium`) 6건: 비활성 사유가 sr-only뿐(고침: 눈에 보이게), `warnings` 원소 null 방어(고침), 빈 detail 배너(고침), strategy.md 41행 드리프트(고침). 안 고친 것: `allowedActions` 누락 시 구 규칙 폴백(서버 값 없으면 숨김이 요청된 기본값), 만료 배지 `apiKeyExpiresAt` 폴백(같은 이유), 카드·배너 우선순위 불일치 가능성(서버가 LEDGER_SHORTFALL이면 계좌 예수금 경고를 생략하는 규칙에 의존).
- 다음: 세션 C(T10 검증 엔드포인트 — `strategyFormGuards`·`vrDerived`·`useTypeDefaults` 삭제, 서버가 검증하지 않는 4건은 남김). 설계 판단이 크니 Opus 세션을 권한다.

## S1 실행 기록 — 코인 제거 (지침서 12, 2026-11-15~16)

- **T0 운영 확인(읽기 전용, 2026-11-15)**: `BINANCE`·`UPBIT` 계좌 live 0(전체 각 1, 삭제 표시), `BTC`·`ETH` 전략 live 0(`ETH` 전체 2), 코인 미체결 주문 0, 미완료 코인 이벤트 0. push 조건 충족.
- 한 커밋으로 묶었다(`refactor(crypto): 코인 화면과 분기를 전부 걷는다 (S1, 지침서 12)`). 지침서의 "태스크마다 커밋" 대신 전체 검증과 리뷰를 한 번 하고 커밋하라는 사용자 지시를 따랐다. 태스크 T1~T5는 SDD로 순서대로 위임했다(T3만 Opus).
- 실측: 169파일, 제품 93파일 +314/−1,637, 테스트 63파일 +280/−1,587, 도구·문서 13파일 +35/−103. 삭제 파일 11개. 예상(제품 1,800~2,300줄)보다 제품 감량이 작다. 공용 분기는 생각보다 얇았고, 전용 파일 일부는 테스트 쪽에 있었다.
- 선행 테스트 1: `DcaStrategyForm.test.tsx`의 "주식 등록: 규칙 1개를 채워 제출하면 요청 payload 전체가 고정된다"(`toEqual`). 삭제 전후 모두 통과했고 기대값은 바꾸지 않았다. 변이 확인으로 `buildDcaPayload`의 `shortfall`을 빼면 실패한다. 주식 바디에는 `executionHour`가 원래 없고 주문 유형은 `MOC`다(중단 조건 3행에 해당하지 않음).
- 판단: 대시보드 위쪽 패널 줄이 달력과 CNN 둘만 남아 `lg:grid-cols-3`을 `lg:grid-cols-2`로 바꿨다(스켈레톤도 2칸). `BrokerCode`는 `Extract<…, 'TOSS' | 'MOCK' | 'MERITZ'>`로 좁혔다. 생성 타입에는 서버가 지울 때까지 코인 코드가 남는다. 티커 시장 필터는 `isStockTicker`(US_STOCK 화이트리스트)로 바꿨다. 서버가 아직 코인 티커를 보내기 때문이다. (후속, 2026-11-16: api N18 배포 뒤 gen:types를 다시 받으면서 둘 다 걷었다. `isStockTicker`는 `a08e088b`에서 지우고 메타에 있는 티커만 남기는 검사로 바꿨고, `BrokerCode`의 `Extract`는 `e2c39815`에서 뺐다. 생성 broker enum이 TOSS·MOCK·MERITZ만 남았기 때문이다.)
- 판정 grep에서 남긴 것(코인 매매가 아님): 가계부 자산군 `CRYPTO`(`entities/finance/**`, `widgets/asset-composition` 테스트, `testMeta.ts`의 자산군 1줄), node `crypto` 모듈 import(`tests/e2e/support/account-cache-lock.ts`), IBIT·ETHA(주식 ETF) 벤치마크 문구.
- 리뷰(`/code-review high`) 10건: 6~10번(낡은 주석, 쓰지 않는 `broker` prop, 별칭, 들여쓰기)은 고쳤다. 1~5번은 코인 계좌·USDT 이력이 서버에 남아 있을 때만 생기는 문제라 그대로 뒀다(코인 계좌 편집 화면 크래시, 계좌 상세 400, 금액이 USD로 표시됨, 관리자 설정의 업비트·바이낸스 토글). 운영에 live 코인 계좌는 0이다. 다만 api 15 T4가 데이터를 지우기 전까지 과거 USDT 체결은 달력·관리자 체결 표에 `$`로 보인다.
- 비회원 대시보드는 dev 서버 스크린샷(1440폭)으로 확인했다. 패널 줄 2칸이 위쪽 안내 카드 줄과 맞는다. 시장 차트의 "크립토 · 보조지표" 카테고리(IBIT 등 주식 ETF)는 코인 매매가 아니라 그대로 뒀다.
- 확인하지 못한 것: visual-diff의 계좌 상세·전략 등록(DCA) 화면. 로컬 DB가 비어 있고 시드는 사용자 확인 없이 돌리지 않는다. 코인 DCA 시나리오는 지웠고 주식 DCA 시나리오(`stock-dca-strategy`·`stock-dca-strategies`)는 남겼다.
- e2e(worktree에 변경분을 적용해 실행, 로컬 api :8080·:8081): 12건 통과, 1건 건너뜀, 5건 실패. 실패 5건은 전부 시드 의존이다(`ledger-budget.spec.ts:9`, `strategy.spec.ts:8·15·32·51`, "dev 시드에 MOCK·TOSS 계좌가 있어야 한다"). 로컬 DB가 비어 있어서이고 이번 변경을 검증하지 못한 것이다(전략 목록 카드·등록 폼·투자금 추가·인출 화면). 아래 "e2e 대기"에 적었다.
- memory "완료 작업 재작업 금지": 코인 항목을 "삭제했고 다시 만들지 않는다"로 바꿨다.
- 배포: 2026-11-16 운영 배포됨(운영 ui 이미지 `8743fa99`, 2026-11-16 14:30 KST `docker ps`, api 세션 확인). api `cross-repo.md` G1 아래 줄에 배포일이 기록됐다(api 커밋 `47eee29a3`).

## S2 실행 기록 — 도구·설정 (지침서 11의 12·1, 09의 2·3, 2026-11-20)

- 한 커밋으로 묶었다. 태스크는 SDD로 Sonnet 2개에 순서대로 위임했다. 첫째는 11의 12와 09의 2·3(sharp·B5), 둘째는 11의 1과 09의 B6(axe-core)이다. 리뷰는 전체가 끝난 뒤 `/code-review medium` 1회만 돌렸다.
- **11의 12 react-doctor 삭제**
  - 억제 주석 48줄을 지웠다. 단독 줄이 43줄, 코드 줄 끝 주석이 5줄이다.
  - stub 플러그인을 지우고 `linterOptions.reportUnusedDisableDirectives: 'error'`를 명시했다. 쓸모없는 `no-console` 억제를 고의로 1건 넣어 보고되는지 확인한 뒤 되돌렸다.
  - 기존 `react-hooks/exhaustive-deps` 억제 3건은 실제로 필요해서 남았다.
  - 지운 파일: `doctor.config.json`, `.react-doctor/`, `.github/workflows/react-doctor.yml`, `.claude/skills/react-doctor/`. 함께 지운 것: `package.json`의 `doctor` 스크립트, `.claude/settings.json`의 허용 규칙(`allow`는 빈 배열로 남음), `commands.md`와 `finance-widgets.md`의 언급.
  - 판정 `git grep -n -i "react-doctor\|doctor" -- . ':!docs/superpowers' ':!package-lock.json'` 0건.
  - 리뷰 지적에 따라, 억제 주석의 `--` 뒤에 있던 사유 중 코드 이해에 쓸모 있는 것(Suspense를 쓰지 않는 이유, index key, 무효화가 없는 이유 등)은 일반 주석으로 되살렸다.
- **09의 2**
  - A1 후속: S1 뒤로 `fmtCompactUsdNarrow`는 `fmtCompactMoneyNarrow`의 USD 분기에서만 쓰여서 그 안으로 접었다. 테스트는 같은 기대값을 `fmtCompactMoneyNarrow(n, 'USD')`로 단언한다.
  - A2·A3·A5·A7도 끝냈다. A5에 맞춰 `finance.md`의 `isLiability` 문장을 "엔티티 내부 판정"으로 고쳤다.
- **09의 3**
  - `sharp` 0.34.5와 `axe-core` 4.14.0을 devDependency로 명시했다. 둘 다 전이 의존성으로 이미 설치돼 있던 버전이다. knip `ignoreDependencies`를 지웠다.
  - a11y-check는 `createRequire().resolve` 대신 `import axe from 'axe-core'`와 `axe.source`를 쓴다.
  - B5는 `components/ui/**` 예외를 빼도 knip이 0건이라 예외를 지웠다.
- **11의 1 도구 준비 코드**
  - `scripts/shared/browser.mjs`에 `devToken(role)`, `authedContext`, `VIEWPORTS`, `API_BASE`·`TRADING_API_BASE`를 모았다.
  - `scripts/shared/routes.mjs`에 경로 표 하나를 두었다. 표는 seed를 import하지 않고 시드 키 이름만 가진다. `statusCookies`와 `stubStatusStream`도 여기로 옮겼다.
  - `scripts/shared/check-routes.mjs`를 `npm run lint` 뒤에 붙였다. CI의 `ci.yml`이 lint를 돌린다.
  - 판정 `git grep -n "dev-token\|dev-admin-token" -- 'scripts/**/*.mjs' 'e2e/**/*.ts' 'tests/**/*.ts'`는 1줄이다.
  - 경로 검사 변이 확인: 표에서 행을 빼거나 없는 경로를 넣으면 exit 1이다.
  - e2e는 `tests/e2e/**`를 `e2e/`로 모았다. vitest 단위 테스트 `tests/account-cache-fixture.test.ts`는 vitest exclude(`e2e/**`)에 걸리지 않게 `tests/`에 남겼고 import 경로만 고쳤다(15건이 실제로 돈다).
  - `e2e/global.setup.ts`는 `devToken`을 동적으로 import한다. 정적 import는 setup과 chromium을 한 실행에서 돌릴 때 `seed.mjs`가 `browser.mjs`의 export를 찾지 못하는 SyntaxError를 냈다(재현함). Playwright의 `.mjs` 변환 캐시가 원인으로 보이지만 확정하지 못했다.
  - 줄 수는 거의 줄지 않았다. 중복을 지운 만큼 새 공용 파일 약 120줄이 생겼다. 효과는 a11y-check의 사각지대를 없앤 것이다.
- **검증**
  - typecheck·lint·knip 0건. 전체 vitest 259파일 1790건 통과.
  - a11y-check(dev 서버, 로컬 api 읽기 전용): 새 9개 화면(`/strategies`, `/pending`, `/rejected`, 가계부 4개, 전략 수정, VR 재설정)을 포함해 위반 0, 차단 요청 0, 건너뜀 0.
  - e2e: setup과 chromium 16건이 통과했다. `playwright --list`는 전후 18건이고 프로젝트 배치도 같다.
  - visual-diff 시나리오 58개는 전후 이름·경로·mode가 같다. 촬영은 돌리지 않았다.
- **돌리지 않은 것**: `account-cache` 프로젝트 2건(계좌 생성·삭제). "로컬 DB는 GET만" 제약 때문이다. 이 spec은 import 경로만 바뀌었다.
- **리뷰에서 남긴 것**: `components.json`의 `hooks` alias 삭제(A7)가 shadcn 기본값과 같은 `@/hooks`라 동작 차이가 없다고 보고 그대로 뒀다.
- push 전에 확인할 것: 화면 변경이 없어 e2e 대기에 추가하지 않는다. `.github/workflows/react-doctor.yml` 삭제는 PR에만 걸리던 검사라 배포에 영향이 없다.

## S3 실행 기록 — 폼 마무리 (지침서 04의 5d·7b·5e, 2026-11-21)

- 한 커밋으로 묶었다(`265247be`). 바로 앞 `01782862`는 S3가 아니라 kista-api 요청으로 한 "바로 주문" 제거다(사용자 승인). SDD로 5d(Sonnet)와 5e(Opus)를 병렬로 위임했다(파일이 겹치지 않음). 리뷰는 전체가 끝난 뒤 `/code-review medium` 1회, 수정 라운드 1회, 수정분 재리뷰 1회를 했다.
- 실측: 제품 19파일 +266/−206, 테스트 10파일 +329/−28. 감량은 없다. 5d는 조건을 zod로 옮기며 오류 문구가 늘었다. 5e는 줄 수가 331 → 334로 거의 그대로이고 `useState`가 4 → 1이다.
- **착수 전 재측정**: `canSubmit` 비테스트 사용처는 지침서 보정 절과 같았다(가계부 4, 자산 기록, `CredentialsCard`, 전략 4). 제출 버튼 방식은 둘로 나뉘어 있었다.
  - 빈 값이면 비활성: 7개. 보정 절에 없던 `AcceptInvitationForm`이 포함된다(`disabled={… watch('code') …}`).
  - 이미 항상 활성 + 제출 시 zod 오류: 5개(`EditAccountForm`, 텔레그램 연결, `CapitalForm`, 관리자 개인정보 2).
  - 이제 앞의 7개도 항상 활성이다. 판정 명령과 자체 결정은 04 보정 절 끝 "S3 실행 보정"에 있다.
- **5d**:
  - `FormActions`의 `canSubmit`을 `locked`로 바꿨다.
  - 빈 날짜·카테고리·금액·이름·키·초대 코드, 예산 금액 0 이하는 zod 필수로 옮겼다. 제출하면 필드 오류가 보이고 요청이 나가지 않는다.
  - `locked`와 Enter 가드에 남긴 것: 월 마감, 기간 밖 날짜, 경로로 풀리지 않는 자산 카테고리, 예산 종료일 < 시작일(api T7까지).
  - 새로 필수가 된 카테고리(예산)·금액(자산)에 `*`가 붙는다.
  - 7b: `a11y.md`에 "폼" 3줄을 추가했고, `app.md`의 낡은 문장을 지웠고, `shared.md`의 폼 항목을 갱신했다.
- **5e**:
  - `values: 서버값` + `resetOptions`로 서버값을 따라간다. 서버값이 바뀌면 편집한 필드만 보존한다(승인된 변경).
  - 경로별 setter 3개는 `Controller` 연결로 바꿨다. 편집기가 자체 라벨·오류를 그려서 `FormField`를 쓰면 라벨이 이중으로 나온다.
  - 선행 테스트: 토글·필드·벤치마크를 함께 편집해 저장하면 나가는 바디 전체(`toEqual`)를 고정했다. 전환 전 코드에서 통과했고, 전환 뒤 기대값은 바꾸지 않았다. benchmarks가 없는 낡은 응답의 바디 테스트도 전환 전 코드로 같은 기대값을 확인했다.
  - RHF 7.79 내부 동작에 기대는 장치 셋을 더했다(04 보정 절). `react-hook-form`을 올릴 때 `features/admin/settings` 테스트를 다시 돌린다.
- **리뷰**: `/code-review medium` 6건은 모두 고쳤다.
  - important 3건: 서버값이 바뀔 때 오류가 지워짐, 자산 수정 화면이 카테고리 로딩 중 "찾을 수 없음"을 띄움, benchmarks가 없을 때의 바디 확인(코드는 원래 맞았고 테스트만 추가).
  - nit 3건: 카테고리 선택·편집기의 ref·aria 연결, 검증 문구 "~해 주세요." → "~하세요."(copy.md 규칙, 지침서 04 예시도 정정), 로드 실패 시 잠금 이유.
- **검증**:
  - typecheck·lint(경로 표 검사 포함)·knip 0건.
  - 전체 vitest 259파일 1,803건 통과(+ `it.fails` 1건).
  - 변이 확인: 5d는 zod 필수 검사를 빼면 새 테스트 11건이 실패한다. 5e는 변이 4건에 수정 라운드 2건을 더해 모두 실패를 냈다. 수정 라운드의 카테고리 `aria-invalid` 전달을 빼면 예산·거래 테스트 2건이 실패한다.
- **전후 스크린샷**(scratchpad, 세션이 끝나면 남지 않음): 거래내역·예산·재무계좌·카테고리 다이얼로그, 자산 기록, 초대 코드.
  - 전: 빈 값에서 버튼이 비활성이다.
  - 후: 버튼이 활성이고, 누르면 필드 오류가 보인다.
  - 운영 설정 화면은 로컬 api 상태 때문에 전후 모두 "불러오지 못했습니다"라 화면을 확인하지 못했다. `CredentialsCard`는 시드 계좌가 없어 찍지 못했다.
- **e2e·a11y-check**: 처음에는 로컬 api 상태 때문에 돌리지 못했다. 사용자 승인 뒤 api 세션이 복구했고, 읽기 전용 e2e 16건 통과, a11y-check 위반 0건이다("e2e 대기" 참고).
- 미검증(실기기 필요): 바뀐 다이얼로그 오류 표시의 모바일 키보드 겹침.

## S4 실행 기록 — 화면 프리미티브 1차 (지침서 06의 1·4·5, 2026-11-21)

- 한 커밋(`309d6046`), 52파일 +1,100/−895(테스트·문서 포함). S4가 100파일을 넘어 세 세션으로 나눴다. **남은 것: 06의 3·7(판정이 vitest·lint라 api 없이 된다), 그다음 06의 6 + 11의 11.** 06의 6과 11의 11은 visual-diff가 판정이라 로컬 api가 `KISTA_ROLE=all`로 떠 있는 세션에서 한다.
- `DataList`: 시범 전환 2개(`StrategyTypeComparison`, `CycleHistoryTable`). 실측과 API 결정은 06 보정 절의 "S4 1차 실행 보정".
- `ConfirmDialog`: `ConfirmDeleteDialog`를 넓혔다. `AlertDialog` 직접 조립은 `CloseStrategyDialog` 1파일만 남았다. 계좌 삭제의 별칭 입력 확인도 `typeToConfirm`으로 옮겼다.
- `AmountInput`: `UnitInput`을 넓혔다. `type="number"` 4파일과 `InputWithUnit` 4파일은 동작 보존을 위해 그대로 뒀다. 돈이 움직이는 폼의 요청 바디는 바뀌지 않았다.
- 화면에서 달라진 것:
  - 잔고 이력 모바일 카드: 라벨 "평단"이 "평단가"로. 처음 전환에서 카드가 길어져 사용자 결정으로 배지·굵은 금액·한 줄 라벨을 되살렸다(`mobile: 'titleBadge'`, 날짜 그룹 카드). 화면 높이는 전환 전과 같다.
  - 전략 유형 비교 모바일: 사이클 값이 흐린 색으로.
  - 승인·거절·역할 변경·탈퇴 다이얼로그: 성공하면 닫힌다(전에는 열린 채 남았다).
  - 계좌 삭제 다이얼로그: 진행 중 스피너 없이 문구만, 입력칸 100자 제한 제거. `Dialog`에서 `AlertDialog`로 바뀌어 바깥 클릭으로 닫히지 않는다(Base UI `AlertDialogRoot`의 `disablePointerDismissal: true`). Esc와 취소 버튼으로 닫는다.
- **리뷰**: `/code-review high` 7건 중 5건을 고쳤고 수정분 재리뷰에서 결함이 없었다. 고친 것: 닫힘 중 확인 재클릭(역할이 되돌아갈 수 있었다), Safari 포커스 복귀, 삭제 성공 뒤 이동 전 재요청, 처리 중 트리거 차단, USD 자릿수 표기.
- **VR 입력 자릿수**(`questions.md` Q-06, 사용자 결정 A): 적립·인출은 정수만, 재설정의 매수단가는 소수 2자리까지 받는다.
- **검증**: typecheck·lint·knip 0건, 전체 vitest 261파일 1,819건 통과(+ `it.fails` 1건). 변이 확인: 모바일 숨김 옵션 제거, 이전 회차 성공 가드, 닫힘 중 클릭 가드.
- **e2e·a11y-check·visual-diff**: 통과 또는 차이 확인 완료("e2e 대기" 참고).

## S4 2차 실행 기록 — 구역 상태·표기 (지침서 06의 3·7, 2026-11-21)

- 한 커밋이다. 판단과 실측은 06 끝의 "S4 2차 실행 보정"에 있다. **남은 S4는 06의 6 + 11의 11이다.** S4b·S4c는 하지 않았다.
- `AsyncSection`·`asyncFallback`: 소비처를 실제로 옮겨 본 뒤 넣었고 `DataList`와 판정을 공유한다. `shared/ui/skeletons`로 `app`의 `animate-pulse`가 0파일이 됐다.
- 서버 재시작 안내는 조회 구역에만, 상태 코드(502·503)로 판정한다. 자동 재시도와 mutation 안내는 리뷰 지적으로 뺐다.
- 사용자 요청으로 범위를 넓혀, 프록시 밖 Route Handler의 업스트림 연결 실패도 `fetchUpstream`으로 502를 낸다.
- 태스크 7: `toFixed`·`toLocale*` 금지 lint를 위반 0에서 켰고, 성공 토스트 어미를 조사까지 고쳐 통일했다.
- **리뷰**: `/code-review high` 10건 중 9건을 고쳤다. 남은 1건(프록시 밖 Route Handler)도 사용자 요청으로 고쳤고 그 수정분을 따로 리뷰했다.
- **검증**: typecheck·lint·knip 0건, 전체 vitest 262파일 1,834건 통과(+ `it.fails` 1건). 변이 확인: 재시작 판정의 `detail` 제외, 502 변환.
- **e2e·a11y-check·visual-diff**: 로컬 api(`KISTA_ROLE=all`)에서 e2e setup 1건·chromium 15건 통과, a11y-check 위반 0건, visual-diff(`c2f06b7e` 기준) 116샷 중 차이 0건(`diff !== 0`). 첫 재실행의 116건 차이는 기준 쪽 Google 폰트 로드 실패였고 다시 돌려 해소했다. a11y-check와 visual-diff는 `fetchUpstream` 적용 전 코드로 돌렸다. e2e는 `fetchUpstream` 적용 뒤에도 돌렸다. 그때 첫 실행은 setup 결과 줄 없이 chromium 11건이 실패했고, 같은 patch로 다시 돌리니 setup 1건·chromium 15건이 통과했다. 첫 실패의 원인은 확인하지 못했다(로그를 남기지 않았다).
- **미해결 의심**: 서버 재시작 중 AT가 만료되면 `/api/auth/refresh`가 연결 실패도 401로 돌려 `clientFetch`가 로그아웃시킨다(`shared/lib/auth/refresh.ts`). 인증 흐름 변경이라 사용자 판단을 기다린다.

### S4 2차 후속 — 서버 재시작 중 세션 유지 (사용자 요청, 2026-11-21)

- 문제: 서버 재시작 중 AT가 만료되면 토큰 갱신의 연결 실패가 401로 바뀌어 `clientFetch`가 로그아웃했다.
- 고친 것: 갱신 요청이 kista-api에 **닿지 않은 것이 확실할 때**(연결 거부 등 연결 코드, 503, API URL 없음)만 세션 쿠키를 유지한다. 클라이언트는 503 `ApiError`로 조회 구역에 재시작 안내를 보이고, `proxy.ts`는 쿠키를 지우지 않은 채 보호 경로를 `/login`으로 보낸다(상태·역할을 확인할 수 없어 화면을 열지 않는다). 서버가 돌아오면 다시 방문할 때 갱신된다.
- 세션 유지에서 뺀 것: 서버 쪽 timeout·연결 끊김·500·502. kista-api는 RT를 회전하고(`TokenService.refresh`) 60초 grace 뒤 옛 RT 재제시를 전체 세션 폐기로 처리한다. 회전이 커밋된 뒤 응답만 잃었을 수 있어 옛 RT를 계속 쓰면 모든 기기가 로그아웃된다. 이 경우는 전과 같이 이 기기만 로그아웃된다.
- **남은 위험(해소, K1 2026-11-25)**: 브라우저의 `/api/auth/refresh` 네트워크 실패는 오프라인과 응답 유실을 구분할 수 없어 세션을 유지했고, 응답 유실이면 전체 세션 폐기가 날 수 있었다. kista-api가 갱신을 재시도 안전하게 바꿨다(`3efb88645`·`1e9e55fd6`): 회전된 RT를 다시 내면 회전 후 1일 안이고 후계가 미사용이면 같은 후계를 200으로 준다. 1일 초과·후계 없음은 이 기기만 401이고, 전체 세션 폐기는 후계를 이미 쓴 뒤 60초가 지나 옛 RT를 냈을 때만이다.
- **K1 후속(2026-11-25)**: 위 api 변경을 전제로 세션 유지 범위를 넓혔다. `refreshAccessToken`은 5xx·408·429와 예외(timeout·연결 실패·끊김·응답 본문 유실)를 `REFRESH_UNAVAILABLE`로, 그 밖의 4xx와 요청 전 TypeError(cause 없음 — 쿠키 값 이상처럼 매번 반복)를 `null`(로그아웃)로 본다. `/api/auth/refresh` Route Handler에 5초 timeout을 줬다. `clientFetch`는 `/api/auth/refresh`의 401만 거절로, 나머지(프록시 502·504·408·429 포함)는 `unavailable`로 본다. 위 "세션 유지에서 뺀 것" 항목은 이로써 낡았다.
  - 무한 재시도 없음: `clientFetch`는 `unavailable`이면 503 `ApiError`를 한 번 던지고 끝난다(내부 재시도 없음). `proxy.ts`는 쿠키를 지우지 않고 보호 경로를 `/login`으로 보낼 뿐 그 요청 안에서 다시 갱신하지 않는다. 다음 갱신은 사용자 다음 요청에서만 일어난다. api가 어떤 RT에 계속 5xx를 내면 자동 로그아웃 대신 재시작 안내가 남지만 `/login`에서 다시 로그인하면 쿠키가 교체된다.
  - **배포 순서: kista-api(`3efb88645`·`1e9e55fd6`)를 먼저 배포하고 그 뒤에 이 ui 커밋을 배포한다.** 옛 api에서는 넓힌 분기(timeout·5xx 뒤 같은 RT 재시도)가 60초 grace 뒤 전체 세션 폐기로 이어진다.

## 로드맵 재점검 (2026-11-21)

- 끝난 묶음은 S1·S2·S3이고 다음은 S4다. 현재 상태와 새 배정은 `guides/00-roadmap.md` 1-1절과 2절이 기준이다.
- 로드맵에 없던 태스크를 배정했다. 새 묶음은 S4b(11의 8·10), S4c(06의 8 중 내비, 10의 1·15), S6b(11의 7)다. 기존 묶음에 더한 것은 S4(11의 11), S5(11의 6), S8(02의 8, 11의 2·4·5), S12(09의 7 C3, 11의 13)다.
- 10의 10은 `bdc86260`으로 이미 끝나 있었다. 09의 7은 C3만 남았다.

## 측정 산출물

| 파일 | 내용 |
|---|---|
| `findings/a-vertical-trace.md` | 대표 화면 6개 수직 추적 |
| `findings/b-type-duplication.md` | 타입·스키마·코드값 복제 |
| `findings/c-parallel-structures.md` | 평행 구조 |
| `findings/d-single-use-abstractions.md` | 단일 사용 추상화, 계층 지형 |
| `findings/e-test-bloat.md` | 테스트 비대 원인 |
| `findings/f-retained-decisions.md` | 유지 확정 결정 약 357건 |
| `findings/g-ux-pattern-variance.md` | UX 패턴 분산 |
| `findings/h-docs-drift.md` | 문서 드리프트·중복·로드 비용 |
| `findings/i-unused-files.md` | 삭제 후보(참조 grep) |
| `findings/j-ui-api-principle-violations.md` | UI·API 원칙 위반 전수, 가계부 집계 명세 재료 |
| `findings/n-feature-inventory.md` | 화면·기능 전수, 대칭 행렬, 겹침, 미사용 엔드포인트, memory 재심 재료 |
| `findings/o-usage-evidence.md` | 운영 DB 읽기 전용 집계(사용 흔적) |
| `findings/p-uncovered-runtime.md` | 01~09 미덮임 영역 지형표, 인증·SSE·알림·오류·앱 셸·관리자·시장 통계 |
| `findings/q-uncovered-assets.md` | 차트·스타일 토큰·scripts·e2e·설정·의존성·public |
| `findings/r-implementation-review.md` | 구현 대조: 커밋 ↔ 태스크, 다르게 구현된 곳, 예상 감량 대 실제, 틀린 전제 15건 |
| `findings/s-guide-premises-01-06.md` | 지침서 01~06의 전제·가드·중단 조건·서버 선행·충돌 전수 |
| `findings/t-guide-premises-07-11.md` | 지침서 07~11의 같은 전수, 코인·KIS 지형, 승인 대기 경로 |

지침서가 실행 중 만들라고 한 산출물: `m-form-inventory.md`(04 태스크 1, 작성함). 아직 없음: `k-invalidation-map.md`(02 태스크 4), `l-move-map.csv`(03 태스크 1).

## 다른 세션과 주고받은 것

- fable-api에 전달: cross-repo 후보 6건, 주제 목록, 원칙 위반 전수 목록과 집계 명세, 검증 전용 엔드포인트·단건 조회 요청(전부 수용, api T10·T11·T12).
- fable-api에서 받음: BigDecimal은 JSON number(코드 확인), 지침서 10 규약, 예외 대장 판정(등록 예외 0건), KIS·업비트 삭제 결정, 프로세스 구조 권고(D1=A: 진입점 하나, 사용자 결정 전).
- fable-infra에서 받음: 배포 자산 후보 6건(09에 반영).

## S4 3차 실행 기록 — 토큰·Surface (지침서 06의 6 + 11의 11, 2026-11-25)

- 기준은 `252cc6ae`다. 커밋 8개: `b1adbb12` 토큰 별칭·색 치환, `dc88ce0e` 모서리·토큰 lint, `e55da6c0` 조회 실패 색, `f3b9eaf2` 통계·벤치마크(+`Surface` size·`SectionTitle`), `93f1ed21` 계좌·전략, `38768f75` 가계부, `0471c700` 관리자·설정·대시보드·`card.tsx` 삭제·문서, `fb5d91cb` Pretendard. 앞 셋은 작업 중 스냅샷 트리 그대로고, 넷째부터는 그 위에 경로 단위로 나눴다(가운데 커밋의 화면은 섞여 있을 수 있다. 판정은 마지막 트리로 한다).
- 판정: `git grep -n "components/ui/card" -- '*.ts' '*.tsx'` 0건, `-[var(--` 216 → 0줄, `style={{` 58 → 42줄. 재측정 수치·모서리 매핑·판정 제외는 06·11의 "S4 3차 실행 보정" 절에 있다.
- 검증: typecheck·lint·knip 통과, vitest 262파일 1853건 통과(+ `SectionError` 2건). 변이 확인 둘: `SectionTitle`에 `text-[var(--warn)]`를 넣으면 토큰 lint가 잡는다. `SectionError` 문구를 `text-muted-foreground`로 되돌리면 새 색 단언이 실패한다. 이 단언은 D 위임이 C의 색을 조용히 되돌린 것을 발견하고 넣었다.
- 리뷰(`/code-review medium`) 5건: 재시작 안내가 빨강으로 보이는 것(재시작 안내는 muted로 고침)과 `PrivacyBaseChart`의 낡은 Card 주석은 고쳤다. 남은 3건은 사용자가 이번 범위에서 그대로 두기로 한 것과 같다(아래 "사용자 확인 대기").
- **사용자 확인 대기**:
  - 설정·가계부 설정 카드의 모바일 여백이 24px에서 16px로 준다(`default`). `BulkRegisterForm`의 `px-6 py-4` 박스는 `compact`로 옮겼다. 계좌 수정 폼 제목 둘의 글자가 커진다. 관리자 개요·관리자 설정 페이지·`AdminTradesWorkbench`의 `h2`가 bold·semibold에서 medium이 된다. `StrategyMetaSection`의 `CardAction` 배치는 visual-diff로 확인한다.
  - 같은 화면 안의 불일치(리뷰 1·3·4): **해소(2026-11-25)** — 아래 "S4 3차 후속 — 카드·제목 통일".
- **visual-diff·a11y-check·e2e는 못 돌렸다.** 로컬 api(:8080)가 리슨은 하지만 응답하지 않는다(`/api/accounts` 15초 시간 초과). 아래 "e2e 대기"에 적었다. 다크 모드 visual-diff는 도구에 옵션이 없다.

## 05 잔존 항목 판정 (2026-11-28)

05가 지우라던 UI 판정 코드 중 남은 것을 판정했다. 미실행 태스크는 없다.

- 이미 처리(삭제 대상은 지워짐, 남은 함수는 05 대상 아님): `apiKeyExpiry.ts`(`kstTomorrow`·`isEstimatedExpiry`).
- 서버 필드 없음 → 유지, 05 예외 대장 등록: `isScheduledStart`, `getDcaAvailableCash`(seed-preview), `strategyFormGuards` 서버 미검증 4건, 만료일 입력 `min`.
- 사용자 결정 유지 → 대장 등록: `strategyFormGuards` 서버 중복 규칙.
- api 반영(`739b755ff`): `vr.nextRolloverDate`, `ledgerDeposit` 계좌 통화 자릿수 내림(전에는 HALF_UP, `NO_WITHDRAWABLE_BALANCE`도 절사값 기준). ui는 `gen:types` 재생성 후 `vr-rollover.ts`·`capitalAdjustment.ts`(`floorToCents`)를 지웠다. 다음 사이클 시작은 서버 값이 null(보관·종료 사이클)이면 대시. 배포 순서: api 먼저. `vr-rollover`는 S7 후속 B(T6)에서 기록 없이 빠져 있던 항목이다.
- 05 본문 정정: 4절 `isScheduledStart`, 7절 롤오버·시작예정, 태스크 3 대상.

## 05 태스크 5 묶음 ① 가계부 목록 규약 (2026-11-29)

api `003051a53`(cross-repo N절, 미배포)과 짝. **같은 날 배포** — api만 먼저 나가면 가계부 화면이 깨진다.

- `gen:types` 재생성. 전량형 7개(`accounts`·`categories`·`budgets`·`monthly-closings`·`groups`·`members`·관리자 `categories`)는 API 함수가 `{items}`를 풀어 배열을 돌려준다(캐시·mutation 불변).
- 거래 목록: 커서 무한 쿼리(`useFinanceTransactionsInfiniteQuery`), 서버 `from/to`·`type`·`categoryId`(하위 트리)·`memo`(디바운스)·`sort`. 번호 페이지 → "더 보기"(`LoadMoreButton`, DataList에서 추출). 조건 변경 첫 응답 전(placeholder)엔 더 보기를 막는다(커서는 같은 sort에서만 유효). 자동 월 보정은 오늘 기준 12개월 최신 거래 1건 조회. `windowRange`·`displayWindow`·`flowAggregate.ts` 삭제.
- 자산 기록: 월 필수 전량형. 카테고리·자산군·시장·메모 필터와 9키 정렬은 UI(한 달 최대 89행), 페이지네이션 삭제. 메모 검색 추가(10의 7 — 서버 `memo` 없음, 10의 판정 문장 정정). 편집·복제 링크가 `?month=`를 싣는다(단건 GET 없음, month 없는 옛 링크는 404·복제 빈 폼).
- 사라진 표시: 거래 탭의 "분류할 수 없는 내역 N건". 서버 `type` 필터가 삭제된 카테고리의 거래를 빼므로 어느 탭에도 안 보이는 것은 같다.
- 확인: typecheck·lint·knip, 가계부 vitest, 로컬 api(`003051a53`) 화면 확인(정렬·메모 검색 시 입력창 유지·연간·편집 링크·route 가로채기로 더 보기 커서 전달). 가계부 e2e 스펙은 없다.
- 남은 것: 묶음 ②(전략 주문·체결·이력)·③(관리자 — `useClientPagination` 3곳)은 api 다음 세션 뒤.
- 사용자 결정(2026-11-29): ① "분류할 수 없는 내역" 안내는 복원하지 않는다 — 운영에 삭제 카테고리를 가리키는 거래 0건, 복원하려면 api 건수 필드가 필요. 필요해지면 카테고리 삭제 확인 창에서 "거래 N건이 빠진다"로 알린다. ② 자산 기록 메모 검색은 UI 필터로 둔다 — 월 전량형 안의 즉시 필터, 활성 기록 854건 중 698건에 메모. 자산 목록이 페이지형이 될 때만 재검토.

## 05 태스크 5 묶음 ② 전략 주문·체결·이력 목록 규약 (2026-11-29)

api `72b509fca`(cross-repo O절, 미배포)과 짝. **같은 날 배포** — api만 먼저 나가면 주문 내역·DCA 실행 이력·사이클 성과·계좌·전략 목록이 깨진다.

- `gen:types`는 `72b509fca`가 든 로컬 api(`86769ed54`, `KISTA_ROLE=all`)에서 다시 받았다. 전량형 `accounts`·`trading-cycles`(+`includeArchived`)·계좌별 `trading-cycles`·`market/holidays`(서버·클라이언트)·`market/candles`(2개)는 API 함수가 `{items}`를 풀어 배열을 돌려준다.
- 커서 목록 공용 훅 `useCursorInfiniteQuery`(`@shared/lib/query`)를 만들고 가계부 거래·사이클 이력 훅도 이것으로 옮겼다(같은 로직이 5벌이 될 참이었다). 조건 변경 첫 응답 전(placeholder)엔 `hasNextPage`를 꺼 이전 조건 커서로 잇지 않는다. 사이클 이력의 "더 보기"도 `cancelRefetch: false`가 됐다.
- 주문 내역: 방향·유형·상태·기간을 서버 파라미터로, 클라이언트 필터·`slice`·번호 페이지 삭제, "더 보기". 상태 기본 `FILLED`는 ui 상태로 남아 `status=FILLED`를 보낸다. "전체" 기간은 `from`·`to` 없이(이제 서버도 전체). 빈 문구는 서버 필터라 원본 유무를 몰라 기본값(방향·유형 전체, 상태 체결 또는 전체)을 벗어난 필터가 있으면 "조건에 맞는 주문이 없습니다.", 아니면 기간 문구다. 커스텀 기간을 다 고르기 전에는 목록을 비운다(쿼리 키가 "전체" 기간과 겹친다). 갱신 중 표시(`RefreshingStatus`·`aria-busy`)를 DCA와 맞췄다.
- DCA 실행 이력: `page` → 커서, 페이지 안 규칙 순서 재정렬 삭제(서버 정렬), 번호 페이지 → "더 보기".
- 사이클 성과: 번호 페이지·`totalPages`·페이지 리셋 로직 삭제, "더 보기". 페이지 크기 선택은 `size`로 유지.
- 리뷰(`/code-review medium`) 7건 모두 반영: 꺼진 쿼리에 placeholder가 붙어 "갱신 중"이 멈추지 않던 것, 재조회 중 "더 보기" 클릭이 재조회 promise만 받고 끝나던 것(재조회 뒤 한 번 더 받는다), 미완성 커스텀 기간의 키 충돌, 사이클 성과의 갱신 중 표시 누락, 기본 상태 빈 문구, react-query.md 서술, 공용 훅 테스트.
- 확인: typecheck·lint·knip, vitest 전체, e2e(worktree, 로컬 api `86769ed54`) 18건 통과. 로컬 api 화면 확인 — 주문 내역(체결 10건·hasMore false면 더 보기 없음, 상태 전체 → 더 보기 → `cursor` 실린 요청으로 20행), 사이클 성과(전체 상태 → 더 보기 → 20행), 계좌 목록·계좌 상세·대시보드(휴장일·캔들 차트) 정상, 콘솔 오류 0. DCA는 로컬 시드에 DCA 전략이 없고 전략 상세가 서버에서 전략을 찾아 브라우저 route로 주입할 수 없어, visual-diff `stock-dca-*` 시나리오(fixture가 합성 DCA 전략·실행 이력을 서버 쪽에서 주입)로 상세·계좌 상세 렌더를 확인했다. `scripts/shared/seed.mjs`(쓰기 스크립트)는 정적 수정만 했다.
- 배포 주의(O절): 사이클 이력 커서가 ISO Instant → 불투명 문자열로 바뀌어 배포 순간 이어 받던 요청 한 번이 400일 수 있다(새로고침으로 회복).

## 05 태스크 5 묶음 ③ 관리자 목록 규약 (2026-11-29)

api `971323582`(cross-repo Q절, 미배포)과 짝. **같은 날 배포** — api만 먼저 나가면 관리자 사용자·대기·계좌·거래·운영 로그·P 매매표 화면이 깨진다(배열 대신 봉투가 온다).

- `gen:types`는 로컬 api(`959af16b7`, `KISTA_ROLE=all`)에서 다시 받았다. 메타 `dateRangePresets`가 생겨 테스트 공용 메타(`entities/meta/__fixtures__/testMeta.ts`)에 로컬 api 값을 옮겼다. 화면은 이 메타를 쓰지 않는다(P 매매표 프리셋 → 서버 코드 매핑은 `entities/privacy/model/range.ts`).
- 엔티티: 관리자 목록 API 함수가 `CursorPage`/`{items}`를 받는다(전부 `clientFetch`). 무한 목록은 `useCursorInfiniteQuery`로 사용자·거래·계좌·감사 로그·오류 로그·P 매매표 훅, 전량형은 `/admin/users/{userId}/accounts`(`useAdminAccountsByUserQuery` — 전 계좌 + `select`를 대체)·전략·`/series`. 드롭다운 사용자 후보는 `useAdminUserOptionsQuery`(첫 200명, `usersRoot` 아래 키). 무한 목록은 SSR prefetch하지 않는다(묶음 ①·②와 같음) — stats만 prefetch.
- 사용자 결정 반영: 관리자 표 열 정렬 제거(사용자·거래·P 매매표), 사용자 캐시 직접 수정(`transitionCachedAdminUser`·`removeCachedAdminUser`·통계 증감) → 승인·거절·역할 변경·탈퇴 모두 `usersRoot`+`stats` 무효화. 오류 로그 일괄 삭제도 무효화한다(받은 행을 다 지우면 남은 페이지에 닿지 못한다). 탈퇴는 관리자 캐시 전체를 무효화한다. 전략 상태 변경은 계좌 현황 목록(`accountsRoot`)도 무효화한다(계좌 현황이 서버 렌더에서 클라이언트 캐시로 옮겨 생긴 틈).
- 화면: 번호 페이지·`useClientPagination`(훅·테스트 삭제)·slice → "더 보기". 서버 필터: 거래 사용자·계좌·전략, 계좌 소유자·증권사·전략 유형, P 매매표 기간('ytd' → `sinceYearlyReset=true`, 90·180일 → `LAST_90/180_DAYS`, 입력 → `from`·`to`). 계좌 현황은 서버 컴포넌트에서 클라이언트 위젯(`widgets/admin-account-list/AdminAccountsContent`)으로 옮겼고 필터 바도 widgets로 옮겼다. 감사 로그도 클라이언트 조회(100건 상한 없어짐), 오류 로그 `limit`·"최근 500건" 삭제. P 매매표 차트·종목 드롭다운은 `/series`, 차트 기간 창은 서버 의미(오늘 포함 N일, 'ytd'는 종목별 마지막 재설정 이후)에 맞췄다. `parsePage` 삭제(소비처 0).
- 사라진 표시: 받은 건수 헤더("조회 기간 총 N건", "조건에 맞는 N개 / 전체 M개", "총 N건", "최근 500건"). 사용자 "전체 N명"·대기 "N명이 승인을 기다리고"는 `stats` 값이고, 사용자 목록에 기간 필터가 걸리면 인원수를 뺀다. 오류 로그 전체 선택은 "불러온 로그 전체 선택"(대상이 받은 행 전체). 거래 내역·계좌 현황 크기 선택은 URL `size`(기본 10)로 서버에 보낸다.
- 테스트 짝: 지운 클라이언트 필터 테스트의 서버 짝 — `AdminTradeControllerTest`(userId·accountId·strategyId 전달), `AdminAccountControllerTest`(broker·strategyType), `AdminUserControllerTest`(status), `AdminPrivacyTradeControllerTest`(range·from/to·sinceYearlyReset·동시 지정 400). 정렬 테스트는 서버 고정 정렬로 바뀌어 짝 대상이 아니다.
- 확인: typecheck·lint·knip 0, vitest 265파일 1989건 통과, e2e(worktree, 로컬 api `959af16b7`) 18건 통과, a11y-check 관리자 화면 위반 0건(같은 실행의 user 화면 단계에서 브라우저가 닫혀 한 번 중단 — 관리자만 다시 돌렸다), visual-diff `--dirty --only '^admin'` head 쪽 콘솔 오류·step 오류 0(base는 옛 코드에 새 응답이 들어와 깨지는 것이 정상). visual-diff fixture(`fixtures/api.mjs`)는 P 매매표·오류 로그를 봉투로, `/series`를 추가했다.
- 리뷰(`/code-review medium`) 6건 모두 반영: 받은 오류 로그를 다 지우면 "더 보기"가 사라지던 것(삭제 뒤 무효화), 계좌 현황 URL의 모르는 `broker`·`strategyType`이 400 영구 오류가 되던 것(메타에 없는 값은 버린다), 200명 밖 사용자의 `owner` 링크가 무시되던 것(UUID면 그대로 보낸다), 탈퇴 뒤 계좌·거래 캐시가 남던 것(`adminKeys.all` 무효화), 쓸모없어진 `page=1` URL 리셋(`pageParamKeys` 삭제), 로그 기간 입력 칸에 계산된 날짜가 채워지던 것.
- 남은 것: visual-diff `admin-trades-select`는 사용자 후보 첫 항목(가입일 최신)을 고르는데 이제 계좌 없는 사용자라 계좌·전략 선택까지 내려가지 않는다. P 매매표 입력 기간이 반쯤 채워지면 받은 쪽만 보낸다(조회 보류 없음). → 2026-12-29: 고른 항목 아래 단계가 열리지 않으면 같은 단계의 다음 항목을 고르게 고쳤다(`scripts/visual-diff/scenarios.mjs` adminCascade).

## S4c 실행 기록 — 내비 단일화 (지침서 06의 8 중 내비 + 10의 1·15, 2026-11-29, 기준 `36ad2bb8`)

- 내비 항목 배열 하나(`widgets/layout/nav-items.ts`)를 사이드바·하단바가 읽는다. 모바일 헤더는 내비 항목을 그리지 않고 로그인·로그아웃 아이콘만 있어 그대로 뒀다. `nav-utils.ts`는 `startsWith` 한 줄만 남아 `nav-items.ts`로 합쳤다. 06의 8 나머지(페이지네이션 삭제·`useUrlState`·분기점 상수)는 S9.
- 10의 1(D1): `/strategies` 화면·`widgets/all-strategies`·`AddStrategyButton` 삭제, 내비 5항목, `next.config.ts`에 `/strategies` → `/accounts` 영구(308) 리다이렉트, `PROTECTED_PREFIXES`에서 제거. 전략 상세(`/accounts/[id]/strategies/[sid]`)는 이제 "계좌"가 활성이다.
  - `getStrategyOrderPreviewsById`는 소비처가 없어졌지만 10의 태스크 12(오늘의 주문)가 쓴다고 지침서에 적혀 있어 `/** @public */`로 남겼다.
  - 가드: a11y-check 경로 표에서 `/strategies` 삭제. visual-diff 시나리오는 주문 미리보기가 계좌 상세에서만 렌더돼 그쪽으로 옮겼다(`m-list` → `m-acct`에 `deficit` 추가, `stock-dca-strategies` → `stock-dca-account-detail`, `w-list` → `w-acct`, `strategies`는 `account-detail`과 겹쳐 삭제). e2e `strategy.spec.ts`는 `/strategies` 리다이렉트 → 계좌 카드 → 계좌 상세의 전략 링크로 고쳤다. 문서(architecture.md·README·strategy.md·widgets.md·ui-audit 예시) 정리.
- 10의 15(D12): 배열의 `public` 항목(대시보드)만 비회원에게 보인다. 사이드바는 대시보드 1개 + 푸터 로그인, 하단바는 대시보드 + 로그인 탭. `isAuthenticated`는 필수 prop이다(빠뜨리면 회원에게 비회원 메뉴가 보이는 것을 타입으로 막는다). 사이드바 `nav`에도 `aria-label="주요 메뉴"`를 붙였다.
- 검증: typecheck·lint·knip 통과, vitest 261파일 1975건 통과(+ `nav.test.tsx` 5건, 비회원 필터를 없애면 2건 실패하는 변이 확인). e2e(worktree, 로컬 api `KISTA_ROLE=all`) setup 1 + chromium 15건 통과(비회원 메뉴 단언 추가).
- visual-diff(`HEAD --dirty`, 56시나리오×2): 차이는 사이드바·하단바 영역(3.5~4.6k픽셀)이고, `detail-vr` PC·다이얼로그 2건은 배경 흐림 속 사이드바와 차트 노이즈로 본문은 같았다. `dashboard-guest` 모바일은 하단바가 대시보드·로그인 2탭으로 바뀐 의도분이다.
- a11y-check: 첫 실행에 전략 등록 폼 포커스 링 4건(첫 컴파일 지연), 그 경로만 재실행 0건.
- 리뷰(`/code-review medium`) 6건: e2e가 계좌 목록에서 전략 링크를 찾던 결함(계좌 카드는 상세 링크 하나)과 선택 prop·ui-audit 예시는 고쳤다. 308 대신 307, `getStrategyOrderPreviewsById` 삭제는 지침서 문장(영구 리다이렉트, 태스크 12가 쓴다)대로 두었다.
- 사용자 결정(2026-11-29): 여러 계좌에서 계좌를 골라 "전략 추가"하던 진입점(`AddStrategyButton`)을 `/accounts` 헤더로 되살렸다. 헤더가 계좌 목록 캐시를 읽어 `PageHeader`를 `HydrationBoundary` 안으로 옮겼다. `/strategies` 화면은 되살리지 않는다.

## S6 실행 기록 — 문서 1단계 (지침서 08의 5·6·7, 2026-11-29, 기준 `b5b3f56a`)

- 08 결정 4·5는 로드맵 4-6 기본값: `.claude`의 나머지 도구는 두었고, 전역 `~/.claude/CLAUDE.md`와 겹치는 레포 쪽 문장(루트 `CLAUDE.md` 공통 작업 방식 요약, `constraints.md`의 기회적 리팩토링 제안, `react-query.md`의 즉시 리팩토링 제안)을 지웠다. `copy.md`의 "일괄 치환은 사용자 확인"은 이미 없었다. 전역 파일은 고치지 않았다.
- 태스크 5(정본 지정): R1 FSD 규칙 `architecture.md`, R2 필수 Read 블록은 레이어 문서마다 한 줄, R3 `onError` 토스트 `entities.md`(copy.md는 경로), R5 `showIndicator` 두 줄 삭제(코드 0건), R6 `shared.md`, R7 `constraints.md`(widgets 고유 예외 한 구절), R9·R15 README의 아키텍처·인증 시퀀스·SSE·검증 표 사본 삭제(개요·스택·실행·배포만, README에만 있던 kista-api·kista-trading 경로 분기는 `architecture.md`로), R10 `entities.md`, R11 `shared.md`, R12 `entities.md`(strategy.md는 DCA 고유만). R14(문서 대 memory)는 건드리지 않았다. 루트 `CLAUDE.md`의 README 드리프트 규칙은 배지 버전·배포 방식 한 구절로 줄였고, `finance.md`가 가계부 디렉토리에서는 자동 로드된다는 사실을 "필요시 Read" 줄에 적었다.
- 태스크 6: 800자 초과 줄 40 → 0(`awk 'length > 800' docs/agents/*.md`). 과거 서사(날짜·커밋·"예전에는")를 지우고 이유는 한 구절로 남겼다. 디렉토리 트리·import 예시·타입 필드 설명처럼 코드가 말하는 것은 지웠다. 줄을 쪼개 strategy.md 44 → 189줄, finance.md 21 → 94줄처럼 줄 수는 늘었다.
- 수치(줄 / 바이트): 루트+`docs/agents` 18파일 141,656 → 131,618B. 매 세션 로드(루트 + @import 3개) 139줄 12,341B → 137줄 12,143B로 목표(110줄·8KB)에 못 미친다. 남은 감량은 2단계(레이어 문서 폐지, 02·06 뒤 규칙 삭제) 몫이고, 목표를 맞추려 유효한 규칙을 지우지 않았다(08 보정 기본값).
- 그대로 둔 것: `shared.md` stale time 표(02 뒤 9), `normalizeStrategy` 서술(01 뒤 8), `app.md:40` 폼 형태(04 몫), 슬라이스 `CLAUDE.md` 7개의 그룹 공유 중복 여부(2단계 13에서 합친다).
- 태스크 7(memory, 레포 밖): `project_done_do_not_redo.md`에서 DCA 완료 기록 삭제(코드가 말함), `project_ios_pwa_viewport_bugs.md`에서 해결된 Bug A 이력 삭제·Bug B의 낡은 How to apply 정정, `MEMORY.md` 인덱스 맞춤. `verify_local_api_constraint`·`commands.md`의 e2e 주어는 이미 "사용자가 기동한"이다. `feedback_orchestrate_subagents`의 "FSD 영역별"은 03 뒤.
- 확인: 문서가 가리키는 `docs/agents/*.md` 경로가 모두 있다(`ui-api-contract.md`는 kista-api 쪽에 있음). 문서 전용이라 코드 리뷰·화면 검증은 없다.

## S4b 실행 기록 — 금액 가림·차트 틀 (지침서 11의 8·10, 2026-11-29, 기준 `41b30749`)

- 판단과 판정 명령은 11 끝의 "S4b 실행 보정"에 있다. 틀은 시범 2개(`EquityLineChart`, `EtfPriceChart`)를 직접 옮겨 API를 정한 뒤 나머지 7파일을 Sonnet에 맡겼고, 금액 가림은 `Amount`와 테스트를 먼저 쓴 뒤 소비처를 Sonnet에 맡겼다(가계부 차트 3개는 차트 쪽 위임에 묶어 파일이 겹치지 않게 했다).
- 11의 8: `shared/ui/Amount`가 전역 설정을 읽어 가리고 누르면 그 값만 보인다. 매매 화면(계좌 요약·사이클 이력·전략 카드·전략 상세·DCA 상세·통계)과 전략 폼의 예수금 안내·투자금 확인 문구, 주간 캘린더 체결 배지까지 넓혔다(E1). 스위치는 계정 설정으로 옮겼다. `maskIfHidden`과 `fmtSignedKrw`(소비처 0)는 지웠다.
- 11의 10: `shared/ui/chart`의 `ChartFrame`으로 9개 차트를 옮겼고 `shared/lib/chart`를 지웠다. recharts import는 틀 폴더 밖에 3패널·게이지 2파일만 남는다.
- 리뷰(`/code-review medium`) 5건: 가려지지 않은 사용자 금액 6곳(투자금 폼·VR 재설정·시드 입력·캘린더 배지), 토글 설명의 카피 규칙·"잠깐" 표현, 보인 금액 버튼의 이름이 바뀌며 `aria-pressed`와 겹치던 것은 고쳤다. 벤치마크 차트 실패가 `role="alert"`로 알려지지 않게 된 것은 다른 `SectionError` 구역과 같은 동작이라 그대로 두었다.
- 검증: typecheck·lint·knip 통과, vitest 265파일 1990건 통과(+ `Amount` 5건, `StatsKpiRow` 2건). 변이 확인: 서버 스냅샷을 `hidden: false`로 바꾸면 "서버 렌더는 가린 채" 테스트가 실패한다.
- visual-diff(`HEAD --dirty`, 리뷰 수정 전 트리): 112샷 중 13샷이 다르다. 벤치마크 4샷은 차트 위 여백·눈금 간격(의도), 가계부 지출 5샷은 차트 100픽셀 안팎(여백), 가계부 설정 4샷은 금액 감추기 토글이 빠져 높이가 준 것이다. 리뷰 수정분은 설정이 꺼진 상태에서 글자가 같다.
- 금액 가림 화면 확인(설정 켠 상태, 쓰기 차단): 계좌 상세·전략 상세·통계·가계부에 "금액 보기" 버튼이 4·5·9·17개, 누르면 이름이 "<금액> 숨기기"가 된다. 화면에 남은 `$` 금액은 평단가·주문 가격(의도)뿐이다. 스크린샷 `/private/tmp/claude-501/-Users-phs-workspace-kista-kista-ui/2cb448a6-221f-4dff-9d69-b5eb822f9c01/scratchpad/masked/`.
- a11y-check: 위반 3건(전략 종료·투자금 추가 다이얼로그 "aria-modal 없음")은 기준 커밋 `41b30749`의 worktree에서도 같게 나와 S4b가 만든 것은 아니다. **원인(같은 날 bisect)**: `52e30ef8`가 전략 상세에 항상 있는 live region(`RefreshingStatus`, `aria-live`)을 넣었다. Base UI(floating-ui `markOthers`)는 live region과 그 조상 줄기를 가리지 않아 `main` 대신 그 안의 형제들에 `aria-hidden`을 건다. 노출되는 것은 빈 live 요소뿐이라 화면 회귀가 아니라 도구 판정(`main` 조상만 봄)의 오탐이었다. 판정을 "다이얼로그·live region 밖의 보이는 글자가 전부 가려졌는가"로 고쳤고 위반 0건이 됐다. 변이 확인: 다이얼로그를 연 채 배경의 `aria-hidden`·`inert`를 걷으면 판정이 false가 된다.

## S5 실행 기록 — 프록시 단일화 (지침서 02의 2 + 11의 6, 2026-11-29, 기준 `ff6e89c7`)

- 커밋: `02a9d3bd`(단일 프록시), `176d394e`(푸시 등록), `ac9159b0`(보안 리뷰 반영). 판단·판정 명령은 02·11 끝의 "S5 실행 보정".
- 02의 2: `app/api/[[...path]]` 하나 + `shared/lib/proxy/upstream.ts` 표(allowlist: 없는 경로 404, 없는 메서드 405, `public`·`noStore`·`exact`). `apiFetch`도 같은 표(`resolveUpstream`). `createProxyRoute`·`TRADING_PREFIXES` 삭제. `route.ts` 20 → 8. 업스트림 URL은 인코딩된 pathname 그대로이고, 해석이 갈릴 수 있는 경로(`;`·`%2f`·`%5c`·`%2e`·dot·빈 세그먼트)는 404, 2xx 본문은 JSON만 넘긴다(빈 200 파싱 예외로 500이 나던 기존 결함도 함께).
- 선행 테스트: 경로 × 메서드 표(대상 host·Bearer·무토큰 401·404·405·관리자 no-store·4xx relay·5xx 숨김·502·FCM 토큰 인코딩)를 전환 전 도메인 route 모듈에 대고 63건 통과시킨 뒤 새 핸들러로 바꿔 통과. `apiFetch` 대상 선택 14행. 지운 `admin`·`stats` route 테스트의 케이스는 표로 옮겼다.
- 11의 6: `ensurePushRegistered({ prompt })` 하나를 자동 등록(팝업 없음)과 설정 화면이 부른다. `useFcmToken`·prewarm 삭제, 권한 확인은 `entities/fcm/api` 1파일, Firebase 설정은 `env.ts`의 `FIREBASE_CONFIG`(서비스 워커 본문 전후 동일). 설정 화면은 등록 성공 뒤 채널을 바꾼다(자체 결정, 전에는 병렬이라 등록 실패에도 채널이 바뀔 수 있었다).
- 리뷰(`/code-review high`) 7건 모두 반영: 권한 팝업을 닫은 `default`가 "차단"으로 뜨던 것(중요), 끄기가 구독을 새로 만들던 것, 실패 로그에 FCM 토큰이 남던 것, FCM 행이 옛 route보다 넓던 것, 낡은 문서 2곳, 서비스 워커 등록 실패의 처리되지 않은 rejection(기존), 빈 2xx 파싱 예외(기존). 커밋 뒤 자동 보안 리뷰 2건(경로 해석 차이, JSON 아닌 본문 전달)은 `ac9159b0`.
- 검증: HEAD(`0f44df4a`)에서 typecheck·lint(경로 검사 포함)·knip 0, vitest 263파일 2077건 통과. 로컬 api(`031f87265`, `KISTA_ROLE=all`)에서 e2e(worktree, `ac9159b0`) setup 1 + chromium 15건 통과, visual-diff(`ff6e89c7` 대 `ac9159b0`) 112쌍 차이 0·상태 코드 전부 같음.
- `ac9159b0` 재리뷰(`/code-review high`) 5건(nit) 반영 — `%3B`·이중 인코딩·제어 문자 차단, 경로 케이스가 파서 정규화를 지나 실제로 필터를 검사하게(필터를 끄면 7건 실패), spy 복원, 문서. 화면 영향이 없는 경로 필터 변경이라 e2e·visual-diff는 다시 돌리지 않았다.
- 확인하지 못한 것: 401 주입 → 갱신 1회 → 재시도의 화면 확인은 따로 하지 않았다. `clientFetch`는 바뀌지 않았고 프록시의 401 본문 전달(`TOKEN_BLACKLISTED`)은 표 테스트가 고정한다. FCM 실기기는 위 "e2e 대기".
- api 05 단계 X(로컬 `031f87265`)는 `/api/market/{holidays,session,candles}`·`/api/admin/{accounts,trades,privacy-trade-bases,settings}/**`(settings는 GET 포함, 2026-11-29 진행 중 Task 6/9 기준)를 엔진 경로로 옮긴다. 운영은 영향 없음(2026-11-29 kista-infra 확인): 운영 `API_BASE_URL`·`TRADING_API_BASE_URL`이 둘 다 `http://caddy:8080`으로 같아 경로 분기는 Caddy가 한다. 표의 `target`은 로컬·도구(두 포트)에서만 갈리고, 02의 8이 지운다. X 배포 전에 02의 8을 먼저 할 필요가 없다.

## S6b 실행 기록 — 오류 수집 (지침서 11의 7, 2026-11-29, 기준 `6e8101ec`)

- 커밋: `b102b8c8`. 판단과 판정 명령은 11 끝의 "S6b 실행 보정"에 적었다.
- 수집 지점은 셋이고 보내는 함수는 하나다(`toClientErrorInput` → `/api/client-errors`).
  - 오류 경계: 지금 그대로다(`ErrorDisplay`).
  - 브라우저 전역: `GlobalErrorReporter`(루트 레이아웃, `/pending` 포함). 같은 오류는 페이지 로드당 1회, 전체 20건 상한이다.
  - 서버: `instrumentation.ts`의 `onRequestError`가 kista-api로 직접 보낸다.
  - 수집 요청이 실패해도 화면에는 아무것도 뜨지 않는다. 단일 프록시 표(`upstream.ts`)는 바꾸지 않았다(public·exact·POST 행 그대로).
- 줄 수: `global-error.tsx` 74 → 19, error.tsx 3개 16 → 3. 전체 diff는 17파일 +317 −131이다(테스트 4파일 포함). 목적은 감량이 아니라 사각지대 제거다(본문 예상과 같다).
- 화면(전후, playwright-cli, 임시 throw 라우트, 브라우저 리포트는 `route`로 abort):
  - 루트 `error.tsx`와 `(main)/error.tsx`는 전후가 같다.
  - `global-error`는 바뀌었다. 전에는 다크 고정 단독 화면이었고, 지금은 `ErrorDisplay` standalone(내비 버튼·경로·시각 포함)이며 시스템 테마를 따른다(라이트·다크 확인). Bricolage 글꼴이 적용된다.
  - 스크린샷: `/private/tmp/claude-501/-Users-phs-workspace-kista-kista-ui/27b345ee-a82d-4715-802e-0afa0b8daedf/scratchpad/before-{root,main,global}.png`, `/private/tmp/claude-501/-Users-phs-workspace-kista-kista-ui/27b345ee-a82d-4715-802e-0afa0b8daedf/scratchpad/after-{root,main,global,global-dark}.png`.
- 고의 오류 판정(로컬 api `7b017d621`, web 역할, 사용자 승인, 2026-11-29T13:17Z):
  - 서버 컴포넌트 throw: `source: server` 1행. `routePath`·`routeType: render`·`digest`가 있다.
  - 이벤트 핸들러 throw: `/pending`에서 `source: window` 1행. 두 번 눌러 중복 막기를 확인했다. 응답은 204다.
  - 판정 전에 캡처 서버로 셌다. throw 1회당 서버 POST는 1건이고, 경계 리포트와 `digest`가 같다. Authorization·쿠키 헤더는 없다.
- **의도하지 않은 쓰기 1행**: 2026-11-29T13:15:51Z `No QueryClient set …`(`source: server`, `/dashboard`). 원인은 이렇다. 서브에이전트가 `instrumentation.ts`를 만든 뒤 떠 있던 dev 서버가 그것을 핫 로드했다. 그 상태에서 후 스크린샷용 임시 global throw가 서버 오류를 로컬 api(:8080)로 보냈다. 사용자에게 보고했고, 사용자 지시로 그 행 하나만 id로 지웠다(2026-11-29). 판정 2행만 남았다. 교훈: instrumentation을 추가하면 떠 있는 dev 서버도 즉시 서버 오류를 보낸다. 쓰기 금지 구간에서는 dev 서버의 `API_BASE_URL`을 캡처 서버로 돌린다.
- 검증: typecheck·lint(경로 검사 포함)·knip 0건, vitest 266파일 2091건 통과(리뷰 반영 뒤 대상 5파일 17건 재통과). `/code-review medium` 6건 중 4건을 반영했다(전송 상한(중요), 프로토타입 없는 reason, deep import 예외 주석, 글꼴 모듈을 `app/` 밖으로). 2건은 nit라 남겼다(11 보정 절).
- e2e: 해소(위 "e2e 대기", setup 1건 + chromium 15건 통과).
- 배포 실패와 수정(`096cfc0e`): push 뒤 CI와 Server Deploy가 실패했다. 원인은 `GlobalErrorReporter` 테스트의 언마운트 케이스다. vitest jsdom은 사용자 `error` 리스너가 0개일 때 dispatch된 `ErrorEvent`를 uncaughtException으로 올린다. 그러면 테스트는 전부 통과로 보여도 실행이 `Errors 1 error`로 실패한다. 그 케이스에 자리만 지키는 리스너를 두어 고쳤다. **교훈: 전체 vitest 결과를 거를 때 `Test Files|Tests `만 보지 말고 `Unhandled|Errors`도 함께 본다**(`grep -E "Unhandled|Errors|FAIL|Test Files|Tests "`). 로컬 실행에서도 재현됐는데 필터가 그 줄을 걸러내 놓쳤다.


## S7 실행 기록 — 타입 SSOT 세션 1 (지침서 01의 1·2·3a·3b, 2026-11-29, 기준 `3678f9a0`, 커밋 `fd7178fa`)

- 세션 분할(사용자 승인): 세션 1은 T1·T2·3a·3b, 세션 2(새 세션)는 3c(order·strategy, Opus)·4·5·6. 착수 전 확인으로 01은 시작된 태스크가 없었다.
- T1: 로컬 api(main `7b017d621`, `KISTA_ROLE=all`, :8080 — api 세션이 기동)로 `fetch:spec`·`gen:types`. diff 0건. 판정을 "응답 스키마의 null 없는 optional 수"(26개)로 바꿨다(01 "실행 중 보정").
- T2: `shared/lib/api-schema.ts`에 `Schema<K>`. admin의 로컬 `Schema`(`Required<>`)·`NullableFields` 삭제, null 때문에 깨진 필드 0건.
- 3a(Sonnet 3개 병렬, finance / stats·backtest·market / meta·runtime-config·admin-settings·user·privacy·error-log)와 3b(Sonnet, account·trade): 수기 DTO를 별칭으로. 함께 지운 것 — finance 일괄 등록 미리보기 null→undefined 층(`toGroupNode`), `normalizePortfolio`, account `toNum`·`*Raw`, `MetaProvider.labelOf` description 폴백(카테고리 타입을 label 있는 배열로 좁힘, `tickers`는 `@ts-expect-error`로 고정). `getPrices`는 시세 null 종목을 0이 아니라 맵에서 뺀다(새 테스트).
- 서버에 넘긴 것: enum이 string인 응답 필드 목록과 `VrRampParams` 표기 누락을 api `cross-repo.md` B절에 적었다(급하지 않음).
- 감량: `entities/*/model/types.ts` 1,049 → 629줄.
- 리뷰: `/code-review medium` 버그 0건, nit 5건 중 4건 반영(픽스처 broker 통화 USD, `labelOf` 카테고리 좁힘, `docs/agents/entities.md` 두 문장, `AdminSettings.auth`를 `AuthResponse`로). 반영 안 함: 포트폴리오 빈 응답 테스트 — 스펙상 `positions`·`summary`가 required이고 소비처의 `?.`는 해롭지 않아 둔다.
- 검증: typecheck·lint·knip 0건, vitest 266파일 2090건 통과(expected fail 1). 화면 흐름·문구 변경이 없어 e2e는 돌리지 않았다(배포: ui 단독, 01 보정 절대로 "화면이 같다").
- 다음: 세션 2 — 01 "실행 중 보정" 마지막 줄의 남은 것.


## S7 실행 기록 — 타입 SSOT 세션 2 (지침서 01의 3c·4·5·6, 2026-11-30, 기준 `addd1084`, 커밋 `60c53e93`)

- 착수 전 확인: 세션 1 뒤 main 변경은 docs 커밋 `addd1084`뿐. 대상 심볼은 모두 있었고, 본문의 `status ?? 'PLACED'`·`id === 'null'`·deprecated 별칭 폴백은 이미 없었다. 3c 판정 명령은 범위를 `entities/order entities/strategy shared/model`로 좁혔다(01 "실행 중 보정 (S7 세션 2)").
- 3c(Opus 서브에이전트, 오케스트레이터가 서버 보장을 먼저 판정): 값이 바뀌는 기본값은 전부 서버 보장이라 테스트와 함께 지웠다(근거는 01 보정 절). 미리보기·주문 가격 11필드 string → number, 표시는 같다. `placed-order.ts` 삭제, `hasVr`의 `vr: null` 통과 버그 수정, visual-diff 가짜 응답을 number로. 스펙이 string인 응답 필드 6개를 좁히고 api `cross-repo.md` B절에 더했다(api `232b48662`).
- T4: `OrderType` 파생, `DcaOrderType` `Extract`, `VrRecurringMode` → `RecurringMode` 별칭. `Currency`는 스펙 앵커가 없어 수기 유지. `ExactUnion` 고정 장치는 지우라는 보정이 틀려 `OrderType`까지 넓혀 유지했다(리뷰 지적).
- T5: `satisfies`는 빌더 반환 타입이 이미 요청 별칭이라 붙이지 않았다. 램프 키는 `keyof Schema<'VrRampParams'>` 하나로, `pGraceWeeks` 타입 선언은 zod 2곳. meta의 `Required<VrRampParams>`는 서버 표기 대기(api 세션에 확인 요청, 답 없음).
- T6: `shared/lib/normalize.ts`(+테스트)·`toNum` 삭제, `docs/agents/{shared,entities,strategy}.md` 정규화 문장 정리.
- 감량: 45파일 +292/−1,167. `entities/*/model/types.ts` 629 → 453줄(세션 1 시작 1,049).
- 리뷰: `/code-review medium` 6건(버그 0). 반영 5 — enum 고정 유지, DCA 보유 % 누락 시 '-'(전에도 'null%'로 찍히던 것), 배너 주석, `shared.md`·`entities.md` 예외 문장. 반영 안 함 — `dcaFormSchema`의 `orderType as DcaOrderType`(서버가 DCA에 MOO·MOC만 허용, 옛 정규화도 같은 단언).
- 검증: typecheck·lint·knip 0건, 전체 vitest 264파일 2071건 통과(expected fail 1). 실패 1건은 `reconfigure-vr/page.test.tsx`의 mock이 서버 필수 필드 `allowedActions`·`blockedActions`를 빠뜨린 것(옛 정규화가 `[]`로 채웠다)이라 mock을 고쳤다. visual-diff는 api 기동 뒤 112샷 중 차이 1샷(로딩 타이밍, "e2e 대기" 해소 기록).
- 다음: 로드맵상 S7 끝. 서버가 `VrRampParams` 필수·enum 표기를 넣으면 `Required<>`·`Omit` 좁힘을 지운다.


## S8 실행 기록 — 데이터 층 세션 1 (지침서 02의 1·3·4·8, 11의 2·4, 2026-11-30, 기준 `8a7e8131`)

- 세션 분할(사용자 승인): 세션 1 기반·인증(02의 1·3·4·8, 11의 2·4), 세션 2 도메인 전환 ①(02의 5a 가계부 → 5b 참조·통계·관리자, 지운 hook을 mock하던 테스트의 `mockApi` 전환 = 07의 6 일부), 세션 3 매매 영역·정리(02의 5c → 11의 5 → 02의 6 → 02의 7, 끝에 e2e·visual-diff).
- 착수 전 측정: `findings/u-s8-premises.md`(코드 현황·라이브러리 확인), `findings/k-invalidation-map.md`(02의 4 무효화 대조표, mutation 70개). 02의 2는 S5에서 끝났고, 목록 봉투(02의 5의 서버 짝)는 api 10 T3·T4와 05의 5 묶음 ①②③으로 끝나 같은 날 배포 제약이 없다.
- 서버 대기 건(별도 커밋 `b098842f`): api `70cf3ff0d`(B절 ①②)로 `fetch:spec`·`gen:types` 뒤 enum `Omit` 좁힘 12건·`Required<VrRampParams>` 삭제. `currency` 3곳(스펙 `KRW|USD|JPY`)·PRIVACY `orderType`은 좁힘 유지. JPY는 api에서 쓰지 않는 값이라 api `cross-repo.md`에 삭제 후보로 적었다(api `438a65c91`, 사용자 승인).
- 커밋:
  - `b0f62523` 02의 8 진입점 단일화 — `resolveUpstream`·`TRADING_API_BASE_URL` 삭제. 로드맵 순서(3 뒤)보다 먼저 했다(선행 M이 끝나 있었다). 운영 `.env` 키는 compose가 읽지 않는다 — kista-infra에서 롤백 창 뒤 삭제(사용자 결정). visual-diff는 옛 base-ref 호환으로 `TRADING_*` env를 계속 준다.
  - `2dd1937e` 11의 2 세션 모듈 — `shared/lib/auth/session.ts`·`browserSession.ts`, 역할 캐시 쿠키 삭제(AT `role` 클레임). 의도한 동작 변경 4건은 11 보정 절.
  - `493b026c` 02의 1·3 — `openapi-fetch`·`openapi-react-query`, `shared/api/{client,cachePolicy}.ts`, 전역 `MutationCache`(`$api` mutation만). 소비처는 아직 없다.
  - `18b9a1b1` 11의 4 — 승인 대기 화면 `/me` 주기 조회, `status-stream` Route Handler 삭제(api U2는 이 배포 뒤).
- 리뷰: 02의 8 medium(nit 4 + 어드바이저의 visual-diff base-ref 호환), 11의 2 high(nit 5), 02의 3 high(important 1 — DELETE가 지운 항목을 다시 받던 것, nit 7), 11의 4 medium(nit 5 중 3). 전부 커밋 전 반영.
- 검증: 각 커밋을 index만 뽑은 격리 체크아웃에서 tsc·관련 vitest. HEAD `18b9a1b1`에서 typecheck·lint·knip 0, 전체 vitest 268파일 2112건 통과(expected fail 1, `Unhandled`·`Errors` 줄 없음). 로컬 api(`70cf3ff0d`, `KISTA_ROLE=all`, :8080 — api 세션 기동)로 e2e(worktree, 읽기 전용) setup 1 + chromium 15건 통과.
- 확인하지 못한 것: 실제 로그인(카카오)·토큰 갱신·로그아웃의 수동 1회 확인(11 선행 테스트 4). 로그아웃·갱신은 로컬 api에 쓰기(RT 삭제·블랙리스트·회전)라 하지 않았다. 쿠키 속성은 계약 테스트가, 갱신·로그아웃 분기는 단위 테스트가 고정한다. 아래 "e2e 대기"에 적었다.
- 세션 2가 먼저 할 것: 02 보정 절 "S8 실행 보정(태스크 1·3)"의 무효화 규칙 재채점(대조표 41/51 불일치) → 규칙 확정 → 5a.

## S8 실행 기록 — 데이터 층 세션 2 (지침서 02의 5a·5b, 07의 6 일부, 2026-11-30, 기준 `0d73a4b5`)

- 무효화 규칙: `findings/k-invalidation-map.md` 8절 재채점(같은 날 작성, 이 세션 첫 커밋에 포함)에서 **R1b**를 골랐다 — `/api/<첫 세그먼트>`, 관리자만 `/api/admin/<둘째>`. 엄격 채점·opt-out 없음이면 R2였다(8.4, 사용자 확인 대상). 02 보정 절 "무효화 규칙 확정·태스크 5a".
- 커밋:
  - `b4efe521` 5a 가계부 — `resourcePath` R1b + 테스트, `entities/finance`의 api·키·옵션·한 줄 hook·mutation hook 삭제, 집계 빌더(`model/aggregateQueries.ts`, 서버·브라우저 같은 키), 소비처 `$api` 직접 호출(목록은 `data?.items`), `useAppForm` 생성·수정 폼은 `eitherMutation`(신규, 변수 모양이 달라 union 불가). 계좌·월 마감 캐시 직접 쓰기는 전역 무효화로 대체(자체 결정).
  - `f05dfb60` 5b 참조·통계·관리자·사용자 — stats·market·backtest·admin·privacy·admin-settings·user. meta는 대조표 8.3 그대로. `STALE_TIMES` 13행, `invalidateApiPaths`(신규 — 옛 도메인·체결 브리지가 옮긴 키를 무효화할 때, housing-benchmark는 정확 경로), `useCursorInfiniteQuery`의 `staleTime: undefined` 덮어쓰기 버그 수정(커서 목록이 0 → 30초). fcm·meta는 React Query 소비가 없어 그대로(02의 7).
- 실행: 도메인별 Sonnet 병렬(5a 3개 + 어댑터 통합 1개, 5b 3개), 규약은 컨트롤러가 정해 넘겼다(entity 새 모양·init 모양·변수 모양·테스트 전환 기준).
- 테스트(07의 6): 지운 hook을 mock하던 파일을 mockApi로 전환 — 5a 10파일, 5b는 테스트 49파일 변경(지운 심볼의 테스트 삭제 포함). 파일마다 변이 확인 1회(커밋 메시지에 목록). 요청 바디 기대값은 바꾸지 않았다. 남은 `vi.mock('@entities/…')`: 남긴 집계 hook만 mock하는 테스트(finance-summary·trend·budget-progress, asset-composition·overview·trend)와 `HousingBenchmarkComparison.test`의 남긴 hook mock(약 25 단언), `reapply`(스펙에 없는 Route Handler 경로라 mockApi 키 불가).
- 리뷰: 5a medium(nit 4 — 중첩 vitest 캐시 폴더, import 순서 반영. 넓어진 재조회 대기·실패 문구 일반화는 의도), 5b medium(pre_existing 1·nit 5 중 4 반영 — 재신청 성공 뒤 /me 실패 분리, 추천 저장 토스트를 hook 옵션으로, 설정 저장 중복 재조회 제거, 남긴 hook 목록 문서화. 탈퇴 사용자 하위 쿼리 제거는 보류).
- 검증: typecheck·lint·knip 0, 전체 vitest 250파일 2038건 통과(expected fail 1, `Unhandled`·`Errors` 줄 없음). e2e·visual-diff는 세션 3 끝에 몰아서 한다(아래 "e2e 대기").
- 사용자 확인 필요: ① 규칙 R1b(R2 대안) ② 도메인별 실패 토스트 문구가 서버 detail/`요청을 처리하지 못했습니다.`로 바뀐 것 ③ 계좌·월 마감 저장 뒤 캐시 직접 쓰기 대신 재조회 ④ 지시("useAppForm 폼은 `$api.useMutation`을 직접 넘기고 `toPayload`가 `{ body, params }`")와 달리 생성·수정 폼 5곳은 `eitherMutation`을 넘긴다 — 두 mutation 변수의 union으로는 `mutate`를 못 부른다(타입 오류). `toPayload`는 `{ body, shareToGroup }`, 변환 함수가 `params`를 붙인다 ⑤ 커서 목록 staleTime 0 → 30초(버그 수정이지만 화면이 같은 리팩토링 안의 동작 변화).
- 세션 3이 할 것: 02의 5c(계좌·체결·주문·전략, 8.3의 cancelOne/All·testBroker·전략 등록 `invalidate:false`, 체결 브리지 나머지 키) → 11의 5 → 02의 6 → 02의 7(fcm·meta·reapply의 `clientFetch` 포함), `shared.md` Stale Time 표 삭제, `useCandlesRangeQuery`(privacy 차트) 인라인 후 삭제, 끝에 e2e·visual-diff.

## S8 실행 기록 — 데이터 층 세션 3 (지침서 02의 5c·6·7, 11의 5, 07의 6 일부, 2026-11-30, 기준 `a579d17a`)

- 커밋:
  - `10387f31` 5c 계좌·체결·주문·전략 — 4도메인을 한 커밋으로(호출부가 서로의 키를 무효화해 도메인별로 나누면 구 키·새 키가 섞인다). 엔티티 규약은 컨트롤러(Opus)가 정해 엔티티 층을 먼저 쓰고, 소비처는 디렉토리 단위 Sonnet 4개 + 엔티티 테스트 1개 병렬(파일 안 겹침).
    - 남긴 hook: 계좌 목록(모의계좌 정렬 select)·시세(select), 계좌·전략 mutation(캐시 직접 쓰기 + `invalidate:false`, 종속 조회 무효화를 hook이 기다린다 — 호출부의 `orderKeys`·`tradeKeys`·`invalidateLedgerTotals` 무효화를 흡수), 검증(POST 키), 커서 목록, 일별 체결(select Map), `seedOrderPreviews`.
    - 전략 단건은 `GET /api/trading-cycles/{id}`. 체결 브리지의 lists → details 순서 의존이 사라졌다. 대상·제외 단언 유지(시드 미리보기·원장 합산·시세·계좌 목록·단건·검증 POST·시장 시계열 제외).
    - 8.3: 개별 취소 `meta.invalidates` 미리보기, 전체 취소 `invalidate:false` + 미리보기만, 연결 테스트 `invalidate:false`·`silent`, 전략 등록 `invalidate:false`(시드 미리보기 보호). 등록·자격증명 실패는 `silent`(인라인 안내).
    - 목록 캐시가 비어 있을 때 전체 조회로 채우는 동작은 유지(`synchronizeListQueries`가 `{items}` 봉투를 받는다) — 어드바이저 지적(Router Cache의 옛 RSC payload hydrate, e2e account-cache). 채우기 실패는 삼킨다(리뷰 — 저장 실패로 보여 중복 등록).
    - `useCandlesRangeQuery` 인라인·삭제, `STALE_TIMES`로 남은 staleTime 이동, `shared.md` Stale Time 표 삭제, visual-diff 픽스처에 DCA 전략 단건 응답.
  - `665c1693` 11의 5 체결 스트림 — 30초 넘게 가려지면 닫고 다시 보이면 연다, 다시 열려 1초 버티면 `onResync`(브리지가 같은 경로 목록), 1초→30초 증가 간격(10초 버텨야 리셋), auth-error는 다시 보일 때 한 번 더.
  - `c9224571` 02의 6·7 — 같은 page 파일을 고쳐 한 커밋. `initial*` 삭제·핵심 데이터 `useSuspenseQuery`, 10의 B1 not-found 안내 2개, 전략 삭제·보관 hook은 활성 상세 캐시를 지우지 않음. `shared/lib/api-client` 삭제(에러 헬퍼 → `shared/api/errors.ts`), fcm·client-errors는 `api`, reapply-done은 `fetchWithSession`.
- 리뷰: 5c high(important 2 — 보관 전략·403/400이 상세·수정·VR 재설정을 열던 것(옛 목록 조회는 보관 제외·남의 전략 없음), pre_existing 1·nit 1 반영), 11의 5·02의 6·7 medium(important 3·nit 2 반영, nit 3 남김 — 커밋 메시지).
- 테스트(07의 6): 지운 hook mock 파일을 mockApi로 전환(`HousingBenchmarkComparison.test` 포함), 파일마다 변이 확인(커밋 메시지에 목록). 요청 바디 기대값 무변경. `vi.mock('@(entities|features|domains)` 109 → 83.
- 검증: HEAD `c9224571`에서 typecheck·lint·knip 0, 전체 vitest 244파일 1997건 통과(expected fail 1, `Unhandled`·`Errors` 줄 없음).
- 바뀐 동작(화면이 같은 리팩토링 안의 것, 사용자 결정 범위): 실패 토스트가 서버 detail/공용 문구(취소·전략 상태 변경·계좌 수정·삭제), 계좌 삭제 성공 토스트가 종속 조회 재조회 뒤에 뜬다, 남의 전략·형식이 틀린 id(403·400)는 오류 화면 대신 not-found.
- 남긴 것: 개별 주문 취소(`DELETE /api/orders/{orderId}`) 테스트 없음(전에도 없음), 클라이언트에서 상세 재조회가 404면 오류 경계(다른 탭 삭제 등 — 서버 진입은 not-found), 없는 계좌의 전략 URL은 전략 not-found가 뜬다.

## 10의 1 보완 — 계좌 카드가 전략을 펼친다 + 차트 크기 경고 (2026-11-30, `d6c110e1`)

- 계좌 카드: 머리(계좌 상세 링크) + 전략 줄(전략 상세 링크, 중첩 없음). 줄은 티커·유형·상태(운영중 외)·회차, DCA는 다음 판정일(없으면 "미정"). '계좌 상세 보기' 푸터 삭제, 계좌 단위 상태 띠 → 줄 단위 띠.
- 사용자 결정: 다음 주문 요약(주문 신호)은 넣지 않는다 — 계좌 목록 page에 배치 미리보기 조회를 더하지 않는다.
- 차트 경고: recharts 3.8.1 `SizeDetectorContainer`가 측정 전 `initialDimension`(-1×-1)으로 `w > 0 || h > 0` 경고를 낸다. `CHART_INITIAL_DIMENSION = { width: -1, height: 1 }`(ChartFrame·PrivacyBaseChartInner) — 경고만 통과, 첫 렌더는 여전히 비어 있다. dev 대시보드 경고 4 → 0(변이 확인).
- 검증: vitest 245파일 통과, typecheck·lint·knip 0, visual-diff 112쌍 차이 0(`/accounts` 목록 시나리오는 없어 전후 스크린샷을 따로 봄), e2e 18 통과, `/code-review medium`(important 1 — 1×1 첫 렌더 → 위 값으로 교체, nit 반영).
- 남긴 것: 카드 hover가 장미색 테두리 대신 줄별 배경(StrategyCard와 다름, 사용자 확인 전), visual-diff에 `/accounts` 목록 시나리오 없음.

## S9 실행 기록 — "지금 가능" 묶음 (2026-12-03, 기준 `6db5c51a`, api HEAD `a86a456b5`)

서버 계약은 `gen:types` diff 0 상태. A·B를 worktree 두 개로 병렬, C는 B 병합 뒤 FSD 영역별 2개 병렬(Sonnet 구현, 컨트롤러 병합·커밋).

- 10의 14 `9919965c`: 반려 화면 사유 카드 → 안내 문단, `.rejected-reason-card` 삭제. **ui 먼저** — api `cross-repo.md` U7 행에 "ui 제거 완료" 기록(api `4336ba3de`).
- 05의 1(사용자 상태 라벨만) `49aa84ac`: `USER_STATUS_LABEL`·`ADMIN_USER_STATUS_LABEL` 삭제, `useMeta().labelOf('userStatuses')`. 결정 2(반려 통일)·`copy.md` 예외 삭제. 보이는 라벨: 설정 활성/대기/반려 → 승인 완료/승인 대기/반려, 관리자 승인/대기/거절 → 승인 완료/승인 대기/반려.
- 10의 2 `f87d249d`: `/admin/pending` 삭제(`next.config.ts` 영구 리다이렉트 → `/admin/users?status=PENDING`), `/admin/users` 상태 필터(`SegmentedToggle`, URL `?status=`, `router.replace`), 대기 행에서 승인·반려. `AdminPendingList`는 개요의 최근 5건으로 남김. 놓친 가드(`scripts/shared/routes.mjs`의 `pending` 행)는 a11y-check가 잡아 `5d83a02e`로 고침 — `check-routes`는 표에만 있는 경로를 잡지 않는다.
- 05의 4 + 04의 5g 남은 일 `7942e9d5`: `BROKER_ERROR_MESSAGE` 삭제(서버 detail). 제품 코드 `apiMsg(`는 2곳 — 전역 `MutationCache`와 `ReapplyButton`(Route Handler 호출이라 전역 onError 밖의 토스트). 판정 명령: `git grep -n "apiMsg(" -- '*.ts' '*.tsx' ':!*.test.*' ':!shared/api/errors.ts'`. 인라인 4곳은 `apiInlineMsg`.
- 06의 8(내비 제외) `f7c374d6`: `useUrlState`/`useUrlRange`가 `use-search-param`·`use-range-filter-state`를 흡수. `PaginationBar`·`PageSizeSelector`·`components/ui/pagination` 삭제(건수 선택 기능 사라짐, `PAGE_SIZE` 고정 — 06 56행), `BudgetManager` "더 보기". 전략 주문·DCA 실행·사이클 이력의 기간 필터가 URL(`ordRange`·`dcaRange`·`cycRange`)로(06 8절). 분기점 상수 `shared/lib/breakpoints.ts`.
- 06의 2(일부) `87b38dbb` + 리뷰 수정 `84e1f9f0`: DCA 실행 이력·주문 내역·사이클 성과를 `DataList`로. 남은 표 이중 렌더 4곳은 `DataList` 확장이 필요해 그대로 둠 — `OrderRows`(NextOrderCard sticky 헤더 — region 없는 `bare`·sticky thead 필요), `FinanceRecordList`(서버 정렬 헤더·작업 열 모바일 슬롯), `AssetRecordRows`(전체 선택 체크박스 헤더 — `header` ReactNode), `AdminPrivacyBaseTable`(행 펼침). `lg:hidden` 파일은 18개 — 나머지 14개는 표가 아닌 레이아웃 분기라 판정 "5 이하"는 표 이중 렌더 기준으로만 읽는다. 06 보정 절의 `mobileHiddenWhen`은 지금 `DataList`에 없다(빈 규칙·사유는 "-").
- **11의 9 — 완료(2026-12-05, `0f148758`, 아래 실행 기록)**. 당시 보류 사유: 서버 `range` 프리셋은 `listBases`(P 매매표) 하나에만 있다(U6 미반영). `kstDateMinusDays`·`BENCHMARK_PERIODS`·`subtractMonths`는 stats·benchmark·주문/DCA/사이클·관리자 목록이 `from`/`to`만 받아 지울 수 없다. 서버가 `range`를 넓힌 뒤 한다(로드맵 4-2 V6).
  - api 회신(2026-12-05): U6 반영 `e97d871b0`(+문서 `bf93cc2f7`, 처음 알린 `accb8ab5f`·`2a85984d2`는 R3 위 커밋이라 버림), 2026-12-05 운영 배포. `range`(메타 `dateRangePresets` 코드) 또는 `from`·`to`(KST 양끝 포함), 함께 오면 400(잘못된 range도 400, `fieldErrors[0].field=range`). `range`는 시작일만(today − period + 1일, `YEAR_TO_DATE`=1월 1일, `ALL`=하한 없음), 종료일은 엔드포인트 기본값. 프리셋: LAST_7/30/90/180_DAYS, LAST_3/6_MONTHS, LAST_1/5_YEARS, YEAR_TO_DATE, ALL. 대상: trading-cycles `orders`·`dca-executions`·`history`, accounts `cycle-history`, stats `equity-curve`·`housing-benchmark`·`series`·`index-series`·`etf-series`, admin `accounts`·`trades`·`users`·`logs/audit`·`logs/errors`·`logs/anomalies`·`privacy-trade-bases`. 제외: `daily-trades`·backtest·candles·finance. 주의: ui `kstDateMinusDays(7)`은 8일 구간·`subtractMonths`는 서버보다 하루 이름 — 전환하면 구간이 하루 줄어든다.
- 검증: typecheck·lint·knip 0, vitest 247파일 2007건 통과, e2e 18건 통과(worktree, 로컬 api), `/code-review medium`(important 2 — DCA 모바일 상태 배지·규칙 칸 nowrap, nit 4 중 3 반영 — `next.config.ts` CRLF→LF 섞임은 커밋 이력이라 유지). visual-diff(기준 `6db5c51a`): 차이는 의도한 것 — 반려 화면, 건수 선택기 삭제(전략 상세 PC −40px), 모바일 DataList 카드. a11y-check 위반 0(전체 1회 실행은 user mo/dark 누적 구간에서 브라우저 종료로 중단 — 구간 분할 재실행은 전부 0건).
  - 실행(2026-12-05, 브랜치 `s9-range-preset`, 계획 `docs/superpowers/plans/2026-12-05-range-preset.md`): `gen:types`로 16개 GET에 `range` 확인. 프리셋은 `range` 코드만, custom만 `from`/`to`. URL 값(`7d`·`30d`·`ytd`·`all`·`custom`, `ordRange` 등)은 그대로 두고 변환은 `shared/lib/date-range.ts`의 `PRESET_RANGE_CODE` 하나 — 기존 링크 호환. 라벨은 메타 `dateRangePresets`(`labelOf`가 "최근 " 접두어를 뗀다 — 5칸 토글이 모바일에서 넘쳐서, 주문 유형 괄호 떼기와 같은 방식). 필터 컴포넌트는 `useMeta` 때문에 `shared/ui` → `entities/meta/ui`. 통계 개요 토글은 서버 코드(`LAST_30_DAYS`·`LAST_3_MONTHS`·`LAST_6_MONTHS`·`LAST_1_YEAR`·`ALL`)라 '1개월'이 '30일'로 바뀜. 벤치마크는 `LAST_3_MONTHS`·`LAST_1_YEAR`·`LAST_5_YEARS`·`ALL`·직접.
  - 삭제: `RANGE_LABELS`·`BENCHMARK_PERIODS`·`rangeToFrom`·privacy 로컬 `PRESET_RANGE`. **남김**: `kstDateMinusDays`(기준표 차트가 받은 시계열을 화면에서 자르는 용도 — "받은 범위 안 토글은 ui 소유"), `subtractMonths`(벤치마크 직접 입력 초깃값 12개월·3개월 전). privacy `ytd`는 `sinceYearlyReset` 그대로.
  - 사이클 이력 "전체"는 이제 `range=ALL`. 서버는 `from` 없음을 EPOCH(전체)로 본다 — ui 주석의 "서버 기본값 30d"는 낡은 서술이라 고침.
  - 검증: typecheck·lint·knip 0, vitest 247파일 2042건, e2e 18건(worktree, 로컬 api), `/code-review medium`(important 1 — 주문·DCA 이력이 `range`를 빠뜨림, playwright로 관리자 사용자 목록도 같은 결함 발견 → 수정·회귀 테스트·변이 확인, nit 2 반영). playwright(375px): 벤치마크·통계·전략 상세·관리자 trades/accounts/users/logs/privacy 요청이 `range=LAST_*`로 200.
- 사용자 결정(2026-12-03): 남은 표 4개는 `DataList`를 넓히지 않고 그대로 둔다(06의 2는 이것으로 닫음). 11의 9는 api에 `range` 확장을 요청했다(api `cross-repo.md` U6 행).
- 배포 순서: 10의 14는 ui 먼저(api U7이 그 뒤 필드 삭제). 나머지는 서버가 이미 배포한 계약 소비라 제약 없음.

## S9 세션 D 실행 기록 — 04의 6 전략 폼 통합 + 05의 2 잔여 (2026-12-04, 브랜치 `s9d-strategy-form`)

설계 `docs/superpowers/specs/2026-12-03-strategy-form-unification-design.md`, 계획 `docs/superpowers/plans/2026-12-03-strategy-form-unification.md`. SDD(태스크별 리뷰) 후 `/code-review high`.

- 선행 테스트 `5b20ccc8`: `StrategyForm.payload.test.tsx`(INFINITE·PRIVACY·VR 등록, INFINITE 수정, DCA 등록·수정 바디 `toEqual`)와 VR 재설정 바디 고정. 이후 커밋에서 기대 객체 변경 0. 재설정의 `recurringAmount ?? 0`은 UI로 도달 불가(거치가 0을 채우고 스키마가 빈 값을 막음)라 고정하지 않았다.
- 램프 `207f6c9d`: `vrRampShape`·`addGMaxBelowInitialIssue`를 `entities/strategy`로 모아 등록·재설정이 같이 쓴다. `RAMP_DEFAULTS_BY_MODE` 삭제 — 기본값은 메타 `vrRampDefaults`만. 표가 없으면 빈 램프 칸은 서버 기본값, gMax 교차검증은 건너뛰고 placeholder는 "자동".
- 유니언 `af30b503` + 폼 통합 `f68a52d0`: 폼 값 이름을 요청 바디 이름으로(`initialDeposit`·`initialHoldings`·`initialAvgPrice`·`initialVrValue`), `type` 판별 유니언 하나, `toStrategySubmission`(값 → `{kind: create|update|dca-config, body}`, 기존 빌더 재사용). `DcaStrategyForm`을 `DcaSection`으로 흡수, `useStrategyFormData`·`useSeedModel`·`useStrategyFormEffects`·폼 setter 헬퍼 삭제. `useStrategyForm`은 `useAppForm` + 서버 상태를 묶는 얇은 hook으로 남겼다. `strategyFormGuards` 규칙은 2026-11-25 결정대로 유지. `useAppForm`에 `onInvalid` 옵션 추가.
- `FormField`는 시작예정일만(필수 `*`). 보유 쌍(`AmountInput`이 `errorId`를 받음)과 선택형 섹션 5개는 props 그대로 — 예외 이유는 `docs/agents/strategy.md`.
- 동작 차이: 서버 400 필드 문장이 바디 이름이 같은 칸(보유·시작예정일)에 붙는다(전엔 하단 한 줄). 보유 값이 DCA ↔ 일반 전환에도 남는다(공통 필드). 같은 유형을 다시 눌러도 리셋하지 않는다. 시작예정일·자동시작·투자금 모드는 유형 전환에 보존(전과 같음). 수정 화면 시드 기본값 = 저장된 예수금(전과 같음).
- VR 재설정 `ca215cfd`: `useAppForm` + 확인 단계(`handleSubmit(확인 열기)` → `form.submit()`), 섹션 제목 "(선택)" 2건 삭제. 서버 오류를 칸에 붙이려고 필드를 렌더마다 `register`한다(`AdminSettingsForm`과 같은 관용구). 입력이 `setValue` 방식이라 서버 400 칸 포커스는 하지 않는다(문구·`aria-invalid`는 보임).
- runtime-config `a10cde28`: 타입을 `features/admin/settings/model/runtimeSettings.ts`로 옮기고 `entities/runtime-config` 삭제. 응답 필수가 된 `benchmarks` 대체값 삭제(대체값만 검사하던 테스트 1건 삭제). `FormActions`의 옛 `isPending` prop 삭제.
- 리뷰 수정 `54221640`(`/code-review high` 5건): 새 검증 결과가 오면 칸의 제출 400(type `server`)도 지움, 보유 칸 자체 오류가 있으면 쌍 사유 숨김, 재설정 실패 시 확인창 닫기(기존 버그), 시작예정일 사유 색 `text-status-error`, `shared.md`의 `onInvalid`.
- 검증: typecheck·lint·knip 0, vitest 247파일 2040건 통과(+1 expected fail), e2e 18건 통과(worktree, 로컬 api), a11y-check 위반 0(전략·관리자 설정 경로). visual-diff(기준 `2c4ed0ad`) 차이 12쌍은 의도한 것 — 시작예정일 `*`·라벨 굵기, 재설정 "(선택)" 삭제. 관리자 설정 diff 0. DCA 등록 화면은 visual-diff 시나리오가 없다.
- 지침 판정: `git grep RAMP_DEFAULTS_BY_MODE` 0(코드), `ls entities/runtime-config` 없음, `(선택|필수)` 주석 외 0.

## S9 세션 E 실행 기록 — 10의 12 대시보드 "오늘의 주문" (2026-12-05, `7e9adbe8`)

설계 `docs/superpowers/specs/2026-12-05-dashboard-today-orders-design.md`, 계획 `docs/superpowers/plans/2026-12-05-dashboard-today-orders.md`. SDD(태스크별 리뷰) 후 `/code-review medium`.

- 데이터: 지침서의 `getStrategyOrderPreviewsById`는 S8(`10387f31`)에서 삭제됨 — `dashboard/page.tsx`가 인증 시 `/api/trading-cycles` prefetch와 계좌별 `/api/accounts/{accountId}/trading-cycles/previews`를 `seedOrderPreviews`로 전략별 `/preview` 키에 심는다(계좌 상세 패턴). 미리보기 배치는 증권사 조회를 포함하므로 계좌별 1.5초 상한, 넘으면 클라이언트가 전략별로 조회.
- 구역 `widgets/dashboard/TodayOrdersSection`: ACTIVE 전략만, 정렬 막힘 → 접수됨 → 예정 → 없음(미리보기 조회 실패 행은 막힘과 같이 위). 막힘은 `warnings.length > 0`만, 배지는 메타 라벨, 문장은 서버 `detail` 그대로(줄마다 자기 코드 톤). DCA는 다음 판정일만(D10). 금액·수량 없음. `allowedActions`는 전략 조작 권한이라 쓰지 않음.
- `entities/order`로 올림: 경고 톤 표(`topOrderWarning`·`warningTone`), `executedHeaderLabel`, `SKIP_REASON_LABELS`·휴장 문구 2개 — `StrategyCard`·`NextOrderCard`와 공유(widgets 간 import 금지).
- 구역은 계좌 조회를 켜지 않는다(`useAccountsQuery({ enabled: false })`로 별칭만) — 켜면 계좌 조회 실패 시 `DashboardContent` 스켈레톤 ↔ 안내 루프.
- 보류(nit): 행 상태가 명사구("1건 접수됨")와 문장("첫 매매 전입니다.")을 섞는다 — skip 문구를 상세 카드와 같게 재사용한 결과.
- 검증: typecheck·lint·knip 0, vitest(entities/order·widgets/dashboard·strategy-detail·strategy-card) 225건 통과, 변이 확인(`todayOrderTier`의 warnings 검사 제거 → 막힘 테스트 2건 실패, 원복), e2e 18건 통과(worktree, 로컬 api).

## S9 세션 D 후속 — 전략 폼 VR 숫자 칸 useController (2026-12-05, 브랜치 `s9d2-vr-controller`)

설계 `docs/superpowers/specs/2026-12-05-strategy-form-controller-design.md`, 계획 `docs/superpowers/plans/2026-12-05-strategy-form-controller.md`. SDD(태스크별 리뷰) 후 `/code-review medium`.

- 판단(a): 보유 쌍은 이미 `useController`+ref라 FormField 전환은 라벨·오류 색만 바꾼다 — 전환 안 함. 분할·종목·사이클·예수금·VR 밴드 폭·리밸런싱 주기(버튼 그룹·전용 입력)도 props 유지, 이들의 400은 `root.server`. 등록 폼 VR 숫자 칸(초기 V·적립금·램프 8)만 전환.
- 재설정 `564507dd`: 16칸 `useController`, 렌더 중 `register` 루프 삭제. entities `VrRampFields inputRefs`·`RecurringModeField inputRef`. 조건부 매수단가는 하위 컴포넌트에서 마운트.
- 등록 `f64fece0`: 400이 칸에 붙고 포커스, 접힌 고급 설정 칸 오류면 펼침. 적립금 칸은 칸 오류를 가드 사유보다 먼저 보이고 `VR_INLINE_ERROR_KEYS`에 포함.
- 리뷰 수정 `60f79c41`: 두 벌이던 hook을 `shared/ui/form/useFieldRef`로(등록 쪽 `as never` 제거).
- 기존 실패 수정: `51bd2b1d` 대시보드 page 테스트가 `7e9adbe8`의 `/api/trading-cycles` prefetch를 등록하지 않아 실패, `2a26dc8c` 숨은 매수단가 400 테스트가 곧 지워지는 `root.server` 문장을 잡느라 전체 실행에서 흔들림.
- 보류(nit): 비활성 칸(단계주기 0의 유예·상한·하한, 거치 적립금)에 400이 오면 문구는 칸에 붙지만 포커스는 못 간다. 고급 설정 키 목록이 세 곳(`VR_INLINE_ERROR_KEYS`·`ADVANCED_ERROR_KEYS`·`VrBranch`).
- 후속 수정: 재설정·등록 모두 현재 검증 결과가 "있는 동안" `root.server` 문장을 지워 칸 없는 400이 한 번도 보이지 않았다(T7 `d592b8dc`부터, 브라우저로 `field: null` 400 재현 — 2초간 0회 표시, 토스트만). 칸 오류와 같이 새 검증 결과가 도착할 때만 지운다.
- 검증: typecheck·lint·knip 0, vitest 250파일 2082건 통과(+1 expected fail), 브라우저(`route`로 400 가로채기) 재설정 gMax — 확인창 닫힌 뒤 포커스 칸, 등록 initialGradient — 고급 설정 펼침·포커스, visual-diff(기준 `ba2c2907`, 전략 등록·재설정 12쌍) 차이 0, e2e 18건 통과(worktree). 브라우저 확인 중 경로를 잘못 가로채 실제 등록 POST 1건이 로컬 api에 닿았다 — 409(같은 종목)로 거절, 전략 수 변화 없음 확인.

## S9 — 10의 4(보관 → 종료)·10의 5(VR 투자금 경로 통일) (2026-12-06, 브랜치 `s9-archive-vr-capital` — `s9d2-vr-controller` 위)

서버 계약: api `38276032d`(cross-repo D8·D9). 생성 타입 `575cb249`.

- 10의 4 `07700cea`: 메타 라벨에 맞춰 보이는 문구만 바꿈(토스트 "전략을 종료했습니다", `/stats` "종료된 전략", 삭제 권유 "삭제 대신 종료하세요"). 종료 다이얼로그 선택지는 "기록 남기고 종료"(사용자 결정 — 트리거 "전략 종료"와 겹치지 않게), 캡션 "기록 남김 또는 삭제". 코드 주석·내부 이름은 서버처럼 유지.
- 10의 5 `d61f26a5`: VR도 상세의 투자금 버튼(`allowedActions`)·`CapitalForm`. VR 칸: 추가 = 편입 주식 수·매수단가·추가 예수금, 인출 = 인출 주식 수·인출 예수금. 칸 이름 = 요청 바디 이름(서버 `fieldErrors`가 칸에 붙음), 빈 칸은 바디에서 뺌, 0 금액은 칸에서 막음(서버 `@Positive`). VR은 재설정과 같은 경고(사이클 교체·미체결 취소)와 destructive 확인, 확인 문장에 보낼 값 전부. 실패하면 확인창을 닫는다(비VR 포함). 재설정 폼의 `inject*`·`withdraw*` 5필드·구역 삭제, 바디에 없다는 단언. 지침서의 `capitalAdjustment.ts`는 이미 없었다.
- 검증: typecheck·lint·knip 0, vitest 250파일 2063건(+1 expected fail). 변이 6건 각각 실패 확인(VR sharePrice 누락, VR 인출 shares 누락, 비VR에 shares 송신, 최소 하나 검증 제거, 실패 시 확인창 유지, 0 금액 허용). e2e 18건(worktree, 로컬 api) — e2e 시드 `capital`이 VR을 집던 문제를 고치고 VR 다이얼로그 케이스로 뒤집음. `/code-review high` important 3(0 금액 400, 실패 시 확인창, 재설정 화면 설명) + nit 2(VR 다이얼로그 부제, 경고 문장 통일) 반영. 보류 nit: 인출 한도(보유 수량·장부 예수금) 클라이언트 검증은 기존 비VR 인출과 같은 패턴이라 유지, "종료" 이중 의미는 사용자 결정대로.
- **배포 순서**: api(D9 expand) 먼저 — 이미 main. ui 배포 뒤 kista-api 세션에 "S9 ui 배포 완료, vr-config 5필드 제거 가능"을 알린다. 이 브랜치는 `s9d2-vr-controller` 위라 그 브랜치와 함께 낸다. `s9-at-status-claim`(11의 3, api 배포 게이트)과 합칠 때 `api-types.ts`는 손으로 풀지 말고 재생성한다.

## S9 — 10의 8(가계부 CSV 내보내기)·10의 9(삭제 실행 취소) (2026-12-06, 브랜치 `s9-archive-vr-capital`)

서버 계약: api `02de7b831`(cross-repo S절 — D13·D14). 생성 타입은 `575cb249`에 이미 들어 있어 `gen:types` diff 0.

- **프록시**: 단일 프록시가 비JSON 2xx를 502로 숨겨 CSV가 막혀 있었다(:3000 경유 502 확인). `upstream.ts`에 export 두 경로를 GET·`exact`·`download` 행으로 두고, `apiProxy`는 그 행에서 업스트림이 `text/csv` + `Content-Disposition: attachment`일 때만 본문 스트림을 그대로 넘긴다(`nosniff`). `text()`로 읽으면 BOM이 떨어진다 — 변이 확인(테스트 2건 실패). 고친 뒤 :3000 경유 파일이 업스트림과 바이트 동일.
- **10의 8**: `shared/ui/CsvExportLink`(링크 모양 outline sm, 클릭은 `fetchWithSession` → blob 저장이라 만료 AT는 갱신되고 거절은 서버 detail 토스트, 금액 감추기를 켜면 "파일에는 금액이 가려지지 않고 담깁니다"). 거래 목록은 조회 객체 `listQuery` 하나를 목록과 링크가 같이 쓴다. **거래 목록은 `range`로 옮기지 않았다** — 기간이 월·연 `Period`(`periodRange`)라 서버 프리셋에 대응하지 않는다. 자산은 `month`·`categoryId`·`assetClass`·`market`·`memo`(memo는 api `da5d4ac5f` — 아래).
- **10의 9**: `shared/ui/undoableDelete`(`deleteWithUndo`·`toastUndoableDelete`, 토스트 8초, 복구 성공 "삭제를 되돌렸습니다", 거절은 전역 `MutationCache` 토스트). 거래·자산 기록(단건·다건)·계좌·카테고리의 확인 다이얼로그 삭제, `DeleteAccountDialog.tsx` 삭제. 연타는 `ShareableRowActions`의 `deletePending`. 카테고리 토스트는 하위가 있으면 "카테고리와 하위 N개를 삭제했습니다". 자산 다건은 성공 id마다 restore(`Promise.all`), 부분 실패는 "N건 삭제, M건 실패" 경고 토스트에도 실행 취소(지운 건만).
- **확인을 남긴 삭제**: 예산(하드 삭제), 그룹 탈퇴·강퇴, 관리자 시스템 카테고리(`DeleteCategoryDialog`, 복구 없음). 지침서 판정 grep(`ConfirmDeleteDialog|ConfirmDialog` 0건)은 이 셋 때문에 0이 아니다 — 남는 곳은 `manage-budgets`·`manage-group`·`SystemCategoryManager`(widgets/finance-*·asset-*는 0).
- **브라우저**(playwright-cli, DELETE·restore 모두 `route`로 가로챔, 실데이터 변경 없음): 소비 탭 삭제 → "거래내역을 삭제했습니다 · 실행 취소" → 409 가로채기에 "마감된 달입니다." 토스트. 자산 탭 375px 다건 2건 삭제 → 실행 취소 → 400 detail 토스트 2개(건마다 전역 토스트). CSV 링크 클릭 다운로드 `finance-transactions.csv`, BOM 유지.
- 검증: typecheck·lint·knip 0, vitest(shared·finance 위젯·features/finance·admin) 통과, 변이 확인 4건(프록시 `text()` → BOM 테스트 실패, 거래·계좌 restore no-op → 실행 취소 테스트 실패, CSV `!res.ok` 분기 제거 → 거절 테스트 실패). e2e 18건 통과(worktree, 로컬 api — 리뷰 수정 전 코드 기준, 수정분인 CSV 받기·부분 실패 실행 취소는 e2e 대상 화면 밖). 브라우저 재확인: CSV 클릭 다운로드가 첫 확인 파일과 바이트 동일, export 400 가로채기 → 서버 문구 토스트.
- `/code-review medium`: important 2 반영(다건 부분 실패에 실행 취소 없음 → 경고 토스트에도 실행 취소, 링크 다운로드가 401·거절을 JSON 파일로 저장 → fetch+blob), nit 1 반영(안내 문장 마침표). 보류 nit: 하위가 있는 카테고리·다건 삭제도 확인 없이 지움(지침서 결정대로, 토스트에 하위 개수), 메모 디바운스 300ms 안에 누르면 파일이 이전 메모 조건, 자산 파일 행 순서는 서버 순서(화면 정렬 미반영 — export에 `sort` 없음), 다건 복구가 건마다 전역 무효화, 삭제 요청 중 목록이 언마운트되면 토스트가 뜨지 않음(호출 단위 `onSuccess`), 복구 거절이 건마다 토스트.
- **배포 순서**: api S절(`02de7b831`)은 2026-12-05 `489b0a988` 묶음으로 이미 운영 배포됐다(api 회신 — cross-repo "미배포" 표기가 낡았던 것). ui는 지금 내도 export·restore가 404 나지 않는다.
- 사용자 결정(2026-12-06): CSV는 fetch+blob 저장 유지, 하위 카테고리·다건 삭제도 확인 없이 둠(실행 취소가 덮음), 브랜치는 나누지 않고 api S절을 먼저 배포. 자산 export `memo`는 api에 요청(kista-api 세션, 일치 규칙 = ui 목록과 같은 trim·대소문자 무시 부분 일치) — 생성 타입에 들어오면 `AssetRecordList`의 `csvExportHref` 쿼리에 `memo` 한 키를 더한다.
- 자산 export `memo`: api `da5d4ac5f`(main push, 배포는 Server Deploy 뒤). ui는 링크 쿼리에 `memo`(trim)를 싣는다 — 가산 파라미터라 옛 api는 무시하고 그 사이 파일만 메모로 거르지 않는다. 로컬 api 재기동 뒤 `gen:types`로 생성 타입에 반영. dev 서버 경유 확인: 2026-11 파일 4행 → `memo=비상` 1행, `memo=%`·`memo=_`는 0행(와일드카드로 새지 않음). 계좌·카테고리 복구 거절도 브라우저로 확인(DELETE·restore `route` 가로채기, 사용자 카테고리는 목록 GET에 가짜 행 주입 — dev 사용자는 시스템 카테고리뿐): 계좌 409·카테고리 400 서버 문구 토스트, 하위가 있는 카테고리 토스트 "카테고리와 하위 1개를 삭제했습니다".

## S9 — 11의 3 상태를 AT 클레임에서 읽기, 상태 캐시 쿠키 삭제 (2026-12-06, 브랜치 `s9-at-status-claim` — main 기준, VR 브랜치와 분리)

서버 계약: api `8e64a4b54`·`722070f03`(cross-repo R절, B절 U1). 생성 타입 갱신은 따로 `7108853b`.

- **착수 전 재현(옛 ui + 새 api, 로컬, dev 유저 0001)**: ① 상태 캐시가 있으면 반려 직후 이동이 보호 화면을 그대로 연다. 클라이언트 401 → refresh가 캐시를 지운 뒤 다음 이동에서야 `/rejected`. ② 캐시가 없으면(수명 1시간이라 운영에서 흔함) proxy가 옛 AT로 `/me`를 불러 `TOKEN_STALE_ROLE` 401 → RT가 살아 있는데 `/login?next=…`로 보낸다. 역할 변경도 같은 경로였다.
- proxy는 AT의 `status`·`role` 클레임만 읽는다(`resolveStatus`·`/me` 호출 삭제). `status` 클레임이 없는 AT(api 배포 전 발급)는 만료와 같은 갱신 분기를 한 번 타고, 갱신 뒤에도 없으면 보호 경로를 열지 않는다(재갱신 없음). prefetch도 클레임 분기는 한다(갱신은 안 함 — 리뷰가 찾은 기존 결함).
- `kista-user-status`·`writeStatusCache`·`clearStatusCache`·`STATUS_COOKIE` 삭제, `clearSession`은 AT·RT 두 개. `app/api/auth/reapply-done` 삭제 → 단일 프록시 allowlist `POST /api/auth/approval-requests`(exact). `auth/me`는 DELETE(쿠키 정리)가 남아 GET도 그 파일에 둔다(GET만 빼면 catch-all로 가지 않고 405).
- **새 동작(본문 밖, 반려 흐름 때문에 넣음)**:
  - `fetchWithSession`: `TOKEN_STALE_ROLE`을 갱신·재시도한 뒤 GET이면 `location.reload()` — proxy가 새 클레임으로 다시 가른다. 없으면 반려된 사용자가 다음 이동까지 보호 화면에 머문다(브라우저로 확인). 쓰기 재시도는 다시 부르지 않는다(성공 토스트·이동이 끊겨 중복 제출 위험, 리뷰 지적).
  - `reapply()`: 재신청 뒤 `refreshSession()`. 안 하면 옛 REJECTED 클레임 때문에 `/pending` 이동이 `/rejected`로 되돌아간다. 갱신 거절이면 로그아웃, 결과 불명이면 503 `ApiError`(이동하지 않음).
  - `/rejected`에도 `PendingStatusWatcher`(`here="/rejected"`) — 그 화면은 브라우저 조회가 없어 관리자가 반려 사용자를 승인해도 AT 만료(≤1일)까지 남았다.
- 도구: visual-diff·a11y-check는 상태 쿠키 대신 dev 토큰의 `status` 클레임만 바꾼 토큰(`scripts/shared/browser.mjs` `withStatus`)으로 대기·반려 화면을 열고, 브라우저 `/api/auth/me`는 고정 응답(`stubMe`)으로 덮는다. 서버 쪽 `/me`는 서명 불일치로 실패하므로 대기 화면의 텔레그램 연결 상태는 기본값(미연결)으로 그려진다.
- 판정: `git grep -n "kista-user-status\|StatusCache\|STATUS_COOKIE\|reapply-done" -- . ':!docs/superpowers' ':!openapi.json' ':!shared/lib/api-types.ts'` → 테스트의 부재 단언만.
- 검증: typecheck·lint·knip 0, vitest 250파일 2093건(+1 expected fail). 변이 7건 각각 실패 확인(옛 proxy, 클레임 없는 AT 갱신, reapply 갱신, reapply 503, stale reload, GET 한정, prefetch 분기). 브라우저(로컬 api, dev 유저 0001 — 끝에 승인으로 원복): 반려 → `/accounts` 이동 6초 안에 `/rejected`, 그 상태에서 승인 → 35초 안에 `/dashboard`. 재신청은 서버 쿨다운 24시간으로 버튼이 비활성이라 단위 테스트로만 덮음. e2e 17/18 — 실패 1건(`strategy.spec.ts:73` VR 투자금 추가 버튼 없음)은 HEAD에서도 같다(api `38276032d` VR capital 통일 뒤 낡은 단언 추정, 미처리). `/code-review high` important 4·pre_existing 1·nit 3 전부 반영(배포 순서는 아래 게이트로).
- **배포 게이트**: 운영 api가 `status` 클레임을 발급해야 한다. 없으면 모든 요청이 갱신 뒤 보호 경로를 열지 못한다. api는 아직 미배포다(R3 운영 관찰 2일 대기, 사용자 확인 2026-12-06). 그래서 착수 전 재현의 "운영에서 반려 사용자가 잘못된 화면에 머문다"는 지금 운영에는 없고, api만 먼저 나가면 생긴다. 이 ui는 api 배포 뒤에 낸다 — 배포 전에 운영 AT를 디코드해 `status`를 확인한다.
- 남은 서버 공백(범위 밖): 갱신으로 받은 REJECTED AT로 `GET /api/accounts`가 200이다(PENDING·REJECTED 차단은 api 13 U1의 남은 몫).

## S9 배포 (2026-12-06) — main `6db5c51a`..(이 병합) 한 번에

- api 세션 확인(2026-12-06): 운영 api는 `489b0a988`까지(U6·R절 U1·D8·D9·S절 포함), `da5d4ac5f`(자산 export memo)는 배포 중 — 가산이라 먼저 나가도 무해. R3(`r3` 브랜치)는 패키지 이동 리팩터로 wire 계약 변화 없음, 생성 타입은 r3 빌드가 아님. 위 11의 3 "배포 게이트"의 "api 미배포"는 낡았다 — R절은 이미 운영에 있다.
- 묶음: main 로컬 +27(range·오늘의 주문 등) → `s9d2-vr-controller` → `s9-archive-vr-capital`(10의 4·5·8·9) fast-forward, `s9-at-status-claim`(11의 3) 병합. `openapi.json`·`api-types.ts` 충돌은 로컬 api(`da5d4ac5f` 빌드)에서 다시 생성.
- 배포 뒤 api에 알릴 것: D9 contract(vr-config inject·withdraw 5필드 제거) 진행 가능. U2(status-stream 제거)의 ui 쪽 `18b9a1b1`은 이미 운영.

## U1·U2·U7 종료 (2026-12-06, api 세션 kista-api-a1 요청)

- 배포 확인: 운영 ui `38f68ab2`(U1 `97e12616`, U2 `18b9a1b1`, U7 `9919965c` 포함), 운영 api `3b8ab2519`(R절 `722070f03` 포함, `merge-base --is-ancestor` 확인). api 쪽 U2 `c9aab372b`, U7 `04c2cb966` 배포, 컬럼 드롭 `4e076011f`(root V11) 배포 중. 위 "미배포"·"api U7 대기" 표기는 모두 낡았다.
- U1 운영 확인(읽기 전용): ui 배포 뒤 kista-web 로그에 `TOKEN_STALE_ROLE`·WARN/ERROR 없음(기동 시 SpringDoc 경고 2줄뿐), `app_error_logs` 마지막 행이 배포 전(12-05 04:01). 상태·역할을 바꿔 옛 AT 거절을 운영에서 재현하는 것은 쓰기가 필요해 하지 않았다 — 같은 흐름은 11의 3 기록의 로컬 브라우저 확인(반려 → 6초 안에 `/rejected`, 승인 → 35초 안에 `/dashboard`)으로 덮는다. 캐시 쿠키 판정 grep은 테스트의 부재 단언만, proxy·auth 테스트 9파일 178건 통과.
- 남은 ui 일: api 배포 뒤 `fetch:spec` → `gen:types`로 `rejectReason`·`AdminStatusRequest.reason`·`status-stream`을 생성 타입에서 뺀다. 손으로 쓴 코드의 참조는 이미 0건이다. → 끝(2026-12-06, `29a06c9e` api `ae6ba91e1` 스펙 재생성 — `api-types.ts`에서 `rejectReason`·`status-stream` 0건).
- U1·U2·U7은 ui 쪽에서 종료한다. 남은 서버 공백(REJECTED AT로 `GET /api/accounts` 200)은 api `cross-repo.md` 534행 기준 E절·H절 몫이다.

## B5 라벨·문구 맵 잔여 정리 (2026-12-06, `14f4e64a`·`29a06c9e`·`fb7d4095`, api 세션 kista-api-07)

- 위 S7 후속 A 기록의 "`recurringModes`·`nextOrdersSkipReasons`는 문구·용도가 달라 뒀다"를 이번에 마무리했다.
  - `recurringModes`: api `ae6ba91e1`(운영 배포)이 메타 라벨을 ui 용어(적립/거치/인출)로 바꿨다. `VR_RECURRING_MODE_LABEL`을 지웠다.
  - `nextOrdersSkipReasons`: `SKIP_REASON_LABELS`는 라벨이 아니라 화면 안내 문장이라 남겼다(05 예외 대장 등재).
- 메타 라벨로 바꾼 것: `FLOW_TYPE_LABEL`(`financeCategoryTypes`, 서버 page는 `getMetaBundle`), `WeeklyMarketCalendar`의 `BADGE_LABEL`(`orderDirections`), `VR_RECURRING_MODE_LABEL`, `GROUP_ROLE_LABEL`(api `ae6ba91e1`이 `financeGroupRoles` 추가). `RecurringModeField`는 entities라 `@entities/meta`를 못 읽어 `modeLabel` prop으로 받는다.
- 05 예외 대장에 남긴 것: `SKIP_REASON_LABELS`, `WEEKDAY_LABEL`(요일 한글명은 로케일 표기 — 05 5절의 메타 `weekdays` 계획을 대체), `ASSET_L1_CATEGORY_LABEL`(시스템 카테고리 UUID의 이름), `SHORTFALL_SHORT`(한 줄 카드용 축약).
- 판정 grep `_LABEL([^A-Za-z_]|$)`은 `_LABELS`를 놓친다. `_LABELS?`로 함께 훑었다.
- `findings/b-type-duplication.md`·`s-guide-premises-01-06.md`가 지운 상수를 언급하지만 측정 시점(2026-11-11 등) 스냅숏이라 고치지 않는다. 현재 상태는 이 기록과 05 예외 대장이 정본이다.
- 검증: typecheck·lint·knip 통과, 관련 vitest 통과, 커밋별 리뷰어 검토 결함 0. e2e는 화면 흐름 변화가 없어 돌리지 않았다.

## S9 잔여 점검 — 05의 3·6·7, 10의 13 (2026-12-06, api 세션 kista-api-07 회신)

- 10의 13(관리자 스케줄러 수동 실행): **보류.** 서버 `{accepted, reasonCode}` 엔드포인트가 미착수다. 사용자 결정(2026-12-05)으로 06 판정표 뒤로 미뤘다(api `cross-repo.md:531`). ui 착수 불가.
- 05의 3(상태 플래그, api T6 `8975b9296` 2026-11-28 배포): **끝.**
  - `order-readiness.ts`·`capitalAdjustment.ts`·`vr-rollover.ts`는 이미 없다(S7 후속 B, `739b755ff` 소비).
  - `entities/account/model/apiKeyExpiry.ts`에는 만료일 입력 헬퍼(`kstToday`·`kstTomorrow`·`isEstimatedExpiry`)만 남아 판정 코드가 아니다.
  - api 회신: 빠진 필드 없음. 자본 조정은 `INJECT_CAPITAL`·`WITHDRAW_CAPITAL` 행위가 대신한다.
- 05의 6(가계부 집계, api T8 `a38055858` 2026-11-28 배포): **끝(2026-12-06, 아래 잔재 2건 정리).**
  - `flowAggregate.ts`·`bulkRegisterPreview.ts`는 없고, 집계 엔드포인트는 `entities/finance/model/aggregateQueries.ts`가 소비한다.
  - 남은 것 1: `aggregate.ts`의 `ASSET_L1_CATEGORY_LABEL`. 서버 집계 응답은 `categoryId`만 싣는다(`AssetSnapshotService.java:215`). 키가 시스템 카테고리 UUID라 카테고리 목록 응답에서 id로 이름을 찾으면 지울 수 있다. 서버 할 일 없음. 지우면 05 예외 대장의 해당 행도 뺀다.
  - 남은 것 2: `aggregate.ts`의 `isMonthClosed`. 05 4절은 "월 마감 여부를 응답에서 읽고 스코프 판정을 지운다"고 했다. 서버 대응 필드 유무는 아직 확인하지 않았다.
- 05의 7(그 외 집계, api `a38055858` 배포): **끝으로 본다.** 판정 대상 4곳(`useDailyTradesRangeQuery`, `widgets/stats-overview`, `widgets/benchmark-comparison`, `widgets/admin-privacy-trade-list`)의 비테스트 `reduce(`가 0건이다. api가 하지 않기로 한 것(A19: 누적 실현손익 `carry`, 연초 재설정 추정 손익, 현금 비율)은 종가가 필요해 ui에 남는다.
- 05의 6 잔재 2건 정리 결과(2026-12-06):
  - `isMonthClosed`(`72d7f82d`): api `3648cd35a` 배포로 마감 목록이 쓰기 가드와 같은 범위만 온다. 월로만 찾게 줄이고 `useMonthlyClosingScopeGroupId`·소비처 6곳의 범위 인자·`AssetRecordCheck`의 범위용 그룹 조회를 지웠다. `(dashboard)/layout.tsx`의 그룹 목록 프리페치는 `useCanShareToGroup`(공유 버튼 게이팅)이 같은 키를 써서 남겼다.
  - `ASSET_L1_CATEGORY_LABEL`(`ef9baa48`): `useAssetCategoryLabel()`이 카테고리 목록(type=ASSET, 기존 AssetForm·AssetRecordList와 같은 키)에서 이름을 찾는다. 자산 탭 페이지가 이 키를 요약과 병렬로 프리페치한다. 못 찾으면 id를 보인다(기존 폴백과 같음). 05 예외 대장 행 삭제. `SYSTEM_*_CATEGORY_ID`·`ASSET_L1_CATEGORY_IDS`는 판정·색·정렬이 써서 남는다.
  - 검증: typecheck·lint·knip·관련 vitest 통과. 라벨 조회는 변이 확인(항상 id 반환)으로 테스트가 실패함을 확인했다. 화면 흐름·문구가 바뀌지 않아 e2e는 생략했다. 2026-12-06 배포(Server Deploy 성공, `3b8727ef`).
- 다음 ui 일: 큰 묶음 S12 또는 S10(api 04 단계 A와 같은 날).

## S10 — 04의 5f 계좌 등록 스테퍼를 폼 하나로, KIS 잔재 1줄 (2026-12-06)

- 전제: 05의 9(KIS 제거)는 `b33118f1`, api KIS 삭제는 2026-11-16 배포. 로드맵의 "api 04 단계 A와 같은 날"은 낡은 조건이라 지웠다(api 세션 kista-api-07 확인). 서버 선행 조건 없음.
- KIS: `entities/account/hooks/useAccountQueries.test.tsx` 픽스처 `'KIS'` → `'TOSS'`. 판정 `git grep -n -w "KIS" -- '*.ts' '*.tsx' '*.mjs' ':!shared/lib/api-types.ts'` 0건.
- 5f: `CreateAccountStepper`가 `useAppForm` 하나와 단계 번호 `useState`만 갖는다. `useReducer`·단계별 `useState`·`touched*` 삭제, 판정 grep 0건. 자체 결정은 04 지침서 "S10 실행 보정" 절.
- 조작 결과가 달라진 것(5f 본문, 사용자 승인 2026-11-13): "다음"·"연결 테스트" 버튼이 값으로 막히지 않고, 누르면 칸 오류·"연결 테스트를 먼저 통과하세요."를 보이고 머문다. 지난 만료일은 버튼 비활성 대신 칸 오류.
- 선행 테스트: 스테퍼를 끝까지 채워 제출하는 요청 바디 4건(토스·메리츠·모의·증권사 변경)을 전환 전 코드에서 통과시키고 기대값을 고치지 않았다. 변이 확인: 별칭 trim을 빼면 토스 바디 테스트가 실패한다.
- 검증: typecheck·lint·knip 0, `features/account`·`entities/account` vitest 9파일 64건, e2e 18/18(로컬 api :8080). 전후 스크린샷(TOSS 2~4단계 + 오류 상태, PC·390px)은 세션 scratchpad에만 있다 — 칸 오류 모양은 같고, Label이 `FormField` 기본(굵기 일반)으로 바뀌었다.
- `/code-review medium`: important 2(확인 단계에 남는 옛 등록 실패, 확인 단계 재검사 실패 시 무반응)·nit 2(같은 증권사 재선택 시 남는 연결 안내, 이동 테스트의 mock 미초기화) 반영, 각 수정을 변이로 확인. 반영하지 않은 것: "연결 테스트" 빠른 더블클릭 시 `trigger` 대기 동안 요청 2건 가능(nit, zod 검사는 마이크로태스크라 실사용 영향 작음), 등록 성공 뒤 이동 전 "계좌 연결" 재클릭(pre_existing, 전에도 같음).
- a11y-check는 돌리지 않았다. 위저드 선택자(`#api-key`·`#api-secret`·`#account-nickname`·`#account-no`)는 `FormField` id로 유지했고 스크린샷 스크립트가 같은 선택자로 4단계까지 진행했다.

## S11 실행 기록 — 03 계층 이동 (2026-12-06, worktree `kista-ui-s11`, 브랜치 `s11-layer-move`, 기준 main `7e5a1e3f`)

### 세션 1 — 태스크 1·2

- 기준선(이동 전, worktree): typecheck·lint 통과, knip 0, vitest 246파일 2064 통과 + 1 expected fail(2065), build 통과. Next 16 build 출력에 라우트별 First Load JS가 없어 번들 기준은 `.next/static/chunks` JS 총량 5,743,482 bytes로 잡았다(`findings/l-move/baseline-*.txt`).
- 태스크 1: `findings/l-move-map.csv` 765행(추적 파일 전부), `new_path` 중복 0, 규칙 위반 0(`findings/l-move/violations.md`). 표에서 정한 것(지침서 도메인 표와 다른 것):
  - `widgets/account-card` → `screens/accounts/account-card`(account 도메인 아님 — strategy를 import해서 도메인 순서 위반. 소비처는 accounts-grid 하나).
  - `widgets/market-holiday-calendar` → `screens/dashboard/…`(market 아님 — 계좌 쿼리·trade를 import. 대시보드만 쓴다).
  - `widgets/error-display` → `screens/error`(shared/ui 아님 — `entities/error-log`(admin)의 `useReportClientError`를 import. 소비처는 app의 error·not-found 라우트).
  - `testing/financeFixtures.ts` → `domains/finance/model/fixtures.ts`(testing이 finance를 import하던 것. 픽스처는 도메인 `model/fixtures.ts` 규칙).
  - shared에서 finance로 내린 것 6개(+테스트): `ShareToGroupSwitch`·`GroupSharedBadge`·`ShareableRowActions`·`MonthClosedNotice`·`CascadingCategorySelect`·`SuggestionListEditor` → `domains/finance/ui/`. `CsvExportLink`는 범용이라 shared에 남긴다. `shared/model/placed-order.ts`는 이미 없다.
  - 가계부 화면은 라우트대로 `finance-assets`(/finance)와 `finance-flow`(/finance/{expense,income,saving})로 나눴다.
  - 레이어 루트 문서: `entities/CLAUDE.md` → `domains/CLAUDE.md`(임시, features.md도 import하게 고친다), `features/CLAUDE.md`·`features/{finance,asset}/CLAUDE.md` 삭제(3줄 중복), `widgets/CLAUDE.md` → `screens/CLAUDE.md`(임시). 정리는 08의 13.
- 태스크 2: 이동 스크립트는 레포 밖 `/Users/phs/workspace/kista/s11-tools/`(knip이 문서 폴더의 mjs를 미사용 파일로 잡지 않게). `move.mjs <repo> <task…|all>`(CSV 기반 resolve 치환 — alias·상대·`import type`·`import()`·`vi.mock` 류 문자열, 문서·주석의 경로 문자열은 최장 접두 치환, `docs/superpowers/**`는 손대지 않음), `prep.mjs`(alias·glob 추가). 드라이런(스크래치 worktree, 전 태스크): 623 이동·3 삭제, typecheck·lint·knip 0, vitest 246/2064+1 그대로. 태스크별 순차 실행 결과가 `all`과 트리 동일(`git write-tree`).
- prep 커밋: `@domains/*`·`@screens/*` alias를 `tsconfig.json`·`vitest.config.ts`에 추가(옛 alias 삭제는 태스크 7), `eslint.config.mjs` `runtimeFiles`에 `domains/**`·`screens/**`·`shared/ui/**`, entities hooks 규칙에 새 hooks 경로 12개를 정확히 추가. `shared/ui/**` 블록에 `cacheSelectors`를 더했다 — 위젯에서 `shared/ui`로 가는 6개가 잃던 규칙을 유지하려는 것(조임, 기존 코드 위반 0). `shared/**` 전체를 `runtimeFiles`에 넣으면 `shared/lib/query`의 `HydrationBoundary` 래퍼가 걸려 넣지 않았다.

### 세션 2 — 태스크 3~5 (2026-12-06, main `7e5a1e3f` 그대로)

- 방법: 태스크마다 `move.mjs <worktree> <task>` → 치환 로그 확인 → typecheck·lint·knip·`test:run`·build → 커밋. 이동 커밋은 import·경로 문자열 치환만 있다(스테이징 diff에서 변경 줄이 전부 옛·새 계층 경로 토큰을 담는지 확인). 표·스크립트 수정은 없었다(CSV 사본 그대로).
- 결과: 태스크마다 전 명령 통과, knip 0, vitest 246파일 2064 통과 + 1 expected fail(2065) 불변. `.next/static/chunks` JS 총량은 5,743,419~5,743,482 bytes(기준선 5,743,482 대비 ±0.002%).

| 태스크 | 커밋 |
|---|---|
| 3 shared 정리 | `99854d4b` |
| 4-meta | `d099c6b5` (`features/CLAUDE.md` 삭제 — 표대로) |
| 4-user | `9cb97ca5` |
| 4-account | `83e1e99d` |
| 4-strategy | `a858afad` |
| 4-market | `87fa6b86` |
| 4-stats | `8dec0163` |
| 4-finance | `5cfa4fd6` (`testing/financeFixtures.ts` → `domains/finance/model/fixtures.ts`, `features/{asset,finance}/CLAUDE.md` 삭제) |
| 4-admin | `ab584b83` (`instrumentation.ts`의 error-log import도 `@domains/admin/error-log/api/server`로 치환됨) |
| 5 widgets 이동 | `4a50dfcc` |

- 태스크 5 판정: git mv가 남긴 빈 디렉토리를 지운 뒤 `ls widgets features entities`는 셋 다 "No such file or directory". 옛 계층 폴더에 남은 파일이 없어 03 보정 절에 적을 것은 없다. 임시 레이어 문서는 새 자리에 있다: `domains/CLAUDE.md`·`screens/CLAUDE.md`(08의 13에서 정리).
- 세션 3으로 넘기는 잔여(이번 이동 범위 밖, 코드 내용 수정이라 손대지 않음):
  - `eslint.config.mjs:8,72`에 옛 glob(`widgets/**`·`features/**`·`entities/**`, `entities/**/hooks/**`)이 남아 있다 — 태스크 7에서 옛 alias와 함께 지운다.
  - 문서·주석의 옛 계층 경로 문자열(`CLAUDE.md`, `docs/agents/{app,architecture,commands,constraints,entities,features,finance,widgets}.md`, `domains/CLAUDE.md`, `screens/CLAUDE.md`, `.claude/agents/next-component-boundary.md`, `.claude/skills/ui-audit/SKILL.md`, `domains/finance/ui/CascadingCategorySelect.tsx:14` 주석) — 매핑 없는 일반 서술이라 스크립트가 남겼다. 08의 13 대상.
  - finance로 내린 shared 컴포넌트 3개가 `'../../../shared/ui/{Badge,IconButton,iconButtonStyles,ConfirmDialog}'` 상대 경로로 치환됐다(스크립트는 상대를 상대로 유지). 태스크 6·7에서 `@shared/ui/*`로 바꾼다.
  - 접두 치환으로 문장이 어색해진 서술: `domains/finance/save-asset/CLAUDE.md`의 "`@domains/finance`는 다른 entity를 import할 수 없어", `domains/meta` 주석의 "같은 계층" 등. 비-문서 치환 16건(주석·문자열)은 `/Users/phs/workspace/kista/s11-tools/logs-session2/move-*.log`의 `plain` 줄 — 08의 13에서 문장째 고친다.
- 게이트 보정: 4-user부터 비경로 변경 검사가 `--diff-filter=M`이라 rename 항목(R)의 내용 변경을 보지 않았다. 끝난 뒤 `80ea81d1..4a50dfcc` 전 커밋을 `git show -M --word-diff=porcelain`으로 다시 봤다. 경로 토큰 없는 변경 단어는 지운 레이어 CLAUDE.md의 `@import` 줄과 위 상대 import(`./Badge` 등 → `../../../shared/ui/…`)뿐이었다.
- e2e는 돌리지 않았다(세션 3 최종 검증에서 1회, push 전).

### 세션 3 — 태스크 6~8, 08의 13, 최종 검증 (2026-12-06, main `7e5a1e3f` 그대로)

| 태스크 | 커밋 |
|---|---|
| 6 barrel 삭제 | `4370bddd` |
| 7 lint 경계·alias | `f603c4d7` |
| 8 슬롯 우회 제거·인라인 | `f27f5e36` |
| 08의 13 레이어 문서 폐지 | `e65897d3` |
| 리뷰 반영 | `af7f52cb` |

- 태스크 6: 재수출만 있는 `index.ts` 82개(한 줄 73 + 여러 줄 9, ts-morph로 재확인)를 지우고 import 673개(344파일)를 정의 파일로 바꿨다. 코드가 든 `index.ts` 5개(`shared/lib/format`, `domains/{admin/error-log,meta,user,user/fcm}/api`)는 남는다. 보정 절 for 루프 출력 0줄. 주의: 이 셸의 `grep`은 ugrep 래퍼라 `-qv`가 BSD grep과 다르게 동작한다(전부 "PURE"로 나온다) — `bash -c`·`/usr/bin/grep`으로 돌린다. vi.mock 33건을 정의 파일로 옮겼고 2건(FcmBridge, CyclePerformanceList)은 파일별로 나눴다. 코드모드는 레포 밖 `s11-tools/debarrel.mjs`.
- 번들: `.next/static/chunks` 총량은 5,743,482 → 7,262,857(+26%)로 10% 기준을 넘었다. 원인을 본 결과 Turbopack이 라우트 그룹마다 라이브러리 chunk(zod·react-hook-form 포함)를 따로 두어 파일 수가 105 → 122로 는 것이고, 페이지가 실제로 받는 First Load JS(`.next/diagnostics/route-bundle-stats.json`)는 34개 라우트 합계 46.14MB → 42.62MB(−7.6%, 29개 감소·5개 +1~8KB)다. 03 본문 선행 테스트 3의 지표(라우트별 First Load JS)로 판정해 되돌리지 않았다. 최종(세션 3 끝) chunks 총량 7,330,336, 라우트 합계는 태스크 6 뒤와 같다(차 80 bytes).
- 태스크 7: `@typescript-eslint/no-restricted-imports` 블록으로 도메인 순서(`domainDeps`), 화면끼리 금지, shared→도메인·화면 금지, `testing/`은 테스트·`vitest.setup.ts`에서만, `testing/`은 `domains/meta`·shared만 건다. 별칭, 루트까지 올라가는 상대 경로, 범위 폴더 안 형제로 건너가는 상대 경로(리뷰 반영)를 막는다. `domains/` 폴더가 `domainDeps`에 없으면 설정 로드가 실패한다. `import()` 동적 import는 규칙 밖이다. 고의 위반 10건 실패·허용 4건 통과를 확인하고 지웠다. 착수 시 실제 경계 위반 0(그래프 스크립트 `s11-tools/edges.mjs`). 옛 alias 셋과 쓰이지 않던 `@app`을 `tsconfig.json`·`vitest.config.ts` 둘 다에서 지웠다. `knip.json`·`package.json`·`components.json`은 바꿀 것이 없었다(api-types는 그대로, shadcn alias만). `scripts/visual-diff/README.md`의 `--path widgets`를 고쳤다.
- 태스크 8: 대시보드 `marketPanels` 슬롯(page → DashboardContent → Empty/Overview → Markets)을 지우고 `DashboardMarkets`가 달력·공탐을 직접 그린다. `renderHousingExtras`를 지우고 `BenchmarkPageContent`를 없앴다. 30줄 미만·사용처 1곳 조각 8개를 인라인했다. `ToggleRow`는 `AdminSettingsForm`(316줄)이 300줄을 넘어 두었다. `useStrategyForm`의 하위 hook 3개는 이미 없었다(본문 전제 낡음). 테스트 케이스 수 불변.
- 08의 13: `docs/agents/{app,entities,features,widgets,shared}.md`와 `finance.md`·`finance-group-share.md` 삭제, `finance-widgets.md` → `finance-screens.md`. 항목별 새 위치 `findings/w-08-task13-relocation.md`. `docs/agents` 14 → 7, `CLAUDE.md` 19(목표 약 8 — 가계부 슬라이스 7개를 코드 옆에 남겼다). 로드(줄/바이트): root 146/14,125 → 155/14,966, app 280/38,617 → 337/52,823, screens 283/34,281 → 287/41,908, domains 279/40,580 → 341/51,207, shared 366/55,533 → 329/48,768. 목표 수치(디렉토리 200줄/20KB)는 못 맞췄다 — `ui.md`가 widgets·shared에만 있던 공용 UI·캐시 규칙을 받아 12.5 → 26.5KB가 됐다. 사용자 결정 대기(아래).
- 최종 검증: typecheck·lint·knip 0, vitest 246파일 2064 + 1 expected fail(2065), build 통과. `/code-review high` 결함 0, nit 5건 중 4건 반영(형제 상대 경로 lint, 공탐 렌더 단언 — 지우면 2케이스 실패 확인, import 정리, 한 줄 두 prop). prettier는 태스크 8 전부터 해당 파일이 불일치라 일괄 포맷하지 않았다.
- 판정(사용자가 로컬 kista-api를 띄운 뒤, HEAD `d77f7a41`): `npm run visual-diff -- 7e5a1e3f` 56개 시나리오 112장 전부 diff 0, 새 콘솔 오류·상태코드·URL 불일치 0. 로그인 사용자 대시보드(Overview 경로) 시나리오는 없다 — 게스트 대시보드가 같은 `DashboardMarkets`를 지나 diff 0. e2e(임시 worktree) 18 passed.
- 사용자 결정(2026-12-06):
  1. 번들은 라우트별 First Load JS로 판정한다 — 03 보정 절 중단 조건에 적었다.
  2. 문서 로드는 지금대로 둔다. `app/`의 `ui.md` import는 아래 `app/` 조각 9개를 `screens/`로 옮긴 뒤 뺀다. 가계부 슬라이스 `CLAUDE.md` 7개 병합은 추천했다가 열어 보니 파일마다 긴 문단(합계 약 10KB)이라 부모에 합치면 가계부 작업마다 로드가 28KB 가까이 돼 하지 않았다.
  3. 문서 정리에서 빠진 widgets.md 규칙 넷(AuthLayout flex 수축, KpiCard 그리드, AnomaliesSection 타입, 거래내역 헤더 클래스)은 되살리지 않는다 — 이유·대상이 없는 메모이거나 코드가 말하는 서술.
- 남은 것:
  - `domains/finance/CLAUDE.md` "계좌 CRUD·그룹"(공유 그룹은 개인 그룹에서 초대로 생김, 개인 그룹 탈퇴 409)과 `manage-group/CLAUDE.md`(1인 1그룹, 개인 그룹 자동생성 없음, 무그룹 유저가 초대를 발급할 때 그룹 생성)가 서로 맞지 않는다. kista-api 동작과 대조해 하나를 고친다.
  - `app/`에 라우팅이 아닌 조각 9개가 남아 있다(`FlowPageView`, `useFinanceFlowData`, `AssetTabView`, `FinanceHeader`, `FinancePeriodProvider`, `stats/StatsHeader`, `login/{LoginPageContent,ApprovalNotice}`, `pending/PendingStatusWatcher`). 이동 표(태스크 1)가 app을 범위 밖으로 둔 것이다. `screens/`로 옮기는 것은 후속.
  - 문서 정리에서 본 코드 단순화 후보(이전 계층 제약 때문의 우회): `assetSort`의 enum 순서 인자, `CascadingCategorySelect`의 구조 타입, `DcaRuleSummaryLabel`의 `badgeClassName`, 가계부 두 화면에 복사된 `BreakdownBar`. `strategy.md`가 없는 심볼(`ORDER_SIGNAL_RULES`, `submitError`, `StrategyDcaSummary`)을 가리킨다.

## S11 후속 — app 조각 이동·우회 정리·문서 불일치 (2026-12-12, main 기준 `107b90ed`)

지침의 기준 `bb47854d` 뒤로 화면이 바뀐 feat 커밋 15개가 main에 들어와 있어, 기준선과 visual-diff 기준을 `107b90ed`로 잡았다(사용자 승인). 기준선: typecheck·lint·knip 0, vitest 247파일 2069 + 1 expected fail.

| 묶음 | 커밋 |
|---|---|
| 1 app 조각 9개 이동(경로 치환만) | `75c6e832` |
| 1 문서 경로·`app/CLAUDE.md` ui.md import 제거 | `83b1fc60` |
| 2·3 문서(strategy.md 심볼, 그룹 규칙) | `2f295760` |
| 2 우회 정리 | `f53c2c9b` |

- 이동: `FlowPageView`·`useFinanceFlowData`(+test) → `screens/finance-flow/`, `AssetTabView` → `screens/finance-assets/`, `FinancePeriodProvider` → `domains/finance/ui/`(두 가계부 화면이 함께 써서 도메인으로), `FinanceHeader`(+test) → 새 `screens/finance-shell/`(두 화면을 감싸는 레이아웃 머리글), `StatsHeader` → `screens/stats/`, `LoginPageContent`·`ApprovalNotice` → `screens/login/`, `PendingStatusWatcher`(+test) → `screens/pending/`(반려 페이지도 여기서 import). 카카오 redirect_uri 생성 위치 서술(`app/CLAUDE.md`, `deploy/server/README.md`)을 실제 파일로 고쳤다.
- 우회 정리: `assetSort`는 meta가 런타임 값이라 인자는 남고 `AssetEnumOrder`·호출부 `.map` 변환만 없앴다. `CascadingCategorySelect`는 `FinanceCategory[][]`. `DcaRuleSummaryLabel`은 `directionBadgeClass`를 직접 쓴다. `BreakdownBar` 두 개는 행 레이아웃·오른쪽 열이 달라 합치지 않고, 같은 부분인 비율 막대만 `shared/ui/MeterBar`로 뺐다(사용자 결정).
- 문서: strategy.md `StrategyDcaSummary` → `DcaResponse`, `ORDER_SIGNAL_RULES` → `signal.ts` `WARNING_TONE_RULES`·`topOrderWarning`, `submitError` 서술 → `useAppForm`의 칸/`root.server` 배치. `domains/finance/CLAUDE.md`의 "개인 그룹"·"개인 그룹 탈퇴 409"는 kista-api(`FinanceGroupService.invite`·`leaveGroup`)에 없어 고쳤다 — `manage-group/CLAUDE.md`가 맞았다.
- 판정: typecheck·lint·knip 0, vitest 247파일 2069 + 1 expected fail 불변(이동한 테스트 3개 포함 파일 수 동일), build 통과. `npm run visual-diff -- 107b90ed --dirty`(우회 정리 커밋 전 작업 트리) 112쌍 diff 0. 예산 대비 그룹 행(`isGroup`, 무채색 막대)은 확인한 시나리오(소비 탭)에서 보이지 않았다 — 클래스·style은 이전과 같은 값을 넘긴다. `/code-review medium`(우회 정리 diff, `MeterBar` 포함) 결함 0. 이동 커밋은 경로 치환이라 typecheck·테스트로 확인했다.
