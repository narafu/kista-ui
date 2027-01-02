# 가계부(finance) — 화면(`screens/finance-*`)

도메인 규칙은 `domains/finance/CLAUDE.md`.

## /finance 탭 구조

- **5탭이 각각 실제 라우트**: `/finance`(자산, 첫 탭)·`/finance/income`·`/finance/expense`·`/finance/saving`·`/finance/settings`, 전부 `app/(main)/finance/(dashboard)/` 라우트 그룹(URL엔 드러나지 않음) 아래에 있다
  - `(dashboard)/layout.tsx`(Server)가 `monthlyClosing`/`financeGroupList` 공통 prefetch + `HydrationBoundary`와 `screens/finance-shell/FinanceHeader`(client, 탭바+`PageHeader`, 활성 탭에 따라 actions 분기)를 소유한다. 자산 기록 목록은 월 필수라 자산 탭 `page.tsx`가 summary의 month로 따로 prefetch한다
  - `/finance/new`·`/finance/bulk-register`·`/finance/[id]/edit`는 이 그룹 밖 형제 라우트라 탭 UI 영향을 받지 않는다(통계 메뉴와 동일 패턴, `docs/agents/architecture.md` 참고)
  - 기간 상태 `FinancePeriodProvider`는 그룹 밖 `app/(main)/finance/layout.tsx`가 감싼다. 이유: `(dashboard)` 안에 두면 등록·수정·복제·예산·일괄 등록 화면(형제 라우트)을 다녀올 때 다시 마운트돼 고른 월·모드·추이 기간이 초기화된다. 자산 목록 필터(카테고리·자산군·시장·메모)도 같은 레이아웃의 `AssetFilterProvider`가 가져 수정을 다녀와도 남고, 새 기록을 등록하면(복제·일괄 등록 포함) 비운다(새 기록이 필터에 가리지 않게). 거래내역 필터는 `FlowPageView`의 로컬 상태다
  - `(dashboard)/page.tsx`(Server, 기본 월 요약 프리페치)+`screens/finance-assets/AssetTabView.tsx`(client)가 자산 탭(자산 카드 5개, `NewAssetButton`)을 담당하고, `settings/page.tsx`는 `screens/finance-settings/asset-settings/AssetSettingsPanel`만 렌더한다
- **수입/소비/저축 3탭**(`(dashboard)/(flow)/income|expense|saving/page.tsx`, 공통 `(flow)/layout.tsx`가 카테고리 3종·자동 월 보정용 최신 거래일을 클라이언트와 같은 키로 프리페치 — 없으면 이 넷을 기다린 뒤 집계·목록을 받는 요청 2단이 된다. 주소로 처음 열 때는 `screens/finance-flow/FlowPage`가 기본 달의 요약·예산 대비도 프리페치한다 — 탭 이동에는 하지 않는다, 조회 동안 이전 탭에 멈춘다): `screens/finance-flow/finance-summary`·`screens/finance-flow/finance-budget-progress`(INCOME/EXPENSE/SAVING 전부 허용, 셋 다 예산 대비 렌더)·`screens/finance-flow/finance-trend`·`screens/finance-flow/finance-record-list`를 이 순서로, `type: FlowType` prop 하나로 재사용한다(탭별 전용 화면을 만들지 않는다)
  - 세부 데이터 흐름(서버 집계 쿼리·커서 거래 목록·카테고리 인덱스)은 `domains/finance/CLAUDE.md` "거래내역(`transactions`)·예산(`budgets`)" 참고
- **기간 상태**(`Period = {month, mode}`): 사용자가 고른 월·모드는 `domains/finance/ui/FinancePeriodProvider`(React 상태, `app/(main)/finance/layout.tsx`)가 들고 `screens/finance-flow/useFinanceFlowData.ts`가 읽는다. URL 쿼리에 싣지 않는다 — 자동 선택월까지 URL에 박혀 재평가가 봉인되던 버그가 있었고, 새로고침엔 초기화가 의도다
  - 이유: 서브라우트 전환으로 세 탭이 한 컴포넌트가 아니라 탭 간 이어줄 값을 레이아웃의 Provider가 든다. React Query 캐시는 전역이라 쿼리 결과는 동일 키로 자동 공유되므로 이어줘야 하는 값은 이 period뿐이다. 자동 선택월(데이터 있는 최근 달)은 Provider가 아니라 훅 로컬 상태다
- **거래내역 필터(카테고리 경로·메모 검색어)**는 `FlowPageView`가 소유한다: 예산 대비 행을 누르면 카테고리를 걸면서 메모를 비우고 포커스를 목록으로 옮긴다. 이유: 남은 메모가 함께 걸리면 누른 카테고리가 빈 결과로 보인다. 자산 탭은 월 전량을 이미 받은 목록이라 `AssetTabView`가 다른 필터를 비우고 카테고리만 건다(거래 목록을 다시 마운트하면 로딩 줄로 접혀 스크롤 위치가 어긋난다)
- **`PageHeader` actions**: `FinanceHeader`가 활성 라우트로 분기한다 — 자산 탭은 `NewAssetButton`, 수입/소비/저축 탭은 "예산 관리" 링크와 `NewTransactionButton`(`domains/finance/save-transaction`, "거래내역 등록")이 나란히 노출된다
  - 예산 링크는 `/finance/budgets/{slug}` 일반 페이지이고 해당 탭 type을 고정한다(예산 응답에 type이 없어 경로 슬러그로 싣는다). 등록·수정·복제는 그 페이지 안 `FormDialog`

