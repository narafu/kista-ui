# 전략·DCA·브로커 분기(strategy) — 필요시 Read

## 모델·API

- **TradingCycleResponse 필드 추가 시**: `npm run gen:types`로 끝난다 — `Strategy`는 생성 스키마 별칭이고 api 함수는 응답을 그대로 반환한다(정규화 층 없음)
- **`Strategy.startDate`**: `startDate > todayKst()`면 매매 시작 전이다
  - 판정은 `isScheduledStart(strategy)`, "N월 N일 시작예정" 배지 라벨은 `scheduledStartBadgeLabel(startDate)`(둘 다 `domains/strategy` export)
  - `fmtMonthDay`는 ko-KR에서 "8. 1." 형식이라 이 문구엔 쓰지 않는다
- **strategy**: 백엔드 이름은 `TradingCycle`. pause/resume은 strategyId 기준
  - capability는 `StrategyTypeMeta` 필드를 직접 소비한다
  - 최소 시드·기준가·가용 예수금은 서버 검증(`useStrategyValidationQuery`)의 `derived`를 쓰고 `seedBadgeClass()`를 재사용한다
- **strategy DCA**: 타입은 `domains/strategy/model/types.ts`
  - 한 전략이 `rules[]`(규칙별 `ruleKey`·`direction`·`sizing`·`shortfall`)를 갖고, 보유 수량·평단은 원장 값 `currentHoldings`·`avgPrice`다(API 스키마 `DcaResponse`). 실행 이력 `DcaExecution`은 `ruleKey`·`direction`을 갖는다
  - 라벨은 `domains/CLAUDE.md` meta의 `labelOf` 규칙을 따른다. DCA 고유: 요일명만 로컬 상수(`WEEKDAY_LABEL`, java DayOfWeek), 주문 유형도 메타 `labelOf('orderTypes')`("MOC(종가시장가)" 형식), 금액 방식·부족 시 정책은 메타 키 `dcaSizingTypes`·`dcaShortfallPolicies`
  - `MetaProvider.labelOf`는 누락된 메타 키를 가드한다. 이유: 배포 전에 열어 둔 탭은 옛 메타를 들고 있고, 화면이 서버보다 먼저 배포되면 새 키가 없다
  - 실행 이력(`DcaExecutionHistory`)은 기간·방향·규칙 필터와 건수(`size`)를 서버 파라미터(`from`·`to`·`direction`·`ruleKey`, `DcaExecutionFilters`)로 보내는 커서 목록이다. 같은 날 안의 규칙 카드 순서(삭제 규칙은 맨 뒤)도 서버 정렬이라 화면에서 다시 정렬하지 않는다
  - 런타임 설정 `strategies.DCA`는 기본 enabled=false이며 관리자 폼은 DCA 키 누락을 가드한다
- **DCA 금액**: 규칙의 금액은 `sizing`(방식+값)이고 금액 계열 필드는 `amount`(계좌 통화)다. `amountUsd`는 요청·응답 모두 없다

## 폼·실행

- **`create-account/steps/BrokerStep`**: MERITZ / TOSS / MOCK 선택(메타 `brokers` 순서, 모의계좌는 맨 뒤). `BrokerCode`는 `@shared/lib/api-schema`
  - `BROKER_UI`에 없는 코드는 카드가 렌더되지 않으므로(`return null`) 신규 브로커 추가 시 반드시 항목을 추가한다
- **`create-account/steps/ApiStep`**: 모든 broker는 연결 테스트(`useConnectionTestMutation`, `invalidate:false`·`silent`) 통과가 다음 단계 조건이다. mutation은 `CreateAccountStepper`가 들고 있어 단계를 오가도 결과가 남는다
  - 거래소 오류 코드 문구는 `domains/account/model/brokerCredentials.ts`의 `brokerErrorMessage`
  - MERITZ는 계좌번호 없이 App Key에 묶인 계좌 하나로 매매하므로 계좌마다 키를 따로 발급하라는 안내를 띄운다
  - MOCK은 이 스텝 자체를 거치지 않는다
- **`create-account/steps/AccountInfoStep`**: TOSS만 계좌번호 형식(`ACCOUNT_CONFIG`)이 있다
  - `ACCOUNT_CONFIG`에 없는 broker(MOCK, MERITZ)는 계좌번호 입력 없이 별칭만 입력한다
  - 앱키에 계좌가 묶인 broker(MERITZ)는 `isKeyOnlyBroker`가 기준이다

### strategy/create-strategy

- **라우트**: 다이얼로그/드로어 없이 전용 라우트로 등록·수정한다 — `app/(main)/accounts/[id]/strategies/new`(등록), `.../strategies/[sid]/edit`(수정)
  - `StrategyFormPage`가 `initial` prop 유무로 create/edit을 분기한다
  - VR은 수정 화면이 없다 — `/edit`은 `.../strategies/[sid]/reconfigure-vr`로 redirect하고, 그 화면은 `RESET_VR`이 허용(`actionState`)이 아니면 전략 상세로 redirect한다. 투자금 추가·인출은 이 화면이 아니라 전략 상세 버튼이다(아래 투자금 절)
  - 폼 내부는 반응형 분기 없이 모바일·PC 동일한 1열 레이아웃이다(`VrSettingsSection` 등)
- **수정 모드 시작금액**: 기본적으로 장부 예수금(`ledgerDeposit`)을 읽기 전용으로 보인다(안내: "예수금은 투자금 추가·인출로 바꿉니다")
  - 서버 판정 `EDIT_SEED`가 허용일 때만(`actionState` — INFINITE·PRIVACY의 보유 0·진행 중 사이클) 등록과 같은 시드 입력 UI를 쓴다
  - 저장 바디에는 예수금을 **실제로 바꿨을 때만** 싣는다(`useOpenedSeed`의 첫 값과 비교) — 서버는 받은 값으로 시작 금액과 장부 예수금을 덮고 이력을 남겨, 다른 설정만 바꾼 저장이 그사이 바뀐 예수금을 되돌린다. 검증 바디에는 늘 싣는다(빼면 가용 예수금·최소 투자금이 오지 않는다). 바꾸지 않은 예수금에 대한 거절·경고는 보이지도 막지도 않는다
  - 폼을 연 채 장부 예수금·사이클 시작일이 바뀌면 칸을 새 값으로 맞추고, 이미 입력했으면 토스트로 알리고 다시 입력하게 한다
