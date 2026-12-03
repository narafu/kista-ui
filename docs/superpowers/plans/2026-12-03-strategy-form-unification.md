# 전략 폼 통합(04의 6) + 메타 기본값 잔여(05의 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 전략 등록·수정 폼을 `useAppForm` 하나 + `type` 판별 유니언 스키마 하나 + 종류별 섹션으로 합치고, `RAMP_DEFAULTS_BY_MODE`·`entities/runtime-config`를 없앤다.

**Architecture:** 폼 값 이름을 요청 바디 이름에 맞춘 판별 유니언(INFINITE·PRIVACY·VR·DCA)을 순수 모듈로 먼저 만들고(값 → `{kind, body}` 제출 변환 포함), 얇은 모델 hook `useStrategyForm`이 `useAppForm` + 서버 상태(검증 쿼리·시세·시드 판정)를 묶어 `StrategyForm` 골격과 섹션에 준다. 기존 payload 빌더 본문은 그대로 재사용한다. VR 재설정은 램프 스키마 조각만 공유하고 자기 셸에서 `useAppForm`으로 옮긴다.

**Tech Stack:** Next.js 16, React, react-hook-form 7.79, zod 4.4, vitest + Testing Library, `shared/ui/form/useAppForm`·`FormField`.

**Spec:** `docs/superpowers/specs/2026-12-03-strategy-form-unification-design.md` (정본 지침: `docs/superpowers/fable-review/guides/04-routes-and-forms.md` 태스크 6·보정 절, `05-ui-api-responsibility.md` 태스크 2·보정 절)

## Global Constraints

- 기존 케이스의 제출 바디 기대값 변경 0건. 판정은 `git diff`에서 바디 기대 객체 줄이 바뀌지 않은 것(렌더 대상·진입점 변경은 허용).
- 검증 요청 바디 = 제출 바디(같은 함수 결과).
- 빌더(`buildStrategyPayload`·`buildDcaCreatePayload`·`buildDcaConfig`) 본문은 Task 2의 `rampDefaults: null` 분기 외에 고치지 않는다. 필드 이름·기본값·반올림을 "정리"하지 않는다.
- `strategyFormGuards`의 규칙은 지우지 않는다(2026-11-25 사용자 결정). zod로 옮기지 않는다.
- 주문 파라미터 코드: 빌더·스키마 가지·유형 분기·제출 변환을 고치는 태스크는 변이 확인 1건 이상(수정을 잠시 되돌려 새/고정 테스트가 실패하는지)을 보고에 적는다.
- 검증 명령: `npm run typecheck 2>&1 | tail -5`, `npm run lint 2>&1 | tail -5`, `npx vitest run <경로> 2>&1 | grep -E "Test Files|Tests|FAIL|✗|×"`. 전체 vitest·e2e·knip은 Task 7에서 1회.
- 서브에이전트는 `git add`/`git commit`을 하지 않는다. 파일만 수정한다. 커밋은 컨트롤러가 리뷰 후 한다.
- 카피: 검증 오류는 "~하세요." 형식(`docs/agents/copy.md`). "(선택)"·"(필수)"를 쓰지 않는다. 필수는 `FormField required`(`*`).
- 인라인 `style` 금지, 디자인 토큰 이름 유틸리티(`docs/agents/constraints.md`). `FormField` 기본 라벨·힌트 모양으로 바뀌는 것은 따르고 보고에 적는다.
- FSD: features 슬라이스끼리 import 금지(create-strategy ↔ reconfigure-vr 공유물은 `entities/strategy`).

## Review Focus

1. 유형 전환 중 값 누수 — DCA에서 규칙·예수금 입력 → INFINITE로 전환 → 제출 바디에 `dca`·이전 예수금 없음, 반대 방향도. (Task 3·4 테스트)
2. 저장 중 유형 전환·연타 — 진행 중(`isPending`) 유형 선택·제출 버튼 비활성 유지(지금 DCA는 header fieldset disabled). (Task 4 테스트)
3. 늦게 온 검증 응답 — 시드를 고친 직후 이전 입력의 검증이 도착해도 사유·경고가 최신 입력 기준. 기존 hook 테스트(늦은 응답·범위 밖 결과 숨김)가 새 hook에서 유지. (Task 4)
4. 서버 400 `fieldErrors`의 이름 매칭 — 바디 이름으로 바꾼 칸(`initialHoldings`·`scheduledStartDate`)에 붙고, `dca.rules[0].amount`처럼 마운트 안 된 이름은 버튼 위 한 줄(`root.server`). (Task 4 테스트)
5. 메타에 VR 램프표가 없는 VR 등록 — 빈 램프 칸은 바디에서 `null`/생략, "자동" placeholder는 숫자 없이, gMax 교차검증 건너뜀. (Task 2 테스트)

