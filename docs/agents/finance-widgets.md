# 가계부(finance) — widgets

공통 도메인 규칙은 docs/agents/finance.md

## widgets

### /finance 탭 구조

- **5탭이 각각 실제 라우트**: `/finance`(자산, 첫 탭)·`/finance/income`·`/finance/expense`·`/finance/saving`·`/finance/settings`, 전부 `app/(main)/finance/(dashboard)/` 라우트 그룹(URL엔 드러나지 않음) 아래에 있다
  - `(dashboard)/layout.tsx`(Server)가 `monthlyClosing`/`financeGroupList` 공통 prefetch + `HydrationBoundary`와 `FinanceHeader`(client, 탭바+`PageHeader`, 활성 탭에 따라 actions 분기)를 소유한다. 자산 기록 목록은 월 필수라 자산 탭 `page.tsx`가 summary의 month로 따로 prefetch한다
  - `/finance/new`·`/finance/bulk-register`·`/finance/[id]/edit`는 이 그룹 밖 형제 라우트라 탭 UI 영향을 받지 않는다(통계 메뉴와 동일 패턴, `docs/agents/architecture.md` 참고)
  - `(dashboard)/page.tsx`(Server, 기본 월 요약 프리페치)+`AssetTabView.tsx`(client)가 자산 탭(5개 자산 위젯, `NewAssetButton`)을 담당하고, `settings/page.tsx`는 `widgets/asset-settings/AssetSettingsPanel`만 렌더한다
- **수입/소비/저축 3탭**(`(dashboard)/(flow)/income|expense|saving/page.tsx`): `widgets/finance-summary`·`widgets/finance-budget-progress`(INCOME/EXPENSE/SAVING 전부 허용, 셋 다 예산 대비 렌더)·`widgets/finance-trend`·`widgets/finance-record-list`를 이 순서로, `type: FinanceCategoryType` prop 하나로 재사용한다(탭별 전용 위젯을 만들지 않는다)
  - 세부 데이터 흐름(서버 집계 쿼리·커서 거래 목록·카테고리 인덱스)은 `finance.md`의 `## entities`의 거래내역·예산 항목 참고
- **기간 상태**(`Period = {month, mode}`): `(flow)/useFinanceFlowData.ts` 공유 client 훅이 URL 쿼리(`?month=&mode=`)에 실어 관리한다
  - 이유: 서브라우트 전환으로 세 탭이 한 컴포넌트가 아니라 React state 공유가 불가능하다. React Query 캐시는 전역이라 쿼리 결과는 동일 키로 자동 공유되므로 탭 간 진짜로 이어줘야 하는 값은 이 period뿐이다
- **`PageHeader` actions**: `FinanceHeader`가 활성 라우트로 분기한다 — 자산 탭은 `NewAssetButton`, 수입/소비/저축 탭은 "예산 관리" 링크와 `NewTransactionButton`(`features/finance/save-transaction`, "거래내역 등록")이 나란히 노출된다
  - 예산 링크는 `/finance/budgets/{slug}` 일반 페이지이고 해당 탭 type을 고정한다(예산 응답에 type이 없어 경로 슬러그로 싣는다). 등록·수정·복제는 그 페이지 안 `FormDialog`

### 자산 탭 5개 위젯

- **대상**: `asset-overview`/`asset-trend`/`asset-composition`/`asset-record-check`/`asset-record-list`
- **기준 월 상태**: 위젯끼리 cross-import가 금지돼 있고 Server Component는 함수를 prop으로 넘길 수 없어, `asset-overview`(월 선택 UI)와 `asset-record-check`(선택된 월 기준 점검)가 공유하는 "기준 월" 상태는 `app/(main)/finance/(dashboard)/AssetTabView.tsx`(app 레이어)가 소유하고 각 위젯에 `month`/`onMonthChange` prop으로 흘려보낸다
  - `market-holiday-calendar`류의 `marketPanels` slot 패턴과 같은 이유의 같은 해법이다
  - `asset-trend`·`asset-composition`도 같은 `month`를 받아(Shell → Inner) 집계 창의 끝을 선택된 월로 앵커링한다(서버 `trend`/`composition`의 `endMonth` 파라미터). 값이 없으면 최신 기록 기준으로 폴백한다
- **집계 창 길이**: 카드 헤더(`CardAction`)의 `shared/ui/SegmentedToggle`(12/24/36개월/전체, `MONTHLY_TREND_RANGE_OPTIONS`)로 고르며, `'all'`은 `months`를 생략해 기록 전체 월을 쓴다
  - 기간 상태(`trendMonths`, 연간 차트는 `trendYears` 5/10년/전체)는 `FinancePeriodProvider`가 소유해 자산 두 차트와 수입/소비/저축 월간 추이가 공유하고 탭 전환 후에도 유지된다(새로고침엔 초기화)
  - 수입/소비/저축 추이는 서버 `transactions/trend` 쿼리를 위젯이 직접 쓴다(`'all'`은 `range` 생략). 로딩이 분리돼 기간 변경 시 추이 카드만 스켈레톤이 된다
- **구조·순서**: `asset-trend`(recharts LineChart)·`asset-composition`(recharts 스택 BarChart ×2)은 각각 Shell + `next/dynamic({ ssr: false })` Inner 분리 구조다. 모바일/PC 모두 추이-구성비 순서다
- **서버 집계 응답을 그대로 그린다**: 순자산·카테고리별/자산군별 현황·구성비·기록 점검은 위젯 계층에서 원본 목록으로 다시 계산하지 않는다
  - `assetClass`/`market` 라벨은 `useMeta()`의 `labelOf('assetClasses'|'markets', code)`, L1 카테고리 라벨은 `formatAssetL1CategoryLabel(id)`로 얻는다(위젯에서 직접 라벨 맵을 두지 않는다)

### 가계부 금액 감추기

- **구성**: 설정 탭 토글(`features/finance/hide-amounts`, localStorage 영구)과 `FinanceHeader` 눈 아이콘(세션 한정 일시 공개, 가계부를 떠나면 해제)이 `shared/lib/hooks/use-amount-hidden.ts` 모듈 스토어(`useSyncExternalStore`)를 공유한다
- **규칙**: 자산·수입·소비·저축 탭에서 금액을 표시하는 위젯은 `fmtKrw`/`fmtSignedKrw` 결과를 반드시 `maskIfHidden()`으로 감싼다(새 위젯·새 표시 지점 추가 시 누락 주의)
  - KPI 요약은 `masked`일 때 `RevealableValue`로 값별 보기 버튼을 둔다
  - 차트 Y축 눈금(만원 축약)과 탭 밖 화면(예산 관리·일괄 등록)은 의도적으로 마스킹하지 않는다
- **SSR**: hydration 첫 렌더는 설정을 읽기 전(`hidden === null`)이라 가린 상태로 그린다. 이유: 실제 금액이 깜빡이지 않게 한다

### asset-settings/AssetSettingsPanel

- `/finance` 설정 탭의 조합 위젯이다. `features/finance/manage-categories`(카테고리 CRUD)·`manage-accounts`(계좌 CRUD)·`manage-strategy-suggestions`(운용전략 추천 목록 — 계좌관리 아래)·`manage-group`(그룹 멤버·초대)을 `SettingsPageContent`와 동일한 "Surface 카드로 묶기" 패턴으로 나열한다
- 화이트리스트 밖 페이지 위젯이라 다른 widget에서 import 금지다 — `app/(main)/finance/(dashboard)/settings/page.tsx`(app 레이어)만 마운트한다
