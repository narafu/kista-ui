# u-s8 데이터 층 전제 측정

측정 커밋: 8a7e8131 / 날짜: 2026-11-30 (코드 수정 없음, 읽기 전용 측정)
`git grep` 기준, api-types.ts 제외. 줄 수는 `wc -l`.

## 1. 의존성
- `node_modules/openapi-fetch`, `node_modules/openapi-react-query`: **둘 다 없음**(ls 실패). package.json에도 openapi-fetch/openapi-react-query 항목 없음.
- `@tanstack/react-query` ^5.101.0, `openapi-typescript` ^7.13.0 (package.json).

## 2. entities/*/api/ (테스트 제외 소스 합 약 1,230줄, 테스트 포함 2,658줄)
소스 줄 수 / export 수: account 55/9, admin-settings 10/2, admin 86/15, backtest 11/1, error-log 12/1(+server.ts 30/1), fcm 79/3, finance 442/50, market 40/6, meta 11/1, order 56/6, privacy 57/7, stats 103/8, strategy 91/16, trade 38/4, user 38/9. 합 약 138 export.
- 테스트: account 56, admin-settings 32, admin 126, backtest 76, error-log 36+48, fcm 158, finance 235, market 89, meta 51, order 177, stats 173, strategy 169, trade 73. (privacy·user api 테스트 없음)
- `return fetchEither|apiFetch|clientFetch` 한 줄형: 79건. 나머지(약 50)는 `const`·화살표 한 줄 등.
- `token?:` 인자: 92건(소스 약 90) — finance 52, strategy 14, stats 8, account 6, trade 4, 나머지 도메인 각 1. 예: entities/finance/api/index.ts, entities/strategy/api/index.ts.
- 응답 변환 함수:
  - entities/finance/api/index.ts:277 `{...page, items: page.items.map(withDefaultAmount)}`, :327 `list.map(withDefaultAmount)` (기본 금액 보정)
  - entities/order/api/index.ts:23-25 전략별 계좌를 모아 `getAccountOrderPreviews`를 병렬 호출·병합(`.catch`로 빈 객체)
  - entities/account/api/index.ts:43 tickers 쿼리스트링 조립(요청 쪽 변환)
  - 정렬(sort)·select 변환은 api 층에 없음.

## 3. queryKeys / queryOptions (총 1,045줄 중)
- queryKeys.ts: account 10, admin 69, finance 60, market 8, order 8, privacy 26, stats 35, strategy 17, trade 13, user 4 (admin-settings는 keys 파일 없음).
- queryOptions.ts: account 26, admin-settings 16, admin 12, finance 166, market 22, order 22, stats 24, strategy 39, trade 13, user 13.
- 테스트: queryKeys.test.ts — account 16, admin 18, finance 27. queryOptions.test.ts — account 45, finance 59, market 87, order 29, stats 17, strategy 117, trade 27.

## 4. entities/*/hooks (테스트 포함 4,076줄)
소스 줄 수: account(useAccountMarginQuery 99, useAccountQueries 20), admin-settings 28, admin(useAdminErrorLogs 28, useAdminQueries 134), backtest 15, error-log 13, finance(useFinanceMutations 455, useFinanceQueries 122, InfiniteQuery 16, CategoryPathState 24), market 53, order 51, privacy(usePrivacyMutations 72, AdminPrivacyBases 21), stats(Queries 106, Currency 21), strategy 268, trade(CycleHistory 27, DailyTradesRange 25), user 121.
- `useQuery(` 호출: 34건. `queryOptions`/`*Options(` 위임형 약 23(rough, 정규식 근사).
- `useMutation(` 18건(파일: admin-settings 1, admin 1+2, order 2, strategy 5, user 7 — 그 외 finance는 useInvalidateFinanceMutation 경유, privacy·backtest는 각 1~).
- `use*(Mutation|Create|Update|Delete)` export 정의 수(도메인별): finance 33, strategy 10, user 7, admin 6, account 5, privacy 5, order 2, admin-settings 1, backtest 1.
- `useInvalidateFinanceMutation`: 정의 entities/finance/hooks/useFinanceMutations.ts:247(비export 지역 함수), 사용(정의 포함 grep) 30줄 → 사용처 약 29, 전부 이 파일 안.
- `toast.error` 포함 파일(건수): account/useAccountMarginQuery 2, admin-settings 1, admin/useAdminQueries 2, finance 5, order 2, privacy 5, strategy 2, user 7. `onError` 파일: 위와 동일 + backtest 1 → 합 약 27건 반복.
- setQueryData/낙관적 갱신:
  - 낙관적(onMutate+롤백): entities/user/hooks/useUserQueries.ts:30-42 (me 토글)
  - setQueryData 저장 응답 반영: useAccountMarginQuery.ts:49,62,87 / useAdminSettings.ts:23 / useStrategyQueries.ts:68,156,220,235,254(list filter) / entities/order/model/queryOptions.ts:20 / shared/lib/query/listCacheSync.ts:23 / app/(main)/accounts/[id]/strategies/[sid]/edit/page.tsx:33 (page에서 시드)