- **`sections/DivisionCountSection`**: `usesDivisionCount`와 `typeMeta.divisionCounts` 기반 렌더
- **구조(골격 하나)**: `StrategyForm` 골격 + `useStrategyForm`(`useAppForm` + 판별 유니언 `createStrategyFormSchema(메타 vrRampDefaults)`) 하나가 네 유형을 등록·수정한다
  - 폼 값 이름 = 요청 바디 이름(`initialHoldings`·`initialAvgPrice`·`scheduledStartDate`·`initialVrValue` 등). 제출 400 `fieldErrors`는 마운트된 칸(보유·시작예정일·VR 숫자 칸(초기 V·적립금·램프) — `useController`)에 붙고 나머지는 버튼 위 한 줄(`root.server`, `FormActions`)이다. 칸·버튼 위 제출 400 문장은 입력이 바뀌어 새 검증 결과가 도착할 때 지운다(결과가 "있는 동안" 지우면 제출 전에 이미 결과가 있어 문장이 한 번도 보이지 않는다 — VR 재설정도 같다). 검증이 실패·꺼짐이라 새 결과가 오지 않으면 다음 제출까지 남긴다 — 다른 `useAppForm` 폼과 같고, 그때 유일한 사유라 입력마다 지우지 않는다(2026-12-05 결정)
  - 제출·검증 바디는 같은 `toStrategySubmission(values, ctx)`(종류로 `buildStrategyPayload`·`buildDcaCreatePayload`·`buildDcaConfig` 선택, 결과 `kind`로 create/update/dca-config mutation 선택)
  - 가드(`strategyFormGuards`)는 zod와 별개로 유지한다(2026-11-25 사용자 결정) — 입력은 `toVrFields(values)`
  - 파일 나눔: 훅(`useStrategyForm`)은 상태·검증 쿼리·제출 흐름만 갖는다. 순수 파생(유형·종목 목록, 시드 미리보기, 제출 사유 고르기 `resolveSubmitReason`)은 `strategyFormRuntime`, 저장 mutation 선택·토스트는 `useStrategySave`, 반환 타입은 `strategyFormTypes`다
  - 섹션 예외: 시작예정일만 `FormField required`(`*`)다. 보유 쌍은 `AmountInput`이 `aria-describedby` 대신 `errorId`(주면 aria-invalid도 켬)를 받고 두 칸에 걸친 쌍 사유가 있어 `FormField` 밖에서 `useController`로 등록하고, 선택형 섹션(분할·종목·사이클·예수금)은 props 표시 컴포넌트를 유지해 골격이 `watch`/`setValue`로 연결한다. VR 숫자 칸은 `VrSection`이 칸별 `useController`로 마운트하고 그 ref를 `VrSettingsSection`→`VrFieldControls` `inputRefs`/`inputRef`로 넘긴다(접힌 고급 설정은 오류가 붙으면 열린다). 선택형(분할·종목·사이클·예수금·VR 밴드 폭·리밸런싱 주기)의 제출 400은 `root.server`다. 보유 쌍을 `FormField`로 바꾸지 않는 이유: 이미 `useController`+ref로 마운트돼 있어 `FormField`는 라벨·오류 색만 바꾼다
  - 유형을 바꾸면(`setType`) 그 유형 가지의 기본값으로 `reset`하되 옛 전환처럼 보유(평단가·수량)·시작예정일·사이클 설정(자동 시작·수익 재투자 비율 — VR·DCA를 거쳐 돌아와도 마지막 값)은 남긴다 — 다른 유형의 값(종목·분할 수·VR 설정·DCA 규칙·예수금)이 바디로 새지 않는다. 전환 전에 뜬 보유 칸 오류는 다시 검사해 남긴다. 같은 유형을 다시 고르면 아무것도 하지 않는다. 저장 중에는 유형 선택을 `fieldset disabled`로 잠근다
  - 수정의 시드 첫 값은 장부 예수금(`savedSeedOf`, `initialDeposit`은 사이클 시작 금액이라 지금 예수금과 다를 수 있다) — 시드 수정 판정(`useOpenedSeed`)의 기준이다

#### DCA 분기

- **섹션**: 유형이 DCA면 골격이 `sections/DcaSection`을 렌더한다(같은 폼·스키마의 DCA 가지). 시드·VR 가드는 DCA에 적용하지 않는다(형식은 zod, 거절은 서버 검증)
- **규칙 편집 뷰**: 폼은 규칙 목록 + 같은 화면 규칙 편집 뷰(`rules[]`)다
  - 편집 뷰마다 `shared/lib/subviewHistory`로 고유 토큰을 단 이력 항목을 하나 쌓아 브라우저 뒤로가기가 목록 뷰로 돌아오게 한다
  - 편집 상태·이력·돌아올 때 포커스(편집하던 줄, 줄이 없으면 그 방향 추가 버튼)·두 번 눌림 방지는 `domains/strategy/ui/useDcaRuleEditor`가 맡는다. 호출부는 규칙 목록을 어디에 두는지(`useFieldArray`·`useState`)만 `ruleAt`·`count`·`add`·`update`·`remove`로 넘긴다 — 백테스트와 공유
  - 유형 선택(`header`)·사유·버튼(`footer`)은 목록 뷰에만 렌더한다. 이유: 편집 뷰에서 유형을 바꾸면 편집 이력 칸만 남아 ESC가 두 번 필요하다. 편집 뷰는 바깥 `<form>` 밖이다(`DcaRuleEditor`가 자체 제출)