## 자산 탭 카드 5개

- **대상**: `screens/finance-assets/`의 `asset-overview`/`asset-trend`/`asset-composition`/`asset-record-check`/`asset-record-list`
- **기준 월 상태**: `asset-overview`(월 선택 UI)와 `asset-record-check`(선택된 월 기준 점검)가 공유하는 "기준 월" 상태는 `screens/finance-assets/AssetTabView.tsx`가 소유하고 각 카드에 `month`/`onMonthChange` prop으로 흘려보낸다. 이유: 두 카드의 공통 부모가 거기고, Server Component인 page는 함수를 prop으로 넘길 수 없다
  - `asset-trend`·`asset-composition`도 같은 `month`를 받아(Shell → Inner) 집계 창의 끝을 선택된 월로 앵커링한다(서버 `trend`/`composition`의 `endMonth` 파라미터). 값이 없으면 최신 기록 기준으로 폴백한다
- **집계 창 길이**: 카드 헤더(`CardAction`)의 `shared/ui/SegmentedToggle`(12/24/36개월/전체, `MONTHLY_TREND_RANGE_OPTIONS`)로 고르며, `'all'`은 `months`를 생략해 기록 전체 월을 쓴다
  - 기간 상태(`trendMonths`, 연간 차트는 `trendYears` 5/10년/전체)는 `domains/finance/ui/FinancePeriodProvider`가 소유해 자산 두 차트와 수입/소비/저축 월간 추이가 공유하고 탭 전환 후에도 유지된다(새로고침엔 초기화)
  - 수입/소비/저축 추이는 서버 `transactions/trend` 쿼리를 카드가 직접 쓴다(`'all'`은 `range` 생략). 로딩이 분리돼 기간 변경 시 추이 카드만 스켈레톤이 된다
- **구조·순서**: `asset-trend`(recharts LineChart)·`asset-composition`(recharts 스택 BarChart ×2)은 각각 Shell + `next/dynamic({ ssr: false })` Inner 분리 구조다. 모바일/PC 모두 추이-구성비 순서다
- **서버 집계 응답을 그대로 그린다**: 순자산·카테고리별/자산군별 현황·구성비·기록 점검은 화면에서 원본 목록으로 다시 계산하지 않는다
  - `assetClass`/`market` 라벨은 `useMeta()`의 `labelOf('assetClasses'|'markets', code)`, 루트 카테고리 라벨은 `useAssetCategoryLabel()`로 얻는다(화면에 라벨 맵을 따로 두지 않는다)
  - 카테고리 항목은 응답 기준으로 그린다: 서버가 요약 `categoryBreakdown`·추이 `byCategory`·구성비 CATEGORY에 고정 L1 4개 뒤로 사용자가 만든 자산 루트·관리자가 더한 시스템 루트·기록이 가리키는 삭제된 루트를 sortOrder·이름 순으로 붙인다. `orderedAssetCategoryIds`(고정 L1 + 응답 순서)로 항목·색 순서를 정하고 `assetCategoryColor(orderedIds, id)`로 색을 매겨 세 카드가 같은 색이다. 고정 목록으로 그리면 그 밖의 루트가 빠져 합계·구성비가 100%에 못 미친다
  - 목록에 없는 id(삭제된 루트)는 "삭제된 카테고리"(`DELETED_CATEGORY_LABEL`)로 보이고, 카테고리별 현황에서 그 행은 누를 수 없다(기록 목록 필터로 고를 수 없다). 구성비 범례는 고정 L1과 금액이 잡힌 루트만 올린다. 기록 점검 `missingCategoryIds`에는 사용자 루트도 오며 목록에서 이름을 찾는다
- **증감 색**: 전월·전년 대비 증감은 자산·수입·소비·저축 모두 회색에 부호로만 보인다. 빨강·파랑은 시세·손익 방향 전용이라, 좋고 나쁨이 항목마다 반대인(부채·소비) 가계부에 쓰면 뜻이 섞인다
- 일괄 등록은 대상 월에 이미 기록이 있거나 확인하지 못했으면 건수를 안내하고 확인창을 거친다 — 서버는 중복을 막지 않고 그대로 더한다. 방금 이 화면에서 저장한 건은 세지 않는다. 저장 여부를 확인하지 못한 줄은 포함을 끄고 "저장 확인 필요"로 표시하며, 전체 포함 스위치로도 켜지지 않는다(가계부에서 확인한 뒤 한 줄씩 켠다)

## 가계부 금액 감추기

- 금액은 `Amount`(`ui.md` "공용 UI 사용 규칙")로 그린다. 가계부 고유: `FinanceHeader` 눈 아이콘이 화면의 금액 전체를 세션 한정으로 공개하고 가계부를 떠나면 해제한다
- 추이 차트 Y축 눈금도 가린다(`krwYAxis`의 `masked`). 탭 밖 화면 중 일괄 등록만 의도적으로 가리지 않는다(입력 중인 값을 확인하는 화면)

## finance-settings/AssetSettingsPanel

- `/finance` 설정 탭을 조립한다. `domains/finance/manage-categories`(카테고리 CRUD)·`manage-accounts`(계좌 CRUD)·`manage-strategy-suggestions`(운용전략 추천 목록 — 계좌관리 아래)·`manage-group`(그룹 멤버·초대)을 나열한다. 구역마다 매니저가 자기 `Surface`와 머리를 갖고, 제목·설명·오른쪽 위 추가 버튼은 `domains/finance/ui/SettingsSectionHeader`로 맞춘다(그룹은 제목만)
