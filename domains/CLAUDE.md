# domains/ — 도메인 공통 규칙과 작은 도메인 quirk

도메인 사이 import 순서는 `docs/agents/architecture.md` "범위 구조". 계좌·전략·가계부 quirk는 각 도메인 `CLAUDE.md`에 있다.

## 타입·hook·캐시

- **요청·응답·enum 타입은 `shared/lib/api-schema.ts`의 `Schema<'…'>`에서 파생한다**: 수기 enum 유니언·별도 재선언을 두지 않는다. 예외는 스펙 enum의 부분집합(`DcaOrderType`은 `Extract`).
- 모든 도메인이 `$api` 경로 키다. query·mutation hook을 두지 않는다 — 소비처가 `$api.useQuery`·`$api.useMutation`을 직접 쓰고, 무효화·실패 토스트는 전역 `MutationCache`(`shared/api/cachePolicy.ts`)가 한다.
  - 남기는 hook은 실제 로직이 있는 것뿐이다: 커서 무한목록, 낙관적 갱신(`useUpdateNotificationPrefMutation`), 요청 파라미터 정리(`useBenchmarkComparisonQuery`, 가계부 집계), 여러 요청을 묶는 것(벌크 삭제·그 실행 취소, 오류 로그 일괄 삭제), 행별 진행 상태를 두는 것(가계부 공유 전환 `useShareToggle`), 소비처가 여럿인 참조 조회(`useMonthlyHolidaysQuery`·`useMarketSessionQuery`), `select`가 있는 조회(`useAccountsQuery` 모의계좌 정렬, `useAccountPricesQuery`, `useDailyTradesRangeQuery`), 캐시를 직접 고치는 계좌·전략 mutation.
  - 남긴 mutation hook도 `$api.useMutation`이라 실패 토스트는 전역이다(호출부 `onError` 금지는 `ui.md`). 서버 prefetch는 `createServerApi(token).queryOptions(…)`로 같은 키를 만든다.
- **가변 SSR 데이터**: 요청별 QueryClient에서 prefetch/dehydrate한다. Server Component prop을 query의 canonical `initialData`로 쓰지 않는다.
- **삭제 후 캐시 정리**: list는 `setQueryData`로 항목을 빼고 삭제 identifier의 detail/live key만 `removeQueries`한다. 도메인 루트 전체 삭제(경로가 `/api/accounts`로 시작하는 predicate 같은 것)는 금지한다.
- **partial/empty authoritative cache를 만들지 않는다**: list cache가 없을 때 mutation 응답 한 건으로 `undefined -> [saved]`·`undefined -> []`를 만들지 않는다. canonical list query를 `fetchQuery`로 await해 전체 목록을 받는다(`domains/account/CLAUDE.md` 생성·삭제 패턴).

## 증권사 live API

- **필드명 대조**: live 응답은 UI 타입과 필드명이 다를 수 있다. 새 엔드포인트를 쓰면 실제 응답과 대조하고, 불일치는 `gen:types`로 생성 스키마를 갱신해 맞춘다. 수기 변환 층을 두지 않는다(응답 모양을 실제로 바꾸는 `getPrices`의 배열 → `PriceMap`만 api 함수에 남긴다).
- `getPrices` 쿼리 직렬화는 반복 파라미터만 허용한다.
- **통화**: `positions[].evalAmountUsd`는 USD, `summary.totalAsset`/`totalEvalProfit`은 KRW다.

## meta

- `MetaProvider`는 `(main)/layout.tsx`·`(admin)/layout.tsx`에서 제공한다. 그 밖(`(auth)` 등)은 `useMeta()`를 못 써 서버 컴포넌트가 `getMetaBundle()`로 받아 prop으로 넘긴다(`app/(auth)/login/page.tsx`).
- `getMetaBundle`은 `cache: 'no-store'`다. 관리자 운영 설정(전략·증권사 `enabled`, 전략 `fields` 허용값·기본값, `vrRampDefaults`, `approvalRequired`, `benchmarkEtf`)이 실려 저장 즉시 반영돼야 한다(Next Data Cache는 응답 Cache-Control이 아니라 fetch 옵션만 본다).
- **값 라벨 SSOT**: Client는 `useMeta()`의 `findStrategyType(code)`/`findTicker(code)`/`labelOf(category, code)`를 쓴다(`labelOf('assetClasses'|'markets', code)`처럼 `EnumMeta[]` 카테고리). `TickerMeta`는 생성 타입 별칭이다(`targetProfitRate`는 `number`).

## user