## 5. shared/lib/api-client (index.ts 170줄, index.test.ts 293줄)
- export: ApiError(:4), SERVER_RESTART_MESSAGE(:15), isServerRestarting(:20), apiMsg(:27), ApiFieldError(:39), apiFieldErrors(:41), apiFieldMsg(:50), apiInlineMsg(:56), apiErrorCode(:61), clientFetch(:122), jsonBody(:138), fetchEither(:147), apiFetch(:151).
- 401 처리: clientFetch :124-133 (`tryRefreshToken` in-flight 단일화 :67-83 → 결과 ok/rejected/unavailable → rejected면 `doLogout`(:89, `logoutInFlight` :87), 재시도 후 또 401이면 doLogout). Route Handler: app/api/auth/refresh/route.ts, app/api/auth/logout/route.ts.
- logout 정의·호출: 정의 shared/lib/api-client/index.ts:89 `doLogout`, app/api/auth/logout/route.ts. UI 호출: features/auth/logout/LogoutButton.tsx:16-19(`clientFetch('/api/auth/logout')`), DashboardLogoutErrorToast.tsx. LogoutButton 사용처: app/(main)/layout.tsx:60, app/pending/page.tsx:39, app/rejected/page.tsx:15, widgets/layout/AdminSidebar.tsx:43, DesktopSidebar.tsx(+MobileBottomNav 추정, 미확인).

## 6. shared/lib/query
- 파일: HydrationBoundary(+test), createQueryClient(17줄, QUERY_DEFAULT_STALE_TIME/GC_TIME), index.ts(5), listCacheSync.ts(42), useCursorInfiniteQuery(63+test 81).
- MutationCache/QueryCache 사용: **없음**(grep 0, getQueryCache만 HydrationBoundary).
- staleTime(소스): account/useAccountMarginQuery.ts:40 =0; admin-settings/model/queryOptions.ts:14 =0; market/hooks/useMarketQueries.ts:23 =5분, :32·:41·:51 =10분; market/model/queryOptions.ts:20 =24h(HOLIDAYS_STALE_TIME); order/hooks/useOrderQueries.ts:49 =1분; order/model/queryOptions.ts:12 =60s; stats/hooks/useStatsQueries.ts:44·60·70·86·104 =60s, :96 =1h; stats/model/queryOptions.ts:11·22 =60s; strategy/hooks/useStrategyQueries.ts:127 =0; trade/hooks/useCycleHistory.ts:14·24 =300s; trade/hooks/useDailyTradesRangeQuery.ts:22 =5분; user/model/queryOptions.ts:11 =60s; createQueryClient.ts:10 =QUERY_DEFAULT_STALE_TIME, :11 gcTime; useCursorInfiniteQuery.ts:17-32 옵션 pass-through.

