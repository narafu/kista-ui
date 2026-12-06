# 07 태스크 7 — `useStrategyForm.test.ts` 중복 대응표 (2026-12-06)

대상: `features/strategy/create-strategy/model/useStrategyForm.test.ts`(1,709줄, 89블록·96케이스). 아래 표는 블록마다 "규칙이 어디서 이미 검증되는가"를 하위 테스트(`model/*.test.ts`, `StrategyForm*.test.tsx`, `sections/*.test.tsx`)와 맞춘 것이다. 줄 번호는 삭제 전 기준이다.

## 판정

| 분류 | 블록 수 | 처리 |
|---|---|---|
| PAYLOAD(요청 바디 단언) | 19 | 유지. 폼 제출 바디 테스트는 안전망이다(07 보정 절). `buildStrategyPayload`·`strategySubmission`이 같은 바디를 고정하는 행(L200·L282·L322·L414·L458·L500·L527·L971·L1050)도 지우지 않는다 |
| GUARD(`strategyFormGuards`·최소 시드 판정 등 서버로 갈 규칙) | 26 | 유지. 05가 가드 코드와 함께 지운다 |
| DUP 중 `strategyFormGuards.test.ts`로 덮이는 것 | 7(L583·L794·L820·L870·L951·L1034·L1128) | **보류(05 소관)**. 가드 규칙 테스트라 05가 가드를 지울 때 함께 정리한다. L1128은 기본값이 이미 오늘이라 검증하는 것이 없다 — 05가 지울 때 같이 지운다 |
| DUP 중 바디를 단언하는 것 | 2(L1565·L1700) | 유지(PAYLOAD 규칙) |
| DUP 중 배선이 다른 곳에 없는 것 | 1(L730) | 유지. `setType('VR')`가 메타 설정(`settingsOf`)으로 기본값을 다시 채우는 배선은 스키마 테스트(`strategyFormDefaults`)만으로는 지켜지지 않는다. 다른 VR 테스트는 간격·밴드를 직접 넣는다 |
| **DUP — 삭제** | 2 | 아래 |
| UNIQUE | 32 | 유지 |

삭제한 케이스:

| 줄 | 케이스 | 이미 검증되는 곳 | 변이 확인 |
|---|---|---|---|
| L1159 | MOCK broker는 isMock을 노출한다 | `StrategyForm.register.test.tsx`의 "VR 등록은 가용 예수금과 비율 버튼을, 모의계좌(MOCK)는 배지를 보인다"(실제 hook, entities만 mock) | `useStrategyForm.ts`의 `isMock`을 `false`로 고정 → 그 테스트 실패 |
| L1225 | 필드를 모르는 서버 거절은 폼 하단 사유로 둔다 | `StrategyForm.test.tsx`의 "칸에 붙는 사유는 그 칸 아래 한 번만 보이고, 칸을 모르는 서버 거절은 하단에 보인다"(`data-submit-reason`) | ① 모르는 필드를 `scheduledStart` 칸으로 보냄 ② 서버 사유를 숨김 → 둘 다 그 테스트 실패 |

함께 고친 것: L893 "VR create HOLD mode is allowed when only the explicit initial V is entered"는 시드 기본값 1200 때문에 제목의 경로(시드 0, 초기 V만)를 타지 않았다. `seed.value = 0`을 넣어 그 경로를 타게 했다. 초기 V를 비우면 실패하는 것을 확인했다.

커버리지(`npx vitest run features/strategy --coverage --coverage.include='features/strategy/**'`): 분기 94.85% → 94.85%, 구문 97.85% → 97.85%.

결론: 지침서 추정과 달리 hook 층 중복은 대부분 PAYLOAD(안전망)이거나 05가 지울 가드 규칙이다. 감량은 05가 가드를 지울 때 나온다.

---

