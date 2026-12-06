# S11 이동 맵 위반 점검

생성: `/Users/phs/workspace/kista/s11-tools/{graph,build-map,violations,demote}.mjs` (재실행 가능, 아래 "재실행" 참고).
대상: 모든 import 간선 3159개(alias·상대·`import type`·`export from`·동적 `import()`·`vi.mock/importActual/doMock` 문자열 경로)를 맵으로 새 경로에 매핑해 검사.
가정: market·finance 도메인은 meta·user만 import 가능하고, admin 외 도메인은 이 둘을 import할 수 없다(규칙에 "낮은 rank만"이라고만 있어 leaf로 해석). 해당 간선은 현재 0건.

## 요약

결정 반영 후(테이블 확정판) 모든 분류 0건. 수정 전 위반 8건(src 5·test 3)은 아래 "확정된 테이블 수정"으로 모두 해소됐다.

| 분류 | 결과 |
|---|---|
| 1 도메인 순서 / admin import | 0 |
| 2 screen → screen | 0 |
| 3 domain → screen/app, screen → app | 0 |
| 4 shared → domain/screen/app | 0 |
| 5 testing → 허용 외 | 0 |

## 수정 전 위반 간선과 처리

- account-card → entities/strategy (3건: AccountCard.tsx:7·:9, AccountCard.test.tsx:9): `screens/accounts/account-card/`로 이동(수락).
- market-holiday-calendar → entities/account·trade (3건: WeeklyMarketCalendar.tsx:12·:14, .test.tsx:4): `screens/dashboard/market-holiday-calendar/`로 이동(수락).
- error-display → entities/error-log (shared→admin): `screens/error/`로 이동, 평탄화(`screens/error/<rest>`), app 에러 라우트가 소비자.
- testing/financeFixtures.ts → entities/finance: `domains/finance/model/fixtures.ts`로 이동(충돌 없음).

## 직접 확인한 항목 (grep)

- `WeeklyMarketCalendar`는 계좌 쿼리를 import한다: `WeeklyMarketCalendar.tsx:12` `useAccountsQuery`(@entities/account), `:14` `entities/trade`(strategy 도메인). 유일한 소비자는 `app/(main)/dashboard/page.tsx`.
- `features/finance/manage-strategy-suggestions`는 strategy를 import하지 않는다. import는 `@entities/user`(`DEFAULT_STRATEGY_SUGGESTIONS`)와 shared뿐이라 finance→user로 규칙 내.
- `TradeNotificationBridge`는 `widgets/layout/TradeNotificationBridge.tsx`(+`.test.tsx`)에 있다. import는 `@tanstack/react-query`, `@shared/api/cachePolicy`, `@entities/trade`(`TradeNotificationProvider`)이다. 새 위치 `screens/shell/layout/TradeNotificationBridge.tsx`에서 screen→domain(strategy)이라 규칙 내.
- `RevealableValue`는 이미 `shared/ui/RevealableValue.tsx`(+test)에 있어 이동 없음.
- 위젯별 소비 라우트를 non-test 간선으로 전이 추적한 결과, 화면 위젯은 모두 정확히 한 screen에서만 도달된다. 도메인 위젯으로 승격할 "2개 이상 screen 사용" 위젯은 새로 생기지 않았다. 이미 도메인으로 확정된 `cycle-history`만 account-detail·strategy-detail 두 화면이 쓴다.

## 확정된 테이블 수정 (CSV 반영)

- account-card → `screens/accounts/account-card/`, market-holiday-calendar → `screens/dashboard/market-holiday-calendar/`.
- error-display → `screens/error/`(task 5, 평탄화). 소비자는 app의 error·not-found 라우트이며 screen은 admin을 import할 수 있다.
- `testing/financeFixtures.ts` → `domains/finance/model/fixtures.ts`(task 4-finance).
- shared/ui의 ShareToGroupSwitch, GroupSharedBadge, ShareableRowActions, MonthClosedNotice, CascadingCategorySelect, SuggestionListEditor(각 테스트 포함) → `domains/finance/ui/<File>`(task 4-finance, move). `CsvExportLink`는 shared 유지.
- screen `finance` → `finance-assets`(asset-overview·trend·composition·record-check·record-list)와 `finance-flow`(finance-summary·budget-progress·trend·record-list)로 분리. 두 화면이 함께 쓰는 위젯은 없다(공용 `kpi-card`는 shared).

## 참고 (위반 아님)

- 이동 맵에 없는 루트 파일 `instrumentation.ts:3`이 `entities/error-log/api/server.ts`를, `proxy.ts`가 `shared/lib/auth/*`를 import한다. 이동 후 `instrumentation.ts`는 `domains/admin/error-log/api/server.ts`로 고쳐야 한다(app 격 파일이라 admin import 허용).
- alias·경로를 하드코딩한 설정/문서: `tsconfig.json`, `vitest.config.ts`, `eslint.config.mjs`, `instrumentation.ts`, `CLAUDE.md`, `.claude/agents/next-component-boundary.md`, `.claude/skills/{typecheck-and-report,ui-audit}/SKILL.md`, `scripts/visual-diff/README.md`.
- 위젯→screen 평탄화는 위젯명 == screen명일 때만(`dashboard`, `settings`, `account-detail`, `strategy-detail`, `finance-bulk-register`). 나머지는 `screens/<screen>/<widget>/<rest>`.
- 데모트 후보 스캔 재확인: app 소비자를 포함해도 추가 후보 없음(나온 것은 auth·proxy·fonts 등 범용 인프라).

## 재실행

```
cd <repo> && node /Users/phs/workspace/kista/s11-tools/graph.mjs . > /Users/phs/workspace/kista/s11-tools/graph.json   # 이동 전 트리에서만
node /Users/phs/workspace/kista/s11-tools/build-map.mjs . docs/superpowers/fable-review/findings/l-move-map.csv
node /Users/phs/workspace/kista/s11-tools/violations.mjs /Users/phs/workspace/kista/s11-tools/graph.json docs/superpowers/fable-review/findings/l-move-map.csv --json out.json
node /Users/phs/workspace/kista/s11-tools/demote.mjs /Users/phs/workspace/kista/s11-tools/graph.json docs/superpowers/fable-review/findings/l-move-map.csv [--all]
```
