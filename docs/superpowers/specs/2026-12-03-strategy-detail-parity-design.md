# 전략 상세·목록 유형 간 항목 맞추기 — 짧은 설계

## 의도

INFINITE·PRIVACY·VR·DCA 상세·목록에서 유형마다 보이는 항목이 달라, 같은 질문(지금 얼마 들고 있나, 현금은 얼마 남았나, 언제 시작했나)에 유형별로 답이 다르게 나오거나 아예 안 나온다. 직전 전수조사에서 "항목 추가"로 남긴 6건을 맞춘다.

## 비목표 / 안 할 것

- DCA 다음 주문 미리보기, 주문 취소, 카드 부족·미접수 경고 (2026-11-13 D10 결정)
- 전략 로직상 의도된 차이(회차·분할·리버스모드는 INFINITE 전용, VR pool 등) 맞추기
- 대시보드 KPI 추가

## 결정 (사용자 승인 2026-12-03)

1. **보유 현황 — 4개 유형 공통.** DCA 보유 그리드(보유 수량·평단가·평가금액·수익률)를 공용 `HoldingGrid`로 빼서 일반 상세에도 넣는다. 평단은 kista-api가 `TradingCycleResponse.avgPrice`(최신 cycle_position, 전 유형)를 추가해 준다. 그 전까지 DCA는 `dca.avgPrice`를 쓴다.
2. **예수금.** INFINITE·PRIVACY에 "예수금"(`ledgerDeposit`) 타일 추가. 기존 "시작 예수금"(`initialDeposit` = 사이클 `startAmount`, 보유 원가 포함 총자산)은 라벨을 **"사이클 시작 자산"**으로 바꾼다. VR은 pool 그대로.
3. **잔고 이력.** DCA 상세에 `StrategyTradesTab` 추가. PC 2단: 왼쪽 잔고 이력, 오른쪽 `DcaExecutionHistory`(일반 상세와 같은 배치). 장부 전환 전 행 예수금 0은 감수.
4. **시세 실패 재시도.** 보유 그리드 아래 한 줄 "현재가를 불러오지 못했어요 [다시 시도]". 공용 그리드라 전 유형 적용. 재시도는 `useAccountPricesQuery`의 refetch.
5. **목록 카드 하단 행 통일.** 4개 유형 모두 배경 없는 `border-t` 행, chevron은 헤더 오른쪽. DCA는 `bg-muted/30` 제거·chevron 헤더로 이동. VR은 "다음 사이클 시작 · 날짜" 행 추가(상세의 "다음 사이클 시작" 값과 같은 출처).
6. **시작일 타일.** INFINITE·PRIVACY·DCA에도 "시작일" 타일. 미래일 때 시작예정 배지는 유지.

배치: INFINITE·PRIVACY 요약 줄 = 분할(또는 운용 방식) · 예수금 · 사이클 시작 자산 · 시작일, 그 아래 보유 그리드. 모바일(sm 미만)에서는 사이클 시작 자산·시작일이 줄바꿈되지 않게 전체 폭 칸으로 둔다(VR 시작일과 같은 방식). DCA 상세는 규칙 전체 폭 → 잔고 이력·실행 이력 2단(사용자 확인 2026-12-03). DCA 상단 = 전략타입 · 예수금 · 시작일, 그 아래 보유 그리드.

## 접근 (검토한 대안)

- 평단 출처: (채택) API 최상위 `avgPrice` / 잔고 이력 최신 행 재사용 — 표 쿼리에 결합돼 기각 / INFINITE만 `preview.position.averagePrice` — PRIVACY·VR 불가로 기각.
- 재시도: (채택) 그리드 아래 한 줄 / 타일마다 버튼 — 중복·시끄러움으로 기각.

## 빌더 재량

타일 컴포넌트·포맷 유틸은 기존 것(`KpiCard`, `TILE_VALUE`, `fmtShares` 등) 재사용. 문구 세부는 `docs/agents/copy.md` 기준.