Base dir: `features/strategy/create-strategy/` (all paths below are relative to it). Hook test = `model/useStrategyForm.test.ts`.
Abbrev: G = `model/strategyFormGuards.test.ts`, BSP = `model/buildStrategyPayload.test.ts`, SS = `model/strategySubmission.test.ts`, SCH = `model/strategyFormSchema.test.ts`, SF = `StrategyForm.test.tsx`, SFP = `StrategyForm.payload.test.tsx`, SFR = `StrategyForm.register.test.tsx`.

Counting: 89 `it()` blocks = 96 cases once `it.each` is expanded (L165 x2, L749 x2, L779 x3, L1240 x3, L1266 x2). One row per `it()` block.

Kind rule used: kind = the rule UNDER TEST (not just what is observed).
- A test that mainly checks body construction -> PAYLOAD (a `+GUARD` tag means it also asserts blocking).
- A test whose subject is a type switch / state / wiring that merely reads `submission.body` -> UNIQUE.
- PAYLOAD rows also carry `lower-equiv: FULL | PARTIAL | NONE` so you can see which PAYLOAD rows a lower layer already pins exactly.
- DUP = strict. Where a guard unit test looks equivalent but would NOT fail on the same regression, I say so and do not call it DUP.
- GUARD for the PRIVACY min-seed family (seedCheck, NO_PRIVACY_BASE, judgesSeed) is derived inside the hook, not in strategyFormGuards.ts. It is GUARD only if the min-seed judgement moves server-side.

Wiring keepers (hook -> guard/schema -> blocked flag) that remain after DUP rows are removed:
- VR guards: L168 (DEPOSIT/WITHDRAW both directions), L604 (ramp via meta table), L848 (withdraw floor w/ big initial V).
- Holdings pair: L997, L1012 (reasons via hook). Scheduled start: L1112 (reason). Seed: L375/L387 (cannotSubmit) and L1342 (`blocked` includes submitDisabled).
- Component-level: SF:97-170 (real hook + sections), SFP:93-130 (bodies), SFR:63-102 (reveal gating), SF:256 (no ramp table).

