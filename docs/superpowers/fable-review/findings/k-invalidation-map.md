# K. 무효화 대조표 (지침서 02 태스크 4)

- 측정 커밋: `8a7e8131` (작업 트리에 타입 SSOT 작업 미커밋 변경이 있으나 mutation·queryKeys 파일은 무관)
- 측정 방법: `git grep -nE "useMutation[<(]"` 34개 정의 지점(제네릭 `useMutation<…>`는 `useMutation(` 검색에 안 잡힘 — 18개만 나오므로 주의). 공용 래퍼(`useInvalidateFinanceMutation`·`useStrategySaveMutation`·`useRemoveFromListsMutation`·`useAdminUserMutation`)가 여러 export 훅을 만들어 **export 훅 기준 70개**.
- features/widgets/app에는 `useMutation` 정의가 없다(전부 entities). 다만 호출부가 `invalidateQueries`를 추가로 건다(아래 6절).

| 항목 | 수 |
|---|---|
| 총 mutation 훅 | 70 |
| 자동형 | 51 (이 중 무효화 비대상 3: backtest·testBrokerConnection·deleteMe) |
| 캐시직접형(도메인 hook 유지) | 19 |
| 차이 있는 행 (자동형 51 중) | 41 — 좁아짐 36, 넓어짐+좁아짐 혼합 3, 넓어짐 2 |
| 차이 없음(같음) | 10 |

## 0. 규칙 해석 (대조 기준)

- 리소스 경로 = 마지막 `{…}` 세그먼트와 그 뒤를 **모두** 제거(예시 `/transactions/{id}/share` → `/transactions`와 일치). 따라서 `POST /api/accounts/{accountId}/trading-cycles` → `/api/accounts`, `PATCH /api/trading-cycles/{id}/pause` → `/api/trading-cycles`, 중첩 `PATCH /api/admin/privacy-trade-bases/{baseId}/orders/{orderId}` → `/api/admin/privacy-trade-bases/{baseId}/orders`(GET 없음, 부모 목록에 못 닿음).
- "접두"는 경로 문자열 접두 기준이고, 구체 id가 들어간 쿼리는 `{id}`를 실제 값으로 채운 경로로 본다(그래서 `strategies/{id}/status`는 해당 accountId의 전략 쿼리만 잡는다). 이 채움 방식은 지침서에 명시가 없어 가정이다.
- 가정: 캐시직접형은 전역 자동 무효화를 **끌 수 있어야** 한다. 못 끄면 `PUT /api/accounts/{id}`가 `/api/accounts` 아래 전부(상세·시세·ledger-totals·계좌별 전략 목록·포트폴리오·cycle-history·시드 미리보기), 전략 mutation이 `/api/trading-cycles` 아래 전부를 추가로 재조회한다.
- 약어: AS=`/api/finance/asset-snapshots`, TX=`/api/finance/transactions`, CAT=`/api/finance/categories`, BUD=`/api/finance/budgets`, FACC=`/api/finance/accounts`, BRP=`/api/finance/bulk-register/preview`, ADM=`/api/admin`. "현행"은 `invalidateQueries` 대상. AGG(aggregatesRoot)=asset-summary(`AS/summary`)·asset-trend(`AS/trend`)·asset-composition(`AS/composition`)·asset-check(`AS/check`)·flow-summary(`TX/summary`)·flow-trend(`TX/trend`)·budget-progress(`TX/budget-progress`)·bulk-register-preview(BRP).

## 1. Mutation 대조표

### finance (`entities/finance/hooks/useFinanceMutations.ts`, 33개)

