# 07 태스크 6 — strategy-form 대응표

대상: `features/strategy/create-strategy/` 테스트 7파일. 케이스 삭제 0(전후 159 → 159). 요청 바디 기대 리터럴은 바꾸지 않았다. 접근 경로만 바꿨다(`mutate` 인자 → 받은 요청의 body, 경로 변수 `{ path: {…} }` → `requests[i].params`).
PAYLOAD 고정 케이스와 05가 지울 가드 규칙 사본 케이스(task7 표 기준)도 지우지 않았다. 무대만 바꿨다.

공통 무대
- 검증 hook(`useStrategyValidationQuery`), 저장 mutation(`useCreate/Update/ReconfigureDcaMutation`), 현재가(`useAccountPricesQuery`), 계좌 목록(`useAccountsQuery`)은 모두 `$api`/`api` → fetch로 이어진다. 그래서 남긴 hook mock은 없다.
- handlers: `GET …/prices`, `POST …/trading-cycle-validations`·`…/update-validations`, `POST …/trading-cycles`·`PUT /api/trading-cycles/{id}`·`PUT …/dca-config`, 저장 뒤 목록 채우기 `GET /api/trading-cycles`·`GET /api/accounts/{accountId}/trading-cycles`, DCA 시드 미리보기 `GET …/strategy-seed-preview`.
- 첫 검증 응답 전에는 폼이 스켈레톤이다(`initializing`). 렌더 헬퍼는 제출 버튼이 보이거나 검증이 지금 입력까지 끝나기를 기다린다.
- 옛 mock의 "결과는 있는데 지금 입력의 결과는 없음(pending)"은 다음처럼 다시 꾸민다. 첫 응답을 받은 뒤 이후 검증 응답을 보류(gate)하고, 같은 범위의 입력을 바꾼다. "실패"는 `apiError(500)`이다(400은 fieldErrors 결과가 되고, 429·503은 재시도한다). "서버 답이 바뀜(rerender)"은 같은 키를 `queryClient.refetchQueries(['post'])`로 다시 받는다.
- 막힌 제출의 "요청 없음" 단언 앞에는 짧은 flush(20ms)를 둔다. 비동기로 나가는 요청을 놓쳐 그냥 통과하지 않게 하려는 것이다.

## AddStrategyButton.test.tsx (2) — 전환

| 기존 | 새 케이스 |
|---|---|
| 계좌가 없으면 그리지 않는다 | `GET /api/accounts` `{items:[]}`. 응답을 받은 뒤(isFetching 0) 빈 DOM을 본다 |
| 계좌가 둘 이상이면 … 각 계좌의 등록 화면 | `account()` 빌더 2개, `findByRole('전략 추가')` |

`@entities/account`·`@entities/meta`·`next/navigation` mock을 지웠다(meta는 renderApp 기본 testMeta를 쓰고, 라우터는 전역 대역이다).

## sections/StrategyTypeSection.test.tsx (2) — 전환

| 기존 | 새 케이스 |
|---|---|
| shows a genuine all-disabled state … | 그대로, `renderApp` |
| does not show the removed single-strategy hint | 그대로, `renderApp`. testMeta에 전략 유형이 없어 labelOf가 코드를 돌려준다(identity mock과 같은 표기) |

## StrategyForm.payload.test.tsx (6) — 전환 (PAYLOAD 고정)

| 기존 | 새 케이스 |
|---|---|
| INFINITE 등록 바디 고정 | 받은 POST의 body·params. 리터럴 동일 |
| PRIVACY 등록 바디 고정 | 유형을 바꾼 뒤 `최소 $500.00`(검증 파생값)을 기다리고 입력한다. 그 전에는 최소 시드 판정이 'loading'이라 제출이 막힌다. 리터럴 동일 |
| VR 등록 램프 4필드 = 메타 DEPOSIT | 리터럴 동일 |
| INFINITE 수정 update 바디 | 받은 PUT의 body·params. 리터럴 동일 |
| DCA 등록 바디(ruleKey 없음) | 리터럴 동일(지역 변수 `sent` → `payload`, 헬퍼 이름과 겹쳐서) |
| DCA 수정 reconfigure 바디 | 받은 `PUT …/dca-config`의 body. 리터럴 동일 |

## StrategyForm.register.test.tsx (7) — 전환

| 기존 | 새 케이스 |
|---|---|
| 처음에는 경고 없음 → 제출 시 사유·포커스 → 유형 바꾸면 숨김 | 각 유형 검증 응답(`최소 $500.00`, `가용 예수금 $1,000.50`)을 기다린 뒤 "없음"을 단언한다 |
| 미달 금액을 입력하면 바로 보인다 | 최소 시드 도착 후 입력 |
| VR 적립 금액 입력 시 경고 | 그대로 |
| 보유 수량이 남으면 유형 바꿔도 경고 | INFINITE 검증 응답 후 `findByText` |
| VR 가용 예수금·비율 버튼 / 모의계좌 배지 (each 2) | VR 검증 요청이 나간 뒤 판정, `findByText` |
| 스키마만 거르는 VR 고급 설정 오류·포커스 | 마지막 제출은 받은 POST로 확인 |