- **수정·섹션**: 수정은 `PUT /dca-config`(`useReconfigureDcaMutation`)로 저장하며 종목만 읽기 전용이다(방향은 규칙별 고정)
  - 섹션 순서는 다른 전략과 같이 종목 → 보유 → 시작예정일 → 예수금 → 규칙이다
  - 보유 시작값·예수금(`initialDeposit`, 계좌 통화·0 이상·0에서 시작하며 0·빈 값이면 생략)은 등록 전용이고, 수정은 읽기 전용 유형·예수금(`ReadOnlySeedSection`)을 보인다
  - 종목 카드에는 현재가를 보이며(5개부터 4열), 관리자 `ticker.customizable=false`면 기본 종목을 읽기 전용으로 보이고 payload·검증 바디도 기본 종목으로 강제한다
  - `usableStrategyTypes`(`strategyFormRuntime.ts`)의 `enabledStrategyTypes`는 계좌 시장의 티커를 쓸 수 있는 유형만 남긴다
- **입력 검증·제출**: 보유·시작예정일은 입력 즉시 검증하고, 막힌 제출은 첫 오류 칸(`aria-invalid`·`data-submit-reason`)으로 포커스를 옮긴다
  - 저장 중에는 유형 선택·규칙 줄·추가 버튼을 `fieldset disabled`로 잠근다
  - DCA는 원장 예수금·보유 안에서만 매수·매도한다(서버가 실잔고를 보지 않음)
  - "말일" = `dayOfMonth: null`. DCA 규칙 편집은 메타 주문 유형 중 MOO·MOC만 보이고 스키마도 둘만 받는다
  - 등록 후 `todayOpenBatchMissed` 토스트도 띄우지 않는다
- **서버 검증·가용 예수금**: 검증 쿼리는 `useStrategyForm` 한 곳이다. DCA 등록은 디바운스된 바디에 규칙이 있을 때만 보내고(`enabled`에 바디 판정 함수), DCA 수정은 검증하지 않는다
  - 예수금 입력은 다른 전략과 같은 `SeedInputSection`이고, 등록 때만 가용 예수금 참고값·비율 채우기를 보인다(초과해도 경고만, `minSeed` 없음)
  - 값은 등록 검증(바디 = `buildDcaCreatePayload`, 못 만들면 검증 생략)의 `derived.availableCash`다. `derived`가 없으면(`hasValidationDerived`) `DcaSection`이(규칙 추가 전 400 등) `GET /api/accounts/{id}/strategy-seed-preview?type=DCA&ticker=`(소비처 `$api.useQuery` + `select`, 실패해도 알림·재시도 없음, `staleTime: 0`은 `STALE_TIMES`)를 쓴다
- **서버 거절 표시**: 지금 입력에 대한 서버 거절은 등록하지 않고 종목·보유·시작예정일·적립금·재투자 비율·규칙(`dca…`) 칸에, 그 밖은 등록 버튼 위에 보인다
  - 칸이 정해진 거절은 다른 칸이 함께 틀려도 모두 보인다(`resolveSubmitReason`의 `fieldReasons`). 버튼 위에는 칸이 없는 사유 하나만 둔다 — 최소 투자금 미달은 예수금 칸(`SeedAmountInput`)이 그려 버튼 위에 되풀이하지 않는다
  - 하단은 `aria-live="polite"`로 알리고 누르면 그 사유로 포커스한다. 규칙이 없을 때는 서버의 빈 규칙 거절을 숨긴다
  - VR 재설정도 같은 방식으로 확인 다이얼로그를 열지 않고 사유로 포커스한다

#### 투자금 추가·인출 (`strategy/adjust-capital`)

- **구조**: `CapitalForm kind='inject'|'withdraw'` — 추가·인출은 요청 필드·문구·한도만 다른 한 폼이다
  - 대상: 모든 전략(INFINITE·PRIVACY·DCA·VR) 진행 중 사이클. 모든 전략이 예수금과 주식을 함께 넣고 뺀다(2026-12-12)
  - 진입은 전략 상세 헤더의 "투자금 추가"·"투자금 인출" 버튼이고 `FormDialog` 하나로 그 자리에서 연다
  - 활성 여부는 전략 응답 `allowedActions`/`blockedActions`(`actionState`)가 결정한다 — allowed=활성, blocked=비활성+메타 `strategyActionBlockReasons` 사유, 둘 다 없음=숨김
  - 제출 후 AlertDialog 확인이 다이얼로그 안에 한 번 더 뜬다. 확인 문장에 보낼 예수금·주식(매수단가 또는 "현재가")을 모두 싣는다
  - 칸 이름 = 요청 바디 이름, 빈 칸은 바디에서 뺀다. 스키마(`model/capitalFormSchema.ts`) 오류는 입력칸 아래에 표시한다
  - 금액 단위·자릿수·표기는 계좌 통화다(`currency` prop — 전략 상세가 계좌 broker로 정함, KRW 정수·USD 소수 2자리)
- **추가**(`POST /api/trading-cycles/{id}/capital-injection` `{depositAmount?, shares?, sharePrice?}`, `useInjectCapitalMutation`): 같은 사이클을 유지한다
  - 칸: 추가 예수금·추가 주식 수·매수단가. 하나 이상 필요, 매수단가만 단독 불가
  - 매수단가 필수 여부는 메타 `StrategyTypeMeta.requiresCapitalSharePrice`가 정한다(INFINITE·DCA 필수, VR·PRIVACY 선택 — 비우면 서버가 현재가로 넣는다). 유형 코드로 분기하지 않는다. 메타가 없으면 필수로 본다
  - INFINITE: 1회 매수금↑·T 앞당김(리버스모드면 해제 조건 안내로 바꾼다 — 추가 뒤 소진이 아니면 서버가 리버스를 끄고 응답 `isReverseMode`로 배지가 사라진다), PRIVACY: 배수 재계산. 이번 사이클 수익률에서는 추가분이 빠진다. DCA는 반영 시점을 "다음 회차"로 쓰고 효과 문구를 두지 않는다
