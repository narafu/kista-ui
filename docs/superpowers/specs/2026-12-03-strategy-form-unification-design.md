# 전략 폼 통합(04의 6) + 메타 기본값 잔여(05의 2) 설계

로드맵 S9 세션 D. 정본 지침: `docs/superpowers/fable-review/guides/04-routes-and-forms.md` 6절·태스크 6·보정 절, `05-ui-api-responsibility.md` 3·5절·태스크 2·보정 절. 이 문서는 지침과 다르게 정한 것과 구현 결정만 적는다.

## 왜

- 전략 등록은 일반 폼(`StrategyForm` + `useStrategyForm` 342줄 + 헬퍼 9개 파일)과 DCA 폼(`DcaStrategyForm` + `dcaFormSchema`)이 각자 스키마·hook·payload 빌더를 가진 두 벌 구현이다. 앱의 다른 폼은 S3에서 `useAppForm`·`FormField` 하나로 모였고 전략 폼만 남았다.
- 서버 값의 사본 `RAMP_DEFAULTS_BY_MODE`(`entities/strategy/model/vrRamp.ts:28`)는 메타 `strategyTypes[VR].vrRampDefaults`가 생긴 뒤에도 스키마 교차검증과 대체값으로 남아 있다. `entities/runtime-config`는 API 호출 없이 관리자 설정 편집 타입만 남았다.

## 목표

1. 전략 등록·수정 폼은 `StrategyForm` 골격 하나다. 상태는 `useAppForm` 하나, 스키마는 `type` 판별 유니언 하나(`z.discriminatedUnion('type', …)`: INFINITE·PRIVACY·VR·DCA 가지 — 공통 필드는 base 객체로 공유). 골격은 계좌·종류·종목 선택과 제출부를 갖고 종류별 섹션(무한매수류·VR·DCA)을 끼운다.
2. payload는 종류별 기존 빌더(`buildStrategyPayload`·`buildDcaCreatePayload`·`buildDcaConfig`)를 `toPayload`에서 종류로 고른다. 빌더 본문은 고치지 않는다.
3. `useStrategyForm`이 조립하던 파일(`useStrategyFormData`·`useSeedModel`·`useStrategyFormEffects`·`strategyFormHelpers`의 setter·watch 헬퍼)과 `DcaStrategyForm`·`dcaFormSchema`는 골격·섹션·스키마로 흡수되어 사라진다.
4. VR 재설정(`reconfigure-vr`)은 등록 골격에 넣지 않는다(사용자 선택 B). 대신
   - 램프 zod 규칙(현재 `strategyFormSchema`·`reconfigureVrFormSchema`에 사본)을 `entities/strategy`의 스키마 조각 하나로 모아 두 폼이 쓴다(features 슬라이스끼리 cross-import 금지라 entities에 둔다).
   - `ReconfigureVrForm`을 `useAppForm`으로 옮긴다. 확인 단계는 지침 기본값대로 `<form onSubmit={form.handleSubmit(확인 열기)}>` → 확인 버튼에서 `form.submit()`.
   - `ReconfigureVrSections`의 섹션 제목 "(선택)" 2건을 지운다.
5. `RAMP_DEFAULTS_BY_MODE`를 지운다. 램프 기본값은 메타 `vrRampDefaults[recurringMode]`만 쓴다. 스키마는 그 표를 받는 팩토리가 된다.
   - 메타에 표가 없을 때(api는 VR이면 항상 보낸다 — `kista-api MetaControllerTest:160`. 타입상 optional일 뿐): 빈 램프 칸은 `null`로 보내 서버 기본값(`VrRampInput.withDefaults`)에 맡기고, gMax < 초기 기울기 교차검증은 건너뛴다(서버가 다시 검증). 실제 경로의 payload는 바뀌지 않는다.
6. `entities/runtime-config`를 지운다. 타입은 유일한 소비처 `features/admin/settings/model`로 옮기고 생성 타입 `Schema<'RuntimeSettingsResponse'>`를 좁혀 쓴다(생성 타입의 `StrategyFieldSettingsObject`는 전부 optional·`unknown[]`이라 그대로 쓰면 정밀도가 떨어진다). 응답에서 `benchmarks`가 필수가 됐으므로 `DEFAULT_RUNTIME_BENCHMARKS` 대체값(`AdminSettingsForm.tsx:75-76·301`)을 지운다. `entities/strategy/ui/VrFieldControls.tsx:14`의 runtime-config 언급 주석을 고친다.
7. `FormActions`의 옛 prop(`isPending`·`canSubmit` 계열)을 쓰는 곳이 전략 폼뿐이면 지운다(04 보정 절 186행).