| line | test name (short) | rule under test | implemented in | also verified at | equivalence | kind |
|---|---|---|---|---|---|---|
| 165 (x2) | VR runtime default DEPOSIT/WITHDRAW requires magnitude + sign | (a) VR non-HOLD needs amount>0, reason hidden until submit; (b) sign serialization; (c) create mutation path `{accountId}` | guards `isInvalidVr`/`computeSubmitDisabled` (recurringMagnitude); `signedRecurringAmount` via buildStrategyPayload; hook `mutation` router | (b) BSP:101 (WITHDRAW 250 -> -250), SS:51; (a) DEPOSIT msg only: G:205 ('적립금을 0보다 크게 입력하세요.', field 'recurring'); reveal gating SFR:89; (c) SFP:93 params | (b) equal. (a) DEPOSIT message equal at G:205; WITHDRAW message ('인출금을…') and hook-driven "reason null before submit then set after onSubmit" not asserted elsewhere. Meta `recurringMode.defaultValue` -> form default only wired here (SCH:178 covers pure defaults) | PAYLOAD +GUARD (lower-equiv: PARTIAL) |
| 189 | open-batch toast only when `todayOpenBatchMissed` | `handleSaved` toast.info | useStrategyForm.ts `handleSaved` | none (grep: only this file) | hook-only side effect | UNIQUE |
| 200 | edit payload has no initialDeposit | edit body omits seed unless `canEditSeed` | buildStrategyPayload.ts (edit branch) | BSP:44 (same input: edit, canEditSeed=false, seed 777); SS:85; SFP:130 (hook->update mutation + params, allowedActions []) | same body assertion. Hook adds actionState->canEditSeed + update routing, which SFP:130 and hook L779 still cover | PAYLOAD (lower-equiv: FULL) |
| 241 | edit payload sends changed cycleSeedType (KEEP->MAINTAIN) | seedMode->cycleSeedType in update body | vrFields.ts `toCycleSeedType` + buildStrategyPayload edit branch | SS:94 (KEEP->MAINTAIN, but create path); SFP:130 (autoStart off -> NONE on update path) | same mapping code; input differs only in create vs update path. MAINTAIN-on-update is not pinned elsewhere but shares `toCycleSeedType` | PAYLOAD (lower-equiv: PARTIAL) |
| 282 | edit payload includes initialDeposit when holdings 0 | edit body includes seed when EDIT_SEED allowed | buildStrategyPayload.ts; hook `canEditSeed` (actionState) | BSP:49; SS:85 (2nd assertion); hook L779 case 1 | same body (initialDeposit 1800). actionState->canEditSeed wiring also in L779 | PAYLOAD (lower-equiv: FULL) |
| 322 | create payload keeps initialDeposit | INFINITE create body | strategySubmission.ts + buildStrategyPayload.ts | SS:39 (identical body minus scheduledStartDate); BSP:57; SFP:93 (UI, DATE matcher) | identical; hook adds scheduledStartDate default = todayKst (pinned by SCH:160 + L1094) | PAYLOAD (lower-equiv: FULL) |
| 347 | edit mode doesn't block when seed invalid | `initial && !canEditSeed` => cannotSubmit false | strategyFormGuards `computeCannotSubmit` | G:155 looks equivalent but is NOT: all other flags are false there, so removing the short-circuit still returns false/null | G:155 would not fail if the short-circuit were deleted; this hook test (seed 0 + basePrice null through real flags) would. Also L1408 (submits via update with no derived) | GUARD |
| 375 | create blocked when seed invalid (seed 0) | `!isVr && isInvalidSeed` => cannotSubmit | useStrategyForm.ts `isInvalidSeed`; `computeCannotSubmit` | none at lower layers (`isInvalidSeed` unit only in this file L1670-1676; G has no isInvalidSeed:true cannotSubmit case) | n/a | GUARD |
| 387 | edit w/ holdings 0 uses create-style validation | canEditSeed=true re-enables seed guard | `canEditSeed` (actionState), `computeCannotSubmit` | none | n/a | GUARD |
| 414 | VR create payload incl. VR fields, NONE | VR create body (ticker forced, NONE, ramp defaults from table) | buildStrategyPayload.ts (isVr branch), toVrFields | BSP:73 (same numbers: 2000/10/300/4/15, 10/20/0.75/0.5); SS:51; SFP:115 | body identical; hook adds setType('VR')->defaults->toVrFields->submit path and scheduledStartDate | PAYLOAD (lower-equiv: FULL) |
| 458 | VR create includes initialVrValue when entered | positive V sent | buildStrategyPayload.ts | BSP:86 (withV 5000); SS:51 | identical | PAYLOAD (lower-equiv: FULL) |
| 500 | VR create omits initialVrValue when empty | null V omitted | buildStrategyPayload.ts | BSP:86 (withoutV) | identical | PAYLOAD (lower-equiv: FULL) |
| 527 | VR create includes ramp fields when provided | explicit ramp values sent | buildStrategyPayload.ts | BSP:132 (identical values; scheduledStartDate set there) | identical | PAYLOAD (lower-equiv: FULL) |
| 583 | VR blocked when gMax < initialGradient (+ reason) | gradient cap guard + message | strategyFormGuards `isInvalidVr`, `computeSubmitDisabled` -> entities `vrRampInvalidReason` | G:123 (initialGradient 10, gStep 26, gMax 5 => isInvalidVr true), G:191 (gradient 10/gMax 5 => exact message) | same input class, same assertions split across two guard tests. Wiring hook->guard->cannotSubmit/reason still covered by L604 (and L168) | DUP |
| 604 | VR blocked when active ramp gMax < derived initial (gradient blank) | effective gradient falls back to meta `rampDefaults` in guard | `isInvalidVr`/`computeSubmitDisabled` (`effectiveInitialGradient`), hook `rampDefaults` from meta | SCH:119 covers the ZOD side only (different flag: schema failure, not cannotSubmit); G:123/191 use explicit gradient 10 so never exercise guard fallback | guard-side fallback to meta table is verified nowhere else | GUARD |
| 626 | VR submits ramp-disabled zeros (gStepWeeks 0) | gStep 0 disables cap check; 0s are sent (not dropped) | `isInvalidVr`; buildStrategyPayload `!== null` spreads | guard half: G:123 2nd assertion, SCH:105; payload half: BSP:132 only has non-zero values | zero-preservation in the body (`gGrace/gStep/gMax = 0` present) is NOT pinned in BSP/SS | PAYLOAD +GUARD (lower-equiv: PARTIAL) |
| 660 | omits generic reason when every resolver error is drawn under its field | `onInvalid` `drawn()` suppresses '입력값을 다시 확인하세요.' for VR inline keys | useStrategyForm.ts `onInvalid`, VR_INLINE_ERROR_KEYS | SFR:131 shows field errors + focus + no mutate for VR advanced fields but never asserts the generic reason is absent | hook-only decision logic | UNIQUE |
| 687 | VR accumulation allows zero V and zero seed | DEPOSIT w/ seed 0 not blocked; body initialDeposit 0 + DEPOSIT ramp | `isInvalidVr`; buildStrategyPayload | G:113 (DEPOSIT 200, seed 0 => false); body: BSP:110 (ramp from table, WITHDRAW), SFP:115 (DEPOSIT via UI w/ different table) | guard half equal; body half equal in logic (only table values differ); VR initialDeposit=0 never asserted explicitly elsewhere (trivial `?? 0`) | PAYLOAD +GUARD (lower-equiv: PARTIAL) |
| 730 | VR defaults after setType (avg/qty null, interval 2, amount 0) | `setType('VR')` fills VR defaults | strategyFormSchema `strategyFormDefaults`; hook `setType` | SCH:178 (VR defaults incl. holdings/avg null, recurringAmount 0, interval from meta), SCH:191 (fixed 2) | same values, pure fn vs via setType. setType->reset wiring covered by L749, L1555 and every other setType('VR') test | DUP |
| 749 (x2) | setType VR/PRIVACY resets deposit to 0 | type switch discards deposit | useStrategyForm.ts `setType` | none (SFR:63 only checks warnings after type switch) | hook-only state transition | UNIQUE |
| 760 | min-seed response doesn't fill deposit | no effect writes minSeed into form | useStrategyForm.ts (absence of effect) | SCH:160 pins default 0 only | cannot detect a hook effect that writes the seed; weak but hook-only | UNIQUE |
| 766 | prices queried only for selectable tickers | `availableTickers` -> `useAccountPricesQuery` args | `deriveRuntimeFields` + hook | none (L1635 tests pure fn only) | hook wiring | UNIQUE |
| 779 (x3) | seed editability follows server (allowed/blocked/unsupported) | `canEditSeed` = actionState EDIT_SEED; body has initialDeposit iff editable | hook `canEditSeed`; buildStrategyPayload | BSP:44/49 (given canEditSeed); actionState unit lives in entities (out of scope) | payload half equal to BSP; actionState->canEditSeed->body wiring only here (+ SF:120 renders editable input) | PAYLOAD (lower-equiv: PARTIAL) |
| 794 | VR HOLD/WITHDRAW blocked at zero V + zero seed | `normalizedRecurringAmount<=0 && initialAssets<=0` | `isInvalidVr` | G:113 2nd assertion (HOLD, 0 amount, seed 0 => true); WITHDRAW leg blocked by same clause + floor, G:117 | same inputs (only `cannotSubmit` asserted). Wiring for recurringMode WITHDRAW via hook still in L168 (WITHDRAW) and L848 | DUP |
| 820 | VR withdrawal needs 100 months of assets | withdrawal floor `evaluatedAssets >= |amt|*100*(4/interval)` | `isInvalidVr`/`computeVrAssets` | G:117 (identical numbers: seed 1000, 100x10 blocked, 100x190 allowed, interval 2, amount 100 WITHDRAW) | identical. Hook wiring (recurringMode+seed+holdings -> assets) still covered by L168 (WITHDRAW pass) and L848 (WITHDRAW block) | DUP |
| 848 | withdrawal still needs real evaluated assets even if initial V large | floor uses evaluatedAssets (ignores initialVrValue), not initialAssets | `computeVrAssets` + `isInvalidVr` composition | G:41 (computeVrAssets keeps evaluated=100 with V=999999) and G:117 (no initial V) | each half is tested alone, but G:117 would still pass if `isInvalidVr` compared `initialAssets` instead of `evaluatedAssets`; this test would fail. Composition only here | GUARD |
| 870 | withdrawal w/ explicit initial V = 0 uses avg*qty | `vrValue` falls back to estimate when V=0; floor met by 190x100+1000 | `computeVrAssets`, `isInvalidVr` | G:43 (V=0 -> initialAssets from holdings), G:117 2nd assertion (same 190x100 / seed 1000 / amount 100) | identical apart from V=0, which only affects initialAssets (G:43). Wiring: L168/L848 | DUP |
| 893 | VR HOLD allowed when only explicit V entered | initial V alone satisfies gate | `isInvalidVr` / `computeVrAssets` | none. NB: `seed.value` defaults to 1200 here, so seed>0 already passes the gate; the "only V" claim is not actually exercised. G:113 only covers seed 0 w/o V | test title overstates; V-alone-sufficient path unverified anywhere | GUARD |
| 912 | VR blocked until interval/band valid (band null) | `bandWidth === null` blocks | `isInvalidVr` | G:110 1st assertion (interval 4, band null, DEPOSIT) is confounded: recurringAmount null in DEPOSIT also blocks via magnitude<=0, so removing the band check would not fail it | this hook test (amount 200) isolates band null; stronger than G:110 | GUARD |
| 930 | VR blocked when avg/qty individually negative (reason '수량은 0 이상') | `isInvalidBootstrap` negative qty; message | `isInvalidBootstrap`, `computeSubmitDisabled` | G:73-76 (avg 0, qty -5 => true, same inputs) for cannotSubmit; message '수량은 0 이상이어야 합니다.' not in G | cannotSubmit half equal; negative-qty reason string only here | GUARD |
| 951 | VR blocked when interval 4.5 / amount 10.5 | decimals in integer-only VR fields | `isInvalidVr` | G:111 (interval 4.5 w/ amount 200 => true) | hook sets both decimals, so cannot attribute; it adds nothing G:111 doesn't. recurringAmount-decimal clause is unpinned both here (masked) and in G | DUP |
| 971 | non-VR create sends holdings/avg when qty entered | holdings pair serialized | buildStrategyPayload.ts | BSP:65 (45.5/10 identical); SS:46 | identical | PAYLOAD (lower-equiv: FULL) |
| 997 | blocked: qty without avg price (+ reason) | pair rule + message | `isInvalidBootstrap`, `computeSubmitDisabled` | G:78 (null,10 => true) for flag only; message '보유 수량을 입력하면…' absent from G (only DCA zod message at SCH:143) | message wiring only here | GUARD |
| 1012 | blocked: avg price without qty / qty 0 (+ reason) | pair rule other direction | same | G:79 (45.5,null => true) flag only; qty=0 variant and message not in G | message + qty-0 only here | GUARD |
| 1034 | blocked: qty decimal (+ reason '수량은 정수여야…') | integer quantity | `isInvalidBootstrap`, `computeSubmitDisabled` | G:83 (45.5, 10.5 => true) + G:198 (identical input => message contains '수량은 정수여야 합니다') ; SCH:49 zod | identical input and both assertions (flag + message). Wiring kept by L997/L1012 | DUP |
| 1050 | non-VR create omits holdings/avg when empty | body omission | buildStrategyPayload.ts | BSP:65 2nd half; SS:39 (toEqual w/o holdings) | identical | PAYLOAD (lower-equiv: FULL) |
| 1069 | create payload includes scheduledStartDate when set | date passthrough | buildStrategyPayload.ts | BSP:132 (VR, '2999-01-01') | same spread (branch-independent); input class VR vs INFINITE | PAYLOAD (lower-equiv: PARTIAL) |
| 1094 | create payload defaults scheduledStartDate to today | default today + passthrough | strategyFormDefaults + buildStrategyPayload | SCH:160 (default = todayKst), BSP:132; SFP:93 (`DATE` regex) | composition of two pinned units; exact `todayKst()` end to end only here | PAYLOAD (lower-equiv: PARTIAL) |
| 1112 | blocked when scheduledStartDate in past (+ reason) | past date guard | `isInvalidScheduledStart`, `computeSubmitDisabled` | G:88 (past => true) flag only; message '시작예정일은 오늘 이후여야 합니다' absent from G (only DCA zod at SCH:139) | message wiring only here | GUARD |
| 1128 | not blocked when scheduledStartDate = today | today allowed | `isInvalidScheduledStart` | G:88 (today => false) | identical; also vacuous (default is already today). Wiring kept by L1112 | DUP |
| 1142 | exposes availableCash, null when absent | `deriveSeedPreview` availableCash | useStrategyForm.ts | SeedInputSection.test:37 covers display from prop only | hook-derived exposure | UNIQUE |
| 1151 | seed over availableCash doesn't block | no local cash guard (server warns) | absence in `computeCannotSubmit` | `sections/SeedAmountInput.test.tsx:100` (input not blocked, component-level, not cannotSubmit) | negative guard check only here | GUARD |
| 1159 | MOCK broker exposes isMock | `isMockBroker(broker)` | useStrategyForm.ts | SFR:111 (broker MOCK => '모의계좌' badge via `model.isMock`, StrategyForm.tsx:53) | would fail on same regression (badge absent); input MOCK identical | DUP |
| 1191 | validation body == submit body (create, INFINITE/VR) | validation query args | useStrategyForm.ts `submission` -> `useStrategyValidationQuery` | none (SFP/SF mock the query and ignore args except `body.type`; dca.validation:17 checks DCA gating only) | validation-body wiring only here | PAYLOAD (lower-equiv: NONE) |
| 1204 | validation for edit: update target + same body | same, update path | same | none | same | PAYLOAD (lower-equiv: NONE) |
| 1216 | server rejection attaches to field + blocks submit | `SERVER_FIELD_SLOT` + `blocked` incl. serverDisabled | useStrategyForm.ts `serverDisabled`, strategyFormGuards `SERVER_FIELD_SLOT` | SF:139 1st half (same `scheduledStartDate` rejection: single message under the date field) | SF checks rendering only; hook also asserts `submitDisabledField` slot value and that submit does not call mutate | UNIQUE |
| 1225 | unknown-field server rejection -> bottom | field not in slot map => null | same | SF:139 2nd half (ticker rejection shown with `data-submit-reason` at bottom) | same input ('ticker'), same observable (message at bottom). Hook wiring is exercised by the component test itself (real hook) | DUP |
| 1232 | local reason precedes server rejection | `preSubmitDisabled ?? serverDisabled` ordering | useStrategyForm.ts | none | ordering logic hook-only (depends on min-seed GUARD message) | UNIQUE |
| 1240 (x3) | server input-value rejection hidden until deposit/holdings/submit; isBelowMinSeed exposure; type-switch re-hide | `revealed`/`touched`, `hidesServer`, `INPUT_VALUE_SERVER_FIELDS` | useStrategyForm.ts | SFR:63 (submit trigger), SFR:82 (deposit input), SFR:102 (holdings kept across switch) cover the LOCAL reason reveal only | server-rejection hiding + `isBelowMinSeed` return value not covered at component level | UNIQUE |
| 1266 (x2) | input-unrelated server rejections shown before input (ticker / null field) | `hidesServer` false for non-input fields | useStrategyForm.ts | SF:139 shows a 'ticker' rejection before any input (case 1 only) | case 2 (field null) hook-only | UNIQUE |
| 1273 | VR before input hides field-less asset rejection, shows ticker rejection | VR branch of `hidesServer` | useStrategyForm.ts | none | hook-only | UNIQUE |
| 1284 | pending/failed validation doesn't block submit | `validation.current` only | useStrategyForm.ts | none | hook-only | UNIQUE |
| 1299 | PRIVACY register: seedCheck failed/loading/ok + retry | `seedCheck` derivation, `retryValidation` | useStrategyForm.ts `seedCheck`; messages in guards | SF:150 (isError => 'failed' text + retry calls refetch); G:234 (messages + `computeCannotSubmit` failed/ok) | 'failed' + retry covered end-to-end; loading / fail-open (data w/o derived) / ok-after-value transitions only here | GUARD |
| 1331 | PRIVACY register server-rejected => seedCheck ok + server reason | `fieldErrors.length>0` => ok | useStrategyForm.ts | none | hook-only | GUARD |
| 1342 | NO_PRIVACY_BASE blocks register | skipReason => reason + `blocked` via submitDisabled (not cannotSubmit) | `computeSubmitDisabled`; hook `blocked` | G:223 and G:245 (message + priority over seedCheck) | message equal at G; hook-specific: skipReason->guard plumbing and that `blocked` includes submitDisabled (Q-35) | GUARD |
| 1358 | PRIVACY edit: seed changed, no derived => blocked | `judgesSeed` | useStrategyForm.ts | G:234 (message only) | judgesSeed plumbing hook-only | GUARD |
| 1369 | PRIVACY edit: seed changed, NO_PRIVACY_BASE => blocked ('수정') | same + '수정' wording | same | G has only the '등록' wording | '수정' branch only here | GUARD |
| 1378 | PRIVACY edit exposes basePrice/availableCash | derived exposure | `deriveSeedPreview` | none | hook-only | UNIQUE |
| 1386 | PRIVACY edit: seed unchanged + other change => not blocked | `judgesSeed=false` | useStrategyForm.ts | none | hook-only | GUARD |
| 1398 | PRIVACY edit: seed unchanged + NO_PRIVACY_BASE => not blocked | `seedUnavailableReason` nulled when !judgesSeed | useStrategyForm.ts | none | hook-only | GUARD |
| 1408 | PRIVACY edit: holdings present => not blocked w/o derived | canEditSeed=false short-circuit | `canEditSeed`, `judgesSeed` | none (G:155 weak, see L347) | hook-only | GUARD |
| 1418 | edit server rejection => bottom (no field slot) | `initial ? null : slot` | useStrategyForm.ts `serverDisabled` | none | hook-only | UNIQUE |
| 1431 | INFINITE register not blocked on validation failure; `validationUnavailable` | seedCheck ok for non-PRIVACY; unavailable flag | useStrategyForm.ts | none | hook-only exposure | UNIQUE |
| 1441 | warnings only from current result | `validation.current?.warnings` | useStrategyForm.ts | SF:160 shows warning text when current exists; the pending => [] half is not covered | pending half hook-only | UNIQUE |
| 1450 | VR ramp "auto" values come from meta table and are sent | `vrRampDefaults` exposure + body | hook `rampDefaults`; buildStrategyPayload | SFP:115 (meta DEPOSIT table values -> body, via UI); BSP:110 (table -> body) | body half equal in logic (HOLD vs DEPOSIT/WITHDRAW data); `result.vrRampDefaults` exposure (UI placeholder source) only here | PAYLOAD (lower-equiv: PARTIAL) |
| 1463 | DCA edit doesn't call validation | `{enabled:false}` | useStrategyForm.ts | `StrategyForm.dca.validation.test.tsx:17` (DCA create: no empty-body call) is a different case | hook-only | UNIQUE |
| 1493 | switch DCA -> INFINITE: body has no `dca`, deposit 0 | `setType` reset + leak-free body | `setType`, `toStrategySubmission` | SS:99, SS:108 pin the body-leak half (given leaked values) | reset-driven state half only here | UNIQUE |
| 1508 | switch INFINITE -> DCA: no divisionCount/cycleSeedType leftovers | same, other direction | same | SS:108 (body half) | reset half only here | UNIQUE |
| 1524 | holdings error re-validated after switch, none invented | `hadHoldingsError` re-trigger | `setType` | none | hook-only | UNIQUE |
| 1536 | scheduledStart/autoStart survive INFINITE->VR->INFINITE | `setType` keeps cycle settings | `setType`, `lastCycleSettings` | none | hook-only | UNIQUE |
| 1555 | holdings kept, deposit reset on switch | `setType` field retention | `setType` | SFR:102 shows warning still visible after switch with holdings kept (UI side effect, not values) | hook state only here | UNIQUE |
| 1565 | VR w/o meta ramp table: no auto ramp in body, gMax cross-check skipped | no table => omit 4 auto fields, no gMax guard/zod | buildStrategyPayload, `isInvalidVr` (rampDefaults null), `createStrategyFormSchema(undefined)` | SF:256 (VR, no table, placeholder '자동', gMax 1 submits, body has only gMax), BSP:147, SCH:115 | SF:256 is end-to-end through the real hook with same class of input; asserts not-blocked + body. Hook test additionally asserts `vrRampDefaults === null` and `submitDisabledReason === null`; SF:256's '자동' placeholder implies null. Wiring covered by SF:256 itself | DUP |
| 1600 | usableStrategyTypes: tickers in meta | pure fn | useStrategyForm.ts `usableStrategyTypes` | none (only used by StrategyForm.tsx/hook; no other test file imports it) | only test | UNIQUE |
| 1604 | usableStrategyTypes: broker restriction notes | pure fn | same | none | only test | UNIQUE |
| 1610 | usableStrategyTypes: MOCK may register PRIVACY | pure fn | same | none | only test | UNIQUE |
| 1623 | deriveRuntimeFields: default in allowed list | pure fn | `deriveRuntimeFields` | none | only test | UNIQUE |
| 1627 | deriveRuntimeFields: default outside allowed | pure fn | same | none | only test | UNIQUE |
| 1631 | deriveRuntimeFields: edit uses initial ticker | pure fn | same | none | only test | UNIQUE |
| 1635 | deriveRuntimeFields: disallowed tickers removed | pure fn | same | none | only test | UNIQUE |
| 1641 | deriveRuntimeFields: edit ignores filter | pure fn | same | none | only test | UNIQUE |
| 1645 | deriveRuntimeFields: edit uses type meta for divisionCount | pure fn | same | none | only test | UNIQUE |
| 1653 | isBelowMinSeed: holdings + deposit covers min | min-seed formula | `isBelowMinSeed` | none (SeedInputSection.test:16 / SeedAmountInput.test:92 take the boolean as a prop) | only test | GUARD |
| 1657 | isBelowMinSeed: still short | same | same | none | only test | GUARD |
| 1661 | isBelowMinSeed: zero deposit OK when holdings suffice | same | same | none | only test | GUARD |
| 1665 | isBelowMinSeed: cannot judge w/o min seed or seed | same | same | none | only test | GUARD |
| 1670 | isInvalidSeed: zero deposit OK with holdings | seed validity | `isInvalidSeed` | none | only test | GUARD |
| 1674 | isInvalidSeed: zero deposit w/o holdings invalid | same | same | none | only test | GUARD |
| 1680 | generic '입력값을 다시 확인하세요.' when zod rejects slotless field | `onInvalid` draws only if all keys drawn | useStrategyForm.ts `onInvalid` | SF:169 hits the SAME string through a different branch (`onSubmit` blocked w/o reason), not `onInvalid` | different code path | UNIQUE |
| 1700 | seed initial value: register 0, edit = saved; submission body | `strategyFormDefaults` seed + untouched seed carried to body | `strategyFormDefaults`; buildStrategyPayload | SCH:160 (register 0), SCH:169 (edit = saved 1200); BSP:49 / SS:85 (body w/ canEditSeed); first assertion also repeats L760 | defaults identical to SCH; body assertion equals BSP:49. Hook adds only default -> submission plumbing, which L282/L779 cover | DUP |

## Rows summary

(See final reply for counts.) PAYLOAD rows with `lower-equiv: FULL` are payload-layer duplicates even though they are tagged PAYLOAD: L200, L282, L322, L414, L458, L500, L527, L971, L1050.