- **인출**(`POST /api/trading-cycles/{id}/capital-withdrawal` `{amount?, shares?}`, `useWithdrawCapitalMutation`): 예수금은 계좌 통화로, 주식은 수량으로 인출한다. 실제 계좌 출금·출고는 증권사에서 직접 해야 한다
  - 한도는 `Strategy.ledgerDeposit`(장부 예수금)·`currentHoldings`(보유 수량) 이하로 폼에서 검증한다. 서버가 체결 전 매수·매도 주문분을 더 차감해 400으로 거절할 수 있다(상한일 뿐). 주식 인출 원금은 평단가 기준으로 줄고 실현손익으로 잡지 않는다(서버)
  - PRIVACY·DCA는 보유 전량 인출도 된다(0주로 사이클을 이어 간다 — 서버)
  - INFINITE 전량 인출은 그 자리에서 사이클을 끝낸다. 자동 시작이 켜져 있으면 새 사이클이 열리고, 꺼져 있거나 열지 못하면 일시중지되며, 이미 일시중지면 종료만 된다(서버). 안내·성공 토스트는 `model/fullWithdrawal.ts`가 정한다
    - 새 사이클의 첫 매매일은 인출 시각에 따라 달라 문구에 적지 않는다. 체결 전 주문·반영 전 체결이 있으면 서버가 `shares` 칸 400으로 거절한다
- **VR**: 같은 `CapitalForm`을 쓴다. 현재 사이클 안에서 바로 반영되고 새 사이클·미체결 취소는 없다(경고 배너·destructive 버튼 없음, 안내 한 줄)
  - V는 주식만 따라 움직인다 — 주식 추가 V += 수량×현재가(V=0인데 보유가 있으면 V는 0으로 두고 다음 롤오버가 정한다), 주식 인출 V × 남은/기존 수량, 예수금만 바꾸면 V 그대로
  - 매수 한도(개장 pool 기준)는 예수금을 추가·인출해도 다음 롤오버부터 바뀐다. 예외: 최초 사이클은 시작일 뒤 첫 미국장이 열리기 전까지(시작일 저녁·주말·휴장일 포함) "시작 전"이라 첫 사이클 한도에 바로 반영된다
  - 이번 사이클 매수 예산은 `min(남은 한도, 현재 예수금)`이고, 개장 예수금 0으로 열린 사이클은 현재 예수금 전액이다(서버 `VrStrategy.remainingBudget`). 한도가 그대로여도 추가·인출로 이번 사이클 매수가 바로 늘거나 줄 수 있어 안내 문구와 예수금을 넣었을 때의 확인창에 적는다
  - "시작 전"은 서버가 판정하고(`VrCycleStart`) 응답에 없다 — UI는 계산하지 않고 안내·확인창에 조건을 문장으로만 쓴다. `isScheduledStart`(시작예정 배지, 시작일이 미래인지만 봄)와 다른 기준이라 대신 쓰지 않는다
  - 보유 전량 인출은 폼에서 막는다(1주 이상 남김). VR 재설정 화면은 밴드·주기·적립금·램프만 다루고 투자금 칸은 없다. 재설정은 바뀐 칸만 보내고(생략한 칸은 서버가 최신 버전 값을 이어받는다) 새 설정 버전만 만들고 다음 롤오버부터 적용된다(최초 사이클이 위 기준으로 시작 전이면 지금 사이클에 바로 적용)
- **캐시**: 성공 시 전략 mutation hook이 주문 미리보기·잔고 이력·성과·원장 합산을 다시 받는다(인출·reconfigure-vr도 같다, `domains/strategy/CLAUDE.md`)
  - 이유: 잔고 이력은 staleTime 5분이라 빠뜨리면 추가 결과가 바로 안 보인다

#### 중간부터 시작

- **범위**: 이미 종목을 보유 중인 사용자가 기존 평단가·수량을 입력해 그 지점부터 시작한다. 세 전략(INFINITE·PRIVACY·VR) 공통이며 등록 전용(수정 불가)
- **전송**: `InitialHoldingsSection`이 공통 입력(평단가·수량, 폼 컨텍스트 `useController`)을 렌더하고 폼 값 `initialHoldings`(정수)·`initialAvgPrice`(소수)를 그대로 보낸다 — 곱하지 않는다
  - 이유: 서버가 등록 시점 전일종가×보유수량으로 V값을 직접 계산한다
- **검증**: 수량>0이면 평단가>0 필수, 평단가>0이면 수량>0 필수(양방향). 둘 다 음수·수량 소수 입력은 차단한다
  - 이유: 바디는 수량이 없으면 평단가를 싣지 않아 서버가 거절할 기회가 없다 — UI가 막지 않으면 입력이 조용히 사라진다
- **보유 평가금**: 최소 투자금·VR 자산 판정의 보유분은 평단가가 아니라 시세(`derived.basePrice` = 전일종가) × 수량이다(`holdingsValueOf`, 서버와 같은 식). 시세를 모르면 막지 않고 서버에 맡긴다. P전략은 `basePrice`가 매매표 시작금액이라 현재가를 쓰고, 현재가를 모르면 평단가를 쓴다(서버가 P전략 최소 투자금을 보지 않는다)
  - 둘 다 미입력/0이면 두 필드 모두 생략한다(빈 포지션에서 시작)

#### 증권사 제한

- 유형 메타 `supportedBrokers`(빈 배열·누락 = 전체 허용)에 계좌 증권사가 없으면 등록 유형 목록에서 안내 없이 숨긴다(`usableStrategyTypes`)
- 현재 PRIVACY = MERITZ·MOCK(주문은 장마감 30분 전 LIMIT VWAP). 서버도 위반 시 400

#### 시작예정일