| 도메인 | 훅 (file:line) | 메서드+경로 | 현행 무효화 키 → GET | 캐시 직접 | 새 규칙 자동 대상 | 차이 / 필요 meta.invalidates | 분류 |
|---|---|---|---|---|---|---|---|
| finance | useCreateAssetSnapshotMutation :67 | POST AS | assetSnapshotsRoot(AS list)+AGG 8종 | - | AS 이하: list+summary/trend/composition/check | 좁아짐 — flow-summary/trend·budget-progress(자산과 무관, 제거 타당), BRP 상실. meta: `[BRP]` | 자동형 |
| finance | useShareAssetSnapshotMutation :76 | PATCH AS/{id}/share | 동일 | - | 동일(AS) | 좁아짐 — meta `[BRP]` | 자동형 |
| finance | useUnshareAssetSnapshotMutation :88 | PATCH AS/{id}/unshare | 동일 | - | 동일 | 좁아짐 — meta `[BRP]` | 자동형 |
| finance | useUpdateAssetSnapshotMutation :97 | PUT AS/{id} | 동일 | - | 동일 | 좁아짐 — meta `[BRP]` | 자동형 |
| finance | useDeleteManyAssetSnapshotsMutation :114 | DELETE AS/{id} ×N(allSettled) | assetSnapshotsRoot+aggregatesRoot (성공 1건 이상일 때만) | - | 동일(AS) | 좁아짐 — meta `[BRP]`. 주의: mutationFn이 reject하지 않아 자동 무효화는 전부 실패해도 발동(현행은 0건 성공 시 생략) | 자동형 |
| finance | useSetMonthlyClosingMutation :153 | PATCH `/api/finance/monthly-closings/{month}` | 없음 | synchronizeListQueries(monthlyClosings) | `/api/finance/monthly-closings` | N/A | 캐시직접형 |
| finance | useCreateFinanceCategoryMutation :176 | POST CAT | categoriesRoot(CAT list 4타입)+AGG | - | CAT list(4타입)만 | 좁아짐 — AGG 상실. 키 주석상 카테고리명이 걸린 것은 asset-check·budget-progress·BRP. meta `[AS/check, TX/budget-progress, BRP]`(현행과 완전히 같으려면 AGG 8종 전부) | 자동형 |
| finance | useUpdateFinanceCategoryMutation :184 | PUT CAT/{id} | 동일 | - | 동일 | 좁아짐 — meta 동일 | 자동형 |
| finance | useDeleteFinanceCategoryMutation :192 | DELETE CAT/{id} | 동일 | - | 동일 | 좁아짐 — meta 동일 | 자동형 |
| finance | useShareFinanceCategoryMutation :201 | PATCH CAT/{id}/share | 동일 | - | 동일 | 좁아짐 — meta 동일 | 자동형 |
| finance | useUnshareFinanceCategoryMutation :209 | PATCH CAT/{id}/unshare | 동일 | - | 동일 | 좁아짐 — meta 동일 | 자동형 |
| finance | useCreateSystemFinanceCategoryMutation :218 | POST `/api/admin/finance/categories` | systemCategoriesRoot → 같은 경로 GET | - | 같은 경로 | 같음 | 자동형 |
| finance | useUpdateSystemFinanceCategoryMutation :226 | PUT `/api/admin/finance/categories/{id}` | 동일 | - | 동일 | 같음 | 자동형 |
| finance | useDeleteSystemFinanceCategoryMutation :234 | DELETE 동일/{id} | 동일 | - | 동일 | 같음 | 자동형 |
| finance | useCreateFinanceTransactionMutation :262 | POST TX | transactionsRoot(TX list·latest)+AGG | - | TX 이하: list·latest+summary·trend·budget-progress | 좁아짐 — asset-*(무관, 제거 타당)·BRP 상실. meta `[BRP]` | 자동형 |
| finance | useUpdateFinanceTransactionMutation :270 | PUT TX/{id} | 동일 | - | 동일 | 좁아짐 — meta `[BRP]` | 자동형 |
| finance | useDeleteFinanceTransactionMutation :278 | DELETE TX/{id} | 동일 | - | 동일 | 좁아짐 — meta `[BRP]` | 자동형 |
| finance | useShareFinanceTransactionMutation :286 | PATCH TX/{id}/share | 동일 | - | 동일 | 좁아짐 — meta `[BRP]` | 자동형 |
| finance | useUnshareFinanceTransactionMutation :294 | PATCH TX/{id}/unshare | 동일 | - | 동일 | 좁아짐 — meta `[BRP]` | 자동형 |
| finance | useCreateFinanceBudgetMutation :306 | POST BUD | budgetsRoot(BUD list)+AGG | - | BUD list만 | 좁아짐 — budget-progress 필수 상실. meta `[TX/budget-progress]` | 자동형 |
| finance | useUpdateFinanceBudgetMutation :314 | PUT BUD/{id} | 동일 | - | 동일 | 좁아짐 — meta 동일 | 자동형 |
| finance | useDeleteFinanceBudgetMutation :322 | DELETE BUD/{id} | 동일 | - | 동일 | 좁아짐 — meta 동일 | 자동형 |
| finance | useShareFinanceBudgetMutation :330 | PATCH BUD/{id}/share | 동일 | - | 동일 | 좁아짐 — meta 동일 | 자동형 |
| finance | useUnshareFinanceBudgetMutation :338 | PATCH BUD/{id}/unshare | 동일 | - | 동일 | 좁아짐 — meta 동일 | 자동형 |
| finance | useCreateFinanceAccountMutation :362 | POST FACC | accountsRoot(FACC list) | - | FACC list | 같음 | 자동형 |
| finance | useUpdateFinanceAccountMutation :370 | PUT FACC/{id} | aggregatesRoot (+sync 후) | synchronizeListQueries(accounts, upsertById) | FACC list(참고) | N/A — 직접형 유지, AGG(check·BRP)는 호출 훅에 남음 | 캐시직접형 |
| finance | useDeleteFinanceAccountMutation :383 | DELETE FACC/{id} | aggregatesRoot (+sync) | synchronizeListQueries(accounts, filter) | FACC list(참고) | N/A | 캐시직접형 |
| finance | useShareFinanceAccountMutation :399 | PATCH FACC/{id}/share | accountsRoot+AGG | - | FACC list | 좁아짐 — meta `[AS/check, BRP]` | 자동형 |
| finance | useUnshareFinanceAccountMutation :407 | PATCH FACC/{id}/unshare | 동일 | - | 동일 | 좁아짐 — meta 동일 | 자동형 |
| finance | useRemoveFinanceGroupMemberMutation :417 | DELETE `/api/finance/groups/{groupId}/members/{userId}` | financeKeys.all(finance 전부) | - | `/api/finance/groups/{groupId}/members`만(groupMembers) | 좁아짐(큼) — 그룹 목록·모든 finance 목록이 새 스코프로 재조회돼야 함. meta `['/api/finance']` | 자동형 |
| finance | useCreateFinanceGroupInvitationMutation :428 | POST `/api/finance/groups/{groupId}/invitations` | financeKeys.all | - | `/api/finance/groups` 이하(groups list+members) | 좁아짐(큼) — meta `['/api/finance']` | 자동형 |
| finance | useBulkRegisterFinanceMutation :441 | POST `/api/finance/bulk-register` | financeKeys.all | - | `/api/finance/bulk-register` 이하(BRP만) | 좁아짐 — 자산·거래 목록·AGG 상실. meta `[AS, TX]` (AS는 asset-* 집계 포함, TX는 flow 집계 포함) | 자동형 |
| finance | useRespondToInvitationMutation :449 | PATCH `/api/finance/invitations/{code}` | financeKeys.all | - | `/api/finance/invitations`(GET 없음) | 좁아짐(큼) — meta `['/api/finance']` | 자동형 |

(`:줄`은 export 훅 선언 줄. useMutation 정의 줄은 :116, :155, :253(래퍼 useInvalidateFinanceMutation), :372, :385. 전략 훅(`useStrategyQueries.ts`) 줄은 useMutation 정의 줄 — 래퍼 :64·:248.)

### admin / admin-settings / privacy

