# 07 태스크 6 — 화면 통합 테스트 전환 대응표: strategy-widgets (2026-12-06)

대상: `widgets/strategy-detail/*.test.tsx` 7개, `widgets/strategy-card/*.test.tsx` 2개. 추가 빌더: `entities/strategy/model/fixtures.ts` `dcaExecution`, `entities/order/model/fixtures.ts`(신규) `orderPreview`.

| 파일 | 처리 | 케이스 전→후 | 변이 확인 |
|---|---|---|---|
| `widgets/strategy-detail/StrategyDetail.test.tsx` | 부분 전환 | 47→45 | `useTodayMarketStatus.ts:28` 휴장일 오류 분기 반전 → 3건 실패 |
| `widgets/strategy-detail/DcaStrategyDetail.test.tsx` | 전환 | 14→14 | `DcaStrategyDetail.tsx:98` PAUSED 판정 반전 → 4건 실패 |
| `widgets/strategy-detail/DcaExecutionHistory.test.tsx` | 전환 | 11→11 | `DcaExecutionHistory.tsx:38` 빈 문구 `rangeType !== 'all'` 반전 → 1건 실패 |
| `widgets/strategy-detail/HoldingGrid.test.tsx` | 전환 | 4→4 | `HoldingGrid.tsx:29` settled `||`→`&&` → 2건 실패 |
| `widgets/strategy-detail/OrderRows.test.tsx` | 전환 | 5→5 | `OrderRows.tsx:37` AT_OPEN→AT_CLOSE → 1건 실패 |
| `widgets/strategy-detail/StrategyMetaSection.test.tsx` | 전환 | 5→5 | `StrategyMetaSection.tsx:185` isPreviewError 조건 제거 → 1건 실패 |
| `widgets/strategy-detail/StrategyOrderHistory.test.tsx` | 전환 | 10→10 | `StrategyOrderHistory.tsx:54` `rangeType === 'all'` 반전 → 2건 실패 |
| `widgets/strategy-card/StrategyCard.test.tsx` | 전환 | 28→28 | `StrategyCard.tsx:168` divisionCounts `> 0`→`> 5` → 2건 실패 |
| `widgets/strategy-card/DcaStrategyCard.test.tsx` | 전환 | 7→7 | `DcaStrategyCard.tsx:39` PAUSED 판정 반전 → 3건 실패 |

케이스 수는 `it`/`it.each` 블록 기준(it.each 행 전개 전). StrategyDetail의 2건 감소는 콜백 직접 호출 케이스를 실제 흐름 케이스에 통합한 것이다. 하위 컴포넌트와 중복되는 화면 검증 정리는 하지 않았다 — StrategyDetail의 로딩·실패·빈 상태 단언은 하위 스텁(OrderRows·StrategyOrderHistory) 밖의 배선이라 하위 테스트가 대신하지 않는다.

## widgets/strategy-detail/StrategyDetail.test.tsx — 부분 전환

| mock | 처리 |
|---|---|
| `@entities/account`(useAccountPricesQuery) | 전환 — `GET /api/accounts/{accountId}/prices` |
| `@entities/market`(휴장일·세션 hook) | 전환 — `GET /api/market/session`·`GET /api/market/holidays`(실패는 `apiError`, 조회 중은 응답 없는 handler, 캐시된 휴장일 재조회는 `updatedAt: 0` 시드) |
| `@features/strategy/manage-strategy`(useManageStrategyMutations) | 전환 — 실제 mutation, `PATCH …/pause`·`…/resume`·`…/archive`·`DELETE /api/trading-cycles/{id}` 요청 단언 |
| `@entities/meta` | 전환 — `renderApp(meta: { strategyTypes: [INFINITE divisionCounts] })` |
| `@entities/strategy`(seedBadgeClass 스텁) | 삭제 — 순수 함수 스텁, 단언에 쓰이지 않음 |
| `next/navigation`·`sonner` | 남김 — 개별 spy(`mockPush`·toast) 단언용(브리프 허용) |
| `@/components/ui/button`·`button-variants`·`alert-dialog` | 남김 — 자식 UI 스텁(다이얼로그 항상 열림) |
| `./OrderRows`·`./StrategyOrderHistory` | 남김 — 자식 UI 스텁(`order-rows` 텍스트로 필터 결과 단언, 주문 이력 조회 차단) |
| `@widgets/kpi-card`·`@widgets/cycle-history` | 남김 — 판정 대상 밖 |