- **범위**: 등록 시 미래 날짜를 지정하면 그 이후 첫 거래일부터 매매가 시작된다(exclusive 경계 — 지정일 자신도 skip될 수 있음). 세 전략 공통·등록 전용(수정·롤오버는 항상 오늘/기존 사이클 기준)
- **UI**: `ScheduledStartSection`이 공용 `<Input type="date" min={todayKst()}>`를 렌더한다. 안내 문구는 "선택한 날짜 이후 첫 거래일부터 시작됩니다"(절대 "그날부터"라고 쓰지 않는다)
- **전송·차단**: `useStrategyForm`의 `scheduledStartDate`가 설정돼 있으면 create payload에 그대로 보내고, 비어 있으면 생략한다(서버가 오늘로 처리)
  - 과거 날짜는 서버 400과 별개로 클라이언트에서도 `submitDisabledReason`으로 선제 차단한다(오늘 자신은 허용)

#### VR 전략

- **등록**: 기존 seed 입력을 초기 pool(`initialDeposit`)로 쓰고, `VrSettingsSection`에서 `intervalWeeks`, `bandWidth`, `recurringAmount`를 입력한다(평단가·수량은 공통 섹션)
  - 적립식(`recurringAmount > 0`)은 초기 pool 0을 허용하고, 거치/인출식은 초기 자산(추정 V값 + 초기 pool) 0을 차단한다
  - 인출식은 `(avgPrice × quantity) + initialDeposit >= abs(recurringAmount) * 100 * (4 / intervalWeeks)` 조건을 UI에서 먼저 검증한다. 서버 V값은 시장가 기준이라 이 추정치와 다를 수 있다(최종 검증은 서버)
  - 정수 전용 필드의 소수 입력은 보존한 뒤 검증에서 차단한다
  - VR은 백엔드가 자동 시작 끔(`cycleAutoStart=false`), `ticker=TQQQ`로 강제하므로 사이클 연속 UI를 숨기고 바디에 `cycleAutoStart`·`cycleReinvestPercent`를 싣지 않는다(DCA도 같다)
- **램프 비활성화**: 고급 설정의 `gStepWeeks=0`은 gradient 램프 비활성화로 `gMax`·`gGraceWeeks`를 0으로 강제하고 입력을 잠근다
  - `pStepWeeks=0`도 같은 방식으로 poolLimitRate 램프를 비활성화해 `poolLimitFloor`·`pGraceWeeks`를 0으로 강제하고 잠근다
  - 단계주기를 다시 0이 아닌 값으로 바꾸면 종속 필드를 비워 재입력받는다

#### 서버 검증(등록·수정·VR 재설정)

- **호출**: 등록 `POST /api/accounts/{id}/trading-cycle-validations`·수정 `POST /api/trading-cycles/{id}/update-validations`·VR 재설정 `POST /api/trading-cycles/{id}/vr-config-validations`를 `useStrategyValidationQuery`(domains/strategy)로 400ms 디바운스해 부른다
  - 바디는 제출 바디 그대로(`buildStrategyPayload`·VR 재설정은 바뀐 칸만 담는 `changedVrFields`). 예외: 수정의 손대지 않은 예수금은 검증에만 싣는다. 쿼리 키가 바디라 늦게 온 이전 입력의 응답이 최신 결과가 되지 못한다
  - 검증 POST는 저장이 없어 a11y-check·visual-diff 프록시의 읽기 전용 허용 목록(`READ_ONLY_POST`, `scripts/shared/browser.mjs`)에 있다
  - 429·503만 1회 재시도. 같은 입력의 재조회(기본 staleTime 30초, 포커스 재조회 없음)가 실패해도 받아 둔 결과를 그 입력의 결과로 유지한다
- **제출 차단**: `current`(디바운스가 끝난 지금 입력의 응답)의 `fieldErrors`만 보고, 검증 대기·실패(404 사용자 복제본 없음·429/503·네트워크)는 막지 않는다
  - 이유: 실제 제출을 서버가 다시 검증한다. 실패는 "입력값 사전 확인을 불러오지 못했습니다. 제출하면 서버가 다시 확인합니다."로 안내만 한다
- **오류 모양**: Bean Validation 위반은 200이 아니라 400 ProblemDetail로 오고, 그 `fieldErrors`(200과 같은 `{field, detail}`·같은 field 이름, 배열은 `dca.rules[0].amount` 경로)를 그대로 거절로 받는다
  - `fieldErrors`가 없는 400(DCA 규칙 누락 등)만 `detail`을 필드 없는 거절로 받는다(`derived`는 null)
  - 실제 제출 400도 같은 모양이라, 검증이 실패·대기인 채 제출해 서버가 필드 거절하면 토스트는 요약 `detail`만 띄우고, field가 폼 칸과 맞는 문장은 그 칸에(type `'server'`), 나머지는 `root.server`로 `FormActions`가 버튼 위에 표시 전용으로 보인다(제출 차단에 넣지 않는다. 배치는 `useAppForm`, 새 검증 결과가 도착하면 `useStrategyForm`이 지운다)
- **사유 우선순위·위치**: 로컬 guard(`strategyFormGuards`) → 서버 `fieldErrors`(요청 필드 `initialHoldings`·`initialAvgPrice`→보유 입력칸, `scheduledStartDate`→시작예정일, `recurringAmount`→적립금, 나머지 폼 하단)
  - 수정의 서버 거절은 보유·시작예정일 칸이 없어 하단에 둔다
  - `warnings`(예: `AVAILABLE_CASH_EXCEEDED`)는 등록·수정 모두 서버 문장 그대로 `StrategyValidationWarnings`로 보이고 막지 않는다
- **`derived`**: 수정 검증은 시드 수정(보유 0, 바디 `initialDeposit`)일 때만 등록과 같은 `derived`(`basePrice`·`minSeed`·`skipReason`·`availableCash`, 시세 실패면 넷 다 null)를 준다. 시드를 못 고치는 수정은 전부 null이다
  - 서버가 거절해 `derived`가 빈 경우는 최소 시드 확인 실패가 아니라 서버 사유를 보인다
  - 표시용 `derived`(최소 시드·기준가·가용 예수금)는 유형·종목·분할 수가 같은 동안 이전 응답을 유지한다(깜빡임 방지)

