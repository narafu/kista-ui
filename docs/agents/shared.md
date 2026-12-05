# shared/ — 도메인 무관 공용 자산

도메인 지식 없이 어디서나 사용 가능한 유틸리티. `shared/` 안에서 상위 계층 import는 금지한다. 구성은 `ls shared/`로 확인한다.
캐시 소유권·hydration·mutation 동기화 규범은 `docs/agents/entities.md`를 따른다. router.refresh() 허용 범위·체결 SSE 무효화 대상과 stale time 기준은 아래 참고.

## api

`shared/api/client.ts`의 `$api`(Client Component, Route Handler 경유)·`api`(openapi-fetch 직접 호출)와 `createServerApi(token)`(Server Component 전용, token 필요)이 kista-api를 부른다. 에러 타입과 문구 헬퍼(`ApiError`·`apiMsg`·`apiFieldErrors`·`isServerRestarting` 등)는 `@shared/api/errors`다. 204 응답은 `undefined`로 돌려준다.

- 401이면 RT로 갱신해 재시도하고, **갱신이 거절되면 자동 로그아웃**한다. 로그아웃은 갱신 거절(401)과, 갱신 성공 뒤 재시도도 401일 때뿐이다.
- 401 코드가 `TOKEN_STALE_ROLE`(상태·역할 변경)이고 GET이면 재시도 뒤 `location.reload()`로 proxy가 새 AT 클레임으로 화면을 다시 가르게 한다. 쓰기는 다시 부르지 않는다(성공 토스트·이동이 끊겨 중복 제출 위험).
- 갱신 결과를 알 수 없으면(`/api/auth/refresh`가 401 외 상태이거나 네트워크 실패 — Route Handler는 api의 5xx·408·429·timeout(5초)·연결 실패를 503으로 낸다) 로그아웃하지 않고 503 `ApiError`를 던진다.
- 이유: kista-api는 회전된 RT를 다시 내도 회전 후 1일 안이고 후계가 미사용이면 같은 후계를 돌려주므로(재시도 안전) 응답 유실 뒤 재시도해도 전체 세션 폐기가 나지 않는다.

## date-range

`lib/date-range.ts` — `RangePreset('ytd'|'7d'|'30d'|'90d'|'180d'|'all'|'custom')`, `PRESET_RANGE_CODE`(URL 코드→서버 `range` 코드 표, 변환은 여기 하나), `PeriodQuery`, `resolveRange`/`resolveRangeStrict`(프리셋은 `{ range }`만, custom만 `{ from, to }`), URL 쿼리 파서(`parseRangePreset`), 목록 한 번에 받는 건수 `PAGE_SIZE`(사용자가 고르지 않는다 — 이어 받기는 "더 보기"). 필터 UI(`UrlRangeFilterBar`·`RangeFilterControls`)는 프리셋 라벨을 메타에서 읽어 `entities/meta/ui`에 있다. 목록 필터를 URL에 두는 훅은 `useUrlState`(키 하나)·`useUrlRange(prefix)`(기간+커스텀 날짜, 한 화면에 목록이 여럿이면 prefix로 키를 나눈다)다 — `shared/lib/hooks/use-url-state.ts`. 그 순간만 의미 있는 상태(펼침·선택·열림)는 `useState`. JS 분기는 `shared/lib/breakpoints.ts` 상수를 쓴다(Tailwind `sm`·`lg`·`xl`과 같은 값).

## cache

Next.js persistent cache는 가변 인증 데이터에 사용하지 않는다. 느리게 변하는 reference/public 데이터에만 명시적 TTL/tag로 허용한다.

- `unstable_cache`는 Next.js 16 legacy API다. 신규 `cacheTag`는 `cacheComponents`와 `'use cache'` 도입이 전제다.
- 금지 규칙(`getCached*` 리더, `initialDataUpdatedAt: 0`, entities hook의 `router.refresh()`, `next/cache`의 `unstable_cache`·`cacheTag`)은 `eslint.config.mjs`의 `no-restricted-syntax`·`no-restricted-imports`가 강제한다.

## query

`createQueryClient()`가 React Query 클라이언트 기본값을 중앙 관리한다. 기본 정책: `staleTime=30s`, `gcTime=10m`, `retry=0`, `refetchOnWindowFocus=false`. 기본값은 이 파일에서만 바꾸고(다른 곳에서 `new QueryClient` 생성 금지), 바꿀 때는 이 파일과 테스트를 함께 수정한다. 개별 override는 데이터 성격을 설명하는 주석 또는 테스트가 있어야 한다.