## 7. initial props / 폴백
- page→widget: app/(main)/accounts/[id]/page.tsx:50 `initialAccount={account}`; app/(main)/accounts/[id]/strategies/[sid]/page.tsx:48-49 `initialAccount`·`initialStrategy`. 그 외 `initialWeekStartDate`(dashboard/page.tsx:44, 날짜 용도).
- `data === undefined ?` 폴백: widgets/account-detail/AccountDetailContent.tsx:25; widgets/strategy-detail/StrategyDetailContent.tsx:40(account)·:41(strategy).
- StrategyFormPage: features/strategy/create-strategy/StrategyFormPage.tsx:16 `{accountId, broker, initial}`; edit/page.tsx:39 `initial={strategy}`(33행에서 setQueryData(strategyKeys.detail)로 시드도 함), new/page.tsx:27은 initial 없음.
- `useSuspenseQuery` 사용: 0건.

## 8. useAppForm
- shared/ui/form/useAppForm.ts:16-19 `interface MutationLike<TPayload> { mutate(payload, {onSuccess, onError}): void; isPending: boolean }` (주석: "02의 $api.useMutation도 같은 모양").
- 사용 파일: 비테스트 14곳(CredentialsCard, EditAccountForm, AdminSettingsForm, AssetForm, AccountFormDialog, BudgetForm, CategoryFormDialog, AcceptInvitationForm, TransactionFormDialog, NicknameEditor 등), `mutation` 옵션 사용 약 13곳.

## 9. 테스트 mock
- `vi.mock('@entities...')` 파일 73개. 모듈별 호출 수: @entities/meta 42, strategy 15, finance 15, account 15, user 8, market 5, stats 4, order 4, admin 4, trade 3, fcm 2, backtest 1, admin/api 1, admin-settings/api 1, admin-settings 1. (전부 배럴 `@entities/<x>`가 대부분, `/api` 서브 경로 mock은 2건; meta 42건은 MetaProvider/getMetaBundle 대역.) 최다 디렉토리: widgets/strategy-detail 5, features/strategy/create-strategy 4(+model 3), widgets/account-detail 3.
- testing/mockApi.ts:4,65,76 — **호출 시** `vi.spyOn(globalThis, 'fetch').mockImplementation(...)`(모듈 로드 시 캡처 아님). 키·응답은 OpenAPI `paths` 타입 검사.

## 10. 체결 알림
- widgets/layout/TradeNotificationBridge.tsx:9-22 무효화 대상: tradeKeys.all, strategyKeys.lists(), strategyKeys.details(), strategyKeys.dcaExecutionsAll(), orderKeys.all, statsKeys.summaryAll(), equityCurveAll(), cyclesAll(), housingComparisonAll(). 별도 제외 목록 없음(포함 목록 방식), finance 키 미포함, `.catch(() => null)`.
- entities/trade/providers/TradeNotificationProvider.tsx:14-60: EventSource('/api/trades/stream'), onerror → close 후 `setTimeout(connect, RECONNECT_DELAY_MS)` 재연결, `auth-error` 이벤트 시 stopped 처리로 재연결 중단, `useEffectEvent`로 콜백 변경 시 재연결 없음.

## 11. status-stream
- app/pending/PendingStatusWatcher.tsx:10 `new EventSource('/api/auth/status-stream')`(+test), app/api/auth/status-stream/route.ts:19 upstream `${getApiBaseUrl()}/api/auth/status-stream`.
- 참조(docs 제외): deploy/server/docker-compose.yml:21(주석), openapi.json, scripts/shared/routes.mjs:10(visual-diff 스텁), scripts/visual-diff/README.md:67, shared/lib/api-types.ts:2095.

## 12. TRADING_API_BASE_URL
- 코드: shared/lib/env.ts:15-17 `getTradingApiBaseUrl()`(NEXT_PUBLIC_TRADING_API_BASE_URL 폴백), shared/lib/proxy/upstream.ts:1,49.
- 설정: .env.example:3, docker-compose.yml:19, deploy/server/docker-compose.yml:3,13(`:?` 필수), deploy/server/README.md:32, .github/tests/contract.bats:10, playwright.config.ts:35, scripts/visual-diff/run.mjs:125(NEXT_PUBLIC_ 포함), README.md:18.
- 테스트 stubEnv: edit/page.test.tsx:21,36; reconfigure-vr/page.test.tsx:10; shared/lib/api-client/index.test.ts:66; shared/lib/proxy/apiProxy.test.ts:28.
- scripts/fetch-spec.mjs: **1개 포트만**(`http://localhost:8080/api-docs` → openapi.json). trading 스펙 별도 수신 없음.
- upstream.ts PROXY_ROUTES target: 'api' | 'trading' 두 종류. trading: /api/accounts, /api/backtest(exact), /api/daily-trades(exact), /api/orders, /api/stats, /api/trading-cycles. api: admin, client-errors, fcm/tokens, finance, market, settings, stats/housing-benchmark. public: client-errors, market. 표에 없으면 api.

