# 주식분할 대응 화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 관리자가 분할을 등록·확정하고 전략별 원장을 한 번만 정확히 반영하며, 사용자에게 반영 대기와 환산 행을 구분해 보여 준다.

**Architecture:** 계약(kista-api 775900885d Task 11)을 `openapi.json`에 임시로 얹어 `gen:types`로 타입을 만든다. 화면 조립은 `screens/admin-stock-splits`, 판정은 같은 폴더의 순수 함수에 둔다. 서버 상태는 `$api` 조회 두 개뿐이다.

**Tech Stack:** Next.js App Router, TanStack Query(`$api`), react-hook-form + zod(`useAppForm`), vitest

**Spec:** `docs/superpowers/specs/2026-12-27-stock-split-ui-design.md`

## Global Constraints

- 최신 `origin/main`에서 만든 `feat/stock-split-admin`에서 작업한다. push하지 않는다.
- 임시 스펙은 별도 커밋으로 두고, api 스펙이 나오면 실제 스펙으로 바꾼다. **임시 스펙인 채로 배포하지 않는다.**
- 라벨은 메타에서 읽고 서버 `detail`·`blockedReason`·`reasonRequiredMessage`는 그대로 보여 준다.
- DCA의 반영 대기 표시는 하지 않는다.

## Review Focus

1. 응답이 유실된 뒤 다시 누름: 실패하면 전략별 조회를 다시 받아 완료 카드로 바뀐다(Task 3).
2. 입력 중 원장이 바뀜: 옛 입력을 버리고 새 계산값으로 시작한다(Task 3).
3. `50.0`과 `50.00`처럼 표기만 다른 값: 사유를 요구하지 않는다(Task 3).
4. 수량 0인 전략: 평단 없이 반영할 수 있다(Task 3).
5. 확인 버튼 연타: 요청은 한 번이다(Task 3).

### Task 1: 임시 계약 타입과 사용자 화면

- [ ] `openapi.json`에 경로 5개·스키마·메타 3개·`SPLIT_PENDING`·`splitConversion`을 더하고 `npm run gen:types`, 픽스처(`testMeta`)를 맞춰 따로 커밋
- [ ] 실패하는 테스트: `skipReasonMessage('SPLIT_PENDING', labelOf)`가 메타 이름, 기존 사유는 기존 문구. `splitConversion` 행에만 "주식분할 환산" 배지
- [ ] `domains/strategy/order/model/skipReason.ts`에 `skipReasonMessage(reason: SkipReason, labelOf: LabelOf): string`, 호출부 3곳 교체, `CycleHistoryTable` 배지, 커밋

### Task 2: 분할 목록·등록·확정·해제

- [ ] 실패하는 테스트: 비율 미정 표시와 "비율 확정" 버튼, 등록 요청 바디, 확정 요청 바디, `appliedCount > 0`이면 확정·해제 버튼 없음
- [ ] `screens/admin-stock-splits/`에 `StockSplitList`, `StockSplitActions`, `StockSplitFormDialog`, 라우트 `/admin/stock-splits`, 메뉴, `scripts/shared/routes.mjs`, 커밋

### Task 3: 전략별 반영

- [ ] 실패하는 테스트: 설계 "검증"의 화면 통합 6개와 Review Focus 5개, 끝수 대금 요청
- [ ] `model/splitApplication.ts`에 `needsReason(app, values): boolean`, `StockSplitDetail`·`SplitApplicationCard`, 라우트 `/admin/stock-splits/[id]`, 커밋
- [ ] mutation은 카드가 갖는다. 폼은 원장·계산값이 바뀌면 다시 마운트되므로 폼에 두면 진행 상태를 잃는다

### Task 4: 마무리

- [ ] `typecheck`·`lint`·`knip`·전체 테스트, 응답을 가로챈 브라우저 확인(PC·모바일), 별도 검토자 리뷰, 수정 커밋