| 도메인 | 훅 | 메서드+경로 | 현행 무효화 키 → GET | 캐시 직접 | 새 규칙 자동 대상 | 차이 / meta | 분류 |
|---|---|---|---|---|---|---|---|
| admin-settings | useUpdateAdminSettingsMutation (entities/admin-settings/hooks/useAdminSettings.ts:20) | PUT `/api/admin/settings` | 없음(호출부가 router.refresh + 조건부 usersRoot·stats 무효화) | setQueryData(adminSettingsKeys.all) | `/api/admin/settings` | N/A | 캐시직접형 |
| admin | useDeleteAdminErrorLogsMutation (entities/admin/hooks/useAdminErrorLogs.ts:19) | DELETE `/api/admin/logs/errors/{id}` ×N | errorLogsRoot → `/api/admin/logs/errors` | - | 같은 경로 | 같음(단 allSettled라 전부 실패해도 자동 발동 — 현행은 0건 성공 시 생략) | 자동형 |
| admin | useUpdateAdminStrategyStatusMutation (useAdminQueries.ts:87) | PATCH `/api/admin/accounts/{accountId}/strategies/{strategyId}/status` | strategiesByAccount(accountId) `…/accounts/{id}/strategies` + accountsRoot `/api/admin/accounts` | - | `…/accounts/{accountId}/strategies`만 | 좁아짐 — meta `['/api/admin/accounts']` | 자동형 |
| admin | useApproveUserMutation (useAdminQueries.ts:116, 래퍼 :103) | PATCH `/api/admin/users/{userId}/status` | usersRoot(users list·userOptions: `/api/admin/users`)+stats(`/api/admin/dashboard/stats`) | - | `/api/admin/users` 이하(list·options·**userAccounts**) | 혼합 — 넓어짐(userAccounts `/users/{id}/accounts` 추가 재조회) + 좁아짐(stats 상실). meta `['/api/admin/dashboard/stats']` | 자동형 |
| admin | useRejectUserMutation (:120) | 동일(`status: REJECTED`) | 동일 | - | 동일 | 혼합 — 동일 | 자동형 |
| admin | useChangeUserRoleMutation (:124) | PATCH `/api/admin/users/{userId}/role` | 동일 | - | 동일 | 혼합 — 동일 | 자동형 |
| admin | useDeleteAdminUserMutation (:131) | DELETE `/api/admin/users/{userId}` | adminKeys.all(users·userOptions·userAccounts·stats·trades·accounts·strategiesByAccount·auditLogs·errorLogs) | - | `/api/admin/users` 이하 | 좁아짐(큼) — meta `['/api/admin/dashboard/stats','/api/admin/trades','/api/admin/accounts','/api/admin/logs/audit']`(accounts 이하에 전략 포함). errorLogs는 사용자 삭제와 무관해 보이나 현행은 포함 — 확인 필요 | 자동형 |
| privacy | useCreateAdminPrivacyBaseMutation :29 | POST `/api/admin/privacy-trade-bases` | privacyKeys.all(list+series) | - | `/api/admin/privacy-trade-bases` 이하(list+`/series`) | 같음 | 자동형 |
| privacy | useUpdateAdminPrivacyBaseMutation :38 | PATCH `…/privacy-trade-bases/{id}` | 동일 | - | 동일 | 같음 | 자동형 |
| privacy | useAddAdminPrivacyOrderMutation :47 | POST `…/privacy-trade-bases/{baseId}/orders` | 동일 | - | 동일(마지막 {id}=baseId) | 같음 | 자동형 |
| privacy | useUpdateAdminPrivacyOrderMutation :56 | PATCH `…/{baseId}/orders/{orderId}` | 동일 | - | `…/{baseId}/orders`(GET 없음) | 좁아짐 — meta `['/api/admin/privacy-trade-bases']` | 자동형 |
| privacy | useDeleteAdminPrivacyOrderMutation :65 | DELETE `…/{baseId}/orders/{orderId}` | 동일 | - | 동일 | 좁아짐 — meta 동일 | 자동형 |

### order / strategy

| 도메인 | 훅 | 메서드+경로 | 현행 무효화 키 → GET | 캐시 직접 | 새 규칙 자동 대상 | 차이 / meta | 분류 |
|---|---|---|---|---|---|---|---|
| order | useCancelAllOrdersMutation (entities/order/hooks/useOrderQueries.ts:20) | DELETE `/api/trading-cycles/{id}/execute` | orderKeys.preview(strategyId) → `/api/trading-cycles/{id}/preview` | - | `/api/trading-cycles` 이하 전부(전략 목록·**모든 전략**의 preview·orders·dca-executions·history·validations) | 넓어짐(큼) — 해당 전략 preview 하나만 필요 | 자동형 |
| order | useCancelOneOrderMutation :31 | DELETE `/api/orders/{orderId}` | orderKeys.preview(strategyId) | - | `/api/orders`(GET 없음) | 좁아짐 — meta `['/api/trading-cycles/{strategyId}/preview']`(훅 인자 strategyId로 채움) | 자동형 |
| strategy | useCreateStrategyMutation (entities/strategy/hooks/useStrategyQueries.ts:153) | POST `/api/accounts/{accountId}/trading-cycles` | listAllWithArchived `/api/trading-cycles?includeArchived`(sync 안) | setQueryData(detail)+sync(listAll·listByAccount) | `/api/accounts` 이하 전부(참고) | N/A | 캐시직접형 |
| strategy | useUpdateStrategyMutation (:64 래퍼, 호출 :177) | PUT `/api/trading-cycles/{id}` | 동일 | setQueryData(detail)+sync | `/api/trading-cycles` 이하(참고) | N/A | 캐시직접형 |
| strategy | useReconfigureVrMutation | PUT `…/{id}/vr-config` | 동일 | 동일 | 동일 | N/A | 캐시직접형 |
| strategy | useInjectCapitalMutation | POST `…/{id}/capital-injection` | 동일 | 동일 | 동일 | N/A | 캐시직접형 |
| strategy | useWithdrawCapitalMutation | POST `…/{id}/capital-withdrawal` | 동일 | 동일 | 동일 | N/A | 캐시직접형 |
| strategy | useReconfigureDcaMutation | PUT `…/{id}/dca-config` | 동일 | 동일 | 동일 | N/A | 캐시직접형 |
| strategy | usePauseStrategyMutation (:217) | PATCH `…/{id}/pause` | listAllWithArchived(sync 안) | setQueryData(detail)+sync | 동일 | N/A | 캐시직접형 |
| strategy | useResumeStrategyMutation (:232) | PATCH `…/{id}/resume` | 동일 | 동일 | 동일 | N/A | 캐시직접형 |
| strategy | useDeleteStrategyMutation (:248 래퍼) | DELETE `…/{id}` | 동일 | removeQueries(detail)+setQueryData(listAllWithArchived)+sync | 동일 | N/A | 캐시직접형 |
| strategy | useArchiveStrategyMutation | PATCH `…/{id}/archive` | 동일 | removeQueries(detail)+sync | 동일 | N/A | 캐시직접형 |

전략 mutation의 order·stats·trade·ledger-totals 무효화는 훅이 아니라 호출부 소유(6절).

### account / user / backtest