## 13. eslint
- eslint.config.mjs:8 `runtimeFiles = ['app/**','widgets/**','features/**','entities/**']`, :9 `nonRuntimeFiles = ['**/*.{test,spec,docs,fixture}.*', '**/{__fixtures__,__tests__,docs,fixtures,test,tests}/**']`. shared/**는 runtimeFiles에 없음(:75-76 별도 규칙).
- next/cache 금지: :67 (`unstable_cache`·`cacheTag` importNames만, runtimeFiles 범위).
- `@tanstack/react-query` 금지: :68 — **`HydrationBoundary` importNames만** 금지(메시지: @shared/lib/query 사용). 문서(architecture.md)는 "직접 import는 lint가 막는다"로 서술하나 실제는 전체 금지가 아님. 현재 비테스트 65개 파일이 `@tanstack/react-query`를 직접 import. 예외 경로: runtimeFiles 밖인 shared/** 와 nonRuntimeFiles(테스트 등).

## 14. 페이지네이션
- `useInfiniteQuery`/`useCursorInfiniteQuery` 비테스트 파일 10곳(shared/lib/query/useCursorInfiniteQuery.ts, finance infinite hook 등).
- 번호 페이지네이션: `PaginationBar` 사용 features/finance/manage-budgets/BudgetManager.tsx(2) 외 shared/ui/PaginationBar.tsx 정의(3 mentions) — 사실상 1개 사용처. `use-client-pagination`/`useClientPagination`: 0.

## 15. 코인 잔재
- `git grep -n -i -E "crypto|upbit|binance|usdt" -- entities shared widgets features app | wc -l` = 16줄. 상위: fear-greed-card/FearGreedSection(.test) 5, asset-composition/AssetComposition.test 2, entities/finance/lib/aggregate.ts 1, colors.test.ts 1, meta/__fixtures__/testMeta.ts 1, 나머지 api-types.ts 등(자산 유형 "crypto"·공포탐욕 지수 관련 가능성 — 매매 코드 아님으로 보이나 개별 확인 안 함).

## 02의 1 라이브러리 확인 (2026-11-30)

설치: `openapi-fetch@0.17.0`, `openapi-react-query@0.5.4`. peer는 `@tanstack/react-query ^5.80.0`(프로젝트 ^5.101.0 충족)·`openapi-fetch ^0.17.0`(`node_modules/openapi-react-query/package.json`). 임의 호환 경고 없음.

### openapi-react-query (`dist/index.mjs`)
- **queryKey**: `[method, path, init]`, init이 `undefined`면 `[method, path]` 2원소(:19-23). method는 호출 때 쓴 소문자 그대로. init은 params뿐 아니라 넘긴 객체 전체(headers·body·parseAs 등)가 키에 들어간다 — 함수·AbortSignal을 init에 넣으면 키가 깨지므로 넣지 말 것.
- **제공**: `queryOptions(method,path,init?,options?)`·`useQuery`·`useSuspenseQuery`·`useInfiniteQuery`·`useMutation` 모두 제공(:24-75, d.ts:19-25). 마지막 인자로 `queryClient`를 선택 전달.
- **useInfiniteQuery**: `(method,path,init,options,queryClient?)`, `pageParamName` 기본 `"cursor"`(:29). queryFn이 `pageParam`(기본 0)을 `params.query[pageParamName]`에 병합(:34-47). `getNextPageParam`·`initialPageParam` 등은 `options`에 그대로 넘기며 RQ 옵션 그대로 전달(:54). 단 `queryFn`·`queryKey`는 Omit 대상이라 못 바꾼다. 페이지 파라미터가 query 이름 `cursor`가 아니면 `pageParamName` 지정.
- **실패 처리**: query·infinite·mutation 모두 `{error}` truthy면 **error 본문 자체를 throw**(:11-13, :49-51, :66-68) — `ApiError`가 아니라 파싱된 JSON(또는 텍스트) 객체. HTTP 에러는 `response.ok===false`일 때만 error가 채워지고(`openapi-fetch` :196-201), 네트워크 오류는 fetch reject가 그대로 전파. 본문이 비어 있으면(204/Content-Length 0) `error`가 undefined라 **실패 응답이 성공으로 처리됨**(openapi-fetch :180-181, 이때 `{error: undefined}`) — 빈 본문 4xx/5xx는 미들웨어에서 throw해야 한다.
- **queryFn 컨텍스트**: `{queryKey, signal}`만 구조분해(:4-7). `client`(QueryClient)는 사용하지 않고, `fetchClient`는 createClient 클로저에서 고정. 따라서 "queryFn 컨텍스트 client에서 토큰 찾기"는 **불가**. 대안: 토큰·헤더는 openapi-fetch 미들웨어 `onRequest`에서 주입(클라이언트 측은 Route Handler 경유라 쿠키 자동 첨부), 서버 컴포넌트 프리페치는 요청별로 `createFetchClient({ headers: { Authorization } })` + `createClient(fc)`를 만들어 `$api.queryOptions(...)`로 키/옵션만 공유한다(키는 client와 무관).

### openapi-fetch (`dist/index.mjs`)
- **fetch 주입 시점**: `createClient` 호출 시 `fetch: baseFetch = globalThis.fetch`로 **생성 시점에 캡처**(:12). 모듈 로드 후 `vi.spyOn(globalThis,'fetch')`는 먹지 않는다. 호출 시점 조회가 필요하면 `createClient({ fetch: (...a) => globalThis.fetch(...a) })`로 주입(스크래치 타입 확인 통과). 요청별 `fetch` 옵션(:26)도 가능.
- **미들웨어**: `client.use({ onRequest, onResponse, onError })`(:240-250). `onRequest({request,schemaPath,params,options,id})`는 `Request`(교체)·`Response`(단락)·undefined 반환(:101-117). `onResponse({request,response,...})`는 `Response` 또는 undefined 반환(:161-174). onResponse에서 throw하면 try 밖이라 **그대로 reject** → RQ에서 에러로 처리. `onError`는 fetch 자체 실패만 대상(:122-156).
- **204/빈 본문**: 204·HEAD·`Content-Length: 0`(chunked 아님)이면 `{data: undefined}`(ok) 또는 `{error: undefined}`(!ok)(:179-182). Content-Length 헤더가 없으면 text 후 비어 있으면 undefined(:188-190). react-query 쪽이 undefined를 `null`로 바꿔 반환(:14-16, useMutation은 변환 없이 undefined).
- **querySerializer**: 배열 기본 `style:'form', explode:true` = `?a=1&a=2` 반복(:408-418). 객체는 deepObject. 변경은 `createClient({querySerializer:{array:{style:'form',explode:false}}})`(쉼표) 또는 요청별 `querySerializer`(함수 가능, :42-48).
- **parseAs**: 기본 `"json"`(:30), 요청 init 또는 키에 포함해 넘긴다(`text`·`blob`·`arrayBuffer`·`stream`). `"stream"`만 body 그대로(:185-186).

### useAppForm `MutationLike` 호환 (스크래치 typecheck)
`$api.useMutation('put','/api/settings/telegram')` 결과를 `Parameters<typeof useAppForm>[0]['mutation']`에 대입해 typecheck 에러 0건. 단 `useMutation`의 변수 타입은 `Init`(`{body, params}` 래퍼)이라 호출부가 `mutate({ body })` 형태의 TPayload를 쓰거나 `toPayload`로 감싸야 한다. 스크래치 파일은 삭제했고 이후 typecheck 0건.
