## 화면 공통 규칙 — 카피·접근성·폼·서버 상태·공용 UI

도구(lint·프리미티브·전역 처리)가 잡지 못하는 것만 적는다. 실제로 발견된 드리프트만 규칙화한다 — 새 규칙은 실제 사례를 근거로 남긴다.

### 카피(한국어 UI 문구)

- **종결 패턴은 역할별로 고정한다**: 전체 합니다체로 통일하고 해요체("~해요", "~드려요")는 쓰지 않는다.
  - 카드·리스트·토글 항목의 짧은 설명은 명사구로 끝내고 마침표를 붙이지 않는다(예: "하루 매매 결과 요약").
  - 섹션 부제·다이얼로그 설명·경고문 같은 완전한 문장은 "~습니다."로 끝내고 마침표를 붙인다.
  - 화면 안에 내용 대신 표시되는 에러·빈 상태 문구(`SectionError`·`EmptyState` message, 차트 자리의 "~불러오지 못했습니다"·"표시할 ~가 없습니다")도 완전한 문장이라 마침표를 붙인다 — 같은 화면의 빈 상태 문구와 섞여 보이지 않게 맞춘다.
  - 사용자에게 행동을 요청·안내하는 문장은 UI 관행대로 "~하세요."/"~해주세요."를 쓰되 역할로 나눈다. 입력 안내·검증 오류·다음 행동 안내는 "~하세요."(예: "별칭을 입력하세요."), 시스템 실패 뒤 재시도·재확인 요청은 "~해주세요."(예: "잠시 후 다시 시도해주세요.").
- **토스트**: 호출부 인라인 토스트는 한 문장이면 마침표를 붙이지 않고(예: `'계좌를 추가했습니다'`), 두 문장 이상일 때만 문장마다 붙인다(예: `'복사에 실패했습니다. 코드를 직접 선택해 복사해주세요.'`).
  - 성공 토스트는 능동 "~했습니다"에 마침표 없이 쓴다(`successMessage` 포함). `$api` mutation의 실패 토스트 문구는 전역 `MutationCache`가 서버 `detail`로 띄운다.
- **같은 사실을 두 곳 이상에서 설명할 때 열거 방식을 맞춘다**: 쉼표 나열과 가운뎃점(·) 나열을 같은 대상에 섞지 않고 항목 구성(개수·단어)도 일치시킨다 — 다이얼로그 설명과 보조 캡션이 같은 삭제 대상을 다르게 나열한 적이 있다. 한 파일 안이면 상수 하나를 함께 쓴다(`DeleteAccountButton`의 `DELETED_DATA`).
- **같은 개념·행위는 한 플로우 안에서 하나의 용어로 통일한다**: "등록/추가", "재요청/재신청" 같은 동의어가 한 폼의 트리거 버튼·다이얼로그 제목·성공 토스트에서 다르게 쓰이기 쉽다 — 폼을 만들거나 고칠 때 세 곳의 동사가 일치하는지 확인한다.
  - 코드에 "의도적으로 다름" 주석이 있으면 통일하지 않고, 그 경계 안의 진짜 자기모순(관리자 화면 안에서 자기 버튼과 다른 단어)만 고친다. 새 분리가 필요하면 이유를 주석으로 남긴다.
- **새 카피를 쓰기 전에 기존 문구를 grep한다**(`git grep -n "<키워드>" -- '*.tsx'`): 같은 개념의 문구가 있으면 재사용한다. 좁은 화면·도메인 단위로만 비교하면 역할이 다른 정당한 차이를 "불일치"로 오판하기 쉬우니 앱 전역 grep으로 실제 다수 패턴을 확인한 뒤 고친다.
- **nav/메뉴 라벨과 `PageHeader` eyebrow는 전부 한글로 쓴다**: 영문 라벨(예: "Overview", "Dashboard")이 섞여 들어가면 바로 한글화한다.
- **개별 자산 단위는 앱 공통 용어 "종목"을 쓴다**: "보유 종목" — "보유 자산"은 가계부 "자산"과 혼동돼 기각.
- **`PageHeader` eyebrow·제목은 화면 위치로 정한다**:
  - 사이드바 메뉴 화면은 eyebrow를 사이드바 라벨 그대로(링크 없음) 쓰고, 제목은 그 화면이 보여주는 내용으로 쓴다(탭이 있으면 탭 라벨과 똑같이 — "가계부 / 자산", "통계 / 성과"). 제목만으로 뜻이 모호하면(대시보드 "개요", 가계부 탭들) 섹션 이름을 쓴다.
  - 하위 화면은 eyebrow를 `eyebrowHref`가 있는 `← 상위 화면 제목` 링크로 쓴다(예: 계좌 상세 "← 계좌 목록", 계좌 수정 "← {계좌 별칭}"). 관리자 영역은 사이드바 화면에 eyebrow를 두지 않고(제목 = 사이드바 라벨) 하위 화면 규칙만 같다(승인 대기 "← 개요").
  - 브라우저 탭 제목은 `제목 | KISTA`이다(접미사·중첩 layout `{ default, template: TITLE_TEMPLATE }` 규칙은 `eslint.config.mjs`가 강제).
  - 제목이 사용자 데이터인 상세 화면(계좌 상세 = 계좌 별칭, 전략 상세 = 티커)은 탭 제목 때문에 `generateMetadata`에서 다시 조회하지 않고 "계좌 상세"·"전략 상세" 같은 일반 명칭을 쓴다. 등록·복제를 한 화면이 겸하면 탭 제목은 기본 동작("예산 추가", "자산 기록 등록")으로 둔다.