---

### Task 1: 선행 테스트 — 제출 바디 고정 (지금 코드로 통과)

**Files:**
- Create: `features/strategy/create-strategy/StrategyForm.payload.test.tsx`
- Modify: `features/strategy/reconfigure-vr/ReconfigureVrForm.test.tsx` (재설정 바디 `toEqual` 1건 추가)
- 참고(수정 안 함): `model/useStrategyForm.test.ts`의 mutate 바디 단언, `DcaStrategyForm.test.tsx:210·237`, `StrategyForm.register.test.tsx`(렌더 테스트 셋업 — mock·meta fixture 재사용)

**Interfaces:**
- Produces: 렌더 수준 바디 고정 7건. 이후 태스크는 이 파일의 기대 객체를 고치지 않는다(입력 조작 코드는 라벨이 바뀌면 고칠 수 있다).

- [ ] **Step 1: `StrategyForm.payload.test.tsx` 작성** — `StrategyForm`을 렌더(셋업은 `StrategyForm.register.test.tsx` 방식)하고 라벨/역할로 입력한 뒤 제출해 create/update/reconfigureDca mutation 호출 인자의 `body`를 `toEqual`로 고정:
  - `INFINITE 등록: 기본값 + 예수금 입력 → 바디 고정`
  - `PRIVACY 등록: 예수금 입력(검증 derived minSeed 충족 stub) → 바디 고정`
  - `VR 등록: 적립 DEPOSIT·적립금·램프 빈 칸 → 바디의 램프 4필드는 메타 vrRampDefaults.DEPOSIT 값`
  - `INFINITE 수정: 자동 시작 끄기 → update 바디 고정`
  - `DCA 등록: 규칙 1개(매수·매일·금액) → 바디 고정 (ruleKey 키 없음)`
  - `DCA 수정: 기존 규칙 금액 변경 → reconfigure-dca 바디 고정 (ruleKey 재전송)`
  기대 객체는 지금 코드 실행 결과를 그대로 적는다(먼저 `console.log`로 뽑아 확인 후 리터럴로).
- [ ] **Step 2: `ReconfigureVrForm.test.tsx`에 `재설정 바디: 밴드·주기 변경 + 확인 → mutate 바디 고정` 추가**(`toEqual`, 빈 칸은 키 없음, 거치 `recurringAmount: 0`).
- [ ] **Step 3: 실행** — `npx vitest run features/strategy/create-strategy/StrategyForm.payload.test.tsx features/strategy/reconfigure-vr 2>&1 | grep -E "Test Files|Tests|FAIL"` → 전부 PASS.
- [ ] **Step 4: 변이 확인** — `buildDcaPayload.ts`의 `shortfall` 줄, `buildStrategyPayload.ts`의 램프 기본값 채움 줄, `ReconfigureVrForm.tsx`의 `recurringAmount ?? 0`을 각각 잠시 바꿔 해당 테스트가 FAIL하는지 확인 후 되돌림. 결과를 보고에 적는다.

### Task 2: 램프 스키마 조각 공유 + 메타 기본값 전용 (`RAMP_DEFAULTS_BY_MODE` 삭제)

**Files:**
- Create: `entities/strategy/model/vrRampSchema.ts`, `entities/strategy/model/vrRampSchema.test.ts`
- Modify: `entities/strategy/model/vrRamp.ts` (상수 삭제), `entities/strategy/index.ts:24`, `entities/strategy/model/fixtures.ts` (테스트용 표 추가), `entities/strategy/ui/VrFieldControls.tsx` (`rampDefaults` null 허용 — placeholder "자동"), `features/strategy/create-strategy/model/{strategyFormSchema,useStrategyForm,buildStrategyPayload,strategyFormGuards}.ts`, `features/strategy/create-strategy/sections/VrSettingsSection.tsx`, `features/strategy/reconfigure-vr/model/reconfigureVrFormSchema.ts`, 테스트 `buildStrategyPayload.test.ts`·`strategyFormGuards.test.ts`·`strategyFormSchema.test.ts`

