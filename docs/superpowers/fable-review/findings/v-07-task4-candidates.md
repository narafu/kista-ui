# v-07 task 4 — 검증할 것이 없는 테스트 케이스 후보표

날짜: 2026-12-06 (읽기 전용 조사, 테스트·코드 수정 없음). 제외 영역(auth/proxy/session, 주문 금액·payload, 05 가이드 대상, create-strategy, 브로커·KIS, TradeNotificationBridge)은 보지 않았다.

원 가이드의 80~120건 추정은 e-test-bloat.md 기준이고, 현재 코드는 이미 대부분 정리돼 있다. 힌트 11건 중 queryKeys 2파일·`entities/account|stats/api/index.test.ts`·`widgets/revealable-value/*`는 파일이 없다(삭제/이동됨). `DashboardLogoutErrorToast`는 `ERROR_MESSAGES[error] ?? 폴백` 분기와 쿼리 정리가 있어 후보에서 제외했다.

집계(Opus 판정 뒤): 삭제 13행(it.each 포함 19케이스) / 보류 6행 / 11개 파일 (전체 파일 삭제 가능 3개: status.test.ts, createQueryClient.test.ts, TradesTab.test.tsx)

| 파일 | 케이스(describe > it 제목) | 유형 | 대상 코드 file:line | 이유 | 판정 |
|---|---|---|---|---|---|
| entities/user/model/status.test.ts | USER_STATUS_TONE > maps every user status to its semantic tone | R | entities/user/model/status.ts:6 | 상수 테이블을 같은 리터럴로 `toEqual` 재진술. `Record<UserStatus,…>`가 키 누락을 막는다 | 삭제 |
| entities/user/model/status.test.ts | userStatusColorVar > %s returns the %s CSS variable (it.each 3건) | R | entities/user/model/status.ts:12,22 | 맵 조회만 하는 함수(분기 없음)에 소스 값을 그대로 복사한 기대값 | 삭제 |
| (파일 단위) entities/user/model/status.test.ts | — | — | — | 위 4케이스가 파일 전부(`parseUserStatus` 테스트는 이 파일에 없음) → 파일 통째 삭제 | 삭제 |
| entities/finance/lib/colors.test.ts | assetCategoryColor > L1 카테고리 4개에 서로 다른 색을 배정한다 | R | entities/finance/lib/colors.ts:16,31 | 상수 팔레트·인덱스 조회 결과의 `Set.size` 점검 | 보류 — Opus: 값 재진술이 아니라 "서로 다르다"는 불변식이다. 팔레트를 고칠 때 중복을 잡는다 |
| entities/finance/lib/colors.test.ts | assetClassColor > AssetClass 6종에 서로 다른 색을 배정한다 | R | entities/finance/lib/colors.ts:16,43 | 위와 같음(6종 enum 복사 + 팔레트 길이 6) | 보류 — 위와 같은 불변식 |
| entities/finance/lib/colors.test.ts | assetClassColor > 같은 자산군은 항상 같은 색을 반환한다 | R | entities/finance/lib/colors.ts:43 | `f(x)===f(x)` 항등 단언. 순수 함수라 실패할 수 없다 | 삭제 |
| entities/finance/lib/colors.test.ts | assetCategoryColor > 알 수 없는 카테고리 ID는 muted-foreground로 폴백한다 | — | colors.ts:25-27 | `index<0` 분기가 있어 후보 아님 → 유지. 파일은 이 1케이스가 남는다(전체 삭제 아님) | 유지 |
| entities/order/model/signal.test.ts | warningTone > %s → %s (it.each 6건) | R | entities/order/model/signal.ts:7-14 | `WARNING_TONE_RULES` 표를 같은 코드·톤으로 다시 적은 것. 표에 없는 코드 폴백(`?? 'warn'`)은 이 케이스들이 검증하지 않는다 | 삭제 |
| entities/order/model/signal.test.ts | topOrderWarning > maps unplaced to warn tone | R | entities/order/model/signal.ts:21-24 | 표 한 줄(SELL_UNPLACED→warn) 재진술. 우선순위 케이스가 같은 경로를 이미 통과한다. 파일에는 null/우선순위 2케이스가 남는다 | 삭제 |
| shared/lib/query/createQueryClient.test.ts | createQueryClient > applies the shared mutable-data defaults | R | shared/lib/query/createQueryClient.ts:36-42 | 옵션 상수를 import해 같은 값과 `toBe`(retry 0·refetchOnWindowFocus false는 리터럴 복사). 파일의 유일한 케이스 → 파일 통째 삭제. 단 "기본값 변경 시 알림" 역할을 원하면 보류로 돌릴 것 | 삭제 |
| widgets/account-detail/TradesTab.test.tsx | TradesTab > forwards the accountId to useAccountCycleHistoryQuery and titles the table 잔고 이력 | P | widgets/account-detail/TradesTab.tsx:10-24 | 훅을 `id!`로 감싸 `CycleHistoryTable`에 넘기는 래퍼. 제목·id 전달만 단언 | 삭제 |
| widgets/account-detail/TradesTab.test.tsx | TradesTab > calls fetchNextPage from the injected hook when 더 보기 is clicked | P | 위와 같음 | 주입한 훅의 fetchNextPage 호출은 `widgets/cycle-history/CycleHistoryTable.test.tsx:118`이 이미 검증. (파일 통째 삭제 가능) | 삭제 |
| app/(main)/finance/(dashboard)/(flow)/useFinanceFlowData.test.tsx | setPeriod는 프로바이더 setter로 그대로 전달된다 | P | useFinanceFlowData.ts:28,107 | 훅이 `useFinancePeriod`의 setPeriod를 구조분해해 그대로 반환. 변환·분기 없음. 파일의 다른 케이스는 유지 | 삭제 |
| shared/ui/RevealableValue.test.tsx | falls back to the default masked placeholder when hiddenDisplay is not provided | P | shared/ui/RevealableValue.tsx:13 | 기본 prop 값(`'••••••••'`) 렌더. 첫 케이스("hidden display by default")가 같은 기본 마스킹 경로를 통과. 파일의 다른 케이스는 유지 | 삭제 |
| widgets/account-detail/AccountDetailTabs.test.tsx | passes hydrated strategy-query data to StrategyList | P | widgets/account-detail/AccountDetailTabs.tsx:20-21,48,60 | `data?.items`를 캐스팅해 스텁 StrategyList에 넘기는 props 전달 확인뿐. 파일의 다른 케이스는 유지 | 삭제 |
| widgets/asset-trend/AssetTrend.test.tsx | 기간·기준 월로 서버 추이를 조회한다(전체는 그대로 넘겨…) | P | widgets/asset-trend/AssetTrendInner.tsx:62 | 인자를 훅에 그대로 넘기는지 mock 호출만 단언(변환 없음). 쿼리 옵션의 months 생략은 entities 쪽 queryOptions 테스트 관할 | 삭제 |
| entities/error-log/api/index.test.ts | reportClientError > POST /api/client-errors로 전달한다 | P | entities/error-log/api/index.ts:6-13 | 얇은 래퍼가 `api.POST`에 body를 그대로 전달. 전송은 shared/api가 검증. keepalive·실패 무시 케이스는 래퍼 고유 동작이라 유지 | 삭제 |
| features/settings/theme-select/ThemeCards.test.tsx | ThemeCards > marks the active theme card as selected | — | features/settings/theme-select/ThemeCards.tsx:36-40 | 파일 유일 케이스. `mounted && (theme ?? 'system') === o.key` 분기가 있어 단순 전달은 아니다. 다만 선택 표시 외 검증 없음 | 보류 |
| widgets/strategy-detail/StrategyMetaSection.test.tsx | StrategyMetaSection SummaryGrid > 분할 · 예수금 · … 타일을 보이고 "시작 예수금"은 없다 | R | widgets/strategy-detail/StrategyMetaSection.tsx | 라벨 문구 존재 재진술. 다만 "시작 예수금 없음"은 개명 회귀 방지 의도일 수 있음 | 보류 |
| entities/meta/api/index.test.ts | getMetaBundle > fetches meta without Data Cache so admin settings apply immediately | P | entities/meta/api/index.ts:8-12 | URL·`cache:'no-store'` 호출 단언. 얇은 래퍼지만 `no-store`는 의도된 계약(주석) → 삭제 시 회귀 방지 상실 | 보류 |
| widgets/asset-trend/AssetTrend.test.tsx | 카테고리별 모드의 보조 선택자는 기본값이 전체다 | P | widgets/asset-trend/AssetTrendInner.tsx | 기본 선택 렌더. 사용자 눈에 보이는 초기 상태라 가치가 있는지 판단 필요 | 보류 |

## 파일별 삭제 후 상태
- 파일 통째 삭제: entities/user/model/status.test.ts, shared/lib/query/createQueryClient.test.ts, widgets/account-detail/TradesTab.test.tsx
- 케이스만 삭제(파일 유지): colors.test.ts(폴백·서로 다른 색 3케이스 남음), signal.test.ts(2케이스), useFinanceFlowData.test.tsx, shared/ui/RevealableValue.test.tsx, AccountDetailTabs.test.tsx, AssetTrend.test.tsx, error-log/api/index.test.ts(2케이스)

## 확인 후 후보에서 뺀 것
- entities/user/api/index.test.ts(reapply: 분기·갱신 순서 검증), entities/fcm/api/index.test.ts(전부 분기), VrFieldControls it.each(필드별 오류 연결 — 실제 배선 검증), AssetRecordCheck "completed=false 기본값"(`isMonthClosed` 로직 경유), AccountSummaryCard 마스킹 기본값(accountNoMasked 전달 경로 검증).
- 한계: 225개 테스트 파일 전수 정독이 아니라 제목 키워드 grep + 원 힌트 확인 기준이다. 누락 가능성이 있다.