- **말줄임표는 `…`(U+2026) 한 글자로 쓴다**: 마침표 세 개(`...`)를 섞지 않는다. 진행 중 라벨이 공용 기본값(`FormActions`는 `{label} 중…`, `ConfirmDialog`는 `{confirmLabel} 중…`)과 같으면 `pendingLabel`을 넘기지 않는다 — 같은 값을 따로 넘기면 두 표기가 섞인다.
- **값이 없을 때(null·미조회) 자리 표기는 하이픈 "-" 하나로 통일한다**: 긴 줄표 "—"를 섞지 않는다. 새 자리도 앱 전역 표기(`AccountSummaryCard`, `fmtSignedPercent`류 포맷터, 표 셀)를 따른다.

### 접근성

`eslint-plugin-jsx-a11y` strict가 lint에 걸려 있다. 화면 단위 회귀는 `npm run a11y-check`(axe·포커스 링·다이얼로그, `scripts/a11y-check/README.md`)로 확인한다. 아래는 lint로 잡히지 않는 규칙이다.

- **아이콘만 있는 버튼·링크, `SelectTrigger`에는 `aria-label`을 단다**: `role="combobox"`는 안의 텍스트(선택값)로 이름이 계산되지 않는다.
- **색 토큰 대비는 실제로 놓이는 배경 기준으로 4.5:1을 맞춘다**: 흰 배경만 확인하면 `bg-*-bg` 배지(예: `bg-pos-bg text-pos`)나 `bg-muted` 위에서 깨진다. 토큰을 바꿀 때 해당 `*-bg` 조합까지 계산한다.
  - 포커스 링(`--ring`)은 배경 대비 3:1 이상이다. 텍스트 링크 hover는 `hover:underline`을 쓴다.
  - 텍스트에 `opacity-*`·`/40` 같은 투명도나 `hover:opacity-*`를 걸면 대비가 떨어진다. 비활성 상태가 아니면 쓰지 않는다.
  - 이전 값을 보여주는 동안(placeholderData)도 비활성이 아니다 — 값 영역은 흐리지 않고 aria-busy만 걸며, 제목 옆에 `RefreshingStatus`(`@shared/ui/RefreshingStatus`, "갱신 중")를 둔다(가계부 집계·성과 차트·DCA 실행 이력).
- **`DataList` 밖의 가로 스크롤 표 컨테이너는 `role="region"` + `aria-label` + `tabIndex={0}`**: 키보드로 스크롤할 수 있어야 한다(`DataList`는 스스로 한다). lint의 `no-noninteractive-tabindex`는 `region`을 허용하도록 설정돼 있다.
- **차트에는 이름을 준다**: recharts 3의 `accessibilityLayer`(기본 켜짐)가 svg를 탭 순서에 넣는데, 이름이 없으면 이름 없는 포커스 지점이 된다. `ChartFrame`은 `title`이 필수 prop이고 svg `title`과 `figure`의 `aria-label`에 같이 쓴다.
- **가린 금액**: `Amount`는 ● 글자를 `aria-hidden`으로 숨기고 sr 전용 문구("금액 보기" 버튼 이름, 버튼이 없으면 "숨긴 금액")를 둔다.
- **모달을 여는 트리거에 `disabled`를 걸지 않는다**: 트랜지션 대기 중 `disabled`가 되면 포커스가 body로 빠져, 모달을 닫은 뒤 트리거로 돌아오지 못한다.
  - 공용 `Button`은 `disabled` + `focusableWhenDisabled`를 쓴다 — Base UI가 native `disabled` 대신 `aria-disabled`를 걸고 클릭·키 입력을 막는다(`NewAssetButton`). 흐림은 공용 버튼 variant에 내장돼 따로 붙이지 않는다.
  - 확인 다이얼로그(`ConfirmDialog`)의 열기 버튼은 `trigger` prop에 `<button aria-disabled={처리중} onClick={blockTriggerWhile(처리중)}>`로 넘긴다 — Base UI 트리거로 그려져 포커스 복귀와 `aria-haspopup`·`aria-expanded`를 얻고, `onClick`이 열기 핸들러를 막는다(`shared/ui/blockTriggerWhile`, `ChangeRoleButton`).
