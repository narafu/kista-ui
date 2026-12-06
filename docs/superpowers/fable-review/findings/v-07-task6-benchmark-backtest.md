# 07 태스크 6 — benchmark-backtest 묶음 대응표 (2026-12-06)

대상: `widgets/benchmark-comparison/HousingBenchmarkComparison.test.tsx`, `widgets/benchmark-comparison/BenchmarkFilterBar.test.tsx`, `features/backtest/run-backtest/BacktestForm.test.tsx`, `features/backtest/run-backtest/model/useBacktestForm.test.ts`. 케이스 수 전후 52 → 52. 추가한 빌더 없음.

## HousingBenchmarkComparison.test.tsx — 전환(33 → 33)

네트워크는 이미 `mockApi`였다. 남은 `vi.mock('@entities/meta')`(ETF 설정 상태 객체 + identity/프리셋 흉내 `labelOf`)를 지우고 testMeta로 바꿨다. testMeta는 `strategyTypes`가 비어 있어 전략 유형은 코드 그대로("INFINITE"), 기간 프리셋은 `displayLabel`로 "3개월"·"1년" 등 — 단언 문구 변화 없음.

남김: `vi.mock('recharts')` — 차트 라이브러리 렌더 대역(jsdom에서 ResponsiveContainer 크기 0, 데이터 포인트를 data 속성으로 단언). fetch 경계가 아니다.