`useCursorInfiniteQuery`는 kista-api 커서 페이지형(`CursorPage<T>` = `{items, nextCursor?, hasMore}`) 목록의 공용 훅이다. 조건이 바뀐 새 키의 첫 응답 전(placeholder)에는 `hasNextPage`를 꺼 이전 조건의 커서로 이어 받지 않고, "더 보기" 실패 안내는 조건이 바뀔 때까지 유지한다. 커서 목록(가계부 거래·사이클 이력·전략 주문·DCA 실행 이력·사이클 성과·관리자 목록)은 이것과 `LoadMoreButton`을 쓴다.

### Stale Time

경로별 `staleTime`은 `shared/api/cachePolicy.ts`의 `STALE_TIMES`(이유 주석 포함)가 정본이다. 기본값은 30초(`createQueryClient`). Next reference cache(persistent)는 데이터별 TTL/tag 필수(위 cache 절).

### router.refresh() 허용 범위

일반 query mutation의 성공 처리에는 사용하지 않는다(캐시 동기화 대신 이동 전 `router.refresh()`를 호출하는 패턴 금지 — refresh는 현재 route만 갱신하고 목적지 Router Cache의 가변 상태를 보장하지 않는다). 현재 허용되는 예외는 다음 셋이다.

- `widgets/pull-to-refresh/PullToRefresh.tsx`: 사용자가 명시적으로 요청한 화면 전체 재동기화다. 특정 mutation의 누락된 캐시 처리를 가리는 수단이 아니라 모바일의 수동 recovery 동작이므로 허용한다.
- `features/admin/settings/ui/AdminSettingsForm.tsx` 저장 성공: 운영 설정은 React Query 캐시가 아니라 레이아웃 Server Component가 받는 meta(`getMetaBundle`)로 소비된다 — 현재 route의 레이아웃을 다시 받아 관리자 화면 meta를 갱신한다(다른 route는 진입할 때 no-store로 새로 받는다).
- 에러 바운더리(`app/**/error.tsx`·`global-error.tsx`)의 "다시 시도" — `unstable_retry`가 내부에서 refresh한다. 이미 깨진 화면의 사용자 요청 복구 동작이고, 네트워크 실패로 RSC payload를 못 받은 오류는 refresh 없이 복구되지 않는다.

#### 체결 SSE는 refresh 없이 무효화만 한다

`entities/trade/providers/TradeNotificationProvider.tsx`는 SSE `trade` 이벤트를 받으면 toast를 띄우고 주입된 `onTrade`를 호출할 뿐 `router.refresh()`를 하지 않는다. 다시 연결될 때(`onResync`)도 같은 무효화 목록을 쓴다. refresh를 함께 호출하면 prefetch 키가 hydrate와 invalidate refetch로 두 번 조회된다.

- **전제**: 체결로 바뀌는 값은 전부 React Query 키로 조회된다. 키 없이 SSR prop으로 렌더되던 체결 민감 값 두 가지는 이관을 마쳤다.
  - `/accounts/[id]`의 예수금·평가금: `GET /api/accounts/{accountId}/portfolio`
  - 전략 수정 폼의 `currentHoldings`·`vr.value`: `StrategyFormPage`가 `GET /api/trading-cycles/{id}` 캐시를 읽는다
- **새 화면 규칙**: 체결 민감 값을 Server Component에서 직접 계산해 prop으로 넘기지 않는다. refresh가 없으므로 체결 후에도 갱신되지 않는다. `createServerApi(token).queryOptions`로 prefetch+hydrate하고, 그 경로를 아래 대상에 포함시킨다.
- **대상·제외 경로**: 무효화는 `widgets/layout/TradeNotificationBridge.tsx`의 `TRADE_DEPENDENT_PATHS`(경로 접두)이고 대상·제외는 `TradeNotificationBridge.test.tsx`가 고정한다. 이유만 남긴다.
  - 전략 단건이 `GET /api/trading-cycles/{id}`라 목록·단건 무효화 순서에 의존하지 않는다.
  - 시드 미리보기·원장 합산·시세·계좌 목록·단건은 대상이 아니다(원장 합산은 전략 mutation이 다시 받는다).
  - housing-comparison은 내 투자 수익률을 포함하므로 대상이다. housing·etf 시장 시계열·regions는 체결과 무관하다 — stats는 `/api/stats` 접두 전체가 아니라 summary·equity-curve·cycles는 접두, housing-benchmark는 정확 경로(`{ exact: true }`)로 무효화한다(`invalidateApiPaths`).
  - 전략 폼 서버 검증은 POST 키(`['post', …]`)라 GET 접두 무효화에 닿지 않는다 — 입력마다 키가 바뀌어 체결 무효화 대상이 아니다.