- **링크·raw 버튼의 포커스 링은 `FOCUS_RING`**(`shared/ui/focusRing.ts`): 공용 `Button`을 못 쓰는 내비 링크·탭에도 키보드 포커스가 보이게 한다(사이드바·관리자 탭).
- **모바일 터치 영역은 40px 이상**: `buttonVariants`의 size가 `max-lg:min-h-10`(xs는 9)을, `Input`·`SelectTrigger`는 두 크기 모두 모바일 40px 이상이다. 버튼은 보이는 크기를 줄이려고 `h-*`를 덮어도 모바일 최소 높이는 남는다 — `min-h`를 지우지 않는다.
- **heading 레벨을 건너뛰지 않는다**: 페이지 `h1`(`PageHeader`) 바로 아래 섹션 제목은 `h2`다. 섹션 제목은 `SectionTitle`(h2)이다.
- **페이지 최상위에 `<main>` 랜드마크가 하나 있어야 한다**: `(main)`/`(admin)` 레이아웃 밖의 화면(`(auth)`, `/pending`, `/rejected`)은 각 layout이 `<main>`으로 감싼다.
- **체크박스·라디오는 raw `<input>` 대신 `@/components/ui/checkbox`·`radio-group`을 쓴다**: 미체크 테두리(`border-muted-foreground`, 3:1 이상)·포커스 링·비활성(`data-disabled:`)·indeterminate(`indeterminate` prop, Minus 아이콘)가 컴포넌트에 들어 있고, `after:` 히트 영역(약 40×32px)이 내장돼 따로 label로 감싸 터치 영역을 넓히지 않는다.
  - 텍스트 없는 label로 감싸지 않는다 — Base UI는 감싼 `<label>`을 찾아 `aria-labelledby`로 연결해 `aria-label`을 덮는다.
  - 보이는 텍스트 label로 감쌌는데 이름에 맥락을 더해야 하면 명시 `aria-labelledby`를 준다(`ErrorLogsSectionClient` 전체 선택).

### 폼

- **폼은 `useAppForm`·`FormField`로 만든다**: 폼의 판정 기준은 입력값을 검증해 mutation 하나로 제출하는 것이다. 확인 단계·검증할 입력이 없는 실행·제어 편집기는 폼이 아니다.
- **제출 버튼은 진행 중·잠금(`locked`)일 때만 비활성이다**: 빈 필수 값·형식 오류로 비활성화하지 않는다 — 제출하면 zod가 필드에 오류를 붙이고 첫 오류 필드로 포커스가 간다. 잠금이면 이유 문장을 폼에 보인다.
- **필수는 `FormField`의 `required`(`*`)로만 표기한다**: 선택 필드에는 표기를 두지 않고 라벨에 "(선택)"·"(필수)"를 쓰지 않는다.
- **zod 스키마는 형식만 검증한다**: 서버 한도·교차 규칙은 넣지 않는다(서버 검증이 정본). 생성·수정은 호출부가 mode로 hook 하나를 골라 `mutation`에 넘긴다. 성공 토스트는 `successMessage`(hook이 이미 띄우면 생략).
- **서버 400은 폼마다 이름 대응표를 두지 않는다**: `useAppForm`이 `field`가 등록된 칸이면 그 칸에, 아니면 `root.server`로 모아 `FormActions`(쓰지 않는 폼은 `FormServerError`)가 그린다. `FormField` 밖에서 그리는 칸은 `useFieldRef(control, name)`로 이름을 마운트한다. `useAppForm` 밖에서 폼 안에 실패를 보일 때는 `apiInlineMsg`·`apiFieldMsg`를 쓰고 토스트에는 쓰지 않는다.
- **막힌 제출은 첫 오류 칸으로 포커스한다**: `FormField` 밖(setValue)으로 그리는 칸도 `useFieldRef` ref를 입력에 건다. 칸이 접힌 `<details>`(고급 설정) 안에 있을 수 있으면 `onInvalid`에서 `focusFirstInvalid(폼 요소)`로 펼친 뒤 포커스하고, 서버 400 칸 오류용으로 `useOpenOnNewError(오류 칸 이름들)` ref를 `<details>`에 건다(`shared/ui/form/`).
- **잠금이면 Enter 제출도 막는다**: `<form onSubmit={(e) => (locked ? e.preventDefault() : form.submit(e))}>`. 제출 전 확인 단계가 있으면 `form.handleSubmit(열기)` 뒤 확인 버튼에서 `form.submit()`.

### 서버 상태

- **서버 상태를 `useState`에 복사하지 않는다 — React Query가 서버 상태의 SSOT.** 예외 없이 적용한다.
  - 이유: 복사본은 등록·수정 후 자동 반영이 안 되고 화면 간 캐시가 어긋난다.
  - 위반 패턴: Server Component가 넘긴 prop을 `useState(prop)`로 받아 로컬에서 관리, api 함수를 `useEffect`에서 직접 호출해 `useState`/`useReducer`에 담기(cascading select 포함), me 조회(`/api/auth/me`) 값을 prop으로 받아 `useState`로 미러링.
