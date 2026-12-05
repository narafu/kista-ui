# 대시보드 "오늘의 주문" 구역 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 로그인 사용자의 대시보드 맨 위에 운영 중 전략별 오늘 주문 상태(막힘 사유 포함)를 보이는 구역을 추가한다.

**Architecture:** 서버(`app/(main)/dashboard/page.tsx`)가 인증 시 전 계좌 전략 목록을 prefetch하고 계좌별 미리보기 배치를 `seedOrderPreviews`로 전략별 `/api/trading-cycles/{id}/preview` 키에 심는다. 클라이언트 구역(`widgets/dashboard/TodayOrdersSection`)은 같은 키를 `useQueries`로 읽고 순수 함수로 단계(막힘·접수됨·예정·없음)를 매겨 정렬한다. 막힘 판정·문구는 서버 `warnings` 그대로이고, `StrategyCard`·`NextOrderCard`와 공유할 표·라벨은 `entities/order`로 올린다.

**Tech Stack:** Next.js 16 App Router, React Query(`$api` openapi-react-query), Vitest + Testing Library, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-05-dashboard-today-orders-design.md`

## Global Constraints

- 금액 KPI·금액·수량을 구역에 넣지 않는다(서버 `warnings[].detail` 문장 안의 금액은 그대로 둔다).
- 비회원은 구역 없음, 구역 관련 요청 0건(`DashboardContent`가 `!isAuthenticated`면 `DashboardEmpty`로 가는 기존 분기 유지, page.tsx는 `isAuthenticated`일 때만 prefetch).
- 막힘은 UI가 판정하지 않는다 — `preview.warnings.length > 0`만 본다. `allowedActions`·`computeOrderReadiness` 쓰지 않음.
- 대상은 `status === 'ACTIVE'` 전략만. DCA는 미리보기 조회 없이 다음 판정일만(D10).
- FSD: widgets끼리 import 금지. 카피 합니다체, 말줄임표 `…`, 새 토큰 없음(`Surface`·`SectionTitle`·`Badge`·`EmptyState`·`asyncFallback` 재사용), 인라인 style 금지(기존 StrategyCard의 런타임 색 예외는 유지).
- 서브에이전트: git add/commit 하지 말고 파일만 수정. 테스트 로그는 `2>&1 | grep -E "FAIL|✓|✗|Error|passed|failed"`로 거른다.

## Review Focus

- 막힘이면서 이미 접수된 전략(`todayOrders` 있고 `BUY_UNPLACED` 경고) — 막힘 단계로 올라가야 한다(접수됨으로 묻히면 안 됨). Task 2 `todayOrderTier` 테스트에 포함.
- 전략 미리보기 하나만 실패 — 구역 전체가 아니라 그 행만 "주문 정보를 불러오지 못했습니다."(Task 2 테스트).
- 휴장(`marketClosedToday`)인 예정 주문 — 날짜 접두가 붙어 오늘 주문으로 오인되지 않는다(Task 2 테스트).
- 계좌 조회 실패 시에도 구역은 렌더되고 계좌 라벨만 빠진다(Task 2 구현, 별도 테스트 없음 — 리뷰어 확인).
- 서버 seed 뒤 배치 키가 dehydrate에 남지 않는다(Task 2 page.tsx — `removeQueries`, 리뷰어 확인).

---

### Task 1: 공유 표·라벨을 `entities/order`로 올리기 (동작 보존)

**Files:**
- Create: `entities/order/model/signal.ts`, `entities/order/model/signal.test.ts`
- Create: `entities/order/model/executedLabel.ts` (함수 이동), `entities/order/model/executedLabel.test.ts` (`widgets/strategy-detail/NextOrderCard.test.ts`의 `executedHeaderLabel` describe 이동 — 그 파일에 다른 describe가 없으면 파일 삭제)
- Create: `entities/order/model/skipReason.ts` (`SKIP_REASON_LABELS` 이동)
- Modify: `entities/order/index.ts`, `widgets/strategy-card/StrategyCard.tsx:31-48`, `widgets/strategy-detail/NextOrderCard.tsx`, `widgets/strategy-detail/orderBannerCopy.ts:5-12`

**Interfaces:**
- Produces (모두 `@entities/order`에서 export):
  - `type OrderSignalTone = 'error' | 'warn'`
  - `function topOrderWarning(warnings: OrderWarning[]): { code: OrderWarningCode; tone: OrderSignalTone } | null` — 우선순위 표는 지금 `ORDER_SIGNAL_RULES` 순서·톤 그대로(LEDGER_SHORTFALL error, ACCOUNT_CASH_PARTIAL warn, ACCOUNT_CASH_SHORTFALL error, HOLDINGS_SHORTFALL error, BUY_UNPLACED warn, SELL_UNPLACED warn). 표의 첫 규칙 중 warnings에 있는 것.
  - `function executedHeaderLabel(placedOrders: NextOrderPreview['todayOrders']): string` — 본문 그대로 이동
  - `const SKIP_REASON_LABELS: Record<SkipReason, string>` — 값 그대로 이동

- [ ] **Step 1: `signal.test.ts` 작성** — `topOrderWarning([])`가 `null`; `[{code:'BUY_UNPLACED'},{code:'LEDGER_SHORTFALL'}]`(detail 임의)이면 `{ code: 'LEDGER_SHORTFALL', tone: 'error' }`; `[{code:'SELL_UNPLACED'}]`이면 `{ code: 'SELL_UNPLACED', tone: 'warn' }`.
- [ ] **Step 2: 실패 확인** — `npx vitest run entities/order` → FAIL(모듈 없음).
- [ ] **Step 3: 구현·이동** — `signal.ts`에 표와 `topOrderWarning`. `executedHeaderLabel`·`SKIP_REASON_LABELS`를 새 파일로 옮기고 index에서 export. `StrategyCard`는 `getOrderSignal`이 `topOrderWarning` 결과를 쓰게 바꾸고 색은 tone에서(`error` → `'var(--status-error)'`, `warn` → `'var(--warn)'`) 매핑 — `ORDER_SIGNAL_RULES` 삭제. `orderBannerCopy.ts`는 `SKIP_REASON_LABELS`를 `@entities/order`에서 import해 그대로 쓰고(외부 호출부가 `./orderBannerCopy`에서 import하면 re-export 말고 호출부를 `@entities/order`로 바꾼다), `NextOrderCard`는 `executedHeaderLabel`을 `@entities/order`에서 import.
- [ ] **Step 4: 통과 확인** — `npx vitest run entities/order widgets/strategy-card widgets/strategy-detail` 전부 PASS, `npm run typecheck`, `npm run lint` 통과. `grep -rn "ORDER_SIGNAL_RULES" --include='*.ts*' widgets entities` 0건.

### Task 2: "오늘의 주문" 구역 + 서버 seed

**Files:**
- Create: `widgets/dashboard/model/todayOrders.ts`, `widgets/dashboard/model/todayOrders.test.ts`
- Create: `widgets/dashboard/TodayOrdersSection.tsx`, `widgets/dashboard/TodayOrdersSection.test.tsx`
- Modify: `widgets/dashboard/DashboardOverview.tsx` (notice 아래, `DashboardMarkets` 위에 `<TodayOrdersSection />`, 아래 여백 `mb-4`), `app/(main)/dashboard/page.tsx`, `widgets/dashboard/CLAUDE.md`(구역·seed 한 문장), `e2e/dashboard.spec.ts`
- 참고만: `app/(main)/accounts/[id]/page.tsx:43-56`(seed 패턴), `widgets/strategy-card/DcaStrategyCard.tsx`(DCA 다음 판정), `widgets/dashboard/DashboardContent.test.tsx`(테스트 셋업·`useMeta` mock은 `StrategyCard.test.tsx:53` 방식 + `testLabelOf`)

**Interfaces:**
- Consumes: Task 1의 `topOrderWarning`, `executedHeaderLabel`, `SKIP_REASON_LABELS`; `seedOrderPreviews`(`@entities/order`); `earliestNextExecution`(`@entities/strategy`); `useAccountsQuery`(`@entities/account`); `fmtDate`(`@shared/lib/format`).
- Produces:
  - `type TodayOrderTier = 'blocked' | 'placed' | 'planned' | 'none'`
  - `function todayOrderTier(strategy: Strategy, preview: NextOrderPreview | undefined): TodayOrderTier` — 비 DCA: warnings>0 → blocked, todayOrders>0 → placed, orders>0 → planned, 그 외(미리보기 없음 포함) none. DCA: `earliestNextExecution(strategy.dca?.rules ?? [])?.nextExecution` 있으면 planned, 없으면 none.
  - `function sortByTier<T>(items: T[], tierOf: (item: T) => TodayOrderTier): T[]` — blocked → placed → planned → none, 같은 단계는 원래 순서(안정 정렬).
  - `export function TodayOrdersSection(): JSX.Element` (props 없음 — `DashboardOverview`는 인증 사용자에게만 렌더된다)

**서버(page.tsx):** `isAuthenticated` 블록 안에서 `/api/accounts`를 `fetchQuery(...).catch(() => undefined)`로 받고(응답은 `{ items }` 봉투), `/api/trading-cycles` prefetch와 계좌별 `/api/accounts/{accountId}/trading-cycles/previews` `fetchQuery(...).catch(() => ({}))`를 `Promise.all`로 병렬. 각 결과를 `seedOrderPreviews(queryClient, serverApi, map)`로 심고 계좌별 배치 키를 `removeQueries`(accounts 상세 page와 같은 주석 의도). 계좌 조회 실패면 미리보기 단계는 건너뛴다.

**클라이언트(TodayOrdersSection):**
- 전략: `$api.useQuery('get', '/api/trading-cycles')`의 `items` 중 `status === 'ACTIVE'`. 미리보기: 비 DCA 전략만 `useQueries({ queries: ids.map(id => $api.queryOptions('get', '/api/trading-cycles/{id}/preview', { params: { path: { id } } })) })`.
- 레이아웃: `<Surface as="section" size="flush" aria-labelledby=…>` 안에 `SectionTitle` "오늘의 주문"(px-4 pt-4 pb-2), 목록 `ul.divide-y` — 행은 `Link href={`/accounts/${accountId}/strategies/${id}`}`, 왼쪽 티커(font-semibold) + 아래 `text-sm text-muted-foreground` "{유형 라벨} · {계좌 nickname}"(nickname 없으면 유형만), 오른쪽 상태 + `ChevronRight`. 모바일에서 상태는 줄바꿈 허용.
- 상태 문구(정확한 카피):
  - blocked: `Badge tone={tone} size="sm"`에 `labelOf('orderPreviewWarningCodes', code)`. 행 아래에 `warnings`마다 `detail`을 한 줄씩(`text-sm`, tone이 error면 `text-status-error`, warn이면 `text-warn`).
  - placed: `executedHeaderLabel(todayOrders)`
  - planned(비 DCA): 방향별 건수 `${labelOf('orderDirections','BUY')} ${n}`·`SELL` 중 0 아닌 것을 `' · '`로 잇고 끝에 ` 예정`. `marketClosedToday`면 앞에 `${fmtDate(tradeDate)} `.
  - planned(DCA): `다음 판정 ${fmtDate(next.nextExecution.kstTradeDate)}`; none(DCA): `다음 판정 미정`
  - none(비 DCA): `skipReason`이면 `SKIP_REASON_LABELS[skipReason].split('\n')[0]`, 아니면 `예정된 주문이 없습니다.`
  - 행 미리보기 실패(`isError && !data`): `주문 정보를 불러오지 못했습니다.` / 로딩: `확인 중…`
- 구역 상태: 전략 목록 `asyncFallback({ isLoading, isError: isError && !data, error, fallbackClassName: 'px-4 py-6' })`. ACTIVE 0개: `EmptyState variant="text"` "운영 중인 전략이 없습니다." 아래 `Link href="/accounts"` "계좌로 이동".

- [ ] **Step 1: `todayOrders.test.ts`** — `todayOrderTier`: warnings 1건 + todayOrders 1건 → `'blocked'`; todayOrders만 → `'placed'`; orders만 → `'planned'`; 빈 미리보기·`undefined` → `'none'`; DCA rules에 nextExecution 있음 → `'planned'`, 없음 → `'none'`. `sortByTier`: `[none, planned, blocked, placed, planned2]` → `[blocked, placed, planned, planned2, none]`.
- [ ] **Step 2: 실패 확인** — `npx vitest run widgets/dashboard/model` → FAIL.
- [ ] **Step 3: `todayOrders.ts` 구현** → 같은 명령 PASS.
- [ ] **Step 4: `TodayOrdersSection.test.tsx`** — `createQueryClient()`에 `setQueryData`로 `/api/trading-cycles`(`{ items }`), `/api/accounts`(`{ items }`), 전략별 preview 키를 심고 렌더. 케이스:
  - 주문 있음: 예정 전략 행에 "매수 2 · 매도 1 예정", 접수 전략 행에 "1건 접수됨", 행 링크 href가 `/accounts/account-1/strategies/s-1`.
  - 막힘: `ACCOUNT_CASH_SHORTFALL` detail "계좌 예수금이 부족합니다" → 배지 "계좌 예수금 부족" + detail 텍스트, 그리고 이 행이 목록 첫 행(`getAllByRole('listitem')[0]`).
  - 휴장: `marketClosedToday: true, tradeDate: '2026-12-08'` → 문구가 `fmtDate('2026-12-08')`로 시작.
  - 행 실패: 한 전략의 preview 키를 심지 않고 `fetch`를 reject 스텁 → 그 행만 "주문 정보를 불러오지 못했습니다.", 다른 행 정상.
  - 전략 없음: ACTIVE 0개(PAUSED 1개만) → "운영 중인 전략이 없습니다."와 `/accounts` 링크, PAUSED 전략 티커 미노출.
  - 금액 없음: 렌더 결과에 `$` 문자가 서버 detail 외에는 없다(`within(row).queryByText(/\$/)` — detail에 금액이 없는 픽스처로).
- [ ] **Step 5: `DashboardContent.test.tsx`에 비회원 케이스 단언 추가** — 기존 'renders the empty state without fetching accounts when unauthenticated'에 `queryByText('오늘의 주문')` 없음 + `/api/trading-cycles` 쿼리 상태 `fetchStatus` idle·`dataUpdateCount` 0. 인증 + 계좌 1개 케이스에 '오늘의 주문' 제목 존재.
- [ ] **Step 6: 구현** — `TodayOrdersSection.tsx`, `DashboardOverview` 배치, page.tsx seed, `widgets/dashboard/CLAUDE.md` 한 문장. → `npx vitest run widgets/dashboard` PASS.
- [ ] **Step 7: 변이 확인 1회** — `todayOrderTier`에서 warnings 검사 줄을 잠시 지우고 `npx vitest run widgets/dashboard`가 막힘 케이스로 FAIL하는지 본 뒤 되돌린다. 결과를 보고에 적는다.
- [ ] **Step 8: e2e** — `e2e/dashboard.spec.ts` 인증 케이스에 `getByRole('heading', { name: '오늘의 주문' })` visible, 비회원 케이스에 같은 heading count 0. (실행은 컨트롤러가 커밋 전에 worktree에서 한다 — `docs/agents/commands.md`.)
- [ ] **Step 9: 정적 검증** — `npm run typecheck`, `npm run lint`, `npm run knip` 통과.