- **서버 TTL**: summary·equity-curve·housing-comparison의 서버 TTL 캐시는 체결 시 사용자 단위로 비워지므로 재조회가 새 값을 받는다. 정본은 `entities.md` "stats 서버 TTL".
- **브리지에 두는 이유**: 대상이 체결 도메인 밖(전략·주문·통계)이라 `entities/trade`가 아니라 위 계층이 정한다.
- **targeted 무효화를 하지 않는 이유**: payload에 `accountId`·`strategyId`(nullable)가 담기지만, 이를 써서 키를 좁히지 않는다.
  - `invalidateQueries`는 활성 쿼리만 즉시 다시 조회한다. 활성 쿼리는 대부분 체결된 계좌·전략의 것이라, 좁혀도 줄어드는 요청이 거의 없다.
  - 반면 경로 변수·쿼리별 predicate와 null·필드 누락 폴백이 필요해진다. 하나를 빠뜨리면 체결 후에도 값이 갱신되지 않는 버그가 다시 생긴다.
  - 비활성 쿼리의 재조회가 실제 부하로 측정되면 그때 전환한다.

새 예외는 이 문서에 목적과 종료 조건을 먼저 기록해야 한다.

## api-schema

- 요청·응답·enum 타입은 직접 정의하지 말고 `api-schema.ts`의 `Schema<'…'>`(생성 스키마)에서 파생한다. 수기 enum 유니언·`OrderType`·`ExactUnion` 같은 별도 정의를 두지 않는다. 예외: 스펙에 같은 값 집합의 enum 앵커가 없는 것(`Currency` — 스펙 통화 enum은 모두 JPY 포함, `DcaOrderType`은 `Extract`로 부분집합)

## env

`env.ts`의 `getApiBaseUrl()`/`getApiBaseUrlOrNull()`만 쓴다 — `process.env.API_BASE_URL`/`NEXT_PUBLIC_API_BASE_URL` 직접 참조 금지(`app.md` "API URL").

## metadata

탭 제목 접미사 `TITLE_TEMPLATE`는 `shared/lib/metadata.ts`가 SSOT. 규칙은 `docs/agents/copy.md`, 강제는 `eslint.config.mjs`(app 소스의 `| KISTA` 리터럴, 중첩 layout의 문자열 title 금지).

## proxy

`apiProxy`(`app/api/[[...path]]`가 쓰는 단일 프록시)가 `upstream.ts` 표로 허용 메서드·공개 여부·`no-store`를 정하고 인증 토큰을 붙인다. 표는 allowlist다 — 표에 없는 경로는 백엔드로 보내지 않는다.

- 업스트림 연결 실패는 `fetchUpstream`이 502로 바꾼다(직접 fetch 하는 Route Handler도 이것을 쓴다). 모든 upstream fetch는 `cache: 'no-store'`이고, 경로는 브라우저가 보낸 인코딩 그대로 넘긴다. 그래서 백엔드와 해석이 갈릴 수 있는 경로(`;`·`%2F`·`%2E`·`%5C`·`%3B`·`%25`·제어 문자·빈 세그먼트)는 표 매칭 전에 404다 — `/`·`.`가 든 값을 경로에 싣지 않는다.
- 2xx 본문은 JSON만 넘기고(빈 본문은 빈 응답), 그 밖의 타입은 502 `{ error: 'Failed' }`로 숨긴다. SSE는 전용 Route Handler(`trades/stream`)라 여기 오지 않는다.
  - 예외: 표의 `download` 행(가계부 CSV 내보내기 2개)은 업스트림이 `text/csv` + `Content-Disposition: attachment`일 때만 본문을 스트림 그대로 넘기고 `nosniff`를 붙인다. `text()`로 읽으면 서버가 Excel용으로 넣은 UTF-8 BOM이 떨어진다.