- **`$api` mutation 호출부에 `onError`를 넣지 않는다**: 실패 토스트는 전역 `MutationCache`가 띄워서 호출부 `onError`가 토스트를 띄우면 두 번 뜬다. 성공 토스트·이동은 `mutate(vars, { onSuccess })`에 둔다.
- **낙관적 업데이트는 컴포넌트가 아니라 mutation 훅의 `onMutate`/`onError`에 캡슐화한다**: 롤백은 실패한 필드만 "현재" 캐시에 되돌린다.
  - 이유: 전체 스냅샷을 복원하면 같은 화면에서 동시에 성공한 다른 mutation의 값을 덮어쓰는 레이스가 생긴다(`useUpdateNotificationPrefMutation` 참고).
- **userId처럼 매개변수화된 조회를 공용 키+`select` 필터로 캐싱할 때는(중복 조회 방지) 선택 변경 시점에 명시적 `refetch()`를 챙긴다**: `enabled`만으론 이미 활성화된 키의 에러 상태가 저절로 재시도되지 않는다.
- **로딩·실패·빈 상태는 `AsyncSection`·`DataList`로 그린다.** `AsyncSection`은 `data`를 받아 "보여 줄 데이터가 없는 실패"만 실패로 그린다. `DataList`의 `isError`는 호출부나 훅이 `isError && !data`로 계산해 넘긴다.
  - 이유: React Query는 데이터가 있는 상태에서 재조회가 실패해도 `isError=true`이고 `data`는 남는다. `isError`만 보면 멀쩡한 데이터를 버리고 `SectionError`를 띄운다.
  - `data: x = []`처럼 기본값을 채우면 "아직 못 받음"과 "빈 목록"을 구분할 수 없다. 원본 `data`를 남겨 두고 파생한다(`data ?? []`).
  - 예외: 금액 계산처럼 이전 값을 쓰면 위험한 곳은 재조회가 실패해도 "확인 불가"로 둔다.
- **무한 쿼리는 "더 보기" 실패도 `isError`가 된다**: 목록 오류는 `isError && !data`로 막고, 다음 페이지 실패는 공용 `useCursorInfiniteQuery`(`@shared/lib/query`)가 기록해 목록 아래에 따로 안내한다(RQ의 `isFetchNextPageError`는 다른 재조회가 일어나면 꺼져서 직접 기록한다).
- `Promise.all`의 독립 호출은 fail-fast 방지를 위해 각 항목에 `.catch(() => null)`을 붙인다
- **서버 조회 실패를 빈 목록으로 위장하지 않는다**: fetch·파싱 오류를 빈 배열·빈 객체로 바꿔 반환하지 않는다(404가 도메인상 실제 빈 컬렉션인 경우만 예외).
  - 이유: 실패는 dehydrate되지 않아 클라이언트가 다시 받는데, 오류를 삼키면 "데이터 없음"으로 캐시된다.
- **queryKey는 `$api` 경로 키다**(`[method, 템플릿 경로, init]`, 커서 목록은 끝에 `'infinite'`): 손으로 적을 때(캐시 직접 쓰기)는 `$api.queryOptions(…).queryKey`로 만든다 — init이 없으면 원소 2개라 손으로 적은 키와 어긋나기 쉽다. 배열 파라미터는 정렬해 넣는다(`useAccountPricesQuery`의 tickers).

### 캐시·체결 갱신

- **persistent cache**: Next.js persistent cache(`unstable_cache`·`cacheTag`·`getCached*` 리더)는 가변 인증 데이터에 쓰지 않는다. 느리게 변하는 reference/public 데이터에만 명시적 TTL/tag로 허용한다. meta(`getMetaBundle`)도 관리자 운영 설정이 실려 `cache: 'no-store'`다.
  - `unstable_cache`는 Next.js 16 legacy API이고, `cacheTag`는 `cacheComponents`와 `'use cache'` 도입이 전제다.
- **router.refresh() 허용 범위**: mutation 성공 처리에 쓰지 않는다 — refresh는 현재 route만 갱신하고 목적지 Router Cache의 가변 상태를 보장하지 않는다. 예외는 넷이다. 새 예외는 여기에 목적과 종료 조건을 먼저 적는다.
  - `shared/ui/pull-to-refresh/PullToRefresh.tsx`: 사용자가 요청한 화면 전체 재동기화(모바일 수동 복구).
  - `domains/admin/settings/ui/AdminSettingsForm.tsx` 저장 성공: 운영 설정은 레이아웃 Server Component가 받는 meta로 소비돼 현재 route의 레이아웃을 다시 받는다.
  - 에러 바운더리의 "다시 시도"(`unstable_retry`가 안에서 refresh): 네트워크 실패로 RSC payload를 못 받은 오류는 refresh 없이 복구되지 않는다.
  - `SectionError`의 `serverRetry`(`AnomaliesSection`): Server Component가 직접 조회해 prop으로 준 구역의 재시도. 그 구역을 React Query로 옮기면 없앤다.