**Interfaces:**
- Produces (`@entities/strategy`):
  - `vrRampShape` — 램프 8필드 zod shape 객체(지금 두 스키마의 같은 줄: `initialGradient` positive int, `gGraceWeeks`·`gStepWeeks`·`gMax`·`pGraceWeeks`·`pStepWeeks` nonnegative int, `initialPoolLimitRate` (0,1], `poolLimitFloor` [0,1], 전부 `.nullable().optional()`, 메시지는 기존 `VR_*` 상수). 사용: `z.object({ ...vrRampShape, ... })`.
  - `addGMaxBelowInitialIssue(ctx: z.RefinementCtx, eff: { initialGradient?: number | null; gStepWeeks?: number | null; gMax?: number | null }): void` — `gStepWeeks !== 0 && gMax != null && initialGradient != null && gMax < initialGradient`면 `path: ['gMax']`, `VR_G_MAX_BELOW_INITIAL`.
  - `VR_RAMP_DEFAULTS_FIXTURE: Record<VrRecurringMode, VrRampDefaults>` (fixtures.ts, 지금 상수와 같은 값 — 테스트 전용).
- Produces (create-strategy): `createStrategyFormSchema(rampDefaults: Partial<Record<VrRecurringMode, Pick<VrRampDefaults, 'initialGradient'>>> | undefined)` — 지금 스키마 + 교차검증이 `values.initialGradient ?? rampDefaults?.[mode]?.initialGradient`를 유효값으로 `addGMaxBelowInitialIssue` 호출(유효값 없으면 건너뜀). `BuildStrategyPayloadInput.rampDefaults: VrRampDefaults | null`.

- [ ] **Step 1: 실패 테스트**
  - `vrRampSchema.test.ts`: `addGMaxBelowInitialIssue` — `{initialGradient:10,gStepWeeks:1,gMax:5}` 이슈 1건 path `['gMax']`; `gStepWeeks:0` 0건; `initialGradient:null` 0건.
  - `strategyFormSchema.test.ts`: `createStrategyFormSchema(undefined)`로 VR gMax=5·initialGradient 빈 칸 → 통과; `createStrategyFormSchema(VR_RAMP_DEFAULTS_FIXTURE)`·DEPOSIT·gMax=5 → `gMax` 이슈.
  - `buildStrategyPayload.test.ts`: `rampDefaults: null`인 VR 등록 → 램프 4필드가 바디에 없음(또는 `null` — 지금 빌더가 빈 값 유예 4필드를 다루는 방식과 같게) — 그 외 필드는 기존 기대와 같음.
  - 기존 테스트의 `RAMP_DEFAULTS_BY_MODE` import는 `VR_RAMP_DEFAULTS_FIXTURE`로 바꾼다(기대값 불변).
- [ ] **Step 2: 실행해 FAIL 확인** — `npx vitest run entities/strategy/model/vrRampSchema.test.ts features/strategy/create-strategy/model 2>&1 | grep -E "Tests|FAIL"`.
- [ ] **Step 3: 구현** — 위 Interfaces대로. `useStrategyForm.ts:189`는 `typeMeta?.vrRampDefaults?.[recurringMode] ?? null`, 스키마는 `useMemo(() => createStrategyFormSchema(typeMeta?.vrRampDefaults ?? undefined), [...])`(Task 4가 다시 옮긴다). `isInvalidVr`의 램프 교차 규칙은 `rampDefaults`가 null이면 입력값만으로 판정(유효값 없으면 그 규칙 건너뜀). `reconfigureVrFormSchema`는 램프 8필드를 `...vrRampShape`로, gMax 검사를 `addGMaxBelowInitialIssue`로 바꾼다(나머지 superRefine 그대로). `VrFieldControls`의 `rampDefaults`가 null이면 placeholder `'자동'`. `vrRamp.ts`에서 `RAMP_DEFAULTS_BY_MODE` 삭제·index export 제거.
- [ ] **Step 4: PASS 확인** — 같은 명령 + `npx vitest run features/strategy entities/strategy features/backtest 2>&1 | grep -E "Test Files|Tests|FAIL"` + typecheck. `git grep -n RAMP_DEFAULTS_BY_MODE` 0건(주석 포함 — `useBacktestForm.test.ts:19` 주석도 고침).
- [ ] **Step 5: 변이 확인** — `addGMaxBelowInitialIssue`의 `gStepWeeks !== 0` 조건 제거 시 테스트 FAIL 확인.