| 도메인 | 훅 | 메서드+경로 | 현행 무효화 키 → GET | 캐시 직접 | 새 규칙 자동 대상 | 차이 / meta | 분류 |
|---|---|---|---|---|---|---|---|
| account | useUpdateAccountMutation (entities/account/hooks/useAccountMarginQuery.ts:46) | PUT `/api/accounts/{id}` | 없음 | setQueryData(detail)+sync(list) | `/api/accounts` 이하 전부(참고) | N/A | 캐시직접형 |
| account | useUpdateCredentialsMutation :59 | PUT `/api/accounts/{id}/credentials` | 없음 | 동일 | 동일 | N/A | 캐시직접형 |
| account | useDeleteAccountMutation :70 | DELETE `/api/accounts/{id}` | 없음 | removeQueries(detail·pricesRoot)+sync | 동일 | N/A | 캐시직접형 |
| account | useCreateAccountMutation :84 | POST `/api/accounts` | 없음 | setQueryData(detail)+sync | 동일 | N/A | 캐시직접형 |
| account | useTestBrokerConnectionMutation :96 | POST `/api/accounts/connection-tests` | 없음 | - | 경로 그대로(GET 없음) | 같음(무효화 비대상) | 자동형 |
| user | useUpdateNotificationPrefMutation :25 | PATCH `/api/settings/notifications/{type}` | userKeys.me() → `/api/auth/me` (refetchType active, onSettled) | onMutate 낙관적 setQueryData+onError 필드 롤백 | `/api/settings/notifications`(GET 없음) | N/A(직접형; 자동이라면 좁아짐 meta `['/api/auth/me']`) | 캐시직접형 |
| user | useUpdateStrategySuggestionsMutation :57 | PUT `/api/settings/strategy-suggestions` | me → `/api/auth/me` | - | 자기 경로(GET 없음) | 좁아짐 — meta `['/api/auth/me']` | 자동형 |
| user | useUpdateNicknameMutation :69 | PATCH `/api/settings/nickname` | me | - | 동일 | 좁아짐 — meta 동일 | 자동형 |
| user | useDeleteMeMutation :81 | DELETE `/api/auth/me` | 없음 | - | `/api/auth/me`(me 쿼리 재조회) | 넓어짐 — 탈퇴 직후 me 재조회가 401 → `clientFetch` 전역 401 처리(로그아웃·리로드) 유발 가능. 비대상 처리 필요(meta 옵트아웃) | 자동형(비대상) |
| user | useUpdateNotificationChannelMutation :88 | PATCH `/api/settings/notification-channel` | me | - | 자기 경로 | 좁아짐 — meta `['/api/auth/me']` | 자동형 |
| user | useUpdateTelegramMutation :99 | PUT `/api/settings/telegram` | me | - | 자기 경로 | 좁아짐 — meta 동일 | 자동형 |
| user | useDeleteTelegramMutation :111 | DELETE `/api/settings/telegram` | me | - | 자기 경로 | 좁아짐 — meta 동일 | 자동형 |
| backtest | useBacktestMutation (entities/backtest/hooks/useBacktestMutation.ts:12) | **GET** `/api/backtest` (mutation이지만 GET) | 없음 | - | `/api/backtest`(쿼리 없음) | 같음 — GET 계산 요청이라 비대상 | 자동형(비대상) |

## 2. SSE 체결 무효화 (`widgets/layout/TradeNotificationBridge.tsx:12-22` `TRADE_DEPENDENT_KEYS`)

`entities/trade/providers/TradeNotificationProvider.tsx`는 무효화를 하지 않고 `onTrade` 콜백만 부른다(타 도메인 무효화는 Bridge 소유). 순서 의존: strategy lists는 details보다 먼저(detail queryFn이 목록 캐시를 경유).

| 무효화 키 | 키가 가리키는 GET 경로 |
|---|---|
| tradeKeys.all `['trades']` | `/api/accounts/{id}/cycle-history`, `/api/trading-cycles/{id}/history`, `/api/accounts/{id}/portfolio`, `/api/daily-trades` |
| strategyKeys.lists() | `/api/trading-cycles`(listAll·listAllWithArchived), `/api/accounts/{id}/trading-cycles`(listByAccount) |
| strategyKeys.details() | 전용 경로 없음 — `/api/accounts/{accountId}/trading-cycles`에서 찾음(조합) |
| strategyKeys.dcaExecutionsAll() | `/api/trading-cycles/{id}/dca-executions` |
| orderKeys.all | `/api/trading-cycles/{id}/preview`, `/api/trading-cycles/{id}/orders` (배치 `/api/accounts/{id}/trading-cycles/previews`는 preview 키에 심기만 함) |
| statsKeys.summaryAll() | `/api/stats/summary` |
| statsKeys.equityCurveAll() | `/api/stats/equity-curve` |
| statsKeys.cyclesAll() | `/api/stats/cycles` |
| statsKeys.housingComparisonAll() | `/api/stats/housing-benchmark` |

의도적 제외: `strategyKeys.validation`, `housingSeries·housingPriceIndexSeries·etfPriceSeries·housingRegions`. 제외지만 확인할 점(의심): `accountKeys.ledgerTotalsRoot()`(`/api/accounts/{id}/ledger-totals`, 예수금·평가금)와 `strategyKeys.dcaAvailableCash`(시드 미리보기)는 SSE 대상이 아니다. ledger-totals는 체결로 바뀔 값인데 빠져 있어 호출부(전략 mutation)에서만 무효화된다 — 의도인지 누락인지 코드 주석으로는 확인 불가.

## 3. queryKeys 팩토리 → GET 경로

표기: 단일 = 키 하나가 경로 하나. 조합/전용 없음/클라 전용은 별도 표시.

