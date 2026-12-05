# 11의 9 — 서버 `range` 프리셋으로 ui 날짜 계산 제거

근거: `docs/superpowers/fable-review/PROGRESS.md` "보류 11의 9" + api 회신. api U6 `e97d871b0`(배포됨). `openapi.json`·`shared/lib/api-types.ts`는 이미 재생성되어 워킹트리에 있다(Task 1 커밋에 포함).

## Global Constraints

- 서버 계약: 대상 GET은 `range`(코드: `LAST_7_DAYS`·`LAST_30_DAYS`·`LAST_90_DAYS`·`LAST_180_DAYS`·`LAST_3_MONTHS`·`LAST_6_MONTHS`·`LAST_1_YEAR`·`LAST_5_YEARS`·`YEAR_TO_DATE`·`ALL`) **또는** `from`/`to`(KST, 양끝 포함). `range`와 `from`·`to` 중 하나라도 함께 오면 400. `range`는 시작일만 정하고(오늘 포함 기간), 종료는 엔드포인트 기본값(오늘까지 열림).
- 대상: trading-cycles `orders`·`dca-executions`·`history`, accounts `cycle-history`, stats `equity-curve`·`housing-benchmark`·`housing-benchmark/series`·`index-series`·`etf-series`, admin `accounts`·`trades`·`users`·`logs/audit`·`logs/errors`·`logs/anomalies`·`privacy-trade-bases`. 제외(그대로 `from`/`to`): `/api/daily-trades`, backtest, candles, finance.
- 프리셋 선택은 `range`만, 사용자 지정(custom)만 `from`/`to`. 프리셋일 때 URL에 남은 옛 from/to를 절대 싣지 않는다.
- 프리셋 라벨은 메타 `dateRangePresets`(`useMeta().labelOf('dateRangePresets', code)`). 메타에 없는 "입력"(custom)·"직접"(벤치마크 CUSTOM)만 ui 문구.
- URL 값은 기존 짧은 코드(`7d`·`30d`·`90d`·`180d`·`ytd`·`all`·`custom`) 유지 — 기존 링크·북마크 호환. 서버 코드 변환은 `shared/lib/date-range.ts`의 표 하나에서만.
- 의도된 동작 변화: 7일 = 오늘 포함 7일(예전 ui는 8일), 개월 프리셋 시작일 하루 늦어짐. 날짜를 단언하던 테스트는 요청 파라미터(`range` 코드) 단언으로 바꾼다.
- FSD: `shared`는 `entities`를 import하지 못한다. `app → widgets → features → entities → shared`.
- 검증 명령(태스크 안에서는 좁게): `npx vitest run <파일들> 2>&1 | grep -E "✓|✗|FAIL|Tests|Error"`, `npm run typecheck 2>&1 | grep -E "error" | head`, `npx eslint <파일들>`.
- git add/commit 금지 — 파일만 수정. 컨트롤러가 커밋한다.

## Task 1: 공용 매핑 + 메타 라벨 필터 컴포넌트 + resolveRange 소비처

파일: `shared/lib/date-range.ts`(+test), `shared/ui/UrlRangeFilterBar.tsx`(+test), `shared/ui/range-filter/RangeFilterControls.tsx`(+test), `entities/meta/**`, `entities/privacy/model/range.ts`(+test), 그리고 `resolveRange`/`resolveRangeStrict`/`privacyRangeParams`/두 필터 컴포넌트를 쓰는 app·widgets 파일(아래 목록). 벤치마크(`widgets/benchmark-comparison`)는 Task 3 소관이라 건드리지 않는다 — 단 `useBenchmarkFilters.ts`는 자체 `resolveRange`(이름만 같은 로컬 함수)라 무관하다.

1. `shared/lib/date-range.ts`
   - `DateRangeCode` 타입: `shared/lib/api-types.ts`의 생성 타입에서 `range` 쿼리 타입을 `NonNullable`로 뽑는다(직접 문자열 유니온 재정의 금지).
   - `PRESET_RANGE_CODE`: `{ ytd: 'YEAR_TO_DATE', '7d': 'LAST_7_DAYS', '30d': 'LAST_30_DAYS', '90d': 'LAST_90_DAYS', '180d': 'LAST_180_DAYS', all: 'ALL' } as const satisfies Record<Exclude<RangePreset,'custom'>, DateRangeCode>` export.
   - `export type PeriodQuery = { range?: DateRangeCode; from?: string; to?: string }`.
   - `resolveRange(preset, from?, to?): PeriodQuery` — custom이면 `{ from, to }`, 아니면 `{ range: PRESET_RANGE_CODE[preset] }`(from/to 무시). `resolveRangeStrict` 반환 타입도 `PeriodQuery | null`.
   - `RANGE_LABELS` 삭제. `parseRangePreset`의 유효성 검사는 `Object.hasOwn(PRESET_RANGE_CODE, raw) || raw === 'custom'`.
   - `kstDateMinusDays`는 `widgets/admin-privacy-trade-list/PrivacyBaseChart.tsx`(받은 시계열을 화면에서 자르는 용도)가 남아 쓰므로 유지. `app/(main)/stats/page.tsx`의 사용은 Task 2가 지운다.
   - 테스트: resolveRange가 프리셋에서 `{ range }`만 내고 from/to가 섞이지 않음(옛 from/to를 넘겨도), custom은 `{from,to}`. kstDateMinusDays 테스트는 유지.