- 업스트림 에러는 `relayUpstreamError`가 매핑한다 — 4xx는 JSON body를 그대로 relay, 5xx는 `{ error: 'Failed' }`로 숨긴다.
- **예외: 사용자용 고정 문구 503** — 증권사 장애(`BROKER_UNAVAILABLE`, 모든 메서드)와 엔진 재시작(`ENGINE_RESTARTING`, Caddy `handle_errors`가 싣는다, GET만 — 쓰기에 재시도 문구를 띄우지 않는다)만 `title`/`detail`/`status`/`code`를 골라 relay한다.
- 이유: 다른 503(`Trading Core Unavailable` 등)은 `detail`에 내부 호스트가 담긴 예외 메시지가 올 수 있어 숨긴다. kista-api가 이 code를 바꾸면 UI도 함께 바꾼다(422 자격증명 오류·429 호출 한도는 4xx라 원래 relay됨).

## ui

`shared/ui/`는 도메인 무관 커스텀 UI 컴포넌트 디렉토리다. 이름으로 역할이 자명한 것들(`Spinner`·`CardSkeleton`·`Badge`·`EmptyState`·`stepper/`) 외 비자명 규칙만 기록:

- `Surface` — 섹션 카드 셸은 이것 하나. `size`: `default` `p-4 sm:p-6`(설정·폼) / `compact` `p-4`(목록·차트·요약) / `flush` 여백 없음(표·차트를 가장자리까지, 안쪽 여백은 자식이). 레이아웃(flex·gap·overflow)은 className.
- `SectionTitle` — 구역 제목 `h2`(`text-base font-medium lg:text-lg`), className에는 배치만 넣고 크기·굵기·색을 덮지 않는다. 예외로 손수 둔 제목: 상태색 "위험 구역"(설정·계좌 수정), 계좌 등록 `steps/*`의 마법사 단계 제목, sr-only, ref·id로 포커스·연결하는 제목, 폼 안 하위 구역의 h3
- `IconButton` — 44px 히트영역 아이콘 전용 버튼(`<button>`), `aria-label` 필수 prop. `<Link>` 아이콘 버튼엔 쓰지 않고 `shared/ui/iconButtonStyles.ts`(Fast Refresh 위해 컴포넌트 파일과 분리)의 `ICON_LINK_GHOST_CLASS` 완성 클래스 문자열을 그대로 재사용한다(손으로 이어 붙이면 스타일이 드리프트한다)
- `InputWithUnit`(`InputUnitSuffix.tsx`) — 공용 `Input` 오른쪽에 단위 span만 덧붙이는 래퍼. input에 `pr-8`·`aria-describedby={unitId}`는 호출부가 직접 단다. 자체 상자를 그리는 `AmountInput`과 구분: 공용 Input 스타일을 유지해야 하는 폼(가계부 콤마 금액 등)에서만 쓴다
- `AmountInput` — 우측 정렬 숫자 입력 + 단위 상자(값 `number | null`, 입력 중 문자열 버퍼 유지). 소수 자릿수는 `currency`(`CURRENCY_SCALE`에서 결정) 또는 `maxDecimals`(퍼센트·수량) 중 하나만 준다 — 둘을 함께 주면 타입 오류. 단위를 보이지 않으려면 `unit=""`. `type="number"` 스피너·`min` 제약이 필요한 폼(`CategoryFormDialog`·`DcaConditionsSection` 기준값·`PrivacyBaseFormDialog`·`PrivacyOrderFields`)은 공용 `Input`을 그대로 쓴다
- `form/useAppForm` + `form/FormField` + `FormActions` — 폼 구현 하나(react-hook-form + zod).
  - `useAppForm`: zod 검증(형식만 — 서버 한도·교차 규칙은 넣지 않는다), 제출 → 기존 mutation hook의 `mutate`, 진행 상태(`mutation.isPending`), 성공 토스트(`successMessage`, hook이 이미 띄우면 생략)와 `onDone`을 맡는다. 생성·수정은 호출부가 mode로 hook 하나를 골라 `mutation`에 넘긴다.
  - 실패 토스트는 `$api.useMutation`이면 전역 `MutationCache`가, 아직 옮기지 않은 도메인은 hook의 `onError`가 띄운다(여기서 또 띄우지 않는다). 서버 필드 거절 400은 `detail`이 요약 문장이고 필드 문장은 `fieldErrors[{field, detail}]`에만 있다 — 토스트는 요약 `detail`만 띄운다.
  - `useAppForm`은 `field`(`[0]`→`.0`)가 등록된 필드면 그 칸에 붙여 첫 칸으로 포커스하고, 아니면(field null·요청 바디에만 있는 이름) `root.server`로 모아 `FormActions`(쓰지 않는 폼은 `form/FormServerError`)가 버튼 위 한 줄로 그린다. 폼마다 이름 대응표를 두지 않는다. `useAppForm` 밖에서 폼 안에 실패를 보일 때는 `apiInlineMsg`(필드 문장 우선, 없으면 `detail`)·`apiFieldMsg`를 쓰고 토스트에는 쓰지 않는다.
  - 칸을 `FormField` 밖에서 그리는 폼(props 입력 컴포넌트·연동 setter)은 `form/useFieldRef(control, name)`로 이름을 마운트하고 ref를 입력에 넘긴다 — 서버 400이 그 칸에 붙고 포커스가 간다(전략 등록·VR 재설정).
  - `FormField`가 Label·필수 `*`(label 밖, `aria-required`)·힌트·오류 문구와 `aria-describedby`/`aria-invalid`를 조립하고, `FormActions form={form}`의 제출 중 문구는 `{label} 중…`이다.
  - 제출 버튼은 진행 중과 `locked`(월 마감·기간 밖 날짜처럼 무엇을 입력해도 제출할 수 없는 서버 상태)일 때만 비활성이다. 잠금이면 `<form onSubmit={(e) => (locked ? e.preventDefault() : form.submit(e))}>`로 Enter 제출도 막고 이유 문장을 폼에 보인다. 빈 값·형식 오류는 비활성이 아니라 제출 시 zod 필드 오류다.
  - `onInvalid`(zod가 제출을 거절했을 때 호출)와 `schema`·`mutation`·`toPayload`·`successMessage`·`onDone` 밖의 옵션(`values`, `resetOptions` 등)은 `useForm`에 그대로 넘긴다. 제출 전 확인 단계가 있으면 `<form onSubmit={form.handleSubmit(열기)}>` 후 확인 버튼에서 `form.submit()`