| 팩토리·키 | GET 경로 | 비고 |
|---|---|---|
| accountKeys.list | `/api/accounts` | 단일 |
| accountKeys.detail(id) | `/api/accounts/{id}` | 단일(실제는 `getAccount`, 404→null) |
| accountKeys.ledgerTotals(id) | `/api/accounts/{id}/ledger-totals` | 단일 |
| accountKeys.prices(id,tickers) | `/api/accounts/{id}/prices?ticker…` | 단일(응답 Record 변환) |
| adminKeys.users(params) | `/api/admin/users` | 무한 쿼리 |
| adminKeys.userOptions | `/api/admin/users?size=200` | users와 같은 경로·다른 모양 |
| adminKeys.userAccounts(userId) | `/api/admin/users/{userId}/accounts` | 단일 |
| adminKeys.stats | `/api/admin/dashboard/stats` | 단일 |
| adminKeys.trades | `/api/admin/trades` | 무한 |
| adminKeys.accounts | `/api/admin/accounts` | 무한 |
| adminKeys.strategiesByAccount(id) | `/api/admin/accounts/{id}/strategies` | 단일 |
| adminKeys.auditLogs | `/api/admin/logs/audit` | 무한 |
| adminKeys.errorLogs | `/api/admin/logs/errors` | 무한 |
| adminKeys.all | 위 전부 | 루트 |
| adminSettingsKeys.all | `/api/admin/settings` | 단일 |
| financeKeys.assetSnapshots(month) | `/api/finance/asset-snapshots?month` | 단일 |
| financeKeys.categories(type) | `/api/finance/categories?type` | 단일 |
| financeKeys.systemCategories(type) | `/api/admin/finance/categories?type` | 키는 finance 아래지만 경로는 admin |
| financeKeys.accounts | `/api/finance/accounts` | 단일 |
| financeKeys.monthlyClosings | `/api/finance/monthly-closings` | 단일 |
| financeKeys.groups | `/api/finance/groups` | 단일 |
| financeKeys.groupMembers(groupId) | `/api/finance/groups/{groupId}/members` | 단일 |
| financeKeys.transactions(params) | `/api/finance/transactions` | 무한 |
| financeKeys.latestTransaction(from,to) | `/api/finance/transactions?from&to` | transactions와 같은 경로, 최신 1건 용도 |
| financeKeys.budgets | `/api/finance/budgets` | 단일(`categoryId`·`date` 쿼리 변형은 같은 키 하나?) 확인 필요 |
| financeKeys.assetSummary/Trend/Composition/Check | `…/asset-snapshots/{summary,trend,composition,check}` | 키는 aggregates 아래 — **경로는 asset-snapshots 아래**(키 루트≠경로 접두) |
| financeKeys.flowSummary/flowTrend/budgetProgress | `/api/finance/transactions/{summary,trend,budget-progress}` | 키는 aggregates 아래, 경로는 transactions 아래 |
| financeKeys.bulkRegisterPreview | `/api/finance/bulk-register/preview` | 의존: 자산·거래·카테고리 |
| financeKeys.aggregatesRoot | 위 8개의 합 | 경로 하나가 아닌 **조합 루트**(여러 경로 접두에 걸침) |
| financeKeys.all | `/api/finance` + `/api/admin/finance/categories` 일부 | 루트 |
| marketKeys.* | `/api/market/{session,holidays,candles,fear-greed}` | candles 두 변형 같은 경로. 외부 참조 데이터 |
| orderKeys.preview(strategyId) | `/api/trading-cycles/{id}/preview` | 계좌 배치 `/api/accounts/{id}/trading-cycles/previews` 결과가 심김(경로≠키 1:1) |
| orderKeys.history(strategyId,params) | `/api/trading-cycles/{id}/orders` | 무한 |
| privacyKeys.list | `/api/admin/privacy-trade-bases` | 무한 |
| privacyKeys.series | `/api/admin/privacy-trade-bases/series` | list와 접두 공유 |
| statsKeys.summary(currency) | `/api/stats/summary` | 단일 |
| statsKeys.equityCurve | `/api/stats/equity-curve` | 단일 |
| statsKeys.cycles | `/api/stats/cycles` | 무한 |
| statsKeys.housingComparison | `/api/stats/housing-benchmark` | 단일 |
| statsKeys.housingSeries / housingPriceIndexSeries / etfPriceSeries / housingRegions | `/api/stats/housing-benchmark/{series,index-series,etf-series,regions}` | housingComparison 경로의 하위 — 접두 무효화에 휩쓸림 |
| strategyKeys.listAll / listAllWithArchived | `/api/trading-cycles` / `?includeArchived=true` | 같은 경로 |
| strategyKeys.listByAccount | `/api/accounts/{id}/trading-cycles` | 단일 |
| strategyKeys.detail(id) | **없음** — 계좌별 목록에서 find | 경로 하나에 대응 안 함(조합) |
| strategyKeys.dcaExecutions(id,params) | `/api/trading-cycles/{id}/dca-executions` | 무한 |
| strategyKeys.dcaAvailableCash(accountId,ticker) | `/api/accounts/{id}/strategy-seed-preview` | 시드 미리보기 |
| strategyKeys.validation(target,body) | `POST /api/accounts/{id}/trading-cycle-validations`, `POST /api/trading-cycles/{id}/{update,vr-config}-validations` | **POST 기반 쿼리**, 키 일부는 바디 JSON — GET 접두 규칙 대상 아님 |
| tradeKeys.accountCycleHistory / strategyCycleHistory | `/api/accounts/{id}/cycle-history` / `/api/trading-cycles/{id}/history` | 단일 |
| tradeKeys.portfolio(accountId) | `/api/accounts/{id}/portfolio` | 단일 |
| tradeKeys.dailyRange | `/api/daily-trades?accountIds&from&to` | 단일 |
| userKeys.me | `/api/auth/me` | 변경 경로(`/api/settings/*`)와 불일치 |
| meta(`/api/meta`) | 쿼리 키 없음(서버 `getMetaBundle`, no-store, 별도 MetaProvider) | 클라 캐시 전용 아님; 무효화는 `router.refresh()` |

## 4. 경로 접두 규칙이 닿지 않는 경우(요약)

1. 경로 다른 도메인 의존: user mutation(`/api/settings/*` → `/api/auth/me`), 관리자 사용자 승인(→ `/api/admin/dashboard/stats`), 관리자 전략 상태(→ `/api/admin/accounts`), finance 카테고리·예산·계좌 공유(→ aggregates 중 일부), cancelOneOrder(`/api/orders` → `/api/trading-cycles/{id}/preview`). 전부 `meta.invalidates` 필요.
2. 중첩 자원의 마지막 `{id}` 절단: privacy 주문 수정·삭제는 GET 없는 `…/orders`로 잘려 부모 목록에 못 닿는다. "마지막 `{id}`" 대신 "가장 가까운 GET 있는 조상" 같은 보정이 필요하거나 meta로 보충.
3. 소속 변경(finance 그룹): 3개가 `financeKeys.all`(= `/api/finance` 전체)를 쓰므로 meta `['/api/finance']` 필수.
4. 키 루트≠경로 접두: aggregates 키는 `asset-snapshots/*`·`transactions/*`·`bulk-register/preview` 세 경로 접두에 걸친다. 키→경로 변환 시 이 분산 때문에 "AGG 전체"를 하나의 meta로 못 쓴다.

## 5. 넓어짐 위험 사례