2. 필터 컴포넌트 이동: `shared/ui/UrlRangeFilterBar.tsx`·`shared/ui/range-filter/RangeFilterControls.tsx`(+각 test)를 `entities/meta/ui/`로 옮기고(`git mv`), 프리셋 버튼 라벨을 `useMeta().labelOf('dateRangePresets', PRESET_RANGE_CODE[p])`, custom은 `'입력'`. `entities/meta/index.ts`에서 export. 모든 import 경로 갱신(app 페이지 3개·widgets). 테스트는 `MetaProvider`(fixture `testMeta`)로 감싸고 라벨 기대값을 "최근 7일"·"최근 30일" 등으로 바꾼다. `shared/ui/range-filter/`가 비면 디렉터리 제거.
3. `entities/meta/__fixtures__/testMeta.ts`의 `dateRangePresets`를 서버 10개 전부(코드·라벨은 위 Global 목록, 라벨: 최근 7일·최근 30일·최근 90일·최근 180일·최근 3개월·최근 6개월·최근 1년·최근 5년·올해·전체)로.
4. `entities/privacy/model/range.ts`: 로컬 `PRESET_RANGE` 삭제, `PRESET_RANGE_CODE` 재사용. `ytd`→`{ sinceYearlyReset: true }` 예외 유지, `all`→`{}` 유지(서버 ALL과 동치, 기존 동작 보존). 주석의 "ui resolveRange보다 하루 짧다" 문장 삭제.
5. 소비처: `app/(admin)/admin/{accounts,trades,users,logs}/page.tsx`, `widgets/admin-log-list/{AuditLogsSection,ErrorLogsSectionContent,AnomaliesSection}.tsx`, `widgets/admin-user-list/*`, `widgets/admin-account-list/*`, `widgets/admin-trade-list/*`, `widgets/admin-privacy-trade-list/AdminPrivacyBaseTable.tsx`, `widgets/cycle-history/CycleHistoryTable.tsx`, `widgets/strategy-detail/{StrategyOrderHistory,DcaExecutionHistory}.tsx`, `entities/trade/hooks/useCycleHistory.ts`(`DateParams`를 `PeriodQuery`로). `from`/`to`를 따로 꺼내 props·쿼리로 넘기던 곳은 `PeriodQuery` 객체를 통째로 넘기도록 바꾼다(prop 이름 예: `period`). `from`의 유무로 "기간 필터 활성"을 판단하던 곳이 있으면 동작을 보존하도록 고친다.
6. 테스트 갱신: 요청 쿼리에서 from/to를 단언하던 테스트(`AdminTradesWorkbench.test.tsx`·`ErrorLogsSectionContent.test.tsx`·`AdminPrivacyBaseTable.test.tsx`·`use-url-state.test.ts`·`TradeNotificationBridge.test.tsx` 등)를 `range` 기준으로. URL 파라미터 테스트(`ordRange=30d` 등)는 URL 값이 그대로라 유지.

## Task 2: 통계 개요(equity-curve)

파일: `widgets/stats-overview/{StatsOverview,EquityCurveChart,StatsSections}.tsx`(+test), `app/(main)/stats/page.tsx`.

- `RangeKey`/`RANGE_DAYS`/`rangeToFrom` 삭제. 토글 값은 서버 코드 그대로: `LAST_30_DAYS`·`LAST_3_MONTHS`·`LAST_6_MONTHS`·`LAST_1_YEAR`·`ALL`(기존 1개월·3개월·6개월·1년·전체 순서), 기본 `LAST_3_MONTHS`. 라벨은 `labelOf('dateRangePresets', code)`.
- 쿼리: `{ range, type, currency }` — `to` 보내지 않음(400).
- 서버 prefetch 키를 클라이언트 초기 키와 일치: `{ range: 'LAST_3_MONTHS', currency: 'USD' }`. `defaultFrom`·`defaultTo` prop과 `kstDateMinusDays`·`todayKst` import(쓰임이 없어지면) 삭제.
- 테스트: `CURVE_KEY` 등 from/to 단언을 `range` 코드로, 버튼 이름을 메타 라벨로(테스트에 MetaProvider가 없으면 추가).

## Task 3: 벤치마크 비교

파일: `widgets/benchmark-comparison/**`, `widgets/housing-quintile-trend/HousingBenchmarkQuintileTrendChart.tsx`(+test), 이를 렌더하는 `renderHousingExtras` 공급처(grep).

- `Period`를 `'LAST_3_MONTHS' | 'LAST_1_YEAR' | 'LAST_5_YEARS' | 'ALL' | 'CUSTOM'`으로. `BENCHMARK_PERIODS`(months 포함 객체 목록) 삭제 — 토글 목록은 코드 배열 + 라벨 `labelOf('dateRangePresets', code)`, `CUSTOM`만 `'직접'`. 기본: ETF `LAST_3_MONTHS`, 아파트 `LAST_1_YEAR`.
- `useBenchmarkFilters`: 프리셋이면 `{ range }`만, CUSTOM이면 기존 `resolveCustomRange` 결과 `{from,to}`. 비교 요청 파라미터·세 차트(`EtfPriceChart`·`HousingPriceIndexChart`·`HousingBenchmarkQuintileTrendChart`)의 `from`/`to` prop을 `PeriodQuery`(`@shared/lib/date-range`) 한 prop으로 바꿔 쿼리에 펼친다. `renderHousingExtras` 시그니처도 같이.
- `subtractMonths`는 CUSTOM 입력 초깃값(12개월 전 월, 3개월 전 날짜)에만 남는다 — 유지. 프리셋 계산 사용처는 제거.
- 테스트: `HousingBenchmarkComparison.test.tsx`의 날짜 단언(3M→from=…)을 `range` 코드로, 버튼 이름을 메타 라벨로. `BenchmarkFilterBar.test.tsx`의 `BENCHMARK_PERIODS` 참조 교체. `benchmarkPeriods.test.ts`의 subtractMonths 테스트는 유지.