- **fcm**: 푸시 등록은 `ensurePushRegistered({ prompt })` 하나(권한 확인→SW→토큰→서버 등록, prompt=false는 이미 허용된 기기만 — 차단은 `denied`, 미결정은 `needs-prompt`), 실패 문구는 `pushFailureMessage`(미지원이면 iOS 홈 화면 앱 안내로 갈린다), 알림 수단에서 푸시를 뺄 때는 `releaseDeviceIfUnused`(기기 등록 하나를 개인·관리자 알림이 함께 써서 새 `/api/auth/me`의 `pushEnabled`가 false일 때만 해지), 로그아웃은 `unregisterPush`, 허용 여부는 `hasPushPermission`. `Notification.permission`은 `domains/user/fcm/api/index.ts` 한 곳에서만 읽는다.
- **reapply**: `/api/auth/approval-requests`를 POST한 뒤 `refreshSession()`으로 AT를 갱신한다(상태 클레임이 바뀐다).
- **telegram-connect**: 승인 대기 화면(`PendingTelegramConnect`)과 설정 화면(`TelegramSection`)이 폼(`TelegramConnectForm`·`useTelegramConnectForm`)과 해제 버튼(`TelegramDisconnectButton`)을 함께 쓴다. 요청을 뺀 조각(`TelegramPanel`·`useTelegramForm`·`DisconnectTelegramDialog`, 수단 카드 `notification-channel/ChannelPicker`)은 관리자 알림도 쓴다.

## market

- **휴장일**(`/api/market/holidays`): staleTime 24시간(`STALE_TIMES`), `useMonthlyHolidaysQuery(year, month)`가 소비한다.
  - public 엔드포인트라 로그인 여부와 무관하게 토큰을 붙이지 않는다(사용자와 무관한 조회에 필요 없는 토큰을 보내지 않는다). `createServerApi`가 프록시 표의 public 행에는 토큰을 붙이지 않는다.
  - `app/(main)/dashboard/page.tsx`가 `prefetchQuery(...).catch(() => undefined)`로 SSR prefetch한다. 기본 `shouldDehydrateQuery`가 성공만 직렬화하므로 실패는 클라이언트가 즉시 다시 받는다 — 실패를 빈 달로 24시간 hydrate하지 않기 위해서다.

## stats

- `GET /api/stats/summary|equity-curve|cycles`를 쓴다. 응답 타입은 `model/types.ts`에서 생성 스키마 별칭(`Schema<'…'>`)으로 둔다.
  - `equity-curve`·`cycles`는 전략 타입 필터(`type=INFINITE|PRIVACY|VR`)를 공유하고, `summary`는 전략 유형 비교 목적상 항상 전체 집계다.
  - `summary`·`equity-curve`·`housing-benchmark`(PORTFOLIO)는 `currency`로 합산 통화를 받는다(생략 시 USD). 통화 목록 `availableCurrencies`는 요청 통화와 무관해 `useStatsCurrency`가 USD summary에서 읽는다. 선택이 없으면 USD, 없으면 첫 통화다. 통화 무관 무효화는 `invalidateApiPaths(queryClient, ['/api/stats/summary'])`(접두).
  - `cycles`는 `accountId`·`ticker`(서버 enum — 잘못된 값은 400)·`status`(`ACTIVE|CLOSED`) 필터(`StatsCyclesFilters`, 전부 AND)를 받는 커서 페이지형이다(서버 정렬 `created_at DESC, id DESC`).
  - 미종료 사이클은 `byType[].winRate`/`avgReturnRate`/`avgDurationDays`와 `pnl`/`returnRate`/`durationDays`/`endDate`/`endAmount`가 `null`일 수 있다 — 렌더할 때 null 가드 필수.
- **서버 TTL**: `summary`/`equity-curve`/`housing-benchmark`는 kista-api가 사용자 단위 5-10분 TTL 캐시를 둔다. `summary`/`equity-curve`는 체결·투자금 변경 때 kista-api가 그 키를 비우지만 `housing-benchmark`는 비우지 않고 TTL(10분)로만 바뀐다. 그래서 `invalidateApiPaths(queryClient, ['/api/stats'])` 직후 다시 받아도 이전 값이 올 수 있다 — React Query 캐시 문제로 오진하지 않는다.

## admin

- **목록**(사용자·거래·계좌·감사 로그·오류 로그)은 커서 페이지형이라 캐시가 전량이 아니다. 커서 훅(`useAdminUsersQuery` 등)만 남기고 키는 `$api` 경로 키 모양이다.
  - 승인·거절·역할 변경·탈퇴는 `$api.useMutation`이고 캐시를 직접 고치지 않는다. 전역 규칙이 `/api/admin/users` 아래 GET을 다시 받고 `meta.invalidates`가 통계를 더한다. 탈퇴는 그 사용자의 계좌·거래도 사라져 통계·거래·계좌·로그까지 더한다.
  - 오류 로그 일괄 삭제(`useDeleteAdminErrorLogsMutation`)는 건별 DELETE라 `invalidateApiPaths`로 목록을 다시 받는다(받은 행을 다 지우면 남은 페이지에 닿지 못한다).
  - 사용자 드롭다운 후보는 `useAdminUserOptions(selectedId)`(첫 200명 + URL로 들어온 후보 밖 id). 사용자→계좌→전략 체인은 `/api/admin/users/{userId}/accounts` 하나를 `enabled`로 쓴다 — 계좌 응답이 계좌별 전략을 함께 줘서 전략 목록을 따로 받지 않는다. 전략 상태 변경은 `/api/admin/users`·거래·로그를 함께 무효화한다.