- `undoableDelete` — 서버가 복구(`…/{id}/restore`)를 주는 삭제는 확인 없이 바로 지우고 성공 토스트에 "실행 취소"를 단다(`deleteWithUndo(remove, restore, variables, 메시지)`, 다건은 `toastUndoableDelete(메시지, 복구 함수, 'success'|'warning')` — 부분 실패도 지운 건은 되돌린다). 두 mutation은 행이 아니라 목록·매니저에 둔다(토스트가 행보다 오래 산다). 복구 거절 토스트는 전역 `MutationCache`가 띄운다. 연타는 `ShareableRowActions`의 `deletePending`으로 막는다
- `CsvExportLink` + `csvExportHref` — 서버 CSV 다운로드. 링크 모양(`<a href download>`)이지만 클릭은 `fetchWithSession`으로 받아 성공만 blob으로 저장하고 실패는 서버 detail 토스트다(링크를 그대로 따라가면 만료 AT의 401·거절이 JSON 파일로 저장된다). 목록 조회에 넘긴 쿼리 객체를 그대로 `csvExportHref`에 넣어 목록과 파일의 조건이 갈리지 않게 한다. 금액 감추기를 켠 사용자에게 파일 금액이 원값이라는 한 줄을 보인다
- `ConfirmDialog` — 모든 확인 다이얼로그의 틀(`AlertDialog` 직접 조립 금지). 안에 입력·선택이 있는 화면(`CloseStrategyDialog`)은 틀에 안 담겨 `AlertDialog`를 직접 쓴다.
  - 방식 둘: `onConfirm`+`pending`(폼 안 확인 단계 등 호출부가 제출·닫기를 다룰 때)과 `mutation`+`variables`(버튼 하나로 끝나는 확인 — 진행 표시, 성공 후 닫기). 실패 토스트는 전역 `MutationCache`(`$api`) 또는 hook의 `onError`가 띄우므로 안에서 또 띄우지 않고, 성공 토스트는 `onSuccess`.
  - `destructive` 기본 true(삭제·탈퇴·연결 해제), 승인·변경처럼 아닌 경우만 false. 진행 문구 기본은 `confirmLabel + " 중…"`이고 다른 문구는 `pendingLabel`.
  - 닫힌 뒤·다시 연 뒤 도착한 이전 회차의 성공은 새 다이얼로그를 닫지 못한다(회차 가드). 닫히는 애니메이션 중에는 확인 버튼이 잠긴다.
  - 열기 버튼은 `trigger={<button aria-disabled onClick={blockTriggerWhile(처리중)}>}`로 넘긴다(포커스 복귀·`aria-expanded`는 Base UI 트리거가 맡고, 처리 중 열기만 막는다). 성공 뒤 이동하는 화면은 호출부가 `leaving` 상태를 `pending`과 트리거 차단에 합친다(`EditAccountForm`, `DeleteAccountButton`).