#### UI 전용 규칙(서버 미검증, 사용자 결정으로 유지)

- **대상**: 비VR 예수금>0, PRIVACY 최소 시드, NO_PRIVACY_BASE, VR 적립·인출 금액 0
  - 서버와 겹치는 규칙(보유 평단가·수량, 시작예정일, VR 주기·밴드·정수·자산·램프 교차, 허용값 밖)도 즉시 안내용으로 남겼다(같은 결정)
- **시드 판정**: PRIVACY 최소 시드·NO_PRIVACY_BASE는 검증 `derived`(`minSeed`·`skipReason`)가 있어야 판정하므로 값이 없으면 `seedCheck`가 `loading`("최소 투자금을 확인하는 중입니다.")·`failed`("…확인하지 못했습니다. 다시 시도해주세요." + 다시 시도 버튼)로 막는다
  - 등록과 시드를 실제로 바꾸는 수정(보유 0)에 적용한다 — 시드를 그대로 두고 다른 설정만 바꾸는 수정과 보유가 있어 시드를 못 고치는 수정은 판정하지 않는다(`judgesSeed`)
- **제출 차단**: 서버가 둘 다 거절하지 않으므로(Q-35) 사유가 하나라도 있으면 `handleSubmit`이 막는다(`cannotSubmit`만 보지 않는다)

#### 폼 검증·모바일 스크롤

- **제출 버튼**: 진행 중·등록 가능한 유형 없음(`runtimeConfigUnavailable`)일 때만 비활성이다
  - guard·서버 거절로 막힌 제출은 `handleSubmit`이 false를 돌려주고 `StrategyForm`이 사유(`aria-invalid` 입력칸 또는 하단 `data-submit-reason`)로 포커스를 옮긴다
  - 사유 문장 없이 막는 조합은 "입력값을 다시 확인하세요."를 남긴다
  - `submitDisabledReason`은 사전 submit guard뿐 아니라 resolver가 제출을 거부한 경우에도 표시한다
- **zod 거절**: guard는 통과하고 zod(`strategyFormSchema`, 문구는 모두 한글)만 거절하는 VR 고급 설정 값은 `vrErrors`로 칸 아래에 표시하고, `handleSubmit`의 `onInvalid`로 첫 오류 칸에 포커스한다(접힌 `<details>`는 이때만 펼친다)
  - 유형을 바꾸면 VR 고급 설정과 칸 오류를 비운다
- **입력값 사유 노출 시점**: 등록의 입력값 사유(예수금·최소 시드, VR 적립·인출 금액·자산, 서버의 `INPUT_VALUE_SERVER_FIELDS` 거절)는 예수금·보유 수량을 입력하거나 제출을 시도한 뒤에만 표시한다(유형을 바꾸면 다시 숨김)
  - 차단은 같고, 서버의 입력 무관 거절은 즉시 보인다
- **모바일 스크롤**: `AmountInput`의 disabled `<input>`은 `pointer-events-none`으로 터치 제스처를 상위 모바일 스크롤 컨테이너에 전달한다

#### 시드·가용 예수금

- 잔고검증 설정은 없다. VR 등록도 같은 가용 예수금 참고값·비율 버튼을 보인다(VR은 최소 시드만 쓰지 않는다)
- 시드(투자금)는 항상 사용자가 직접 입력한다(등록은 네 유형 모두 0에서 시작, 유형을 바꾸면 0, 자동 채움 없음)
- 가용 예수금(등록·시드 수정 검증 `derived.availableCash`, MOCK 계좌·조회 실패는 null, 음수는 0으로 표시)은 참고값과 25·50·75·100% 채우기 버튼으로만 쓰고, 초과해도 경고만 띄운다

### backtest/run-backtest

- **운영과 같은 조건**: 분할 수·밴드 폭·리밸런싱 주기·적립 모드의 선택지와 기본값은 meta `strategyTypes[].fields`, 램프 placeholder·검증 기본값은 VR의 `vrRampDefaults[적립 모드]`가 SSOT다
  - 사용자가 고르지 않은 값은 폼 값에 복사하지 않고(`null`) 읽는 시점에 meta 기본값으로 파생한다(`useBacktestForm.ts`의 `resolveBacktestOptions`)
  - 폼은 `useAppForm`·`createBacktestFormSchema`(`backtestFormSchema.ts` — 형식, 전략별 필수 칸, 수량 없는 평단가, VR 램프 교차 규칙)이고, meta 기본값 파생(`resolveBacktestOptions`)·요청 모양(`buildBacktestParams`)·공포탐욕 이력 조회는 `useBacktestForm.ts` 한 파일에 둔다(다른 곳에서 쓰지 않아 나누지 않는다). DCA 규칙 목록은 `useFieldArray`라 추가·삭제 뒤 제출한 폼이면 "규칙 0개" 오류가 다시 붙는다. 시드 전략 요청 타입(`BacktestParams`)은 생성 스펙의 `GET /api/backtest` 쿼리에서 파생한다
  - 지난 실행 오류 문구는 새 제출을 시작하거나(검증에서 막혀도) 전략을 바꾸면 숨긴다 — 결과·낡음 표시는 남긴다(`mutation.reset()`을 쓰지 않는다). 실행 버튼은 진행 중일 때만 잠그고, 빈 칸·형식 오류는 제출할 때 zod가 칸에 붙인다. VR 램프 교차 규칙(G값 상한 ≥ 초기 G, Pool 하한 ≤ 초기값, 단계 주기≠0이면 하한>0)은 등록·재설정 폼처럼 유효값(입력값 ?? 적립 모드 자동 값)으로 클라이언트가 본다 — 규칙·문구는 `poolLimitRamp.ts`(`poolLimitFloorReason`·`vrRampInvalidReason`, 등록 사유)와 `vrRampSchema.ts`(`addGMaxBelowInitialIssue`·`addPoolFloorIssues`, 재설정·백테스트 칸 오류) 한 벌이다. 예수금·보유 요건, 평단가·수량 짝, 기간 순서는 서버 400이 판정한다
  - 종료일 기본값·`max`는 확정 일봉이 있는 마지막 뉴욕 날짜(`usLastSettledDate`, 뉴욕 16:16 — api `DailyBarSettlement`와 같은 규칙)다. 그보다 늦은 종료일은 서버가 잘라 경고로 알린다
  - VR 입력 컨트롤(`RecurringModeField`·`OptionChoiceGroup`·`VrRampFields`)은 등록 폼과 공유하려고 `domains/strategy/ui/VrFieldControls.tsx`에 있다. 유형 카드(`StrategyTypeCards`)·사이클 연속(`CycleSeedSection`)·읽기 전용 상자(`ReadOnlyBox`)·라벨(`StrategyFieldLabel`)도 같은 폴더에서 함께 쓴다. 백테스트에는 직접 재개가 없어 자동 시작을 끄면 비율 칸을 감춘다(`hidePercentWhenOff`)
  - 등록 폼도 메타 `vrRampDefaults[적립 방향]`을 "자동" 값으로 쓰고 그대로 전송한다(메타에 램프표가 없으면 "자동" placeholder만 보이고 4필드는 바디에서 생략, gMax 교차 검증도 건너뛴다 — UI 고정표는 없다)