- **privacy**: 표는 커서 페이지형 `/api/admin/privacy-trade-bases`(`useAdminPrivacyBasesQuery`, 기간은 `range`·`from`/`to`·`sinceYearlyReset` 중 하나, 화면 프리셋은 `privacyRangeParams`가 바꾼다 — 'ytd'는 종목별 최근 연초 재설정 이후). 차트·종목 드롭다운은 전량형 `/series`(최근 5년). 등록·수정·삭제는 전역 규칙이 목록·시계열을 함께 다시 받는다.
- **관리자 알림**(`domains/admin/notification`): 로그인한 관리자 자신의 설정이다. 운영 설정 폼의 저장과 별개로 바로 저장하고, 봇을 연결·해제하면 서버가 수단까지 바꾼다(ui가 수단을 따로 PATCH하지 않는다). 수단을 바꾸면 `/api/auth/me`도 다시 받는다.
- **운영 설정**(`domains/admin/settings`): `$api`로 `GET/PUT /api/admin/settings`를 쓴다. 편집 타입(`RuntimeConfig`·`RuntimeFieldSettings`)은 `model/runtimeSettings.ts`다. 자산 등록 폼의 운용전략 추천 목록은 여기가 아니라 유저별 설정이다(`User.strategySuggestions`, `domains/finance/manage-strategy-suggestions`).
  - 저장은 optimistic update 없이 응답을 캐시에 넣고 `router.refresh()`로 레이아웃 meta를 다시 받는다. 승인 필수 해제 시 호출부 `onSuccess`가 `invalidateApiPaths`로 관리자 사용자 목록·통계를 `refetchType: 'all'`로 다시 받는다.
  - 폼은 `useAppForm`(`defaultValues: 서버값`)이다 — 편집 전에는 새 서버값을 따라가고(캐시의 옛 값으로 열린 뒤 재조회가 도착하는 경우), 편집을 시작하면 따라가지 않는다. 저장에 성공하면 저장 응답으로 `reset`한다. 저장이 끝날 때까지는 `inert`로 편집을 잠근다(Base UI 스위치·체크박스·라디오는 `fieldset disabled`로 잠기지 않는다). 변경 취소는 마지막 서버값으로 되돌린다. PUT은 설정 전체를 보내므로 편집 중 다른 곳에서 저장한 값은 덮어쓴다. 저장 전 검증: 전략 필드·ETF 벤치마크의 빈 허용값, 기본값 포함 여부, 고정 필드 단일값, VR 고정 `HOLD` 정책. 분할 수·주기는 1 이상의 정수, 밴드 폭은 양수만 추가한다(서버도 정수 칸 소수를 400으로 거절한다). 서버의 칸별 거절은 `fieldErrors`(`strategies[VR].fields.bandWidth` 같은 맵 키 경로)로 와 `serverFieldErrors`가 RHF 이름으로 바꿔 그 칸에 붙인다 — 접힌 전략의 칸은 마운트되지 않아 폼 아래 한 줄로 보인다. 증권사 토글은 모의계좌를 맨 뒤에 둔다.
  - 전략별 필드는 각 전략 토글 아래(`StrategyBlock`)에 둔다. 꺼진 전략은 값 요약 한 줄로 접되 펼쳐 미리 맞출 수 있고, 토글하면 수동 펼침을 되돌리며, 저장 시도 후 오류가 있는 전략은 강제로 펼친다(보이지 않는 오류로 저장만 막히지 않게). 끈 전략의 값도 그대로 저장된다.
  - 저장 후 효과(runtime config, 승인 비활성화 시 사용자·통계 재조회)는 hook-level success로 주입하고 모두 await한다 — 완료 전까지 pending을 유지하고 재조회 오류는 mutation 오류로 전달된다. per-call `mutate(..., { onSuccess })`에 async 필수 효과를 두지 않는다.
  - 종목 고정 여부는 메타 `strategyTypes[].tickerFixed`(서버 capability)가 정한다. 종목·ETF 칸은 메타(전략별 `availableTickers`·`etfBenchmarkSymbols`)의 지원 종목을 전부 나열해 허용 체크박스·기본값 라디오로 고른다 — UI에 종목 목록을 하드코딩하지 않는다. 지원 중단 종목은 kista-api가 설정을 읽을 때 걸러내 허용값에 오지 않는다(기본값이 빠지면 남은 첫 허용값). 지원 목록이 비면(낡은 메타) 직접 입력으로 돌아간다.

@../docs/agents/ui.md