### Task 3: 판별 유니언 스키마·기본값·제출 변환 (순수 모듈)

**Files:**
- Modify(대체): `features/strategy/create-strategy/model/strategyFormSchema.ts`
- Create: `features/strategy/create-strategy/model/strategySubmission.ts`, `.../model/strategySubmission.test.ts`
- Modify: `.../model/strategyFormSchema.test.ts`, `.../model/dcaFormSchema.ts`(DCA 규칙 스키마·`buildDcaRuleDefaults`·`ruleToFormValue`·`DAY_OPTIONS`·`LAST_DAY`·`MAX_DCA_*`만 남기고 폼 스키마 부분은 유니언으로 이동 — 파일 이름은 `dcaRuleSchema.ts`로 변경), `.../model/buildDcaPayload.ts`(타입 import만)

**Interfaces:**
- Consumes: Task 2의 `vrRampShape`·`addGMaxBelowInitialIssue`·`createStrategyFormSchema`의 교차검증 규칙.
- Produces:
  - 폼 값 이름(요청 바디 이름과 같게): 공통 `type`, `ticker`, `scheduledStartDate: string | null`, `initialDeposit: number | null`, `initialHoldings: number | null`, `initialAvgPrice: number | null`. 무한매수류(`INFINITE`·`PRIVACY`) 가지 `autoStart`, `seedMode: 'KEEP'|'MAX'`, `divisionCount`. VR 가지 `recurringMode`, `recurringAmount`(절댓값), `intervalWeeks`, `bandWidth`, `initialVrValue`(지금 `initialValue`), 램프 8필드. DCA 가지 `rules: DcaRuleFormValues[]`.
  - `createStrategyFormSchema(rampDefaults)` → `z.discriminatedUnion('type', [infinite('INFINITE'), infinite('PRIVACY'), vr, dca])`. 가지별 검증은 지금 두 스키마의 것을 그대로 옮긴다(DCA 보유 상호검증·시작예정일 과거 거부·규칙 1~10개, VR 램프 교차, 비DCA 보유 형식). zod 4에서 superRefine 붙은 object가 discriminatedUnion 옵션으로 안 되면 루트 `superRefine`에서 `type`으로 갈라 같은 이슈를 낸다.
  - `type StrategyFormValues = z.input<ReturnType<typeof createStrategyFormSchema>>`.
  - `strategyFormDefaults(initial: Strategy | undefined, type: string, settings: Pick<StrategyTypeMeta,'enabled'|'fields'> | undefined, defaultTicker: string): StrategyFormValues` — 지금 `buildStrategyFormDefaults`·`typeDefaultValues`·`buildDcaFormDefaults` 값과 같게(등록 시드 0, 등록 시작예정일 오늘, 수정은 저장값·보유/시작예정일 null, DCA 수정은 규칙 `ruleToFormValue`).
  - `type StrategySubmission = { kind: 'create'; body: StrategyRequest } | { kind: 'update'; body: StrategyRequest } | { kind: 'dca-config'; body: DcaConfigRequest }`
  - `toStrategySubmission(values: StrategyFormValues, ctx: SubmissionContext): StrategySubmission`, `SubmissionContext = { initial?: Strategy; canEditSeed: boolean; usesDivisionCount: boolean; divisionCountSettings?: StrategyFieldSettings<number>; runtimeStrategy?: Pick<StrategyTypeMeta,'enabled'|'fields'>; rampDefaults: VrRampDefaults | null; tickerCustomizable: boolean; defaultTicker: string }` — 수정 DCA → `dca-config`(`buildDcaConfig`), 등록 DCA → `create`(`buildDcaCreatePayload`, 종목 고정이면 `defaultTicker`), 그 외 → `buildStrategyPayload`에 값 이름을 옛 입력 모양(`vrFields.avgPrice ← initialAvgPrice` 등, `seedUsd ← initialDeposit`, `cycleSeedType ← toCycleSeedType`)으로 바꿔 넘김, 수정이면 `update`.
  - `toCycleSeedType`·`signedRecurringAmount`는 `strategySubmission.ts`로 옮긴다(`strategyFormHelpers.ts`에서 제거).