| 기존 케이스 | 새 케이스 / 처리 |
|---|---|
| shows strategy type and next cycle in the header metadata cards | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| shows the "시작예정" badge when startDate is in the future | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| hides the "시작예정" badge when startDate is today or absent | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| shows the localized paused badge and keeps reverse mode as a badge near status | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| switches to the synchronized paused status and resume action from its query-owned parent | 유지 — mutate 인자 단언을 `PATCH …/pause`·`…/resume` 요청 경로 단언으로(hook이 strategy를 `{ path: { id } }`로 바꾸고 바디가 없어 리터럴 보존 규칙 대상 아님) |
| 일시중지 + 사이클 종료 사유는 다음 주문 카드에만 보이고 전략 정보에는 없다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 미리보기 오류 문구는 화면에 한 번만 나온다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| shows an alternate operating mode label when the strategy type has no division count | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| redirects to the strategies list after deleting a strategy | 통합 → "삭제를 고르고 확인하면 삭제 요청 뒤 계좌 화면으로 이동한다" — 콜백 직접 호출 대신 실제 삭제 흐름으로 이동까지 단언 |
| redirects to the account page after archiving a strategy | 통합 → "…확인 시 보관 요청 뒤 계좌 화면으로 이동한다" — 콜백 직접 호출 대신 실제 보관 흐름 |
| 보유 수량이 없으면 기본 선택이 기록 남기고 종료이고 확인 시 archive를 호출한다 | → "…확인 시 보관 요청 뒤 계좌 화면으로 이동한다"(PATCH archive 경로 + push) |
| 삭제를 고르고 확인하면 remove를 호출한다 | → "삭제를 고르고 확인하면 삭제 요청 뒤 계좌 화면으로 이동한다"(DELETE 경로 + push) |
| 보유 수량이 있으면 종료 선택지를 막고 삭제가 선택된다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| shows recurring withdrawal mode in the operating-mode card without duplicating the strategy type | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| shows the VR start date and next rollover date when startDate is set | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| shows a dash for the next rollover when the server gives none but startDate is set | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| shows the saving mode amount when recurringAmount is positive | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| shows the hold mode label when recurringAmount is zero | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| KST 주말이어도 서버가 거래일이라 하면 휴장 배너를 띄우지 않는다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 서버가 거래일이 아니라고 하면 휴장 배너를 띄운다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 서버 거래일이 null이면 KST 날짜 판정으로 폴백한다 | 유지 — 구서버 응답(`tradeDateKst: null`, 스펙 밖)을 `JSON.parse` 원문으로 준다. **의도적 예외**: `JSON.parse`가 `any`라 타입 검사를 우회한다(스펙 밖 null을 타입 안에서 표현할 수 없음). `apiError(500)`로 바꾸면 같은 폴백 분기를 타지만 입력의 뜻이 달라져 두지 않았다 |
| does not classify an unknown weekday market status as a confirmed trading day | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| shows the loading reason while weekday holiday status is still loading | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| keeps the loading reason when a refetch retains today as a cached holiday | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| lists an AT_CLOSE buy as pending (not unplaced) while only the AT_OPEN sell is pre-placed | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| shows a buy-unplaced banner when today plan has BUY but no BUY was placed | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| does not show a banner when every planned direction was placed | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| does not show a banner in preview mode even if the plan has a BUY order | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 전체 취소 성공 시 로컬 상태 없이도 성공 토스트를 보여준다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 증권사 키 만료로 취소 실패하면 키 재등록을 안내한다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| broker=%s로 일반 취소 실패하면 "%s"로 안내한다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| preview 모드에서 원장 부족 배너에 남은 원장과 필요 금액을 보여준다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| warnings가 없는 구버전 응답이면 부족 배너 없이 그려진다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 원장이 충분하면 배너와 안내 문구를 보이지 않는다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| trimmed이면 부족 배너 없이 정보성 안내 한 줄만 보여준다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| executed 모드에서 BUY가 원장 부족으로 미접수면 약속 문구 없이 배너와 사유를 보여준다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| executed 모드에서 원장이 충분한 미접수 BUY는 장 마감 시 매수 예정으로 안내한다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| executed 모드에서 미접수 SELL은 장 마감 시 매도 재시도 예정으로 안내한다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 휴장이면 배지·거래일 부제·점선 예상 주문을 보이고 휴장 배너는 겹치지 않는다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 거래일(false)이면 클라 판정이 휴장이어도 지금 모습 그대로다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 필드가 없는 구서버 응답이면 기존 휴장 배너만 보인다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| NO_PRIVACY_BASE면 매매표 발행 안내를 보인다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 주문이 없고 사유도 없으면 기존 빈 상태 문구다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 개장일을 못 찾은 MARKET_CLOSED는 기존 문구이고 예상 주문 부제를 쓰지 않는다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 일시중지 + PRIVACY_BASE_BLOCKED는 "오늘은"이라 하지 않는다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 사이클 종료는 거래일 예상 주문 부제를 쓰지 않는다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |
| 일시중지면 주문을 숨기고 일시중지 부제를 쓴다 | 유지(세션·휴장일·시세는 mockApi, 미리보기는 캐시 시드) |