1. **시드 미리보기(`strategyKeys.dcaAvailableCash`, `GET /api/accounts/{id}/strategy-seed-preview`)가 체결 무효화에 휩쓸림.** 현재 SSE는 `strategyKeys.lists()·details()·dcaExecutionsAll()`처럼 하위 키를 골라 건다 — `strategyKeys.all`을 안 쓰는 이유가 시드 미리보기(`staleTime:0` 마운트 재조회)와 validation(입력마다 호출)을 빼기 위해서다. 경로 접두로 바꾸면 전략 목록 경로 `/api/accounts/{id}/trading-cycles`와 시드 미리보기가 같은 접두 `/api/accounts/{id}` 아래라, 목록만 고르고 시드 미리보기를 빼는 접두 하나가 없다. 접두 단위 SSE 설계 시 `/api/accounts/{id}/trading-cycles`와 `/api/trading-cycles`를 개별 열거해야 한다.
2. **전략·주문 mutation의 `/api/trading-cycles` 접두.** 규칙대로면 `PATCH /api/trading-cycles/{id}/pause`·`DELETE …/execute`가 모든 전략의 preview·orders·dca-executions·history·validations(POST 쿼리 포함)와 전략 목록을 재조회한다. cancelAllOrders는 현행 preview 1건 → 전부(넓어짐 큼). validation 재조회는 폼 입력 중 서버 검증 결과를 갈아엎을 수 있다(현재 SSE도 명시적으로 제외).
3. **계좌 mutation의 `/api/accounts` 접두.** 캐시직접형이라 훅 유지 전제지만, 자동 무효화를 끌 수 없으면 `PUT /api/accounts/{id}`가 prices(staleTime 0)·ledger-totals·portfolio·cycle-history·계좌별 전략 목록·시드 미리보기를 모두 재조회한다. 전략 등록(`POST /api/accounts/{accountId}/trading-cycles` → `/api/accounts`)도 동일.
4. **stats 전체 무효화.** 현행 호출부가 `statsKeys.all`을 건다(전략 생성·관리·VR 재설정·자본 조정·DCA·계좌 삭제). 키 기준 `['stats']`는 `/api/stats/housing-benchmark/{series,index-series,etf-series,regions}` 외부 참조 데이터까지 포함해 체결과 무관한 시계열을 다시 받는다. SSE는 이를 피하려고 summaryAll·equityCurveAll·cyclesAll·housingComparisonAll로 쪼갰다. 경로 접두 `/api/stats`로 합치면 SSE의 의도적 제외가 사라지고, `/api/stats/housing-benchmark` 접두도 series·regions를 함께 휩쓴다.
5. **관리자 사용자 승인·거절·역할 변경의 `/api/admin/users` 접두가 `/users/{id}/accounts`(userAccounts)를 추가로 휩쓴다**(현행 `usersRoot`에는 없음). 소폭. 반대로 stats는 놓쳐 meta 필요.
6. **`deleteMe` 자동 무효화.** `/api/auth/me` 접두가 me 쿼리를 재조회해 탈퇴 직후 401 → 전역 401 로그아웃·리로드. 비대상 처리 필수.
7. **allSettled 계열**(`useDeleteMany…`, `useDeleteAdminErrorLogsMutation`): mutationFn이 reject하지 않아 전부 실패해도 자동 무효화가 발동한다. 현행은 성공 1건 이상일 때만 무효화.
8. 보조: 자동 무효화는 `refetchType`을 못 정하므로 `useUserQueries`의 `refetchType:'active'`, `AdminSettingsForm`의 `refetchType:'all'`·`throwOnError:true` 같은 변형은 유지할 수 없다.

## 6. 호출부(features/widgets)에 남은 추가 무효화 — 새 규칙으로 흡수되지 않음

| 호출부 | 걸고 있는 키 | 대상 mutation |
|---|---|---|
| `features/account/edit-account/EditAccountForm.tsx:62-71` | strategyKeys.all·statsKeys.all·orderKeys.all·tradeKeys.all | 계좌 삭제(훅은 직접형) |
| `features/strategy/manage-strategy/useManageStrategyMutations.ts:25-33` | orderKeys.all·statsKeys.all·tradeKeys.all·invalidateLedgerTotals(전 계좌) | 전략 일시중지·재개·삭제·보관 |
| `features/strategy/adjust-capital/CapitalForm.tsx:62-73` | orderKeys.preview(id)·tradeKeys.all·ledgerTotals(accountId)·statsKeys.all | 투자금 추가·인출 |
| `features/strategy/reconfigure-vr/ReconfigureVrForm.tsx:58-65` | orderKeys.all·tradeKeys.all·statsKeys.all·ledgerTotals | VR 재설정 |
| `features/strategy/create-strategy/DcaStrategyForm.tsx:75-80`, `model/useStrategyFormEffects.ts:31-35` | orderKeys.all·statsKeys.all·tradeKeys.all | 전략 등록·DCA |
| `features/admin/settings/ui/AdminSettingsForm.tsx:112-128` | router.refresh + (승인 필수 해제 시) usersRoot·stats(refetchType all) | 운영 설정 저장 |
| `features/auth/reapply/ReapplyButton.tsx:26`, `RejectedReapplyButton.tsx:34` | userKeys.me | 재신청(`POST /api/auth/reapply-done`, useMutation 아님) |

의존 관계를 경로로 번역하면: 전략 계열 mutation → `/api/stats/*`, `/api/accounts/{id}/ledger-totals`, `/api/accounts/{id}/cycle-history`·`/api/trading-cycles/{id}/history`(trades), 주문 preview·orders 전부 meta로 표현해야 한다(전략 mutation 자체는 캐시직접형이어도 이 부가 무효화는 meta가 필요하거나 호출부 유지).

## 7. 확인하지 못한 것

- 지침서 02 3절 본문의 정확한 경로 규칙(id 채움 여부, 캐시직접형 옵트아웃 방식)은 지시문의 요약만 보고 가정했다.
- `financeKeys.budgets()`가 `categoryId`·`date` 쿼리 변형을 같은 키로 쓰는지(`listFinanceBudgets` 인자)는 확인하지 않았다.
- finance AGG 각 키가 카테고리·계좌에 실제로 의존하는지는 `queryKeys.ts` 주석 기준이며 서버 구현은 확인하지 않았다.

## 8. 규칙 재채점 (2026-11-30)

측정 기준: 커밋 `0d73a4b5`. 규칙 본문(`shared/api/cachePolicy.ts`)과 배선(`shared/lib/query/createQueryClient.ts:20-27`)을 읽고, finance·user·privacy 행은 `entities/*/hooks`·`model/queryKeys.ts`·`api/index.ts`로 직접 대조했다. 1~7절은 고치지 않았고 정정은 8.2에 모았다.