- [ ] **Step 1: 실패 테스트 `strategySubmission.test.ts`** — 기존 `buildStrategyPayload.test`·`buildDcaPayload.test`의 대표 케이스와 같은 기대 바디를 새 값 이름으로 입력해 같은 바디가 나오는지:
  - `INFINITE 등록 → create, 바디 = buildStrategyPayload 기존 기대`
  - `VR 등록 인출 → recurringAmount -250`
  - `DCA 등록 → create, ruleKey 키 없음, 종목 고정이면 defaultTicker`
  - `DCA 수정 → dca-config, ruleKey 재전송`
  - `INFINITE 수정 → update, 시드 수정 불가면 initialDeposit 없음`
  - `유형 누수: VR 값이 남은 INFINITE 값 → 바디에 VR 키 없음` (판별 유니언 값이라 타입상 불가하면 런타임 객체로 넣어 확인)
  `strategyFormSchema.test.ts`: 가지별 기존 케이스를 새 이름으로 옮김(기대 메시지 불변) + `strategyFormDefaults` 등록/수정/DCA 3건.
- [ ] **Step 2: FAIL 확인.**
- [ ] **Step 3: 구현** — 위 Interfaces. 이 태스크에서 `useStrategyForm`·`DcaStrategyForm`은 아직 옛 스키마를 쓰므로, 옛 `strategyFormSchema`/`dcaFormSchema` export는 Task 4가 끝날 때까지 이름을 바꿔(`legacyStrategyFormSchema` 등) 남겨 typecheck를 통과시킨다 — Task 4가 지운다.
- [ ] **Step 4: PASS + typecheck + `npx vitest run features/strategy/create-strategy 2>&1 | grep -E "Test Files|Tests|FAIL"`.**
- [ ] **Step 5: 변이 확인** — `toStrategySubmission`의 DCA 수정 분기를 `create`로 바꾸면 FAIL, 값 이름 대응(`initialHoldings → quantity`) 하나를 빼면 FAIL.

### Task 4: 모델 hook + `StrategyForm` 골격 + 섹션 전환 (DCA 흡수, 파일 삭제)

**Files:**
- Rewrite: `features/strategy/create-strategy/model/useStrategyForm.ts`, `.../StrategyForm.tsx`
- Create: `.../sections/DcaSection.tsx` (지금 `DcaStrategyForm`의 규칙 목록·편집 하위 뷰·DCA 전용 표시·`strategy-seed-preview` 가용 예수금 조회)
- Modify: `sections/*`(props 다발 → `control`/`useFormContext<StrategyFormValues>()`), `StrategyFormPage.tsx`(필요 시), `docs/agents/strategy.md` create-strategy 절
- Delete: `DcaStrategyForm.tsx`, `model/useStrategyFormData.ts`, `model/useSeedModel.ts`, `model/useStrategyFormEffects.ts`, `model/strategyFormHelpers.ts`의 `createFormSetters`·`watchVrFields`·`buildStrategyFormDefaults`·`typeDefaultValues`(남는 순수 함수 `deriveRuntimeFields`·`deriveSeedPreview`는 `useStrategyForm.ts`로 옮기고 파일 삭제), 옛 스키마 export, 관련 테스트 파일(`useSeedModel.test`·`useStrategyFormData.test`·`strategyFormHelpers.test`는 남는 순수 함수 테스트를 `useStrategyForm.test`/`strategySubmission.test`로 옮긴 뒤 삭제). `DcaStrategyForm.test.tsx`·`DcaStrategyForm.validation.test.tsx`는 렌더 대상을 `StrategyForm`(유형 DCA)으로 바꿔 `StrategyForm.dca.test.tsx`로 이름 변경(기대값 불변).

