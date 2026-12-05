# 전략 폼 VR 숫자 칸 useController 전환 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** VR 재설정 폼과 등록 폼의 VR 숫자 칸을 `useController`로 마운트해 서버 400 필드 오류가 그 칸에 붙고 그 칸으로 포커스가 가게 한다.

**Architecture:** `useAppForm`(`shared/ui/form/useAppForm.ts:85`)은 `_names.mount`에 있는 이름에만 `setError`하고 `setFocus`한다. 칸별 `useController`가 이름을 마운트하고 `field.ref`(RHF가 `focus()`를 부르는 대상)를 `AmountInput`의 `ref`에 넘긴다. entities `VrRampFields`·`RecurringModeField`는 칸별 ref를 받는 선택 prop만 더한다 — 값 흐름(`setField`, 램프 연동)은 그대로.

**Tech Stack:** react-hook-form 7 (`useController`), zod, vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-05-strategy-form-controller-design.md`

## Global Constraints

- 제출 바디 변경 금지: `features/strategy/create-strategy/StrategyForm.payload.test.tsx`·`features/strategy/reconfigure-vr/ReconfigureVrForm.test.tsx`의 바디 기대값을 고치지 않는다. 마운트를 바꿀 때마다 두 파일을 바로 돌린다.
- 시각 변화 없음 — 라벨·색·간격·마크업 클래스를 바꾸지 않는다.
- ref는 `useController`의 `field.ref`만. `register(name).ref`를 `AmountInput`에 달지 않는다(RHF가 네이티브 input으로 보고 DOM 문자열을 값으로 읽는다).
- `.map`·조건 안에서 훅 호출 금지 — 칸별 명시 호출, 또는 한 칸짜리 하위 컴포넌트.
- 마운트 기준: 마운트한 이름은 그 칸 아래 오류 문구가 실제로 그려지고 포커스 받을 input이 있어야 한다.
- 서브에이전트는 git add/commit 하지 않고 파일만 수정한다(커밋은 컨트롤러).
- 검증 명령 출력은 거른다: `npx vitest run <파일> 2>&1 | grep -E "✓|✗|×|FAIL|Tests|Error" | tail -30`, `npm run typecheck 2>&1 | tail -5`, `npm run lint 2>&1 | tail -15`.

## Review Focus

1. 비활성 칸(`HOLD`의 적립금, 단계주기 0의 유예·상한·하한)에 400이 오면 포커스할 수 없다 — 문구는 그 칸에 보이면 된다(포커스 실패로 예외·루프 없음).
2. 등록 폼에서 VR → 다른 유형으로 바꾼 뒤엔 VR 칸이 언마운트되지만 RHF `_names.mount`에 이름이 남는다(shouldUnregister false). 그 유형 바디엔 VR 이름이 없어 400에 실리지 않으므로 허용 — 새로 고치지 않는다.
3. 접힌 "고급 설정" 안 칸(초기 V·램프)에 400이 오면 펼친 뒤 포커스해야 한다(Task 2 테스트).
4. 재설정 확인창이 닫히며 Base UI가 포커스를 "재설정" 버튼으로 되돌려 칸 포커스를 덮을 수 있다 — jsdom이 못 잡을 수 있어 컨트롤러가 브라우저에서 확인(Task 3).
5. 조건부 `injectSharePrice`(편입 주식 수 > 0일 때만 렌더): 숨은 동안 마운트되지 않아야 그 이름의 400이 `root.server`로 간다.

---

### Task 1: entities ref prop + VR 재설정 폼 전환

**Files:**
- Modify: `entities/strategy/ui/VrFieldControls.tsx` (`RecurringModeField`, `VrRampFields`)
- Modify: `features/strategy/reconfigure-vr/ReconfigureVrSections.tsx`
- Modify: `features/strategy/reconfigure-vr/ReconfigureVrForm.tsx` (렌더 중 `register` 루프 삭제)
- Test: `features/strategy/reconfigure-vr/ReconfigureVrForm.test.tsx`

**Interfaces:**
- Produces: `RecurringModeField`에 `inputRef?: Ref<HTMLInputElement>`(금액 `AmountInput`의 `ref`로). `VrRampFields`에 `inputRefs?: Partial<Record<keyof VrRampValues, Ref<HTMLInputElement>>>`(각 칸 `AmountInput`의 `ref`로). 생략하면 지금과 동일(백테스트는 넘기지 않음).

- [ ] **Step 1: 실패 테스트 추가** — 기존 `'서버 400 fieldErrors bandWidth는 그 칸에 붙는다'`(154줄)를 `it.each`로 대체·확장. 바디 이름 → 칸 이름:

```ts
it.each([
  ['bandWidth', '밴드 폭'], ['intervalWeeks', '리밸런싱 주기'], ['recurringAmount', '적립금(+)/인출금(-)'],
  ['initialGradient', '초기 gradient(G)'], ['gGraceWeeks', 'gradient 유예'], ['gMax', 'gradient 상한'], ['gStepWeeks', 'gradient 단계주기'],
  ['initialPoolLimitRate', '초기 poolLimitRate'], ['pGraceWeeks', 'poolLimitRate 유예'], ['poolLimitFloor', 'poolLimitRate 하한'], ['pStepWeeks', 'poolLimitRate 단계주기'],
  ['injectShares', '편입 주식 수'], ['injectSharePrice', '매수단가'], ['injectDeposit', '추가 예수금'],
  ['withdrawShares', '인출 주식 수'], ['withdrawDeposit', '인출 예수금'],
])('서버 400 fieldErrors %s는 그 칸(%s)에 붙고 포커스가 간다', async (field, label) => { /* … */ })
```

  각 케이스: `apiError(400, { detail: '입력값이 올바르지 않습니다.', fieldErrors: [{ field, detail: '서버 거절 문장입니다.' }] })`로 렌더 → `injectSharePrice`면 먼저 편입 주식 수에 `1`과 매수단가에 유효값을 입력해 칸을 띄움 → 칸이 비활성인 픽스처(적립금이 `HOLD`면 적립 모드 선택 후 금액 입력, 유예·상한·하한이 단계주기 0이면 단계주기 값 입력)면 활성으로 만든 뒤 → "재설정" → "재설정 확정" → 단언:
  - `screen.getByText('서버 거절 문장입니다.')` 존재
  - `screen.getByLabelText(label)`이 `aria-invalid="true"`
  - `await waitFor(() => expect(screen.getByLabelText(label)).toHaveFocus(), { timeout: 4000 })`
  - `screen.queryByText` 로 버튼 위 `root.server` 문장으로 가지 않았음(같은 문장이 한 번만 존재: `getAllByText(...).toHaveLength(1)`)

  추가 케이스 하나: 편입 주식 수가 비어 매수단가 칸이 숨은 상태에서 `injectSharePrice` 400 → 문장이 버튼 위 한 줄로 보인다(칸 없음).

- [ ] **Step 2: 실패 확인** — `npx vitest run features/strategy/reconfigure-vr/ReconfigureVrForm.test.tsx …` → 포커스 단언(`toHaveFocus`)들이 FAIL.

- [ ] **Step 3: entities prop 추가** — 위 Interfaces 그대로. `AmountInput`은 이미 `ref` prop을 받는다.

- [ ] **Step 4: 재설정 섹션 전환** — `ReconfigureVrSections.tsx`의 각 칸을 `useController({ control: form.control, name })`로 바꾸고 `field.ref`를 넘긴다.
  - `ParamsSection`: `bandWidth`·`intervalWeeks`는 `AmountInput ref={field.ref}`, 값은 `field.value`. `recurringAmount`는 controller의 `field.ref`를 `RecurringModeField inputRef`로. 기존 `setValue(..., { shouldValidate: true })` 의미(입력마다 검증, 부호 계산 `signed`, 모드 전환 로직)는 유지 — `field.onChange`로 바꾸든 `setValue`를 유지하든 바디·검증 타이밍이 같아야 한다(기존 테스트가 고정).
  - `RampSection`: 램프 8칸 controller를 명시적으로 8번 호출해 `inputRefs`를 만든다. `setField`(연동 포함)는 그대로 `form.setValue(..., { shouldValidate: true, shouldDirty: true })`.
  - `InjectSection`: `injectShares`·`injectDeposit`은 섹션에서, `injectSharePrice`는 조건부 블록 안 새 하위 컴포넌트(`InjectSharePriceField`, 같은 파일)에서 controller.
  - `WithdrawSection`: 두 칸 controller.
- [ ] **Step 5: 루프 삭제** — `ReconfigureVrForm.tsx`의 `Object.keys(form.getValues()).forEach((name) => form.register(...))`와 그 주석 삭제.
- [ ] **Step 6: 통과 확인** — `ReconfigureVrForm.test.tsx` 전부 PASS(바디 기대값 무변경), `entities/strategy`·`features/backtest` 관련 테스트 PASS, `npm run typecheck`·`npm run lint` 0.
- [ ] **Step 7: 변이 확인** — `RampSection`에서 `gMax` ref 하나를 빼고 `gMax` 케이스가 FAIL하는지 본 뒤 원복.

---

### Task 2: 등록 폼 VR 숫자 칸 전환 + 문서

**Files:**
- Modify: `features/strategy/create-strategy/StrategyForm.tsx` (`VrSection`)
- Modify: `features/strategy/create-strategy/sections/VrSettingsSection.tsx`
- Modify: `features/strategy/create-strategy/model/useStrategyForm.ts:37-40` (`VR_INLINE_ERROR_KEYS`에 `'recurringAmount'` 추가)
- Modify: `docs/agents/strategy.md` (create-strategy 절 42·45줄)
- Test: `features/strategy/create-strategy/StrategyForm.register.test.tsx`(VR 고급 설정 테스트 131줄 근처 패턴) 또는 400을 다루는 기존 등록 폼 테스트 파일

**Interfaces:**
- Consumes: Task 1의 `VrRampFields inputRefs`, `RecurringModeField inputRef`.
- Produces: `VrSettingsSection` props에 `inputRefs?: Partial<Record<keyof VrFields, Ref<HTMLInputElement>>>` — `initialValue`·`recurringAmount`·램프 8칸에만 쓴다.

- [ ] **Step 1: 실패 테스트** — VR 유형 등록에서 create mutation이 400을 돌려줄 때:
  - `initialGradient` 400 → 문장이 "초기 gradient(G)" 칸 아래, 접혀 있던 "고급 설정"이 열림(`details.open === true`), 그 칸 `toHaveFocus()`.
  - `initialVrValue` 400 → "초기 V" 칸 포커스.
  - `recurringAmount` 400(적립 모드·금액 입력 상태) → 문장이 적립금 칸 아래, `getByLabelText('적립금(+)/인출금(-)')` 포커스, 문장이 버튼 위 한 줄에 중복되지 않음.
  - `bandWidth` 400 → 칸이 없으므로 버튼 위 한 줄(`root.server`)에 보인다(지금 동작 유지 고정).
  - zod `recurringAmount` 오류(적립 모드·금액 비움·제출)도 적립금 칸 아래 그 문구가 보이고 하단 "입력값을 다시 확인하세요."가 나오지 않는다.
- [ ] **Step 2: 실패 확인** — 해당 테스트 FAIL.
- [ ] **Step 3: 구현**
  - `StrategyForm.tsx`의 `VrSection`: `initialVrValue`·`recurringAmount`·램프 8칸을 `useController`로 명시 호출해 `inputRefs`(VrFields 키로)를 만들어 `VrSettingsSection`에 넘긴다. 값 흐름(`watch`/`setValue`, `Math.abs`, `trigger`)은 그대로. `VrSection`이 `type !== 'VR'`이면 일찍 `return null` 하므로, 훅은 그 위에서 부르거나 VR 가지 안 하위 컴포넌트로 옮긴다(조건부 훅 금지). `initialAvgPrice`·`initialHoldings`·`bandWidth`·`intervalWeeks`에는 controller를 달지 않는다.
  - `VrSettingsSection`: `initialValue` `AmountInput ref`, `RecurringModeField inputRef`, `VrRampFields inputRefs` 연결. 적립금 아래 문구는 `errors.recurringAmount ?? recurringError`(칸 오류 우선) — 같은 `p`·id·클래스 재사용.
  - 고급 설정 `<details>`: `errors`에 `initialValue`나 램프 칸 오류가 있으면 열어 둔다(ref + effect로 `open = true`; 사용자가 닫는 것은 막지 않는다). 서버 400 `setFocus`보다 먼저 열려야 한다 — 테스트가 고정.
  - `VR_INLINE_ERROR_KEYS`에 `'recurringAmount'` 추가.
- [ ] **Step 4: 통과 확인** — 새 테스트, `StrategyForm.payload.test.tsx`(바디 무변경), `StrategyForm*.test.tsx`, `sections/VrSettingsSection.test.tsx`, `model/useStrategyForm.test.ts` PASS. typecheck·lint 0.
- [ ] **Step 5: 변이 확인** — `initialGradient` ref 연결을 빼서 그 테스트가 FAIL하는지 보고 원복.
- [ ] **Step 6: 문서** — `docs/agents/strategy.md` create-strategy 절:
  - 42줄 "마운트된 칸(보유·시작예정일 — `useController`)" → 보유·시작예정일·VR 숫자 칸(초기 V·적립금·램프)으로.
  - 45줄 섹션 예외: VR 숫자 칸은 `VrSection`이 칸별 `useController`로 마운트하고 ref를 `VrSettingsSection`→entities `inputRefs`/`inputRef`로 넘긴다. 선택형(분할·종목·사이클·예수금·VR 밴드 폭·리밸런싱 주기)은 props 유지이고 이들의 400은 `root.server`. 보유 쌍을 FormField로 바꾸지 않는 이유 한 줄(이미 `useController`+ref, FormField는 라벨·오류 색만 바뀜).
  - VR 재설정 설명이 있으면(같은 문서의 reconfigure 언급) "칸별 `useController`, 렌더 중 register 없음"으로.

---

### Task 3: 컨트롤러 최종 검증 (서브에이전트 없음)

- [ ] 브라우저(`playwright-cli`, dev 토큰 쿠키): 재설정 화면에서 PUT `/api/trading-cycles/*/vr-config`(실제 경로는 `useReconfigureVrMutation` 확인)를 `route`로 400 `fieldErrors:[{field:'gMax',…}]`로 가로채 → 확정 → 확인창이 완전히 닫힌 뒤 `document.activeElement`가 gMax 칸. 덮이면 `ConfirmDialog`의 `finalFocus` 전달로 수정(Task 1 보강).
- [ ] 같은 방식으로 등록 POST를 `initialGradient` 400으로 가로채 고급 설정이 열리고 포커스.
- [ ] typecheck·lint·knip, vitest 전체 1회, `npm run visual-diff -- 06d46e1d`(차이 0 기대), `/code-review medium`, 커밋 전 `test:e2e`(worktree). PROGRESS.md 실행 기록. push 금지.
