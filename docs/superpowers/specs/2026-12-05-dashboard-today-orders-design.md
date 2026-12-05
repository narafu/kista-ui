# 대시보드 "오늘의 주문" 구역 — 설계 (10의 12, S9 세션 E)

## 의도

로그인 사용자가 매일 앱을 열면 처음 보는 대시보드에서 "오늘 주문이 정상인가"를 한 화면으로 확인한다(guides/10 A5·C4·태스크 12, D5 승인). KPI가 아니라 할 일 목록이다.

## 목표 / 비목표 / 반목표

- 목표: 운영 중(ACTIVE) 전략마다 한 행 — 오늘 주문 상태 한 줄 + 막힌 사유(서버 `warnings[].detail` 그대로). 행을 누르면 `/accounts/{accountId}/strategies/{id}`.
- 비목표: 주문 취소·실행 같은 조작, 일시중지·보관 전략 표시, `allowedActions` 사용(전략 조작 권한이라 주문 막힘과 무관).
- 반목표: 금액 KPI(총액·손익) 노출(재심 3번). 비회원에게 구역·요청 발생(401 루프). UI가 막힘을 재판정(`computeOrderReadiness` 부활 금지 — 05 4절).

## 접근 (사용자 선택: A)

- **A. 서버 seed + 전략별 키 읽기(선택)**: `dashboard/page.tsx`가 인증 시 `/api/trading-cycles` prefetch, 계좌별 `/api/accounts/{accountId}/trading-cycles/previews`를 fetch해 `seedOrderPreviews`로 `/api/trading-cycles/{id}/preview` 키에 심고 배치 키는 제거(`accounts/[id]/page.tsx:43-56` 패턴). 클라이언트는 `useQueries` + `$api.queryOptions('get', '/api/trading-cycles/{id}/preview')`. 주문 취소 등 mutation의 `/api/trading-cycles` 루트 자동 무효화가 같은 키를 갱신하고 `StrategyCard`와 캐시를 공유한다.
- B. 클라이언트가 계좌별 배치 조회: 키가 `/api/accounts/…`라 주문 변경 무효화에 안 걸려 낡은 상태가 보이고 첫 페인트가 스켈레톤 — 기각.

## 결정된 것

- 대상: ACTIVE 전략 전부(사용자 선택 가). 정렬: 막힘(`warnings` 1건 이상) → 접수됨(`todayOrders` 있음) → 예정(`orders` 있음, DCA 포함) → 주문 없음(skip 또는 빈 주문). 같은 단계 안은 서버 순서.
- 비회원: `DashboardContent`의 기존 분기상 `DashboardEmpty`로 가므로 구역이 없다. page.tsx도 인증 시에만 prefetch.
- 계좌 0개: 기존 `DashboardEmpty` 그대로(구역 없음).
- 운영 중 전략 0개("전략 없음"): 구역은 남기고 "운영 중인 전략이 없습니다" + `/accounts` 링크.
- 위치: `DashboardOverview`의 notice 아래, `DashboardMarkets` 위.

## 화면

```
┌ 오늘의 주문 ─────────────────────────────────────┐
│ TQQQ  무한매수 · 메인계좌            [예수금 부족] › │
│       계좌 주문가능금액이 … 부족합니다 (detail 그대로) │
│ SOXL  VR · 메인계좌                   2건 접수됨  › │
│ QLD   무한매수 · 서브계좌       매수 1 · 매도 1 예정 › │
│ UPRO  DCA · 메인계좌               다음 판정 12/8 › │
│ USD   무한매수 · 메인계좌           첫 매매 전입니다. › │
└──────────────────────────────────────────────────┘
```

- 앱 일관성 우선: `Surface size="flush"` + `SectionTitle` + `divide-y` 행 링크. 새 토큰 없음.
- 막힘 배지: 첫 경고 코드의 메타 라벨(`orderPreviewWarningCodes`), 톤은 `StrategyCard`의 우선순위·톤 표(`ORDER_SIGNAL_RULES`)와 같게 — 표를 `entities/order`로 올려 두 곳이 공유한다. 배지 아래 `warnings[].detail`을 줄마다 그대로.
- 접수됨: `executedHeaderLabel(todayOrders)`("N건 접수됨 · M건 접수 중") — `widgets/strategy-detail`에서 `entities/order`로 옮긴다(같은 계층 cross-import 금지).
- 예정: 방향별 건수 "매수 n · 매도 m 예정"(방향 라벨은 메타 `orderDirections`). `marketClosedToday`면 앞에 `tradeDate`(M/D). 금액·수량 없음.
- DCA: 미리보기 없이 "다음 판정 M/D"(`earliestNextExecution`, 없으면 "미정") — D10.
- 주문 없음: `skipReason`이면 `SKIP_REASON_LABELS`의 첫 줄(`entities/order`로 이동), 아니면 "예정된 주문이 없습니다".
- 계좌 라벨: `useAccountsQuery`의 `nickname`(이미 대시보드가 같은 키로 조회).
- 상태: 전략 목록 로딩·실패는 `asyncFallback`. 행 미리보기 실패는 그 행만 "주문 정보를 불러오지 못했습니다".

## 빌더 몫

- `entities/order`로 옮기는 세 가지(신호 표·`executedHeaderLabel`·`SKIP_REASON_LABELS`)의 정확한 export 이름과, 기존 호출부(`StrategyCard`·`NextOrderCard`·`orderBannerCopy`) 교체.
- 테스트: 케이스 4건(주문 있음·막힘·전략 없음·비회원 구역 없음) + 정렬, 변이 확인 1회, 커밋 전 `test:e2e`.