- **체결 SSE는 refresh 없이 무효화만 한다**: `TradeNotificationProvider`는 `trade` 이벤트에 토스트와 주입된 `onTrades`만 부른다(다시 연결될 때 `onResync`도 같은 목록). 몰려 오는 체결은 0.8초(최대 3초) 모아 토스트 하나와 무효화 한 번으로 낸다. 모으는 사이 레이아웃을 떠나면 바로 낸다. refresh를 같이 부르면 prefetch 키가 hydrate와 refetch로 두 번 조회된다.
  - 새 화면 규칙: 체결로 바뀌는 값을 Server Component에서 계산해 prop으로 넘기지 않는다(체결 뒤 갱신되지 않는다). `createServerApi(token).queryOptions`로 prefetch+hydrate하고 그 경로를 무효화 대상에 넣는다(예: `/accounts/[id]`의 예수금·평가금은 `GET /api/accounts/{accountId}/portfolio`, 전략 수정 폼의 `currentHoldings`·`vr.value`는 `StrategyFormPage`가 `GET /api/trading-cycles/{id}` 캐시에서 읽는다).
  - 대상은 `screens/shell/layout/TradeNotificationBridge.tsx`의 `TRADE_DEPENDENT_PATHS`(경로 접두)이고 `TradeNotificationBridge.test.tsx`가 고정한다. 대상이 체결 도메인 밖(전략·주문·통계)이라 `domains/strategy/trade`가 아니라 앱 셸이 정한다.
  - 제외: 시드 미리보기·시세·계좌 목록·단건, housing·etf 시장 시계열·regions(체결과 무관). housing-comparison은 내 수익률을 담아 대상이고 정확 경로(`{ exact: true }`)로 무효화한다. 전략 폼 서버 검증은 POST 키라 닿지 않는다.
  - payload의 `accountId`·`strategyId`로 좁히지 않는다: 즉시 다시 받는 활성 쿼리는 대부분 체결된 계좌·전략의 것이라 줄어드는 요청이 거의 없고, 경로 변수별 predicate·null 폴백을 하나 빠뜨리면 갱신 누락 버그가 다시 생긴다. 비활성 쿼리 재조회가 실제 부하로 측정되면 그때 전환한다.

### 공용 UI 사용 규칙

- **버튼**: 스타일 SSOT는 `components/ui/button-variants.ts`의 `buttonVariants`다. `asChild` 대신 `cn(buttonVariants({ variant, size }))`를 쓰고 raw `<button>`에 색·높이를 직접 주지 않는다.
  - `brand`(그라데이션): 화면(탭)당 하나뿐인 최상위 등록·실행 진입점에만 쓴다(자산·거래·계좌·전략 등록). 남발하면 CTA 위계가 무너진다. PageHeader 우측 CTA는 `size: 'cta'`.
  - `brand-soft`: 설정 화면 CRUD 목록의 "항목 추가"류 2단계 CTA(`size: 'sm'`)와 기간 필터 "적용" 같은 브랜드 톤 보조 액션. 한 화면에 여럿 있을 수 있어 그라데이션 대신 이 단계로 낮춘다.
  - 폼 제출은 `default`, 하단 제출·취소 행은 `FormActions`. 그 밖의 단독 주요 버튼(위저드 이전·다음, 재신청)은 `size: 'form'`(h-12)으로 높이를 맞춘다. Input 옆 인라인 버튼은 Input 높이(폼은 `h-11`, `compact` 옆은 `size: 'lg'`).
  - 삭제·탈퇴·연결 해제 같은 파괴적 텍스트 트리거와 확인 다이얼로그 최종 버튼은 `destructive`로 통일한다 — outline·ghost+빨간 글씨·텍스트 링크를 섞지 않는다. 위계를 더 낮추는 예외는 그 파일에 근거를 주석으로 남긴다.
