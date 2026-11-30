# entities/ — 도메인 모델 · API 함수 · React Query 훅

도메인 모델·API 함수·React Query 훅 레이어. 계층 규칙(`shared/`만 import, 동일 계층 cross-import 금지)은 `architecture.md`. 두 도메인을 조합해야 하면 `features/` 또는 `widgets/`에서 처리한다.
router.refresh() 허용 범위와 stale time 표는 `docs/agents/shared.md`를 따른다.

- **가계부(finance)**: `docs/agents/finance.md` 필수 Read — 관련: `entities/finance`, `/api/finance` `$api` 경로 키, `aggregateQueries`, `isMonthClosed`
- **전략·DCA·브로커 분기**: `docs/agents/strategy.md` 필수 Read — 관련: `TradingCycleResponse`, `isScheduledStart`

## 훅 작성 패턴

- **가변 SSR 데이터**: 요청별 QueryClient에서 prefetch/dehydrate한다. Server Component prop을 query의 canonical `initialData`로 사용하지 않는다
- **삭제 후 캐시 정리**: list는 `setQueryData`로 항목을 제거하고 삭제 identifier의 detail/live key만 `removeQueries`한다. `removeQueries({ queryKey: accountKeys.all })` 같은 broad root 삭제는 금지한다
- **partial/empty authoritative cache 생성 금지**: list cache가 없는 상태에서 mutation 응답 한 건만으로 `undefined -> [saved]`나 `undefined -> []`를 만들지 않는다. list cache가 absent면 canonical list query를 `fetchQuery`로 await해 전체 목록을 materialize한다 (`account` quirk의 생성/삭제 패턴 참고)
- Query 훅: `useXxxQuery` — key factory의 `queryKey`, `queryFn`, 데이터 성격에 맞는 `staleTime`
- Server/Client 공유 옵션: server-safe `model/queryOptions.ts`의 `xxxQueryOptions(token?)` — Server Component는 token으로 `prefetchQuery`, Client Component는 token 없이 `useQuery`에서 재사용
- `$api`로 옮긴 도메인(S8: 가계부부터)은 query·mutation hook을 두지 않는다 — 소비처가 `$api.useQuery`·`$api.useMutation`을 직접 쓰고, 무효화·실패 토스트는 전역 `MutationCache`(`shared/api/cachePolicy.ts`)가 한다. 호출부는 `onError`를 넣지 않는다. 남기는 hook은 실제 로직이 있는 것뿐이다 — 커서 무한목록, 낙관적 갱신(`useUpdateNotificationPrefMutation`), 요청 파라미터 정리(`useHousingBenchmarkQuery`, 가계부 집계), 여러 요청을 묶는 것(벌크 삭제, 오류 로그 일괄 삭제), 소비처가 여럿인 참조 조회(`useMonthlyHolidaysQuery`·`useMarketSessionQuery`). 아래 hook 패턴은 아직 옮기지 않은 도메인의 것이다.
- Mutation 훅: `useXxxMutation` — 엔티티 훅은 API 호출과 도메인 캐시 동기화를 캡슐화하고 `onError`에 `toast.error`를 둔다. 성공 toast, 라우팅, 다른 도메인 무효화는 호출 feature의 `mutate(data, { onSuccess })`에서 처리한다.
  - 호출부에서 `onError`를 다시 덮어쓰지 않는다(토스트 중복).
- **참조 데이터 24h staleTime**: `/api/market/holidays` — 경로별 staleTime 표(`shared/api/cachePolicy.ts`의 `STALE_TIMES`)에서 24시간. `useMonthlyHolidaysQuery(year, month)`가 `$api.useQuery('get', '/api/market/holidays', …)`로 소비한다.
  - public 엔드포인트라 로그인 여부와 무관하게 토큰을 붙이지 않는다(만료 AT를 붙이면 permitAll 경로에서도 401) — `createServerApi`가 프록시 표의 public 행에는 토큰을 붙이지 않고, 브라우저는 Route Handler 경유다.
  - `app/(main)/dashboard/page.tsx`가 `createServerApi(token).queryOptions(…)`를 `prefetchQuery(...).catch(() => undefined)`로 SSR prefetch한다. react-query 기본 `shouldDehydrateQuery`가 `status:'success'`만 직렬화하므로 실패한 서버 조회는 dehydrate되지 않고 클라이언트가 즉시 재조회한다 — 실패한 조회를 빈 달로 24시간 hydrate하지 않기 위해서다.

**queryKey**: 각 entity의 `model/queryKeys.ts` factory가 SSOT다. 서로 다른 위젯이 동일 서버 데이터를 소비하면 같은 factory와 파라미터를 사용해 React Query 캐시를 공유한다. 배열형 인자(예: id 목록)를 받는 factory는 내부에서 복사·정렬해 키에 포함한다(`accountKeys.prices`, `tradeKeys.dailyRange` 참고) — 순서만 다른 동일 배열이 서로 다른 캐시 항목으로 분리되는 것을 방지