## widgets/strategy-detail/DcaStrategyDetail.test.tsx — 전환

| mock | 처리 |
|---|---|
| `@entities/account`(prices) | 전환 — `GET …/prices` |
| `@entities/strategy`(useDcaExecutionsQuery) | 전환 — `GET /api/trading-cycles/{id}/dca-executions` |
| `@features/strategy/manage-strategy` | 전환 — 클릭 케이스 없음, 실제 hook(요청 없음) |
| (새로 등록) | `GET /api/trading-cycles/{id}/history` — 실제 `StrategyTradesTab`(@widgets, mock 안 됨)이 조회 |
| MetaProvider 직접 감싸기 | `renderApp` 기본 testMeta(덮어쓰던 값이 testMeta와 동일) |

| 기존 케이스 | 새 케이스 / 처리 |
|---|---|
| 예수금: 원장 예수금을 계좌 통화로, 모르면 - | 유지(데이터 대기는 findBy) |
| 주식: prices 현재가로 평가금액·수익률을 계산한다 | 유지(데이터 대기는 findBy) |
| currentHoldings·평단가가 null이면 보유 타일은 모두 - | 유지(데이터 대기는 findBy) |
| 규칙 카드: 요약·조건·부족 정책·다음 판정, 옛 방향 타일·설정 그리드·추가 조건 카드는 없다 | 유지(데이터 대기는 findBy) |
| 규칙 카드: 최근 결과는 skip 사유만, 조건 없음 문구 | 유지(데이터 대기는 findBy) |
| 규칙 카드: 주문된 최근 결과는 상태 라벨을 보여 준다 | 유지(데이터 대기는 findBy) |
| 규칙 카드: 매도 규칙은 주식이어도 보유 부족 정책을 보여 준다 | 유지(데이터 대기는 findBy) |
| nextExecution이 null이면 미정 | 유지(데이터 대기는 findBy) |
| 일시중지면 다음 판정 날짜 대신 일시중지 중을 보여 준다 | 유지(데이터 대기는 findBy) |
| 공포탐욕지수 조건은 (CNN) 출처를 붙인다 | 유지(데이터 대기는 findBy) |
| 회차 이력: 건너뜀 사유·detail (결과 열 없음) | 유지(데이터 대기는 findBy) |
| 회차 이력 표: 방향·주기·규칙(조건)을 칸으로 나누고, 삭제된 규칙은 주기 자리에 표시·조건은 - | 유지(데이터 대기는 findBy) |
| dca가 없어도 이력·일시중지 버튼을 렌더하고 규칙 카드는 없다 | 유지(데이터 대기는 findBy) |
| 일시중지 상태와 시작 예정을 배지로 보여주고, 정상 상태면 배지가 없다 | 유지(데이터 대기는 findBy) |

## widgets/strategy-detail/DcaExecutionHistory.test.tsx — 전환

| mock | 처리 |
|---|---|
| `@entities/strategy`(useDcaExecutionsQuery) | 전환 — `GET …/dca-executions`, 훅 인자 단언 → 요청 query 단언 |
| `@entities/meta` | 전환 — renderApp 기본 메타 |