- **아이콘 전용 버튼은 `IconButton`**(44px 히트영역, `aria-label` 필수). `<Link>` 아이콘 버튼은 `ICON_LINK_GHOST_CLASS`(`shared/ui/iconButtonStyles.ts`) 완성 문자열을 그대로 쓴다 — 손으로 이어 붙이면 스타일이 드리프트한다.
- **Base UI Select**: `items` prop을 쓰면 각 항목에 `value`와 표시용 `label`을 함께 준다.
- **폼 다이얼로그 코드를 첫 화면에서 뺄 때는 `shared/ui/lazyDialog`를 쓴다**: `dynamic()`은 코드를 못 받으면 화면 전체를 오류로 바꾸고 그 실패를 새로고침 전까지 기억한다. `lazyDialog`는 토스트로 알리고 닫아 다시 누르면 새로 받는다.
- **AlertDialog**는 `open`/`onOpenChange`로 직접 제어한다. 확인 다이얼로그는 `ConfirmDialog` 틀을 쓰고(입력·선택이 든 `CloseStrategyDialog`만 직접 조립), 실패 토스트를 안에서 또 띄우지 않는다. 버튼 하나로 끝나는 확인(요청 하나 → 성공 시 닫기)은 기본으로 `mutation`+`variables`를 쓴다 — 진행 표시·성공 후 닫기·회차 가드를 다이얼로그가 맡는다. `onConfirm`+`pending`은 결과를 호출부가 직접 다뤄야 할 때만 쓴다(여러 요청의 부분 성공을 보여 주는 오류 로그 일괄 삭제, 입력이 든 다이얼로그). `destructive`는 기본 true이고 승인·변경처럼 아닌 경우만 false. 성공 뒤 이동하는 화면은 호출부 `leaving` 상태를 `pending`과 트리거 차단에 합친다(`EditAccountForm`).
- **외부에 바로 영향을 주는 버튼은 `ConfirmDialog`를 거친다**: 증권사 주문 취소, 전략 일시중지·재개처럼 누르는 즉시 증권사·서버 상태가 바뀌는 버튼. 확인 문구에 대상과 건수(예: "매수 2건")를 적는다.
- **disabled 버튼 툴팁**: wrapper `div` + `group-hover`.
- **선택형 카드는 `SelectionCard`**(전략 등록·수정, 알림 수단, 테마, 백테스트 폼): 선택은 테두리로만 표시한다. 체크 배지는 시각적으로 과하다는 사용자 피드백으로 없앴다.
- **`<details>`의 여닫는 줄은 `DisclosureSummary`**(전략 폼 "고급 설정", 오류 로그 "스택트레이스"): 화살표·포커스 링·모바일 40px 높이가 들어 있다. `<details>`에 `group`을 준다.
- **세그먼트 셋은 의미로 고른다**: 값 선택 `SegmentedToggle`, 같은 화면 안 내용 전환 `SegmentedTabs`, 라우트 이동 `SectionTabBar`. 균등 분할은 `className="grid grid-cols-N"`, 버튼 크기는 `itemClassName`. 시각은 `segmentedStyles.ts` 상수를 공유하고 활성 클래스를 손으로 다시 쓰지 않는다. 화면마다 `ModeButton`류를 다시 만들지 않는다. "선택 없음"은 센티널 값으로 매핑한다(`StrategyTypeFilterToggle`). `SectionTabBar`는 페이지가 바뀌는 링크라 WAI-ARIA tabs가 아니다.
- **구역**: 카드 셸은 `Surface`(`default` 설정·폼 / `compact` 목록·차트·요약 / `flush` 가장자리까지), 구역 제목은 `SectionTitle`(className에 크기·굵기·색을 덮지 않는다 — 손수 두는 예외는 상태색 "위험 구역", 계좌 등록 단계 제목, sr-only, ref·id로 포커스·연결하는 제목, 폼 안 하위 구역의 h3). 로딩·실패·빈 상태는 `AsyncSection`·`DataList`(카드 안에서 자리를 유지하려면 `AsyncSection`의 `fallbackClassName`에 높이를 준다).
- **카드 안의 `SectionError`는 `frame="inset"`**: 기본값은 자체 카드를 둘러 `Surface` 안에서 카드가 두 겹이 된다. `AsyncSection`은 `fallbackClassName`을 주면 틀을 뺀다.
- **`SectionError` "다시 시도"는 마운트된 error 쿼리만 다시 받는다**: React Query 밖의 실패(서버 prop 등)에 쓰면 버튼이 아무것도 하지 않는다. mutation에는 쓰지 않는다.
- **금액**: 사용자 자신의 금액(예수금·평가금·손익·원금·시드·VR V/pool·적립·인출액)은 `Amount`로 그린다. "금액 감추기" 설정을 따른다. 주당 가격·시세·퍼센트·백테스트 결과는 가리지 않는다.
  - 링크·버튼 안과 차트 툴팁은 `revealable={false}`(버튼 중첩 불가, 툴팁은 포인터가 떠나면 사라진다). `Amount`가 못 그리는 축약·`title` 문자열만 `useAmountHiddenPreference().masked` + `maskAmount`로 가린다.
  - 서버 렌더·첫 렌더는 쿠키 사본(`kista-amount-hidden`, 정본은 localStorage)을 `(main)/layout.tsx`가 읽어 `AmountHiddenProvider`로 넘긴 값으로 그린다. 쿠키가 없거나 `AmountHiddenProvider` 밖이면 설정을 모르므로 가린 채 그린다(실제 금액이 HTML에 나오지 않게).
  - 원화 차트 Y축 눈금은 `krwYAxis(values, masked)`가 가린다.
  - 계좌번호처럼 서버가 가려 준 값은 `RevealableValue`다. 금액 설정에 묶으면 기본값(꺼짐) 때문에 계좌번호가 드러난다.