- **전송 규칙**: 램프 8필드는 미입력이면 `vr*` 파라미터를 생략해 서버(`VrRampParams.withDefaults()`)가 운영과 같은 기본값을 채운다. 초기 V도 선택(비우면 서버가 첫 거래일 종가×보유수량으로 산출)
  - 전략 유형 `enabled`는 백테스트에서 보지 않는다(비활성 전략도 실험 가능)
  - 사이클 연속(`cycleAutoStart`·`cycleReinvestPercent` 0~100%)은 INFINITE·PRIVACY에만 전송하고 기본은 자동 시작·100%(서버 생략 시 기본값과 동일). 자동 시작을 끄면 비율은 보내지 않는다
- **DCA**: 규칙 목록을 본문으로 보내야 해서 `POST /api/backtest/dca`로 따로 돈다(나머지는 `GET /api/backtest`, 응답 모양은 같다). 실행 입력은 `type: 'DCA'` 표지를 붙인 `BacktestRunParams`이고 전송 전에 표지를 뗀다
  - 전략 등록과 공유하는 조각은 두 슬라이스 밖에 둔다 — 컴포넌트(`DcaRuleList`·`DcaRuleEditor`와 그 하위 `DcaSettingsSection`·`DcaConditionsSection`·`StrategyFieldLabel`, 편집 hook `useDcaRuleEditor`)는 `domains/strategy/ui/`, 규칙 스키마·직렬화(`dcaRuleSchema`·`toDcaRuleRequest`)는 `domains/strategy/model/dcaRuleSchema.ts`. 폼 가지 스키마(`dcaFormShape`·`refineDcaForm`)는 등록 전용이라 `create-strategy/model/strategyFormSchema.ts`에 있다
  - 편집 화면은 등록처럼 폼 자리를 바꾸고 브라우저 이력 한 칸을 쌓는다(`BacktestForm`이 `useDcaRuleEditor`를 폼 값 `dcaRules`로 부른다)
  - 폼은 입력 형식과 "규칙 0개"(규칙 목록 오류)만 본다. 업무 규칙(현금 흐름 방식별 시작 자금, 규칙 개수 상한, 공포탐욕 시작일)은 서버 400이 판정하고, 칸 오류가 없는 400의 detail이 폼 안 오류(`errorMessage` = `apiInlineMsg`)로 보인다(ui-api-contract)
  - 현금 흐름(`meta.dcaCashFlowModes`)은 사용자가 고르기 전까지 `meta.dcaCashFlowModeDefault`(서버가 `cashFlowMode` 생략 시 쓰는 값)로 파생한다. 방식 설명은 meta `description`을 그대로 보인다(부족분 충전 같은 서버 규칙을 화면이 따라간다)
  - 공포탐욕 조건이 있을 때만 `GET /api/backtest/dca/coverage`(`useBacktestForm` 안의 `$api.useQuery`)로 이력 시작일을 읽어 시작일 입력의 `min`으로만 둔다. 직접 입력한 이른 날짜는 서버 400이 거부한다. 응답이 null(이력 없음)이면 공포탐욕 조건을 쓸 수 없다는 고정 안내를 규칙 목록 아래에 보인다
  - 결과는 원금 대비 수익률(`dca.principalReturnRate`)과 입금 효과를 뺀 시간가중 수익률·낙폭(`summary`)을 나란히 보이고, 건너뛴 사유(`meta.dcaSkipReasons`)·규칙별 집계를 아래에 둔다. 규칙별 집계는 서버 `ruleNumber`(요청 순번) 옆에 결과를 낸 실행 입력(`resultParams`)의 규칙을 규칙 목록과 같은 요약 문구(`formatDcaRuleWhen`·`formatDcaSizing`)로 함께 보인다. 요약 카드는 `BacktestSummaryCards`의 `backtestSummaryCard`를 함께 쓰고, 최종 자산 아래에 남은 현금(`dca.endingCash`)을 보인다
- **결과**: 마지막 실행 입력(`mutation.variables`)과 현재 입력이 다르면 결과를 지우지 않고 `isResultStale` 안내만 띄운다. `summary.cagr`는 365일 미만 구간이면 null이다. 사이클 시작 세로선은 12개를 넘으면 숨긴다(추이를 덮는다)

## 화면·카드