## StrategyForm.test.tsx (20) — 전환

| 기존 | 새 케이스 |
|---|---|
| 섹션 구성 4건(등록·수정·시드 수정 허용·DCA) | 그대로, 첫 검증 응답 뒤 |
| 등록 가능한 유형이 없을 때 잠금 | 그대로 |
| 칸에 붙는 사유 / 칸 모르는 거절은 하단 | 첫 응답은 `400 fieldErrors`(파생값 null 경로)로 준다. 두 번째 답은 같은 입력을 다시 받아(refetch) 바꾼다 |
| PRIVACY 최소 투자금 확인 실패 → 다시 시도 | 검증 500. "다시 시도"가 검증 POST를 한 번 더 보내는지 본다(refetch spy 대신) |
| 서버 검증 경고 | 응답 warnings |
| 허용값 밖 분할 수 → 하단 일반 문구 | 그대로 |
| 저장 중 비활성 | 등록 POST 응답을 보류한 채 제출해 "등록 중"을 만든다(isPending 스텁 대신) |
| 서버 400 fieldErrors 배치 | 검증 응답 보류(지금 입력 결과 없음). 등록 POST가 `apiError(400,{fieldErrors})`를 돌려준다(onError 직접 호출 대신) |
| 지금 입력의 검증 결과가 오면 root.server 숨김 | 보류한 검증을 풀어 새 결과를 도착시킨다 |
| 결과가 이미 있는 채 받은 400은 남는다 | 600 입력의 검증을 받은 뒤 제출한다 |
| 칸 server 오류도 지운다 | 보류 → 풀기 |
| VR 램프표 없음 → "자동"·바디 | 리터럴 동일 |
| VR 숫자 칸 서버 400 4건 | 400 응답을 제출 전에 정하고(`submitVr(fieldErrors)`) 응답을 보류한다. 제출 직후 "접혀 있다"를 단언한 뒤 풀어서 400을 도착시킨다(onError 직접 호출 대신) |
| zod recurringAmount 오류 | 그대로 |

## StrategyForm.dca.test.tsx (32) — 전환

실제 흐름에서는 DCA 등록 검증(POST)이 규칙이 생긴 뒤에야 나간다. 그 전 가용 예수금은 시드 미리보기(GET)가 준다. 옛 mock은 검증 파생값이 처음부터 있다고 가정했다. 그래서 아래 케이스는 규칙 추가 뒤를 보게 다시 꾸몄다.

| 기존 | 새 케이스 |
|---|---|
| 가용 예수금 표시·100% → initialDeposit | 규칙 전에는 미리보기 값을 쓴다. 검증 경로·바디(type·ticker) 단언은 규칙 추가 뒤 첫 검증 요청으로 옮겼다 |
| 서버 검증 거절 → 사유·등록 안 함 | 규칙 추가 후 `findByText` |
| 규칙이 없을 때 빈 규칙 거절 숨김 | 첫 조회가 끝난 뒤 본다. 규칙이 없으면 검증 자체를 보내지 않는다는 단언(`validations()` 0건)을 더했다. **약해짐**: 규칙 0개에서 `current`를 무시하는 가드(useStrategyForm `dcaRuleCount === 0`)는 실제 흐름에서 도달하지 않는다. 0개면 검증을 보내지 않아서다 |
| 수정: 예수금 읽기전용·가용 예수금 조회 안 함 | 현재가(`$91.50`) 도착 뒤 받은 요청이 prices 하나뿐인지 본다(hook enabled 인자 검사 대신) |
| 파생값 없으면(규칙 전) 미리보기로 채우기 | 그대로. 검증 0건 단언을 더했다 |
| 파생값 있으면 그 값·미리보기 조회 안 함 | 규칙 전 미리보기 1500 → 규칙 뒤 파생값 700. 미리보기는 규칙 전 1회뿐이다. **약해짐**: `!model.hasValidationDerived` enabled 가드는 같은 키를 다시 받을 계기가 없어 이 단언으로 잡히지 않는다(변이 확인에서 드러남). 표시값 우선순위(700)는 잡는다 |
| 미리보기 실패 → 버튼 없이 입력만 | 500 응답을 받은 뒤(isFetching 0) 본다 |
| 종목 버튼 현재가 | prices 응답, `waitFor` |
| 종목 고정 rerender | 안쪽 `MetaProvider`로 감싸 메타를 바꿔 끼운다. 마지막 검증 바디의 ticker를 `waitFor`로 본다 |
| 서버 거절 칸 배치 each 3 | 규칙 추가 후 `findByText` |
| 등록 중 잠금 | 수정 폼 + createPending 대신 등록 폼에서 규칙 추가 → 제출 → 등록 POST 보류. 줄 이름은 `$300` |
| 나머지 19건 | 무대만 교체, 단언 그대로(`createMutate`/`reconfigureMutate` → 받은 요청) |