- **숫자 입력**: 자체 단위 상자의 우측 정렬 입력은 `AmountInput`(`currency` 또는 `maxDecimals`), 공용 `Input` 스타일을 유지해야 하는 폼은 `InputWithUnit`(input의 오른쪽 여백·`aria-describedby={unitId}`는 호출부가 단다). `type="number"` 스피너·`min`이 필요한 폼은 공용 `Input`. `FormField` 칸에 `AmountInput`을 쓸 때는 `amountFieldProps(f)`를 펼친다(id·ref·값과 FormField의 `aria-describedby` 전체 — 힌트까지 읽힌다).
- **월·연 선택**: 네이티브 `<input type="month">`는 데스크탑 사파리가 지원하지 않아 `YearMonthSelect`·`YearSelect`를 쓴다. 미래 월이 필요하면 `maxYear`를 넘긴다(가계부 조회 기간·일괄 등록 대상 월은 `lastSelectableYear(today)` = 내년). 월 단위 교차 제약(from ≤ to)은 소비자가 `onValueChange`에서 맞춘다(`BenchmarkFilterBar`).
- **삭제 실행 취소**: 서버가 복구(`…/{id}/restore`)를 주는 삭제는 확인 없이 지우고 `deleteWithUndo`·`toastUndoableDelete`로 토스트에 "실행 취소"를 단다. 두 mutation은 행이 아니라 목록·매니저에 둔다(토스트가 행보다 오래 산다). 다건은 부분 실패여도 지운 건은 되돌린다.
- **CSV 내보내기는 `CsvExportLink` + `csvExportHref`**: 목록 조회 쿼리 객체를 그대로 넣어 목록과 파일 조건이 갈리지 않게 한다. 링크를 그대로 따라가면 만료 AT의 401이 JSON 파일로 저장된다.
- **차트**: 축·툴팁·크기는 `shared/ui/chart`의 `ChartFrame`(자산 곡선은 `EquityLineChart`)이 그리고, 화면은 `recharts`에서 안에 넣을 계열(`Line`·`Area`·`Bar`)만 가져온다. 패널 셋을 잇는 `PrivacyBaseChartInner`만 직접 조립한다. 차트 하나를 위한 prop을 `ChartFrame`에 넣지 않고 `xAxis`·`yAxis`·`tooltip` 덮어쓰기로 푼다. 지연 로딩 차트는 `dynamic()` 안쪽 파일만 `recharts`와 이 폴더를 import한다(`chartLoader`는 예외). `dynamic()`에 넘기는 로더는 `chartLoader`로 감싼다(lint가 잡는다) — 코드를 못 받으면 화면 전체 대신 차트 자리에만 안내를 그린다.
- **목록 필터 상태는 URL에 둔다**: 키 하나는 `useUrlState`, 기간+커스텀 날짜는 `useUrlRange(prefix)`(한 화면에 목록이 여럿이면 prefix로 키를 나눈다). 그 순간만 의미 있는 상태(펼침·선택·열림)는 `useState`. 예외는 가계부다 — 조회 월과 자산 목록 필터를 `finance/layout.tsx`의 Provider에 둔다(새로고침하면 초기화하고, 메모 검색어를 주소에 남기지 않는다). 기본 조건(최근 7일·진행 중)이 걸린 채 비면 빈 문구가 그 조건을 밝힌다("해당 기간에 …", "진행 중인 …") — "내역이 없습니다"만 쓰면 기록이 아예 없다고 읽힌다. JS 분기는 `shared/lib/breakpoints.ts` 상수(Tailwind `sm`·`lg`·`xl`과 같은 값)를 쓴다.
- **`DataList` 모바일 카드는 컬럼의 `mobile` 역할**(`title`·`titleBadge`·`badge`·기본 라벨-값·`hidden`)로만 정한다 — 카드 마크업을 따로 쓰는 탈출구는 없다. 행을 펼쳐 하위 표를 보이는 목록(관리자 계좌 현황·P 매매표)만 `DataList`를 쓰지 않고 표와 카드를 직접 그린다. 필터·각주는 `DataList` 밖에 둔다.
- **표**: `DataList`를 쓰는 표는 정렬·열 폭을 `DataList`가 한다. 아직 전환하지 않은 표는 `TableHeadCell`·`TableDataCell`을 짝으로 쓰고 다음을 따른다.
  - 헤더·셀은 금액·수량을 포함해 전부 가운데 정렬이다 — `text-right`/`text-left`로 덮지 않는다. 이유: 사용자 결정 — 열 간격을 고르게 하려고 자릿수 어긋남은 감수한다.
  - 숫자 셀은 `tabular-nums whitespace-nowrap`. 열 폭은 `<table>`에 `evenColumnsClass(n)`으로 균등 분배한다(안 주면 남는 폭이 긴 한 열로 몰린다). 내용 폭만 쓸 열(아이콘·체크박스)은 헤더에 `w-px`를 주고 n에서 뺀다. 퍼센트로 고정한 `BenchmarkComparisonSummary`는 예외.
  - 정렬은 `SortableHeadCell` + `MobileSortControl` + `useTableSort`(`DataList`는 `useDataListSort`). 페이지네이션 이전 전량에 적용하고 null 행은 맨 아래다. 현재 페이지만 클라이언트 정렬하는 표와 날짜 그룹 표에는 쓰지 않는다(현재 페이지만 정렬돼 오해를 부른다). 서버가 정렬하는 커서 목록은 헤더가 서버 sort를 바꾼다. 정렬 안 된 기본 순서가 필요하면 헤더에 없는 `'default'` 키를 초기값으로 쓴다.