## 비목표

- `strategyFormGuards`의 규칙을 지우지 않는다. 서버 중복 규칙과 UI 전용 4건은 2026-11-25 사용자 결정으로 유지한다. 서버 검증 결과(`useStrategyValidationQuery`)와 섞인 판정이라 zod로 옮기지 않고, 제출 가드·사유 포커스에 지금처럼 쓴다.
- 필드 이름·기본값·반올림·요청 바디를 "정리"하지 않는다(04 "하지 말아야 할 것").
- 라우트·페이지 구조(`StrategyFormPage`의 등록/수정 분기, VR `/edit` → `reconfigure-vr` 리다이렉트)는 그대로다.
- `CapitalForm` 캐스트 등 이 파일들 밖의 정리는 하지 않는다.

## 안티 목표 (기술적으로 돌아가도 실패)

- 기존 케이스의 제출 바디가 하나라도 달라짐(고정 테스트 기대값 변경 0건이 판정).
- 검증 요청 바디 ≠ 제출 바디(S7 후속 C 불변식).
- 시드 자동 채움이 사용자가 고친 시드를 덮음, 늦게 온 이전 입력의 검증 결과가 최신으로 보임.
- 유형 전환 시 이전 유형 값이 다른 유형 바디로 새어 나감(DCA ↔ 일반 전환 포함).
- 막힌 제출의 사유 포커스·접힌 고급 설정 펼침, PRIVACY 최소 시드 대기/실패/다시 시도가 사라짐.

## 제약

- 주문 파라미터를 만드는 코드다. 빌더·스키마 가지·종류 선택 분기마다 변이 확인(수정을 잠시 되돌려 테스트가 실패하는지)을 한다.
- 선행 테스트 1: 지금 코드에서 종류별(INFINITE·PRIVACY·VR·DCA, 등록·수정, VR 재설정) 제출 바디 `toEqual` 고정이 있는지 보고, 없는 케이스는 **전환 전에** 추가해 지금 코드로 통과시킨다. 기존 후보: `buildStrategyPayload.test`, `useStrategyForm.test`의 mutate 바디 단언, `DcaStrategyForm.test.tsx:210·237`, `ReconfigureVrForm.test.tsx`(재설정 바디 단독 고정은 없음 — 추가).
- 커밋 전 `npm run test:e2e`(로컬 api, worktree), `/code-review high`(지침 태스크 6 판정). push 하지 않는다.
- 지침 판정: `git grep -nE "\((선택|필수)\)" -- '*.tsx' ':!*.test.*'` 주석 외 0건, `git grep -n RAMP_DEFAULTS_BY_MODE` 0건, `ls entities/runtime-config` 없음.
- `FormField` 기본 모양으로 라벨·힌트 크기가 바뀌면 그대로 따르고 보고에 적는다(04 기본값). 화면 차이는 visual-diff로 확인해 보고한다.
- 문서: 지우는 규칙을 말하는 문서 문장(`docs/agents/strategy.md`의 create-strategy 절, `entities.md`·`shared.md`의 runtime-config·`FormActions` 옛 prop 서술)은 같은 커밋에서 고친다. `PROGRESS.md`에 실행 기록, 로드맵 S9 상태 갱신.

## 접근 (검토한 것)

| | 내용 | 대가 | 결정 |
|---|---|---|---|
| A | 판별 유니언 하나 + 골격 1 + 종류별 섹션, 기존 빌더 재사용 | 수정 범위 큼(테스트 약 4,500줄 영향), DCA 전환·리셋 동작 재맞춤 | **채택**(지침 목표, 사용자 승인) |
| B | 공통 헤더·제출부만 셸로 공유, hook·스키마 두 벌 유지 | 위험 작음, 두 벌 구현 문제가 남고 지침 판정 미충족 | 기각 |

VR 재설정: 등록 골격에 넣기(A) / 섹션·스키마 조각만 공유(B) / `useAppForm` 전환만(C) 중 **B**(사용자 선택). 재설정은 확인 단계·현재 버전 상속·원장 예수금 한도처럼 흐름이 달라 골격에 넣으면 분기가 샌다.

## 구현자에게 맡긴 것 (내 결정으로 표시)