| 기존 케이스 | 새 케이스 |
|---|---|
| 기본 렌더링은 ETF 탭·3개월 기간이 활성화된다 | 그대로(메타만 testMeta) |
| 아파트 탭에서 포트폴리오·서울·1년 비교와 서버 지수 및 장기 요약을 표시한다 | 그대로(메타만 testMeta) |
| 전략 범위와 전략·지역·기간 필터를 요청에 반영한다 | 그대로(메타만 testMeta) |
| ETF 탭에서 ETF 옵션을 선택하면 훅에 benchmarkType·symbol을 반영해 요청한다 | 그대로(메타만 testMeta) |
| meta의 ETF 기본값과 목록으로 벤치마크 자산을 렌더링한다 | 같은 케이스 — `render(…, { benchmarkEtf })`가 `renderApp` meta 덮어쓰기로 ETF 설정을 준다 |
| meta가 갱신돼(router.refresh) 새 ETF 기본값이 오면 아직 직접 선택하지 않은 선택값을 갱신한다 | 같은 케이스 — 실제 `MetaProvider`로 감싼 같은 트리를 새 `benchmarkEtf`로 rerender(위젯 상태 유지, 재마운트 아님) |
| meta에만 있는 ETF 심볼도 일반 ETF 옵션으로 표시한다 | 같은 케이스 — meta 덮어쓰기로 `VOO`만 준다 |
| 전략 드롭다운에서 '전체'/'없음'/개별 전략을 전환하면 scope와 canQuery가 함께 바뀐다 | 그대로(메타만 testMeta) |
| 전략 드롭다운에서 '없음'을 선택하면 비교 대신 선택 지역의 매매가격지수만 표시한다 | 그대로(메타만 testMeta) |
| ETF 탭(기본 탭)에서는 renderHousingExtras를 호출하지 않는다 | 그대로(메타만 testMeta) |
| 전략 드롭다운에서 '없음'에서 다시 '전체'로 되돌리면 비교 화면이 복원된다 | 그대로(메타만 testMeta) |
| 아파트 탭은 ETF 안내 박스 대신 통화·환율 기준 notice만 표시한다 | 그대로(메타만 testMeta) |
| scope 변경 중에는 필터만 즉시 바꾸고 응답 라벨은 이전 스냅샷을 유지한 뒤 함께 갱신한다 | 그대로(메타만 testMeta) |
| ETF 벤치마크 응답은 USD 통화 표기와 ETF 안내 문구를 표시한다 | 그대로(메타만 testMeta) |
| 투자 쪽 요약·범례 통화는 서버 quality.investmentCurrency를 따른다 | 그대로(메타만 testMeta) |
| ETF 탭 전략 드롭다운에서 '전체'/'없음'/개별 전략을 전환하면 scope와 canQuery가 함께 바뀐다 | 그대로(메타만 testMeta) |
| ETF 탭에서 '없음'을 선택하면 비교 대신 선택 심볼의 가격 추이만 표시한다 | 그대로(메타만 testMeta) |
| 전략 목록 로딩 중에는 드롭다운에 안내 옵션을 표시한다 | 그대로(메타만 testMeta) |
| 전략 목록 조회 실패 시 드롭다운에 안내 옵션을 표시한다 | 그대로(메타만 testMeta) |
| 전략 목록 갱신이 실패해도 stale 데이터가 있으면 선택·비교를 계속할 수 있다 | 그대로(메타만 testMeta) |
| 실제 빈 전략 목록이면 드롭다운에 안내 옵션을 표시한다 | 그대로(메타만 testMeta) |
| 계좌 목록이 아직 로딩 중이면 모의계좌 필터링 전에는 전략 목록을 확정하지 않는다 | 그대로(메타만 testMeta) |
| 계좌 목록 조회가 실패하면 전략 목록도 오류로 표시한다 | 그대로(메타만 testMeta) |
| 전략 선택 드롭다운 옵션 라벨 앞에 계좌 닉네임을 표시한다 | 그대로(메타만 testMeta) |
| 지역 목록이 아직 없으면 아파트 자산 Select에 지역 코드 대신 안내 placeholder를 표시한다 | 그대로(메타만 testMeta) |
| 모의계좌 소속 전략은 전략 드롭다운에서 제외한다 | 그대로(메타만 testMeta) |
| 선택된 전략이 목록에서 사라지면 전체로 되돌아간다 | 그대로(메타만 testMeta) |
| 현재 환율이 null이어도 차트·요약·비교표를 유지한다 | 그대로(메타만 testMeta) |
| 데이터 부족 사유는 자산별로 다른 단위(거래일/주)로 안내한다 | 그대로(메타만 testMeta) |
| 빈 사유를 안내한다 | 그대로(메타만 testMeta) |
| 비교 섹션 조회가 실패하면 오류를 표시한다 | 그대로(메타만 testMeta) |
| 최초 로딩 중 차트 높이를 보존하는 상태를 표시한다 | 그대로(메타만 testMeta) |
| 전체 포트폴리오는 고른 합산 통화로 요청하고 통화가 2개 이상이면 통화 선택을 보여준다 | 그대로(메타만 testMeta) |

## BenchmarkFilterBar.test.tsx — 전환(4 → 4)

identity `labelOf` mock을 지우고 `renderApp`(testMeta)로 감쌌다. 콜백 props(`vi.fn`)는 컴포넌트 입력이라 그대로.

| 기존 케이스 | 새 케이스 |
|---|---|
| 네이티브 month input 대신 YearMonthSelect 팝오버 트리거를 렌더한다 | 그대로(`renderApp`) |
| 시작월을 종료월보다 뒤로 고르면 종료월로 clamp한다 | 그대로(`renderApp`) |
| 종료월을 시작월보다 앞으로 고르면 시작월로 clamp한다 | 그대로(`renderApp`) |
| 종료월을 defaultTo 이후로 고르면 defaultTo 월로 clamp한다 | 그대로(`renderApp`) |

## BacktestForm.test.tsx — 전환(1 → 1)

`@entities/meta` mock(전략 유형 라벨 표 + testLabelOf)을 `renderApp(…, { meta: { strategyTypes: [strategyTypeMeta(…)] } })`로 바꿨다. `form`은 prop이라 그대로(기존 `as unknown as` 유지, 새로 늘리지 않음).

| 기존 케이스 | 새 케이스 |
|---|---|
| DCA는 백테스트 미지원이라 전략 카드에서 제외한다 | 그대로(meta 덮어쓰기) |

