# 전략 폼 VR 숫자 칸 useController 전환 — 짧은 설계

S9 세션 D 후속. 2026-12-05 사용자 결정(접근 1).

## 왜

`useAppForm`은 서버 400 `fieldErrors`를 마운트된 이름에만 붙이고 `setFocus`로 옮긴다. 마운트돼도 ref가 없으면 포커스가 가지 않는다.

- VR 재설정 폼은 렌더 중 `register(name)` 루프로 이름만 등록한다 — 문구·`aria-invalid`는 보이지만 포커스가 없다.
- 등록 폼 VR 숫자 칸은 `watch`/`setValue`라 마운트되지 않아 400이 버튼 위 한 줄(`root.server`)로 간다.

## 목표

- 두 폼의 VR 숫자 칸을 `useController`로 마운트하고 `field.ref`를 입력에 연결한다 — 400 문구가 칸에 붙고 첫 칸으로 포커스가 간다.
- 재설정 폼의 렌더 중 `register` 루프를 지운다.

## 비목표·금지

- 제출 바디 변경 금지 — `StrategyForm.payload.test.tsx`·`ReconfigureVrForm.test.tsx`의 바디 기대값을 바꾸지 않는다.
- 시각 변화 없음(라벨·색·간격 그대로). visual-diff는 회귀 확인용.
- 전환하지 않는 것: 보유 쌍(이미 `useController`+ref, FormField로 바꾸면 라벨·오류 색만 바뀜), 분할·종목·사이클·예수금(버튼 그룹·전용 입력, 거절은 제출 전 서버 검증 사유로 이미 막힘). 이 판단을 `docs/agents/strategy.md`에 한 줄로 남긴다.

## 접근(검토한 셋)

1. **(채택) VR 숫자 칸만 전환** — 원인이 같은 두 문제를 한 번에 닫고 시각 변화 없음.
2. 전부 FormField/useController 전환 — diff 크고 시각 변화, 얻는 것은 버튼 그룹 칸의 400 위치 정도.
3. 재설정만 — 등록 폼 VR 칸의 같은 문제가 남는다.

## 설계

**마운트 기준**: 마운트한 이름은 그 칸 아래 오류 문구가 실제로 그려지고 포커스 받을 input이 있어야 한다. 아니면 400이 토스트 요약 외엔 사라진다(`root.server`로도 안 감).

- **entities `VrFieldControls`**: `VrRampFields`에 선택 prop `inputRefs?: Partial<Record<keyof VrRampValues, Ref<HTMLInputElement>>>`, `RecurringModeField`에 `inputRef?: Ref<HTMLInputElement>`. 백테스트는 넘기지 않는다(동작 동일). 램프 연동 setter(`applyG/PStepWeeksChange`)는 그대로 `setField`.
- **ref 출처는 `useController`의 `field.ref`만** — `register(name).ref`를 AmountInput에 달면 RHF가 네이티브 input으로 보고 DOM 문자열을 값으로 읽을 수 있다(바디 위험). `.map` 안 훅 호출 금지(rules-of-hooks) — 칸별 명시 호출 또는 한 칸 래퍼.
- **재설정 폼**: 바디 이름 16개(bandWidth·intervalWeeks·recurringAmount·램프 8·injectShares·injectSharePrice·injectDeposit·withdrawShares·withdrawDeposit) 전부 controller. 조건부로 렌더되는 `injectSharePrice`는 controller를 그 조건부 블록 안 하위 컴포넌트에 둔다(숨은 칸에 오류가 붙지 않게). `recurringMode`는 바디 밖이라 대상 아님.
- **등록 폼**: `initialVrValue`·`recurringAmount`·램프 8. `bandWidth`·`intervalWeeks`는 `OptionChoiceGroup` 버튼이라 마운트하지 않는다. `initialAvgPrice`·`initialHoldings`는 `InitialHoldingsSection`이 소유 — VrSection에서 다시 달지 않는다. `recurringAmount`는 지금 zod·400 문구를 그리지 않으므로 칸 오류(`errors.recurringAmount`)가 있으면 그것을, 없으면 가드 사유(`recurringError`)를 같은 자리에 그린다. 램프·초기 V는 닫힌 `<details>`(고급 설정) 안이라 그 칸들에 오류가 있으면 열어 둔다(닫힌 채면 포커스 불가).
- **확인 다이얼로그 경쟁(재설정)**: 400이면 `useAppForm`의 `setFocus`와 다이얼로그 닫기가 같은 커밋에 돈다. 닫힘 후 Base UI의 포커스 복귀가 칸 포커스를 덮을 수 있다 — 덮으면 `ConfirmDialog`의 `finalFocus` 전달로 푼다.

## 검증

- 재설정 바디 이름 16개 파라미터 테스트: 400 `fieldErrors`가 그 칸에 붙고 포커스가 그 칸으로 간다. 변이 확인: ref 연결 하나를 빼면 실패.
- 등록 폼 VR 칸 400 테스트(램프 1·초기 V·적립금), 닫힌 고급 설정이 열리는지 포함.
- 마운트를 바꿀 때마다 바디 고정 테스트 두 파일을 바로 돌린다.
- 브라우저: `playwright-cli` `route`로 재설정 PUT·등록 POST를 400으로 가로채, 확인창이 완전히 닫힌 뒤 `document.activeElement`가 그 칸인지 확인.
- 최종: typecheck·lint·knip, vitest, visual-diff(차이 0 기대), 커밋 전 `test:e2e`(worktree). push 금지.

## 문서

`docs/agents/strategy.md` create-strategy 절 45줄(선택형 섹션 VR 설정 props 유지·400은 `root.server`)과 PROGRESS "세션 D" 재설정 설명을 새 동작으로 고친다.
