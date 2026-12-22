# 단위 1 — 결함 5건 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans로 태스크 순서대로 실행한다.

**Goal:** 화면 캡처에서 확인한 결함 5건을 없애고 회귀를 테스트로 막는다.

**Architecture:** 공통 원인은 공용 자리(`globals.css`, `shared/lib/format`)에서 고치고, 한 화면의 문제는 그 화면에서 고친다. 브라우저 배치는 kista-api 없이 도는 스모크로, 순수 로직은 단위 테스트로 고정한다.

**Tech Stack:** Next.js 16, Tailwind v4, recharts 3.11, vitest, Playwright

**Spec:** `docs/superpowers/specs/2026-12-22-ui-quality-refactor-design.md`

## Global Constraints

- `openapi.json`·`shared/lib/api-types.ts`와 예약 브랜치의 파일(`screens/admin-*`, `domains/admin`)은 건드리지 않는다.
- 기존 테스트 기대값은 고치지 않는다. 바꿔야 하면 이유를 커밋에 적는다.
- 로컬 실데이터에 쓰지 않는다.

## Review Focus

- 자산이 1억을 넘고 변화가 작다 → 억 단위에서도 눈금이 겹치지 않는다(태스크 1).
- 기록이 한 달뿐이거나 모든 달이 같다 → 눈금이 서로 다르다(태스크 1).
- 순자산이 음수다 → 부호를 유지하고 겹치지 않는다(태스크 1).
- 공백 없는 긴 영문·코드값 → 넘치지 않고 줄이 바뀐다(태스크 2).
- 단어 단위 줄바꿈으로 한글 최소 폭이 커진다 → 어느 화면도 가로로 넘치지 않는다(태스크 4 캡처).

### Task 1: 원화 축 눈금

**Files:** Modify `shared/lib/format/index.ts`, `FinanceTrendInner.tsx`, `AssetTrendInner.tsx` / Test `shared/lib/format/index.test.ts`

**Produces:** `krwAxisScale(values: readonly number[]): { domain?: [number, number]; ticks?: number[] }`

- [ ] 실패 테스트: `[2_070_000, 2_070_000]`, `[2_070_000, 2_071_000]`, `[420_000_000, 421_000_000]`, `[-2_070_000, -2_070_000]`에서 눈금 표기가 모두 다르고 값 범위를 덮는다. 범위가 넓거나 값이 없으면 `{}`(recharts 기본에 맡김).
- [ ] 구현: `fmtKrwAxisTick`은 1만 이상 소수 1자리(1천원), 1억 이상 소수 2자리(100만원)까지 쓴다. `krwAxisScale`은 값 폭이 그 단위의 4배보다 좁을 때만 단위 간격 눈금을 직접 준다. 두 차트는 화면에 그리는 계열의 값만 넘긴다.
- [ ] 단위 테스트 통과, 커밋.

### Task 2: 전역 줄바꿈과 가로 스크롤 상자

**Files:** Modify `app/globals.css` / Test `e2e/smoke`

- [ ] 실패 테스트: 390px 관리자 사용자 목록에서 문서 폭이 화면 폭을 넘지 않는다.
- [ ] 구현: `body`에 `word-break: keep-all; overflow-wrap: break-word;`, `scroll-cue-x`에 `position: relative`.
- [ ] 스모크 통과, 커밋.

### Task 3: 일괄 등록 금액 칸과 달력 배지

**Files:** Modify `BulkRegisterRow.tsx`(`w-32` → `w-44`), `WeekRows.tsx`, `WeeklyMarketCalendar.tsx`

- [ ] 달력 격자를 `@container`로 두고, 배지는 화면 폭(`sm:`)이 아니라 격자 폭(`@lg:`)이 넉넉할 때만 한 줄로 쓴다.
- [ ] 브라우저 확인: 360·390px에서 `999,999,999,999`가 다 보인다. 390·1280·1440px에서 배지 글자가 칸을 넘지 않는다.
- [ ] 커밋.

### Task 4: 전체 검증

- [ ] typecheck·lint·knip·전체 테스트·스모크, 전 화면 재캡처(가로 넘침 0건), a11y 점검.
- [ ] `/code-review medium` 반영 후 결과와 전후 화면을 보고한다.