## useBacktestForm.test.ts — 전환(14 → 14)

`@entities/backtest`(mutate·reset spy) mock → `mockApi({ 'GET /api/backtest': 응답 없음 })` + `renderAppHook`. `@entities/meta` mock → `meta.strategyTypes`를 `strategyTypeMeta`로 덮어쓰기(값 동일).
백테스트는 GET 쿼리스트링으로 보내 숫자가 문자열이 되므로(`seed: '10000'`), mutate 인자 단언은 요청 query가 아니라 hook이 내놓는 `resultParams`(= `mutation.variables`, mutate에 넘긴 그 객체)로 접근 경로만 바꿨다 — 기대 객체 리터럴은 그대로. 요청이 실제로 나갔는지는 `requests` 길이로 함께 본다.

| 기존 케이스 | 새 케이스 |
|---|---|
| 전략 타입 전환 시 종목·VR 필드가 새 타입의 meta 기본값으로 초기화된다 | 그대로(meta 덮어쓰기) |
| 예수금과 평단가·수량이 모두 없으면 제출을 막는다 | 그대로(meta 덮어쓰기) |
| 수량만 입력하고 평단가를 비우면 제출을 막는다 | 그대로(meta 덮어쓰기) |
| 평단가·수량만으로도(예수금 0) 제출 가능하다 | 같은 케이스 — `mutateMock` 인자 → 요청 1건 + `resultParams` |
| 시작일이 종료일보다 늦으면 제출을 막는다 | 그대로(meta 덮어쓰기) |
| VR은 밴드폭·주기를 meta 기본값으로 채워 초기V값 없이도 제출 가능하다 | 같은 케이스 — `resultParams.vrInitialValue` |
| run()은 유효할 때만 mutate를 호출한다 | 같은 케이스 — 무효면 요청 0건·`resultParams` 없음, 유효면 요청 1건 + 같은 리터럴을 `resultParams`로 |
| VR 인출 모드는 vrRecurringAmount를 음수로 변환해 mutate에 전달한다 | 같은 케이스 — `resultParams` |
| reset()은 타입·기간·시드·VR 필드를 초기값으로 되돌리고 mutation 결과를 지운다 | 같은 케이스 — `resetMock` 호출 대신 한 번 실행한 뒤 reset하면 `resultParams`·`result`가 비는지로 본다(실행 1회 추가) |
| VR 램프 입력값은 vr 접두 파라미터로, 미입력은 생략해 전달한다 | 같은 케이스 — `resultParams` |
| 램프 값이 초기값과 모순되면 제출을 막는다 | 그대로(meta 덮어쓰기) |
| 마지막 실행 입력과 현재 입력이 다르면 결과를 낡음으로 표시한다 | 같은 케이스 — `mutationVariables` 수동 주입 대신 실제 mutation.variables |
| 램프 정수 필드에 소수를 입력하면 제출을 막는다 | 그대로(meta 덮어쓰기) |
| 사이클 연속 정책은 INFINITE·PRIVACY에만 전달하고 VR에선 생략한다 | 같은 케이스 — 1·2번째 요청 뒤 `resultParams` |

## 변이 확인

- `useBacktestForm.test.ts`: `useBacktestForm.ts:62` WITHDRAW 음수 변환 제거 → 1건 실패
- `BacktestForm.test.tsx`: `BacktestForm.tsx:33` DCA 제외 필터 무력화 → 1건 실패
- `BenchmarkFilterBar.test.tsx`: `BenchmarkFilterBar.tsx:136` `customFromMonth`에 종료월 전달 → 2건 실패
- `HousingBenchmarkComparison.test.tsx`: `model/useEtfBenchmarkOptions.ts:10` meta 기본값 무시(첫 심볼 사용) → 2건 실패

모두 즉시 되돌리고 `git diff --quiet`로 확인. 제품 코드 diff 0.