| 기존 케이스 | 새 케이스 / 처리 |
|---|---|
| 더 보기는 hasMore일 때만 보이고 누르면 다음 페이지를 요청한다 | 유지 — fetchNextPage spy → 커서 `c1` 요청 단언 |
| 기본 기간 프리셋(7일)은 range 코드만 싣고 from/to는 싣지 않는다 | 유지 |
| 다음 페이지가 없으면 더 보기를 그리지 않는다 | 유지 |
| PC 표는 기준가 열 없이 수량·체결가 뒤 맨 오른쪽에 사유를 둔다 | 유지 |
| 같은 날 규칙별 행을 모두 보여주고 삭제된 규칙은 방향 배지와 함께 표시한다 | 유지 |
| 응답 순서 그대로 그리고 같은 거래일은 날짜 셀 하나(rowSpan)로 묶는다 | 유지 |
| 모바일 카드에 날짜 그룹·규칙·결과·수량·체결가·사유를 표시한다 | 유지 |
| 모바일 카드: 조건이 있으면 조건, 체결가가 없으면 주문 상태, 주문이 없으면 - | 유지 |
| 방향·규칙 필터 선택을 훅 인자에 반영한다 | → "…요청 쿼리에 반영한다"(direction·ruleKey·size query) |
| 부분 체결은 체결/주문 수량을 함께 보여 준다 | 유지 |
| 빈 결과 문구: 기본 7일 창은 기간, 전체는 회차 없음, 방향·규칙 필터는 조건 | 유지 |

## widgets/strategy-detail/HoldingGrid.test.tsx — 전환

| mock | 처리 |
|---|---|
| `@entities/account`(useAccountPricesQuery) | 전환 — `GET …/prices`(실패 `apiError(500)`) |

| 기존 케이스 | 새 케이스 / 처리 |
|---|---|
| 현재가로 평가금액·수익률을 계산하고 재시도 줄은 없다 | 유지 |
| 시세 조회 실패: 확인 불가 + 다시 시도가 refetch를 부른다 | → "…다시 시도가 시세를 다시 조회한다"(요청 2건) |
| 시세 없음(오류 아님)은 재시도 줄을 보이지 않는다 | 유지 — 빈 맵 대신 `price: null` 응답(select가 빼는 실제 경로) |
| 보유 0주: 시세 실패여도 확인 불가·재시도 없이 - | 유지 |

## widgets/strategy-detail/OrderRows.test.tsx — 전환

| mock | 처리 |
|---|---|
| `@entities/meta` | 전환 — renderApp 기본 메타 |

| 기존 케이스 | 새 케이스 / 처리 |
|---|---|
| shows cancel buttons for both planned and placed orders | 유지 |
| shows timing only for LIMIT·LIMIT_VWAP orders not submitted at open | 유지 |
| 모바일 카드에 유형 라벨과 "주" 수량을 표시한다 | 유지 |
| shows "-" instead of $0.00 for market orders (MOC·MOO) | 유지 |
| sorts by price when the header is clicked, keeping other rows intact | 유지 |

## widgets/strategy-detail/StrategyMetaSection.test.tsx — 전환

| mock | 처리 |
|---|---|
| `@entities/account`(prices) | 전환 — `GET …/prices` 빈 응답 |
| MetaProvider 직접 감싸기 | `renderApp(meta: { strategyTypes })` |

| 기존 케이스 | 새 케이스 / 처리 |
|---|---|
| 미리보기는 왔는데 position·사유가 없으면 타일을 "-"로 남긴다 | 유지 |
| 조회 오류나 skipReason이 있으면 타일을 그리지 않는다 | 유지 |
| skipReason이 있으면 타일을 그리지 않는다 | 유지 |
| 로딩 중이면 라벨은 보이고 값은 "-"가 아니다 | 유지 |
| 분할 · 예수금 · 사이클 시작 자산 · 시작일 타일을 보이고 "시작 예수금"은 없다 | 유지 |

## widgets/strategy-detail/StrategyOrderHistory.test.tsx — 전환

| mock | 처리 |
|---|---|
| `@entities/order`(useStrategyOrdersQuery) | 전환 — `GET /api/trading-cycles/{id}/orders`, 훅 인자 → 요청 query |
| `@entities/meta` | 전환 — renderApp 기본 메타 |