### 8.1 배선에서 확인한 사실

- 무효화는 `MutationCache.onSuccess`에서만 돈다(성공 시에만). `meta.invalidate === false`면 즉시 return. `refetchType`은 안 넘기므로 TanStack 기본값 `active`(`node_modules/@tanstack/query-core/build/modern/queryClient.js:153-159`)다.
- DELETE는 `removeQueries(isDeletedItemQuery)`가 먼저 돌고, 그다음 접두 무효화다. 쿼리 키 경로는 템플릿 문자열(`/api/trading-cycles/{id}/preview`)이고 `meta.invalidates`도 정적 템플릿 문자열이라, 접두는 그 경로의 **모든 인스턴스**에 닿는다(id 하나만 지정할 수 없음).
- `matchesPrefixes`는 `method === 'get'`만 통과시킨다(cachePolicy.ts, `if (method !== 'get' ...) return false`).
- 위험 ① 검증 키(`*-validations`)는 POST 기반이라 **어떤 규칙에서도 안 휩쓸린다**. 시드 미리보기 `GET /api/accounts/{accountId}/strategy-seed-preview`(api-types.ts:2356)는 `/api/accounts` 접두에 걸린다 — 전략 등록 `POST /api/accounts/{accountId}/trading-cycles`가 R0·R1·R2 모두 `/api/accounts`로 잘리므로 규칙으로는 못 가르고 `invalidate:false`로만 막는다.
- 위험 ② `/api/stats` 아래 mutation이 없어 어떤 규칙도 시계열(housing-benchmark/series·regions·etf-series·index-series, api-types.ts:1619-1679)을 자동으로 휩쓸지 않는다. 다만 세그먼트 경계 매칭이라 meta나 SSE에 `/api/stats/housing-benchmark`를 쓰면 하위 4개가 항상 딸려온다(정확 일치 옵션이 없고 R0~R2가 못 고친다).
- 위험 ③ `/api/settings/*`에는 GET이 없고 me는 `/api/auth/me`(api-types.ts:2115)다 — 세 규칙 모두 user 5개가 meta `['/api/auth/me']` 필요. 경로로 유도 불가.
- 위험 ④ finance 집계는 8개 키가 `asset-snapshots/*`·`transactions/*`·`bulk-register/preview` 세 접두에 흩어져 R0·R2는 meta가 필요하고, R1은 `/api/finance` 하나로 전부 덮는다.
- 채점 규칙: 현행 집합 기준. 같은 템플릿의 다른 id까지 닿는 인스턴스 넓어짐(admin 전략 상태, cancelOne 등)은 모든 규칙에서 같고 meta로 못 줄이므로 채점에서 제외한다. 현행 `financeKeys.all` 4개(그룹 3 + bulk)에는 `system-categories`(경로 `/api/admin/finance/categories`)가 들어 있어 `/api/finance` 접두는 이를 못 덮는다 — 그룹 소속과 무관해 **무해**. 엄격 채점은 좁아짐(무해), 관대 채점은 같음으로 두 가지를 적는다.

### 8.2 대조표 정정 (finance·user settings·privacy 직접 확인 결과)

user 8행(:25-:111)·privacy 5행(:29-:65)은 줄번호·현행 키·분류가 모두 맞았고, finance 33개 줄번호도 맞았다. 틀린 곳은 아래 10행과 주석 3건이다.

| 훅 | 원문 | 정정 | 근거 |
|---|---|---|---|
| useCreate/Update/Delete/Share/UnshareFinanceCategoryMutation (:176·:184·:192·:201·:209) | meta `[AS/check, TX/budget-progress, BRP]`로 충분 | 현행은 `aggregatesRoot` 8종 전부(`useFinanceMutations.ts:176-215`). 5종(asset-summary·trend·composition, flow-summary·trend)을 빼도 되는 근거는 `queryKeys.ts` 주석뿐이고 서버 응답을 확인하지 못했다. 안전한 meta는 `[AS, TX, BRP]`(3항목) | queryKeys.ts aggregatesRoot 주석, useFinanceMutations.ts:176-215 |
| useBulkRegisterFinanceMutation (:441) | meta `[AS, TX]` | 현행은 `financeKeys.all`(카테고리·예산·계좌 포함). 일괄 등록이 카테고리·계좌를 건드리는지 미확인 — 건드리면 meta `['/api/finance']` | useFinanceMutations.ts:441-446 |
| useUpdate/DeleteFinanceAccountMutation (:370·:383) | "AGG(check·BRP)만 호출 훅에 남음" | 훅이 sync 뒤 `aggregatesRoot` 8종 전부를 무효화한다 | useFinanceMutations.ts:377, :389 |
| useUpdateAdminStrategyStatusMutation (useAdminQueries.ts:87) | 좁아짐, "해당 accountId 전략만" | 키가 템플릿 경로라 R0는 모든 계좌의 `…/strategies`를 건다(인스턴스 넓어짐 — 8.1 채점 제외 항목) — R0 좁아짐. R2는 `/api/admin/accounts`로 잘려 accounts 목록과 전략 목록을 함께 덮어 같음 | api-types.ts:2316, cachePolicy.ts matchesPrefixes |
| useCancelOneOrderMutation (useOrderQueries.ts:31) | meta `…/{strategyId}/preview`를 인자로 채움 | 채움 불가. 템플릿 정확 문자열은 `/api/trading-cycles/{id}/preview`이고 모든 전략 preview에 닿는다 — 인스턴스 넓어짐은 어떤 규칙에서도 같고 meta로 표현 불가 | api-types.ts:1482 |

주석 3건: (a) §0 "구체 id를 채운 경로로 본다"는 틀렸다(위 8.1: 템플릿 일치). (b) §5.6 deleteMe: `DELETE /api/auth/me`는 경로 변수가 없어 `isDeletedItemQuery`가 me GET에 대해 true이므로 me 쿼리는 재조회가 아니라 **제거**된다(제거 뒤 무효화는 대상 없음). 마운트된 옵저버가 리렌더로 쿼리를 다시 만들면 401 fetch가 날 수 있어 비대상 처리는 여전히 필요하나 메커니즘은 "재조회"가 아니다. (c) §5.8 `refetchType:'active'`는 기본값이라 유지 못 할 것이 없고, `'all'`·`throwOnError`만 표현 불가다.