- **`strategy-detail`**: 주문 미리보기는 `$api.useQuery('get', '/api/trading-cycles/{id}/preview', …)`, 분할/리버스모드 배지 규칙 고정
  - 배치는 요약 카드(`SummaryCard` — 보유 평가 + 유형별 두 칸) → 다음 주문 / 전략 정보(`xl`부터 3:2) → 이력 → 전략 운영이다. 핵심 숫자는 요약 카드에, 설정값·보조 숫자는 `StrategyInfoCard`의 작은 목록에 둔다 — 같은 크기 타일로 나열하면 수익률이 분할 수와 같은 비중으로 보인다
  - 다음 주문 목록이 8건을 넘으면 방향별 건수·가격 범위와 현재가에 가까운 3건만 보이고 펼친다(`orderFolding.ts`). 펼침은 목록(접수·미접수·접수 예정)마다 따로다
  - 재개 버튼은 일시중지 안내가 있는 다음 주문 카드에, 일시중지 버튼은 "전략 운영"에 둔다(DCA는 다음 주문 카드가 없어 둘 다 "전략 운영"). 버튼이 자리를 옮기며 사라지면 그 구역 제목으로 포커스를 옮긴다(`focusIfLost.ts`)
  - 헤더 버튼은 서버 행위 판정을 따른다 — "VR 재설정"은 `RESET_VR`, DCA "수정"은 `EDIT_DCA_CONFIG`, INFINITE·PRIVACY "수정"은 `blockedActions`에 `ARCHIVED` 사유가 있을 때만 차단하고, VR에는 "수정"이 없다
  - VR은 `strategy.vr` 존재 여부로 운용 방식(적립식/거치식/인출식 + 금액), 밴드 폭, 주기, G, V, pool(현재 예수금 `vr.currentPool` — 최신 포지션 기준이라 개장 pool(`initialDeposit`)·시작 금액과 다르다), pool 상한을 표시한다. `divisionCounts.length === 0`을 PRIVACY로 단정하지 않는다
  - `isScheduledStart(strategy)`가 true면 상태 배지 그룹에 "N월 N일 시작예정" 배지(`--info`/`--info-bg` 토큰)를 추가한다
  - 주문 내역의 기본 조건은 상태 `FILLED`가 아니라 "체결(부분 포함)"(서버 `hasFill=true`)이다. 이유: 상태로 거르면 부분 체결과 일부 체결 뒤 취소(`CANCELLED`)가 빠져 체결이 없던 날로 보인다. 체결 수량은 장 마감 뒤 리포트가 기록하므로, 체결을 보는 조건에서 거래일이 지나지 않은 접수 주문(`status=PLACED`)이 있으면 마감 후 표시된다고 안내한다
  - 주문 내역의 방향·유형·상태 Select는 모바일에서 방향·유형 2열과 상태 전체 폭 두 줄, PC에서 한 행으로 배치해 가로 넘침을 만들지 않는다
  - 필터는 기간 조회 결과에 AND 조건으로 적용한 뒤 서버가 걸러 "더 보기"로 잇고, 원본 주문 없음과 필터 결과 없음을 서로 다른 빈 상태로 표시한다
- **`strategy-card`**: 네 유형이 `StrategyCardShell`(링크·상태 띠·공통 배지·모바일/PC 배치)을 함께 쓰고 유형별 내용만 칸으로 넘긴다. PC 하단 정보 행의 내용은 모바일에서 배지 행에 둔다
  - VR은 분할 배지 대신 compact `V $3,000.00` 형식의 배지를 표시한다. 리버스모드 배지는 모바일·PC 둘 다 표시한다
  - 왼쪽 변은 일시중지일 때만 회색(`--muted-foreground`)이다. 이유: 운영중에 표시하면 주문 테두리와 색 의미가 겹친다. 일시중지면 배지 행에 meta 라벨(`strategyStatuses`) 배지를 함께 둔다
  - 위/오른쪽/아래 변은 운영중일 때만 서버 `warnings` 코드로 표시한다. 클라이언트는 판정하지 않고 코드→색·라벨만 매핑한다(`domains/strategy/order/model/signal.ts`의 `WARNING_TONE_RULES`·`topOrderWarning`, 위에서부터 우선순위): `LEDGER_SHORTFALL`(빨강) > `ACCOUNT_CASH_PARTIAL`(주황) > `ACCOUNT_CASH_SHORTFALL`(빨강) > `HOLDINGS_SHORTFALL`(빨강) > `BUY_UNPLACED`·`SELL_UNPLACED`(주황). 해당 코드가 없고 오늘 접수된 주문이 있으면 녹색이다
  - 색만으로 전달하지 않는다 — 빨강·주황은 배지 텍스트를 배지 행에(라벨은 메타 `orderPreviewWarningCodes`, 배지가 한 줄 고정이라 금액은 넣지 않고 상세 배너에서 서버 detail 그대로 보여준다), 녹색은 `sr-only` 텍스트("오늘 주문 접수됨")를 함께 둔다
  - `isScheduledStart(strategy)`면 배지 행(모바일 1행·PC 배지 row)에 "N월 N일 시작예정" 배지를 추가한다 — `AccountCard`의 compact 배지 행에는 넣지 않는다(혼잡 방지)
- **`strategy-card`·`strategy-detail` DCA 분기**: 래퍼에서 훅 호출 전에 `strategy.type === 'DCA'`만으로 분기한다(`&& dca` 아님)
  - 전략 상세 페이지는 DCA면 SSR 미리보기 프리페치를 건너뛴다(목록 페이지의 계좌 배치 미리보기는 DCA도 포함한다 — 서버 `TradingPreviewService` 기준)
  - DCA 상세는 원장 예수금(`ledgerDeposit`)과 원장 기준 `currentHoldings`·`avgPrice`(계좌 전체 값 아님), 규칙 카드(전체 폭, 전략 정보 카드는 없다), 규칙 열이 있는 페이지네이션된 `dca-executions` 이력을 보여준다
- **다음 주문 카드 휴장 표시**: 서버 `marketClosedToday`가 기준이다. true면 `tradeDate`(그다음 개장 거래일) 기준 예상 주문을 "휴장" 배지·거래일 부제·점선 테두리로 구분한다(주의 문구는 두지 않는다 — 사용자 결정)
  - `useTodayMarketStatus` 배너와 `MARKET_CLOSED` 문구는 필드가 없는 구서버·개장일을 못 찾은 폴백용이다