## model/useStrategyForm.test.ts (90) — 전환

`@entities/meta` mock → `renderAppHook(…, { meta: hookMeta() })`. 옛 mock의 `findStrategyType`이 따로 주던 값(INFINITE `divisionCounts`, PRIVACY `requiresPrivacyBase`·`tickerFixed`, VR `vrRampDefaults`)은 `strategyTypeMeta()` 항목에 합쳤다. 메타 스키마가 램프 단계(주)를 요구해 `rampTable()`이 `VR_RAMP_DEFAULTS_FIXTURE`에 단계 값을 붙인다(바디에는 싣지 않는 값이다). `sonner` 파일 mock → 전역 `toast` spy.
저장 바디·경로 변수는 handler가 받은 요청에서 꺼내 `mockCreateMutate`/`mockUpdateMutate`/`mutateParams` spy에 넘긴다. 그래서 `toHaveBeenCalledWith({...})` 리터럴은 한 글자도 바뀌지 않았다. `renderForm()`은 렌더한 뒤 "마지막 검증 바디 = 지금 제출 바디, fetch 없음"이 될 때까지 기다린다.

| 기존 | 새 케이스 |
|---|---|
| open-batch 안내(createSuccessHandler 직접 호출) | 실제로 두 번 제출한다. 등록 응답 `todayOpenBatchMissed` false → 안내 없음, true → 안내 1회 |
| 현재가는 선택 가능한 종목만 조회 | 받은 prices 요청의 `tickers` 쿼리(spy 대신 handler 기록), `waitFor` |
| 시드 미리보기 availableCash 노출(rerender) | 같은 입력을 다시 받아 5000 |
| 등록 검증 바디 = 제출 바디(INFINITE·VR) | 검증 target 단언 → 요청 경로. VR 전환 뒤 검증이 끝나기를 기다린다 |
| 수정 검증 경로·바디 | 요청 경로 `/api/trading-cycles/strategy-1/update-validations` |
| 등록은 %s 전까지 서버 거절 숨김(each 3) | PRIVACY 전환 뒤 최소 시드 도착을 기다린다 |
| VR 입력 전 자산 거절 숨김·종목 거절 표시 | VR 검증 응답 뒤 본다. 두 번째 답은 refetch |
| 검증 대기·실패여도 제출 | 지금 입력의 거절이 막는 것을 먼저 확인한다. 이어서 같은 범위 입력 + 응답 보류 → 제출되고, 다음 입력 500 → 제출된다 |
| PRIVACY 최소 시드 판정(실패→재시도→대기→fail-open→통과) | 500 → retry가 검증 POST를 더 보낸다 → 응답 보류(loading) → 풀면 파생값 없음(failed) → minSeed 500으로 다시 받음(ok) |
| PRIVACY 거절·NO_PRIVACY_BASE | PRIVACY 전환 뒤 응답을 기다린다 |
| 경고는 지금 입력의 결과만 | 같은 범위 입력 + 응답 보류 → `[]` |
| DCA 수정은 검증을 부르지 않는다 | hook enabled 인자 검사 대신 현재가 요청 + 디바운스 시간이 지난 뒤 검증 요청 0건 |
| 막힌 제출 뒤 "저장 안 함" 6곳 | 단언 앞에 flush(20ms) |
| 나머지(PAYLOAD 19, 가드 규칙 사본 26 포함) | 무대만 교체(`renderHook` → `await renderForm`), 단언 그대로 |

남긴 mock: 없다. 순수 함수 describe(usableStrategyTypes·deriveRuntimeFields·isBelowMinSeed)의 기존 `as unknown as` 2건은 손대지 않았다.

## 변이 확인 (되돌린 뒤 `git diff --quiet` 확인)
- AddStrategyButton.test.tsx: AddStrategyButton.tsx:21 `accounts.length === 0`→`=== 99` → 1건 실패
- StrategyTypeSection.test.tsx: sections/StrategyTypeSection.tsx:32 `strategyTypes.length === 0`→`!== 0` → 1건 실패
- StrategyForm.payload.test.tsx: model/buildStrategyPayload.ts:58 `seedUsd ?? undefined`→`undefined` → 2건 실패
- StrategyForm.register.test.tsx: model/useStrategyForm.ts:205 `revealed = !!initial || touched`→`true` → 4건 실패
- StrategyForm.test.tsx: model/useStrategyForm.ts:327 `if (!currentValidation) return`→`if (currentValidation)` → 2건 실패
- StrategyForm.dca.test.tsx: sections/DcaSection.tsx:73 `hasValidationDerived ? model.availableCash : previewCash`→`previewCash` → 1건 실패. (먼저 해 본 DcaSection.tsx:70 enabled의 `!model.hasValidationDerived` 제거는 0건 실패. 위 "약해짐" 행 참고)
- useStrategyForm.test.ts: model/useStrategyForm.ts:341 `validation.isError || validation.data ? 'failed'`→`validation.isError ? 'failed'` → 1건 실패