- `data-list/DataList` + `useDataListSort` — 컬럼 정의 하나로 lg 이상 표와 lg 미만 카드, 로딩·실패·빈 상태, 날짜 그룹(`groupBy`), 더 보기(`loadMore`, 마크업은 같은 디렉토리의 `LoadMoreButton`이고 가계부 거래 목록도 이것을 쓴다)를 그린다. 모바일 카드는 컬럼의 `mobile` 역할(`title`·`titleBadge`·`badge`·기본 라벨-값·`hidden`, 날짜 그룹 카드는 라벨과 값을 한 줄에 둔다)으로 정해지고 카드 마크업을 따로 쓰는 탈출구는 없다. `isError`에는 호출부나 훅이 계산한 `isError && !data`를 넘긴다. 정렬 상태는 `useDataListSort`로 꺼내 `MobileSortControl`과 공유한다. 필터·각주는 DataList 밖에 둔다
- `AsyncSection` + `asyncFallback` — 한 구역의 로딩·실패·빈 상태 판정의 단일 구현이고 `DataList`도 이것을 쓴다. `isError`는 데이터가 없을 때만 실패로 그린다. 로딩 프리셋은 `text`·`chart`이고, 카드 안에서 자리를 유지할 때 `fallbackClassName`에 높이를 준다(실패 표시의 자체 테두리가 빠진다). 제목은 받지 않는다(호출부가 `SectionTitle`을 둔다)
- `Amount` — 사용자 자신의 금액(예수금·평가금·손익·원금·시드·VR V/pool·적립·인출액)은 이것으로 그린다. 계정 설정의 "금액 감추기"(`features/settings/hide-amounts`, localStorage)가 켜져 있으면 숫자를 ●로 가리고, 가린 값을 누르면 그 값만 보인다. 주당 가격(평단가·주문가·기준가)·시장 시세·퍼센트·백테스트 결과는 가리지 않는다.
  - 링크·버튼 안과 차트 툴팁에서는 `revealable={false}`(버튼 중첩 불가, 툴팁은 포인터가 떠나면 사라짐).
  - `Amount`가 그리지 못하는 축약 표기·`title` 문자열(주간 캘린더 체결 배지)만 `useAmountHiddenPreference().masked` + `maskAmount`로 가린다.
  - 서버 렌더·hydration 첫 렌더는 설정을 읽기 전이라 가린 채 그린다(실제 금액이 HTML·첫 화면에 나오지 않게). 설정이 꺼진 사용자도 첫 페인트에 ●가 잠깐 보인다.