- **[결정] 모델 hook 하나는 남긴다.** 서버 상태(검증 쿼리·시세·시드 채움·메타 파생값)를 묶는 `useStrategyForm`은 `useAppForm` 결과 + 파생값을 돌려주는 얇은 hook으로 남기고, 그것이 조립하던 setter·watch·effect 파일만 흡수한다. `useStrategyForm.test`의 바디 단언을 렌더 테스트로 전부 옮기는 비용을 피하려는 것이다. 9개 파일 흡수가 지침의 판정이고 hook 존재 자체는 판정이 아니다.
- 섹션 컴포넌트 경계(지금 `sections/` 14개를 몇 개로 묶을지)는 지침의 3분류(무한매수류·VR·DCA) + 공통(종류·종목·시드·보유·시작예정일)을 기준으로 구현자가 정한다. 섹션은 props 다발 대신 `control`/`useFormContext`로 필드를 읽는다.
- 서버 `fieldErrors` 연결: 폼 필드 이름은 요청 바디 이름과 같게(`useAppForm`이 이름으로 붙인다). 화면 사정으로 다르면 그 필드는 `root.server` 한 줄로 둔다(04 기본값).
- 태스크 분해와 순서는 플랜에서: (1) 선행 테스트 고정 → (2) 램프 스키마 조각·메타 팩토리·`RAMP_DEFAULTS_BY_MODE` 삭제 → (3) 판별 유니언 + 골격 + 섹션(DCA 흡수) → (4) `ReconfigureVrForm` 전환·"(선택)" 삭제 → (5) runtime-config 이전(독립, 병렬 가능) → (6) `FormActions` 옛 prop·문서.

## 검토 질문으로 정한 것 (내 결정)

- **유형 전환**: 지금 동작을 보존한다. 일반 유형끼리는 `setType`이 메타 `fields`로 그 유형 기본값을 채우고(`typeDefaultValues`), DCA ↔ 일반 전환은 지금처럼 유형 전용 값이 남지 않는다(지금은 폼을 갈아끼워 사라진다). 통합 뒤에는 유형 변경 시 그 유형 가지의 기본값으로 `reset`하고 공통 필드(종목 — 같은 이름 `ticker`)만 지금 규칙대로 다룬다. 기존 전환 테스트가 판정이고, "DCA에서 입력 → 일반으로 전환 → 제출 바디에 DCA 값 없음"과 반대 방향을 새로 고정한다.
- **서버 검증**: 검증 쿼리는 모델 hook 한 곳에서 부른다. 바디는 제출과 같은 `toPayload(values)`(종류로 빌더 선택)다. DCA의 "규칙 없을 땐 거절 숨김"·`SERVER_FIELD_SLOT` 배치 같은 DCA 전용 표시 규칙은 DCA 섹션으로 옮긴다. 디바운스·늦은 응답·범위 밖 결과 숨김은 `useStrategyValidationQuery`가 이미 한다(그대로).
- **흡수 판정**: 파일 삭제가 판정이다 — `useStrategyFormData`·`useSeedModel`(순수 함수 `isBelowMinSeed`는 남는 곳으로 옮김)·`useStrategyFormEffects`·`strategyFormHelpers`의 setter·watch(`createFormSetters`·`watchVrFields`)·`DcaStrategyForm`·`dcaFormSchema`. 순수 함수의 테스트는 함수를 따라 옮기고, hook 테스트는 모델 hook 테스트나 폼 렌더 테스트로 합친다. 시드 자동 채움(범위별 1회, 사용자 수정 보호)은 모델 hook에 남는다.
- **값 타입**: 지금 폼 값 타입(숫자 칸은 `number | null`, 빌더 입력 모양)을 유지한다. 스키마 입력/출력 타입이 다르면 `z.ZodType<Out, In>`로 분리한다. 빌더 시그니처를 바꾸지 않는 쪽으로 맞춘다.
- **스키마 팩토리**: 메타는 `MetaProvider`의 동기 컨텍스트라(`use(MetaContext)`) 로딩 대기가 없다. 스키마는 `vrRampDefaults` 표를 받아 만들고 `useMemo`로 고정한다. 교차검증은 `superRefine`에서 그 표의 `[recurringMode]`를 읽는다. 표가 없으면 교차검증을 건너뛴다(목표 5). 수정 모드는 VR이 없으므로 무관(VR 수정은 재설정 화면).
- **포커스 순서**: 지금 규칙 그대로 — 제출이 막히면(zod invalid 또는 가드 사유) 다음 프레임에 DOM 순서상 첫 `[aria-invalid="true"], [data-submit-reason]`로 포커스하고 접힌 `details`를 편다(`StrategyForm.tsx` onSubmit). zod invalid 콜백도 같은 함수를 부른다.
- **고정 테스트 이전**: 단언의 기대값(바디)이 그대로면 렌더 대상(`DcaStrategyForm` → `StrategyForm`)·진입점이 바뀌어도 "기대값 변경 0건"이다. 판정은 `git diff`에서 바디 기대 객체 줄이 바뀌지 않은 것.