**서버 조회 실패를 빈 목록으로 위장 금지**: fetch/파싱 오류를 성공한 빈 배열·빈 객체로 변환해 반환하지 않는다(404가 도메인상 실제 빈 컬렉션을 의미하는 경우는 예외). 오류를 삼키면 위 `shouldDehydrateQuery` 방어가 무력화되어 실패가 "데이터 없음"으로 영구 캐시될 수 있다

## index.ts 규칙

각 슬라이스 최상단 `index.ts`가 public API. 외부에서 내부 파일 직접 import 금지.

## 주요 도메인별 quirk

- **account**: `accountNo`는 8자리만. 계좌 목록은 `accountListQueryOptions(token?)`/`useAccountsQuery()`와 `accountKeys.list()` 캐시를 SSOT로 사용한다. 생성/수정/삭제 mutation은 완전한 list cache가 있으면 직접 반영하고, list cache가 없으면 canonical list query 전체 조회를 await한다. detail은 생성/수정 시 직접 쓰고 삭제 시 detail/prices를 제거한다. account-cache E2E(`e2e/support/account-cache-lock.ts`)는 고정 개발 USER UUID를 key로 OS temp directory에 cross-process lock을 걸어 계좌 캐시 회귀 스펙이 다른 실행과 동시에 계좌를 조회/변경하지 않도록 격리한다
- **meta**: `MetaProvider`는 `(main)/layout.tsx`·`(admin)/layout.tsx`에서 제공 — 그 밖(`(auth)` 등)에서는 `useMeta()` 호출 불가라 서버 컴포넌트가 `getMetaBundle()`로 받아 prop으로 넘긴다(`app/(auth)/login/page.tsx`).
  - `getMetaBundle`은 `cache: 'no-store'` — 관리자 운영 설정(전략·증권사 `enabled`, 전략 `fields` 허용값·기본값, VR `vrRampDefaults`, `approvalRequired`, `benchmarkEtf`)이 실려 저장 즉시 반영돼야 한다(Next Data Cache는 응답 Cache-Control이 아니라 fetch 옵션만 보고 저장한다).
  - **값 라벨 SSOT**: Client는 `useMeta()`의 `findStrategyType(code)`/`findTicker(code)`/`labelOf(category, code)`를 쓴다. `labelOf('assetClasses'|'markets', code)`처럼 `MetaBundle`의 `EnumMeta[]` 카테고리로 소비한다. `TickerMeta`는 생성 타입 별칭이다(`targetProfitRate`는 `number`).