- `RevealableValue` — 계좌번호처럼 서버가 가려 준 값의 값별 보기 토글. 금액이 아니라 전역 설정과 무관하다(설정 기본값이 꺼짐이라 금액 설정에 묶으면 계좌번호가 드러난다).
- `chart/` — recharts를 import하는 곳은 이 폴더뿐이다(틀에 담기지 않는 `PrivacyBaseChartInner` 3패널·`FearGreedGauge` 게이지 제외). `ChartFrame`이 크기 프리셋(`sm`·`md`·`lg`·`fill`)·그리드·축·툴팁·범례 기본값을 갖고 차트 파일에는 계열(`Line`·`Area`·`Bar`, `@shared/ui/chart`에서 재수출)만 남긴다. 차트 하나를 위한 prop은 넣지 않고 `xAxis`·`yAxis`·`tooltip` 덮어쓰기로 푼다. 지연 로딩되는 차트는 `dynamic()` 안쪽 파일만 이 폴더를 import한다. 구역의 로딩·실패·빈 상태는 `AsyncSection`.
- `skeletons` — 라우트 `loading.tsx`가 `export { X as default } from '@shared/ui/skeletons'` 한 줄로 쓰는 화면 골격
- `TableHeadCell` — 테이블 헤더 셀 공통 스타일 (`<th>` 래퍼). 데이터 셀은 `TableDataCell`(`<td>` 래퍼)과 짝을 이루며 둘 다 기본 정렬이 `text-center`다 — 새 테이블은 이 둘을 함께 써서 헤더·데이터 정렬 드리프트를 피한다
- `SortableHeadCell` + `MobileSortControl` + `useTableSort`(`shared/lib/hooks`) — 표 정렬 세트. 데스크탑 헤더는 `SortableHeadCell`, lg 미만 카드 목록은 `MobileSortControl`(정렬 기준 Select + 방향 버튼)을 목록 위에 두고 같은 `useTableSort` 상태를 공유한다. 정렬은 페이지네이션 이전 전량 배열에 적용하고 값 없는 행(null)은 방향과 무관하게 맨 아래에 둔다. 현재 페이지만 클라이언트 정렬하는 표와 날짜 그룹 표에는 쓰지 않는다. 서버가 정렬하는 커서 목록(가계부 거래)은 헤더가 서버 sort를 바꾼다. 정렬 안 된 기본 순서가 필요하면 헤더에 없는 `'default'` 키를 초기값으로 쓴다(`useDataListSort`는 처음부터 응답 순서다)
- `SelectionCard` — `selected`를 `aria-pressed`와 테마 대응 외곽선·틴트로 표현하는 선택 버튼. 크기·용도 무관하게 항상 테두리만으로 선택을 표시한다(체크 배지 prop 없음 — 시각적으로 과하다는 사용자 피드백)
- `SectionError` — 섹션 단위 조회 실패 표시. 여러 widget(`stats-overview`·`benchmark-comparison`·`asset-*`·`cycle-history` 등)이 공유해 cross-widget import를 피하려 `shared/ui`에 둔다(`widgets.md` 화이트리스트 참고). mutation에는 쓰지 않는다.
  - "다시 시도" 버튼은 마운트된(active) 쿼리 중 error 상태인 것만 `refetchQueries`로 다시 조회한다 — 호출부가 refetch를 넘기지 않으므로 React Query 밖의 실패(서버 prop 등)에 쓰면 버튼이 아무것도 하지 않는다.
  - `error`로 이 구역의 조회 오류를 넘기면 502·503(서버 `detail` 없음)일 때 넘긴 문구 대신 서버 재시작 안내를, `ENGINE_RESTARTING`이면 서버 `detail`을 보인다. 문구 색은 실패면 `text-status-error`, 재시작 안내면 `text-muted-foreground`(곧 풀리는 상태).
- `YearMonthSelect` — `value`(`YYYY-MM`)를 받는 월 그리드 팝오버(네이티브 `<input type="month">` 데스크탑 사파리 미지원 대체). 이동 범위 기본은 `minYear`/`maxYear` 미지정 시 `today` 기준 15년 전 ~ 올해이며, 현재 선택 연도가 그 밖이면 하한/상한이 그 연도까지 넓어진다(선택값이 화살표로 도달 불가한 상태를 만들지 않는다). 미래 월 선택이 필요하면 `maxYear`를 넘긴다(`finance-bulk-register` 대상 월: `currentYear + 1`). 월 단위 교차 제약(from ≤ to 등)은 연 단위만 지원하므로 소비자가 `onValueChange`에서 clamp한다(`benchmark-comparison/BenchmarkFilterBar` 커스텀 기간 참고).
- `SegmentedToggle` — `aria-pressed` 버튼 그룹 세그먼트 토글(`role="group"`, `aria-label` 필수). 모드·기간·필터 선택용 공용 컴포넌트라 위젯마다 `ModeButton`류를 다시 만들지 않는다. 균등 분할은 `className="grid grid-cols-N"`, 버튼 크기 조정은 `itemClassName`. "선택 없음(undefined)"은 센티널 값으로 매핑한다(`stats-overview/StrategyTypeFilterToggle` 참고).
- `SegmentedTabs` — 같은 화면 안에서 내용 패널을 바꾸는 탭(Base UI `Tabs` 래핑, `tablist`/`tab`/`tabpanel`). Tab 정지점 1개 + 화살표 이동(`activateOnFocus`로 즉시 전환), 비활성 패널은 언마운트. 예: `account-detail` 모바일 탭(데스크탑은 두 패널 동시 표시)
- `SectionTabBar` — 라우트 이동 탭(`<nav aria-label>` + `Link` `aria-current="page"`). 페이지가 바뀌는 링크라 WAI-ARIA tabs가 아니다.
- 세 컴포넌트는 의미(값 선택 / 내용 전환 / 라우트 이동)로 고르고, 세그먼트 시각(테두리 컨테이너·`--brand-fg-soft` 활성)은 `segmentedStyles.ts` 상수를 공유한다 — 활성·비활성 클래스를 손으로 다시 쓰지 않는다
- `YearSelect` — `value`(연도 `number`)를 받는 연도 그리드 팝오버. `YearMonthSelect`와 같은 시각 언어의 연 단위 버전(월 그리드 대신 3열 연도 그리드, 페이징 화살표 없음). 범위 규칙은 `YearMonthSelect`와 동일(`minYear`/`maxYear` 미지정 시 `today` 기준 15개년, 선택값 밖이면 확장).