**Interfaces:**
- Consumes: Task 3의 `createStrategyFormSchema`·`strategyFormDefaults`·`toStrategySubmission`·`StrategySubmission`·`StrategyFormValues`, Task 2의 `rampDefaults` null 규칙, `useAppForm`(`shared/ui/form/useAppForm.ts` — `mutation: { mutate(payload, {onSuccess,onError}), isPending }`, `toPayload`, `onDone`, 반환 `submit`·`isPending`·RHF 메서드), `FormField`.
- Produces:
  - `useStrategyForm({ accountId, broker, initial, onSuccess }): { form: AppForm<StrategyFormValues>; submission: StrategySubmission; onSubmit: (e: React.FormEvent<HTMLFormElement>) => void; setType(t: string): void; ...표시 파생값 }` — 표시 파생값은 지금 반환에서 setter·`vrFields`·`handleSubmit`을 뺀 것(`availableTickers`, `defaultTicker`, `prices`, `basePrice`, `minSeed`, `availableCash`, `isBelowMinSeed`, `seedCheck`, `retryValidation`, `warnings`, `validationUnavailable`, `submitDisabledReason`, `submitDisabledField`, `enabledStrategyTypes`, `brokerRestrictionNotes`, `runtimeConfigUnavailable`, `vrRampDefaults`, `vrSettings`, `divisionCountSettings`, `tickerCustomizable`, `usesDivisionCount`, `canEditSeed`, `initializing`, `isMock`, DCA 서버 거절 배치).
  - mutation 어댑터: `MutationLike<StrategySubmission>` — `kind`로 create(`useCreateStrategyMutation(handleMutationSuccess)`)/update/reconfigureDca를 고른다. 성공 토스트·`todayOpenBatchMissed` 안내는 지금 `useStrategyMutations`·`DcaStrategyForm.done`과 같은 문구.

- [ ] **Step 1: 테스트 이전** — `useStrategyForm.test.ts`의 setter 호출을 `form.setValue(<새 이름>, …)`/`setType`으로 바꾸고 기대값은 그대로 둔다. 바디 단언은 `submission.body`/mutate 인자. Task 1의 `StrategyForm.payload.test.tsx`는 수정하지 않는다(라벨이 바뀐 입력 조작만 예외). 새 테스트:
  - `유형 전환: DCA 규칙·예수금 입력 → INFINITE → 제출 바디에 dca 없고 initialDeposit은 0 기준` / 반대 방향 `INFINITE 예수금·분할 → DCA → 바디에 divisionCount·cycleSeedType 이전 값 없음`
  - `저장 중에는 유형 선택과 제출 버튼이 비활성`
  - `서버 400 fieldErrors: initialHoldings는 그 칸에, dca.rules[0].amount는 버튼 위 한 줄`
  - `지금 입력의 검증 결과가 오면 이전 제출의 root.server 문장을 숨긴다`(지금 `validation.current ? null : submitError` 동작 보존)