- **runtime-config**: 앱 화면 소비는 meta로 옮겼다. 남은 것은 관리자 운영 설정 편집 타입(`RuntimeConfig`·`RuntimeFieldSettings` — `features/admin/settings`)뿐이다. 자산 등록 폼의 운용전략 추천 목록은 `RuntimeConfig`가 아니라 유저별 설정이다 — `entities/user`의 `User.strategySuggestions` 참고
- **admin-settings**: 엔티티 디렉토리는 없다 — `features/admin/settings`가 `$api`로 `GET/PUT /api/admin/settings`를 직접 쓴다. 저장은 optimistic update 없이 응답을 캐시에 넣고 성공 후 `router.refresh()`로 레이아웃 meta를 다시 받는다(승인 필수 해제 시 호출부 `onSuccess`가 `invalidateApiPaths`로 관리자 사용자 목록·통계를 `refetchType: 'all'`로 다시 받는다)
- **trade/providers**: `TradeNotificationProvider`는 SSE `/api/trades/stream` 구독용 — 타 도메인 캐시 무효화는 `onTrade` 콜백으로 주입받는다(`widgets/layout/TradeNotificationBridge`)
- **admin**: 관리자 목록(사용자·거래·계좌·감사 로그·오류 로그)은 커서 페이지형이라 캐시가 전량이 아니다 — 커서 훅(`useAdminUsersQuery` 등)만 남기고 키는 `$api` 경로 키 모양이다. 승인·거절·역할 변경·탈퇴는 `$api.useMutation`이고 캐시를 직접 고치지 않는다 — 전역 규칙이 `/api/admin/users` 아래 GET을 다시 받고, `meta.invalidates`가 통계(`/api/admin/dashboard/stats`)를 더한다. 탈퇴는 그 사용자의 계좌·거래도 사라지므로 통계·거래·계좌·로그까지 더한다. 헤더 인원수는 통계 값이다. 오류 로그 일괄 삭제(`useDeleteAdminErrorLogsMutation`)는 건별 DELETE라 `$api.useMutation`이 아니고 `invalidateApiPaths`로 오류 로그 목록을 다시 받는다(받은 행을 다 지우면 남은 페이지에 닿지 못한다). 드롭다운 후보는 소비처가 `$api.useQuery('get', '/api/admin/users', { params: { query: { size: 200 } } })`로 직접 받고, 사용자→계좌→전략 체인도 `/api/admin/users/{userId}/accounts`·`/api/admin/accounts/{accountId}/strategies`를 `enabled`로 직접 쓴다
- **privacy**: 관리자 전용 — 표는 커서 페이지형 `/api/admin/privacy-trade-bases`(`useAdminPrivacyBasesQuery`, 기간은 `range`·`from`/`to`·`sinceYearlyReset` 중 하나, `privacyRangeParams`가 화면 프리셋을 바꾼다 — 'ytd'는 종목별 최근 연초 재설정 이후), 차트·종목 드롭다운은 전량형 `/series`(최근 5년, 소비처가 `$api.useQuery`로 직접). 등록·수정·삭제는 `$api.useMutation`이라 전역 규칙이 `/api/admin/privacy-trade-bases` 아래 목록·시계열을 함께 다시 받는다
- **fcm**: 푸시 등록 경로는 `ensurePushRegistered({ prompt })` 하나(권한 확인→SW→토큰→서버 등록, prompt=false는 이미 허용된 기기만), 끄기는 `unregisterPush`, 허용 여부는 `hasPushPermission` — `Notification.permission` 참조는 `entities/fcm/api/index.ts` 한 곳
- **stats**: `GET /api/stats/summary|equity-curve|cycles` 소비. 응답 타입은 `model/types.ts`에서 생성 스키마 별칭(`Schema<'…'>`)으로 둔다.
  - `equity-curve`와 `cycles`는 선택 전략 타입 필터(`type=INFINITE|PRIVACY|VR`)를 공유하고, `summary`는 전략 유형 비교 목적상 항상 전체 집계를 사용한다.
  - `summary`·`equity-curve`·`housing-benchmark`(PORTFOLIO)는 `currency`로 합산 통화를 받는다(생략 시 USD). 통화 목록 `availableCurrencies`는 요청 통화와 무관해 `useStatsCurrency`가 USD summary에서 읽고, 선택이 없으면 USD가 있으면 USD, 없으면 첫 통화를 쓴다. 통화 무관 무효화는 `invalidateApiPaths(queryClient, ['/api/stats/summary'])`(접두).
  - `cycles`는 추가로 `accountId`·`ticker`(서버 `StrategyTicker` enum — 잘못된 값은 400)·`status`(`ACTIVE|CLOSED`, 생략 시 전체) 필터를 받으며(`StatsCyclesFilters`, 전부 AND), 커서 페이지형이다(`cursor`·`size`, 응답 `{items, nextCursor?, hasMore}`, 서버 정렬 `created_at DESC, id DESC`).
  - `byType[].winRate`/`avgReturnRate`/`avgDurationDays`와 `CyclePerformance`의 `pnl`/`returnRate`/`durationDays`/`endDate`/`endAmount`는 미종료 사이클에서 `null` 가능 — 렌더링 시 null 가드 필수.
- **stats 서버 TTL**: `summary`/`equity-curve`/`housing-benchmark`는 kista-api가 사용자 단위 서버 사이드 5-10분 TTL 캐시(`TtlResultCache`)를 둔다. 체결 시에는 kista-api가 그 사용자 키를 비운다(summary·equity-curve는 SSE 발행 전에, benchmark는 Redis `trade.event` 별도 구독으로). 그 외 mutation으로는 비워지지 않아 `invalidateApiPaths(queryClient, ['/api/stats'])` 직후 refetch해도 서버가 그 TTL만큼 이전 값을 반환할 수 있다 — React Query 캐시 문제로 오진하지 않는다

## 증권사 live API quirk

- **필드명 대조**: 증권사 live 응답은 UI 타입과 필드명이 다를 수 있다 — 새 엔드포인트를 소비할 때 실제 응답과 필드명을 대조하고, 불일치는 `gen:types`로 생성 스키마를 갱신해 맞추고, 수기 변환 층을 두지 않는다(응답 모양을 실제로 바꾸는 변환 — 배열 → Record인 `getPrices`의 `PriceMap` — 만 api 함수에 남긴다)
- **`getPrices` 쿼리 직렬화**: 반복 파라미터만 허용
- **MultiPriceResponse**: 응답 `{ prices: [{ticker, price}] }`를 `PriceMap`으로 정규화해야 함
- **통화 주의**: `positions[].evalAmountUsd`는 USD, `summary.totalAsset`/`totalEvalProfit`은 KRW

## API 날짜 파라미터

- `getStrategyCycleHistory`: `{}` 전달 시 서버 기본값 `30d`