| 기존 케이스 | 새 케이스 / 처리 |
|---|---|
| 상태 필터 기본값은 체결이라 status=FILLED를 서버에 보낸다 | 유지 |
| 기본 기간 프리셋(7일)은 range 코드만 싣고 from/to는 싣지 않는다 | 유지 |
| 모바일 카드는 주문가 다음에 수량을 표시하고 표는 주문가 열이 수량 열보다 앞선다 | 유지 |
| 표는 날짜 열을 두고 같은 날짜 행을 날짜 셀 하나로 묶는다 | 유지 |
| 필터 선택 시 요청 쿼리에 direction/orderType/status가 실리고 전체는 생략된다 | 유지 |
| 기본 필터(체결)의 빈 결과는 기간 문구, 기본에서 벗어난 조건이 걸리면 전용 문구를 표시한다 | 유지 |
| 더 보기는 다음 페이지가 있을 때만 보이고 누르면 다음 페이지를 요청한다 | 유지 — rerender 대신 unmount 후 hasMore 응답으로 다시 렌더, 커서 `c1` 요청 단언 |
| 조회 실패는 서버 원문 없이 안내 문구와 다시 시도를 보여 준다 | 유지 — `apiError(500, { detail: "서버 원문" })` |
| 조건 없는 빈 결과는 기본 7일 창이면 기간을, 전체면 내역 없음을 말한다 | 유지 |
| 체결 0건으로 취소된 주문은 주문 수량만, 부분 체결 후 취소는 체결/주문 수량을 표시한다 | 유지 |

## widgets/strategy-card/StrategyCard.test.tsx — 전환

| mock | 처리 |
|---|---|
| `@entities/meta` | 전환 — `renderApp(meta: { strategyTypes: [INFINITE divisionCounts] })` |
| `@entities/strategy`(seedBadgeClass 스텁) | 삭제 — 순수 함수, 단언 없음 |
| `next/link` | 삭제 — 전역 대역과 중복 |

| 기존 케이스 | 새 케이스 / 처리 |
|---|---|
| keeps the round label on a single line in the mobile row | 유지 |
| places only the seed badge in the mobile top row | 유지 |
| shows VR marker without rendering division count | 유지 |
| hides next cycle row for VR cards | 유지 |
| marks borders green once every planned direction has been placed today | 유지 |
| marks borders red when the budget is insufficient before any order has been attempted | 유지 |
| marks borders red with an account-level badge when the account cash is short | 유지 |
| marks borders with a warn badge when only some buys may be rejected once correction orders are excluded | 유지 |
| marks borders red with a holdings badge when the account holds fewer shares than today sells need | 유지 |
| marks borders red when sell placed but buy is unplaced and still short on budget | 유지 |
| marks borders yellow when sell placed, buy unplaced, but ledger is sufficient | 유지 |
| marks borders yellow (not green) when sell is unplaced | 유지 |
| labels an unplaced direction with the server meta label | 유지 |
| picks the highest-priority warning (ledger over holdings) and ignores warnings from missing fields | 유지 |
| shows no border or badge when there are no warnings and nothing was placed (older responses without warnings behave the same) | 유지 |
| shows the reverse mode badge on mobile as well as PC | 유지 |
| does not show the initial deposit on mobile or PC | 유지 |
| shows the "시작예정" badge when startDate is in the future | 유지 |
| hides the badge when startDate is today | 유지 |
| hides the badge when startDate is in the past | 유지 |
| hides the badge when startDate is absent | 유지 |
| does not highlight an active strategy with a strip or status badge | 유지 |
| hides the order border for a paused strategy even when the preview reports a deficit | 유지 |
| marks a paused strategy with a muted strip and a localized badge | 유지 |
| 일시중지된 DCA 카드는 회색 스트립과 상태 배지를 보여준다 | 유지 |
| DCA 카드는 단건 미리보기를 호출하지 않는다 | 유지 |
| dca 요약이 없는 DCA 전략도 미리보기 없이 카드 셸을 렌더한다 | 유지 |
| DCA 카드는 방향별 규칙 개수·다음 판정·최근 결과를 보여준다 | 유지 |

## widgets/strategy-card/DcaStrategyCard.test.tsx — 전환

| mock | 처리 |
|---|---|
| `@entities/meta` | 전환 — renderApp 기본 메타 |
| `next/link` | 삭제 — 전역 대역과 중복 |

| 기존 케이스 | 새 케이스 / 처리 |
|---|---|
| 방향별 규칙 개수를 요약하고 방향·주문 방식 배지·회차당 금액은 보이지 않는다 | 유지 |
| 주식은 가장 이른 규칙의 다음 판정을 보여준다 | 유지 |
| 일시중지면 다음 판정 날짜 대신 일시중지 중을 보여준다 | 유지 |
| 최근 결과는 가장 최근 lastExecution 기준이다 | 유지 |
| 모든 규칙의 nextExecution이 null이면 다음 판정을 미정으로 표시한다 | 유지 |
| lastExecution이 모두 null이면 최근 실행 문구를 표시하지 않는다 | 유지 |
| dca가 없어도 카드 셸과 티커를 렌더한다 | 유지 |