shadcn 자동생성 컴포넌트는 `components/ui/`에 두고 `npx shadcn@latest add <component> --yes`로만 추가한다. 단 `button-variants.ts`(버튼 스타일 SSOT, `button.tsx`가 import)는 커스텀 variant(`brand`/`brand-soft`)·size(`form`/`cta`)가 들어 있어 `button`을 다시 add하면 덮어쓰인다 — 재생성 시 수동 병합한다. `dialog.tsx`도 닫기 버튼 sr-only 문구를 한글("닫기")로 바꿔 두었으니 `dialog`를 다시 add하면 같은 수정을 다시 적용한다.

## 선택형 카드 · CTA 버튼 위계

- **선택형 카드**: 전략 등록·수정 섹션, 알림 수단, 테마 선택, 백테스트 폼은 전부 `@shared/ui/selection-card`의 `SelectionCard`를 사용한다(선택 표시 규칙은 위 `SelectionCard` 항목)
- **CTA 버튼 위계**: 버튼 스타일 SSOT는 `components/ui/button-variants.ts`의 `buttonVariants`다(`Button`도 이걸 import — 화면마다 색·높이·radius를 직접 지정하지 않는다).
  - `variant: 'brand'`(로즈골드 그라데이션): "화면(탭)당 유일한 최상위 등록/실행 진입점"에만 쓴다(자산/거래/계좌/전략 등록). gradient를 남발하면 CTA 위계가 무너진다. PageHeader 우측 헤더 CTA는 `size: 'cta'`(h-8·text-xs)와 함께 쓴다
  - `variant: 'brand-soft'`(로즈 틴트): 설정 화면 CRUD 관리 리스트의 "항목 추가"류(카테고리 추가, 재무계좌 추가, 초대 코드 발급, 예산 추가 등) 2단계 CTA, `size: 'sm'`과 함께 쓴다 — 한 화면에 여러 개가 동시에 존재할 수 있어 gradient 대신 이 단계로 낮춘다. 기간 필터 "적용"처럼 브랜드 톤 보조 액션도 이 variant
  - 폼 제출 버튼은 `default`(primary). 폼 하단 제출/취소 행은 `shared/ui/FormActions`를 쓰고, 그 밖의 단독 주요 버튼(위저드 이전/다음, 재신청 등)도 `size: 'form'`(h-12)으로 높이를 맞춘다. 예외: Input 옆 인라인 버튼은 Input 높이에 맞춘다(`AcceptInvitationForm` h-11)
  - 삭제·탈퇴·연결 해제 등 파괴적 동작의 텍스트 트리거 버튼은 `variant: 'destructive'`(연한 빨강 틴트)로 통일한다 — outline+빨간 글씨·ghost+빨간 글씨·텍스트 링크를 섞지 않는다. 확인 다이얼로그의 최종 버튼(`AlertDialogAction`)도 `destructive`. 행 안의 아이콘 전용 삭제 버튼은 `IconButton` 규칙을 따른다
  - 위계를 한 단계 더 낮추는 예외(outline 등)는 해당 파일에 근거를 주석으로 남긴다