- **표기**: 주식 수량은 `fmtShares`("12주")로 쓰고 `${n}주`를 손으로 잇지 않는다. 주문 유형은 `useMeta().labelOf('orderTypes', …)`가 괄호 설명을 뗀 코드형 이름("LOC")이라 다시 가공하지 않는다.
- **색 토큰**: 대기·일반 정보는 `--info`/`--info-bg`, 관리자 액센트는 `--admin-fg`/`--admin-bg`, 실패는 `--status-error`/`--status-error-bg`. 상태색은 `--warn`·`--status-ok`·`--status-error` 계열(각 `*-bg` 짝)을 쓴다. `--gold`는 다크 오버라이드가 있어 라이트 전용 골드값을 다크에서 그대로 쓰지 않는다. 그라데이션·반응형 그리드는 `globals.css` 정의를 따른다.
- **카드 그리드 3열 이상과 2패널 분할은 `xl`부터**: 사이드바(232px)를 빼면 `lg`(1024px) 본문은 약 720px라 3열 카드·2패널 안 2열이 잘린다. `lg`에서는 2열까지.
- **KPI 금액 값은 `KPI_AMOUNT_VALUE_CLASS`**(`shared/ui/kpi-card/KpiCard`): 큰 원화 금액이 숫자 중간에서 줄바꿈되지 않게 크기 단계·`tabular-nums`·`break-keep`을 한곳에서 정한다.
- **카드 안 제목은 `CardTitle`(h3)**: 한글 제목에 `uppercase`·`tracking-widest`를 쓰지 않는다(자간만 벌어진다).
- **입력칸 높이는 `size`로만 고른다**(`components/ui/control-size.ts`, `h-*`는 lint가 막는다): 폼 칸은 `form`(44px, `Input`·`SelectTrigger`의 기본값), 목록 위 필터·표 안 칸은 `compact`(PC 36px·모바일 40px, `YearMonthSelect`의 기본값). 모서리는 `rounded-lg`로 덮지 않는다. 단위를 품은 숫자 상자(`AmountInput`·`SeedAmountInput`)는 `amountBoxClass.ts`를 함께 쓴다 — 오류 테두리는 안쪽 입력의 `aria-invalid`를 따라간다.
- **폼 라벨 굵기**: 칸 라벨은 `FormField`(`Label`) 기본인 보통 굵기, 선택 카드 묶음·구역 제목만 굵게 쓴다. 묶음 안에 든 선택 카드(VR 밴드 폭·주기)는 칸 라벨이다. 전략 폼은 `StrategyFieldLabel`이 `htmlFor` 유무로 가른다.
- **오류 문구는 `text-status-error`**: `text-destructive`는 파괴적 버튼·필수 표시(`*`)·입력칸 테두리에 쓴다.
- **입력칸 테두리는 `border-border-input`**(라이트·다크 3:1 이상). `--border`는 장식 구분선용이라 입력 경계에 쓰지 않는다.
- **가로 스크롤 표에는 `scroll-cue-x`**: 오른쪽에 더 있는 열이 있으면 가장자리 그림자로 알린다(`DataList`·관리자 표).
- **pos/neg는 시세·손익 방향에만, `status-*`는 상태에만**: 설정값 배지·오류 화면·최대 낙폭처럼 방향이 아닌 값에 pos/neg를 칠하지 않는다.
- **차트 축 날짜는 `dateAxisTickFormatter(dates)`**: 기간이 300일을 넘거나 해가 바뀌면 연도를 붙인다. 비교 기준선(벤치마크·원금)은 `muted-foreground` 점선으로 그린다.
- **`.reveal-stagger`**(직계 자식 순차 페이드업, 5개 이하에서 효과적)는 페이지 첫 진입 같은 고임팩트 순간에만 쓴다.
- **컴포넌트 설계**: 인터랙션은 Client Component로 떼고 페이지 전체를 `'use client'`로 바꾸지 않는다. JSX 안 IIFE를 쓰지 않는다. "방금 동작 결과"는 토스트, "현재 상태 경고"는 고정 텍스트로 둔다.