- [ ] **Step 2: FAIL 확인** — `npx vitest run features/strategy/create-strategy 2>&1 | grep -E "Test Files|Tests|FAIL"`.
- [ ] **Step 3: hook 구현** — `useAppForm({ schema, defaultValues: strategyFormDefaults(...), mutation: 어댑터, toPayload: () => submission, onDone: onSuccess })`. 판정 로직(`seedCheck`·`judgesSeed`·가드·`serverDisabled`·`revealed`/`touched`·`hidesServer`)은 지금 코드를 값 이름만 바꿔 옮긴다. 검증 쿼리는 한 번: 비DCA는 지금 인자(`keepWhile: sameSeedScope`), DCA 등록은 `keepWhile: 종목 같음`·`enabled: 규칙 있음`, DCA 수정은 `enabled: false`(지금처럼 검증 없음). `onSubmit`: 가드로 막히면 `preventDefault` + 사유 포커스(지금 `focusReason` — DOM 첫 `[aria-invalid="true"], [data-submit-reason]`, 접힌 `details` 펼침), 아니면 `await form.submit(e)` 후 오류가 있으면 같은 포커스. `setType`: 유형이 바뀌면 `form.reset(strategyFormDefaults(undefined, t, settingsOf(t), defaultTicker))` 후 `initialHoldings`·`initialAvgPrice`만 이전 값 유지(지금 동작: 보유는 남고 예수금 0, `touched = 보유 수량 > 0`). 지금 입력의 검증 결과(`validation.current`)가 바뀌면 `form.clearErrors('root.server')`. `useInitializing`·`useLoadFailToast`는 hook 안 지역 코드로.
- [ ] **Step 4: 골격·섹션 구현** — `StrategyForm`: `<FormProvider {...form}>` + `<form onSubmit={onSubmit}>` + 유형 섹션(`<fieldset disabled={form.isPending}>`) + `type`별 섹션(무한매수류: 분할·종목·보유·시작예정일·시드·자동시작 / VR: 종목·보유·시작예정일·VR 설정·시드 / DCA: `DcaSection`) + 사유 영역·경고 + `<FormActions form={form} locked={runtimeConfigUnavailable} …>`. DCA 규칙 편집 하위 뷰는 `DcaSection` 안에서 지금처럼 `useSubviewHistory`·`useFieldArray({ name: 'rules' })`로 동작. 섹션 입력은 가능한 곳에서 `FormField`로(라벨 문구 불변, 필수는 `required`). 시각 변화가 생기므로 `frontend-design` 스킬을 먼저 호출해 기존 패턴(`FormField` 기본) 확인.
- [ ] **Step 5: 파일 삭제와 PASS** — Delete 목록 삭제 후 `npx vitest run features/strategy app 2>&1 | grep -E "Test Files|Tests|FAIL"`, typecheck, lint. `git diff --stat`로 Task 1 파일의 기대 객체 줄 변경 0 확인.
- [ ] **Step 6: 변이 확인** — (a) `setType`의 reset을 `setValue('type')`만으로 바꾸면 유형 누수 테스트 FAIL, (b) mutation 어댑터의 `dca-config` 분기를 create로 바꾸면 DCA 수정 바디 테스트 FAIL, (c) `clearErrors('root.server')` 제거 시 해당 테스트 FAIL.
- [ ] **Step 7: 판정** — `git grep -n -E "useStrategyFormData|useSeedModel|useStrategyFormEffects|createFormSetters|watchVrFields|DcaStrategyForm" -- '*.ts' '*.tsx'` 0건.

### Task 5: `ReconfigureVrForm`을 `useAppForm`으로 + "(선택)" 삭제

**Files:**
- Modify: `features/strategy/reconfigure-vr/ReconfigureVrForm.tsx`, `ReconfigureVrSections.tsx:119,158`, `ReconfigureVrForm.test.tsx`

**Interfaces:**
- Consumes: Task 2의 공유 스키마(이미 반영), `useAppForm`.
- Produces: 없음(화면 내부).

- [ ] **Step 1: 테스트** — 기존 테스트 유지 + `확인 다이얼로그에서 확정하면 form.submit 경로로 mutate`(바디는 Task 1 고정과 같음), `서버 400 fieldErrors bandWidth는 그 칸에`, 섹션 제목 `투자금 추가`·`투자금 인출`(괄호 없음).
- [ ] **Step 2: FAIL 확인.**
- [ ] **Step 3: 구현** — `useAppForm({ schema, defaultValues, mutation: useReconfigureVrMutation(handleDone) 어댑터({params,body}), toPayload: toReconfigureVrRequest })`. `<form onSubmit={form.handleSubmit(() => serverError ? 서버 사유 포커스 : setConfirmOpen(true), () => focusFirstInvalid(formEl))}>`, `ConfirmDialog.onConfirm={() => form.submit()}`. 하단 `submitError` 표시는 `FormActions form={form}`의 `root.server`로 대체하되 "지금 입력의 검증 결과가 오면 숨김"은 Task 4와 같게 `clearErrors('root.server')`. 섹션 제목 "(선택)" 제거.
- [ ] **Step 4: PASS** — `npx vitest run features/strategy/reconfigure-vr 2>&1 | grep -E "Tests|FAIL"`, typecheck, `git grep -nE "\((선택|필수)\)" -- '*.tsx' ':!*.test.*'` 주석 외 0건.
- [ ] **Step 5: 변이 확인** — `onConfirm`에서 `form.submit()` 대신 아무것도 안 하면 확정 테스트 FAIL.