### 8.3 규칙별 채점 (자동형 51개, 현행 대비)

- R0: 마지막 `/{`부터 자름(현행).
- R1(권장 형태 R1b): `/api/<첫>`, 단 `/api/admin`은 `/api/admin/<둘째>`. 예외 필요 여부: 필요하다 — 순수 R1은 admin 14개(사용자·privacy·시스템 카테고리·로그·전략 상태)가 `/api/admin` 전체(stats·trades·logs·settings 포함)를 휩쓸어 넓어짐이 27에서 40으로 늘고 같음이 5로 줄어든다. `/api/settings`는 GET이 없어 예외 불필요.
- R2: 첫 `/{`부터 자름(R0와의 차이는 admin 전략 상태, privacy 주문 2개, 그룹 멤버 제거뿐).
- R3: 제안하지 않는다. 길이를 줄여가며 OpenAPI의 GET 경로에 맞추는 방식은 런타임 GET 레지스트리가 필요한데, 얻는 것은 어차피 직접형인 전략 등록 1개뿐이고 하위 경로 휩쓸림은 그대로다.

| 규칙 | 같음 | 넓어짐 | 혼합 | 좁아짐 | `invalidates` 훅 수 / 항목 수 | `invalidate:false` 필요 |
|---|---|---|---|---|---|---|
| R0 | 10 | 2 | 3 | 36 | 40 / 56 | 2 (deleteMe, cancelAll) |
| R1b (엄격) | 10 | 27 | 3 | 11 (그중 무해 4) | 11 / 14 | 3 (deleteMe, cancelAll, testBroker) |
| R1b (관대) | 14 | 27 | 3 | 7 | 11 / 14 | 3 |
| R1 순수 (관대; 엄격 1) | 5 | 40 | 0 | 6 | 7 / 7 | 3 |
| R2 | 13 | 2 | 3 | 33 | 37 / 53 | 2 |

(cancelAll은 `invalidate:false` + `invalidates ['/api/trading-cycles/{id}/preview']`라 두 열에 모두 센다. 엄격/관대는 R1에서만 다르다 — R0·R2의 좁아짐은 전부 실제 필요한 항목이다. 직접형 19개 중 전략 11·계좌 4의 `invalidate:false` 15개는 R0·R1·R2에서 똑같이 필요하다(`/api/accounts`·`/api/trading-cycles` 접두가 같다) — 위 표에는 넣지 않았다. 나머지 4개(월 마감·finance 계좌 수정/삭제·admin 설정)는 중복 재조회뿐이라 선택이다.)

R1b 넓어짐 27의 내역: finance 23(자산·거래·카테고리·예산·계좌 공유 — 활성 finance 쿼리 전체를 재조회, 현행도 이미 aggregates 8종+목록을 재조회하므로 증분은 카테고리·예산·계좌·마감 목록 정도), errorLogs 삭제 1(audit 로그 딸려옴), cancelAll 1(전략 전체 preview·orders·history), testBroker 1(`/api/accounts` 접두 — 시드 미리보기·prices staleTime 0까지 재조회, 비대상 처리 필요), deleteMe 1.

R1b가 필요로 하는 `meta.invalidates` 전체(좁아짐을 메우는 것):
- user 5(strategy-suggestions·nickname·notification-channel·telegram PUT·telegram DELETE): `['/api/auth/me']`
- approve/reject/role 3: `['/api/admin/dashboard/stats']`
- deleteAdminUser: `['/api/admin/dashboard/stats','/api/admin/trades','/api/admin/accounts','/api/admin/logs']`
- cancelOne: `['/api/trading-cycles/{id}/preview']`
- cancelAll: `invalidate:false` + `['/api/trading-cycles/{id}/preview']`

R0·R2는 위에 더해 finance 26개(자산 5 `[BRP]`, 거래 5 `[BRP]`, 예산 5 `['/api/finance/transactions/budget-progress']`, 카테고리 5 `[AS, TX, BRP]`, 계좌 공유 2 `[AS/check, BRP]`, 그룹 3 `['/api/finance']`, bulk 1 `[AS, TX]`)가 필요하고, R0는 추가로 admin 전략 상태 1(`['/api/admin/accounts']`)·privacy 주문 2(`['/api/admin/privacy-trade-bases']`)가 필요하다.

### 8.4 추천: R1b (조건부 — 사용자 판단 필요)

판정은 갈린다: 같음 최다는 엄격 채점이면 R2(13 대 10), meta 최소는 R1b, ①② 넓어짐 없음은 R0·R2가 그대로 통과하고 R1b는 testBroker `invalidate:false` 1개가 있어야 통과한다. 아래 R1b 추천은 "좁아짐=버그 위험"을 우선하고 관대 채점을 쓴 결과이며, 엄격 채점·opt-out 없음이면 R2다.

`resourcePath = path.split('/').slice(0, path.startsWith('/api/admin/') ? 4 : 3).join('/')` 한 줄이다.

- 같음 최다(관대 14, 엄격 10으로 R0 10과 같고 R2 13에 못 미침) — 같음 한 가지로는 R2가 엄격 기준에서 앞선다. 그래도 R1b를 고르는 이유는 나머지 둘이 압도적이기 때문이다.
- meta 최소: 11개 훅·14항목으로 R2의 37개 훅·53항목보다 3분의 1 아래. 좁아짐(놓친 무효화, 버그 위험)이 7~11로 R2의 33보다 훨씬 적고, 남는 것은 경로로 유도할 수 없는 의존(me·stats)과 단일 id 미세 조정뿐이다. 반대로 넓어짐 27은 비용(활성 쿼리만 재조회)이다.
- finance는 meta가 하나도 필요 없다 — 이는 서버 응답을 확인하지 못한 8.2의 카테고리·bulk 의존 추정 위험도 함께 없애준다.
- ①②: 검증 키는 어느 규칙에서도 안전하고 stats는 안 휩쓸린다. 시드 미리보기는 R1b에서만 testBroker가 `/api/accounts`로 건드리므로 그 1개를 `invalidate:false`로 막는다(R0·R2는 불필요).
- 단점(채택 시 알아둘 것): 거칠다. 앞으로 `/api/accounts`·`/api/trading-cycles` 아래에 자동형 mutation이 늘수록 그 도메인 전체를 휩쓸어 `invalidate:false` 목록이 API와 함께 커진다. `/api/admin` 예외 하나가 규칙에 들어간다. 정밀도가 더 필요하면 R2에 meta를 쓰는 쪽이 대안이다.