### Task 6: `entities/runtime-config` 삭제 (Task 2~5와 독립, 병렬 가능)

**Files:**
- Create: `features/admin/settings/model/runtimeSettings.ts`
- Modify: `features/admin/settings/model/validateAdminSettings.ts`(+test), `ui/AdminSettingsForm.tsx:20-26,75-76,301`(+2 tests), `ui/FieldEditor.tsx`, `ui/RecurringModeEditor.tsx`, `entities/strategy/ui/VrFieldControls.tsx:14` 주석, `useStrategyForm.test.ts:60` 주석, `docs/agents/entities.md`·`shared.md`의 runtime-config 서술
- Delete: `entities/runtime-config/`(디렉토리), `tsconfig`/`knip.json`/eslint 경계 설정에 이 경로가 있으면 함께 정리

**Interfaces:**
- Produces (`features/admin/settings/model/runtimeSettings.ts`): `RuntimeFieldSettings<T> = { customizable: boolean; allowedValues: T[]; defaultValue: T }`, `RuntimeStrategyFields`, `RuntimeConfig = Omit<Schema<'RuntimeSettingsResponse'>, 'strategies'> & { strategies: Record<StrategyType, { enabled: boolean; fields: RuntimeStrategyFields }> }`(지금 `entities/runtime-config/model/types.ts`의 모양 — 생성 타입이 `unknown[]`인 부분만 좁힌다), `RuntimeBenchmarkFieldSettings<T>`. `DEFAULT_RUNTIME_BENCHMARKS`는 만들지 않는다.

- [ ] **Step 1: 테스트 import 경로 변경** — 세 테스트의 `@entities/runtime-config` → `../model/runtimeSettings`(상대/슬라이스 내부 경로).
- [ ] **Step 2: 구현** — 타입 이동, `AdminSettingsForm`의 `benchmarks ??=`·`field.value ?? DEFAULT…` 대체값 삭제(응답에서 필수). `entities/runtime-config` 삭제.
- [ ] **Step 3: PASS** — `npx vitest run features/admin/settings 2>&1 | grep -E "Tests|FAIL"`, typecheck, lint, `ls entities/runtime-config` 없음, `git grep -n "runtime-config" -- '*.ts' '*.tsx' docs/agents` 0건.

### Task 7: `FormActions` 옛 prop 삭제 + 문서 + 최종 검증

**Files:**
- Modify: `shared/ui/FormActions.tsx`(`isPending` prop·관련 주석 삭제), `sections/DcaRuleEditor.tsx:57`(`isPending={false}` 제거), `docs/agents/shared.md`(FormActions 서술), `docs/superpowers/fable-review/PROGRESS.md`("S9 세션 D 실행 기록"), `docs/superpowers/fable-review/guides/00-roadmap.md:55`(S9 상태: 04의 6·05의 2 끝)

- [ ] **Step 1:** `git grep -n "isPending=" -- '*.tsx' ':!*.test.*' | grep FormActions` 0건이 되게 정리, `FormActions` prop 삭제. typecheck·lint.
- [ ] **Step 2: 전체 검증** — `npm run typecheck`, `npm run lint`, `npm run knip`, `npx vitest run 2>&1 | grep -E "Test Files|Tests|FAIL"`.
- [ ] **Step 3: e2e** — worktree에서 `npm run test:e2e`(`docs/agents/commands.md` 절차, 로컬 api :8080 필요 — 안 떠 있으면 사용자에게 기동 요청).
- [ ] **Step 4: 화면 확인** — `npm run visual-diff -- f397d540`(전략 등록·DCA·VR 재설정), 차이는 의도한 것인지 표로 보고. `npm run a11y-check`로 등록·재설정 화면 0건.
- [ ] **Step 5: 리뷰** — `/code-review high`(지침 태스크 6 판정). 실제 결함 수정 후 재검증.
- [ ] **Step 6: 문서** — PROGRESS 실행 기록(커밋, 화면 차이, 변이 확인 결과, 남긴 것), 로드맵 상태.
- [ ] **Step 7: 커밋** — `git diff --cached --stat`로 남의 파일 확인 후 한글 메시지로 커밋(push 하지 않음).
