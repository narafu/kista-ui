# features/ — 사용자 시나리오

사용자의 단일 액션을 구현하는 레이어. feature 슬라이스끼리 cross-import 금지 — 두 feature를 조합해야 하면 `widgets/`에서 처리한다(일반 계층 규칙은 `architecture.md`). 슬라이스 목록은 `find features -maxdepth 2 -type d`로 확인한다.

- **가계부(finance)**: `docs/agents/finance.md` 필수 Read — 관련: `features/finance/*`, `features/asset/save-asset`, `useShareFinanceTransactionMutation`
- **전략·DCA·브로커 분기**: `docs/agents/strategy.md` 필수 Read — 관련: `strategy/create-strategy`, `StrategyFormPage`, `StrategyForm`(DCA는 `sections/DcaSection`), `BrokerStep`, `backtest/run-backtest`

## 주요 슬라이스 quirk

- **`create-account`**: TOSS/MERITZ는 4-step 플로우 `BrokerStep` → `ApiStep` → `AccountInfoStep` → `ConfirmStep`. MOCK(모의계좌) 선택 시 `CreateAccountStepper`가 3-step으로 축약(`BrokerStep` → `AccountInfoStep`(별칭 전용) → `ConfirmStep`) — API 키·계좌번호 스텝을 건너뜀
- **`create-account` 폼**: `CreateAccountStepper`가 `useAppForm` 하나(스키마는 broker를 보는 `superRefine` 하나)와 단계 번호 `useState`만 갖는다. 단계 "다음"은 `form.trigger([그 단계 칸])`가 통과해야 넘어가고 버튼을 막지 않는다. Api 단계는 연결 테스트 성공도 요구한다(없으면 `root.connection` 안내). 요청 바디는 스테퍼의 `toPayload`가 만들고(MOCK은 `{ nickname, broker }`, MERITZ는 accountNo 생략), `useCreateAccountMutation`을 감싼 어댑터가 캐시 동기화 뒤 `/accounts/{id}`로 이동한다. `<form>`이 없어 Enter로 제출되지 않는다
- **`edit-account`**: `EditAccountForm`이 수정/삭제 성공 toast와 라우팅을 담당한다. 삭제 성공 후 hook이 전략·통계·주문·거래를 다시 받은 다음(기다린다) `/accounts`로 이동한다. MOCK 외 broker는 API 키 재등록 섹션(`PUT /api/accounts/{id}/credentials`, `useUpdateCredentialsMutation`)을 갖고, 계좌번호가 없는 MERITZ는 계좌번호 행을 숨긴다
- **`auth/reapply`**: 단일 프록시로 `/api/auth/approval-requests`를 POST한 뒤 `refreshSession()`으로 AT를 갱신한다(`entities/user/api`)
- **`settings/telegram-connect`**: pending/settings 페이지에서 컴포넌트 공유
- **`admin/settings`**: 전체 런타임 설정을 `useAppForm`(`values: 서버값` + `keepDirtyValues`)으로 편집한다 — 서버값이 바뀌면 편집한 필드만 보존하고 나머지는 새 서버값을 따른다.
  - 저장 전 검증: 전략 필드와 ETF 벤치마크의 빈 허용값, 기본값 포함 여부, 고정 필드 단일값과 VR 고정 `HOLD` 정책. 변경 취소는 마지막 서버 상태로 복원한다. 증권사 토글은 모의계좌를 맨 뒤에 둔다.
  - 전략별 필드는 "전략 생성"의 각 전략 토글 아래(`StrategyBlock`)에 둔다. 꺼진 전략은 값 요약 한 줄로 접되 켜기 전에 미리 맞출 수 있게 펼칠 수 있고, 토글하면 수동 펼침을 되돌리며, 저장 시도 후 그 전략에 오류가 있으면 강제로 펼친다(보이지 않는 오류로 저장만 막히지 않게). 끈 전략의 값은 그대로 저장된다.
  - 저장 후 runtime config와, 승인 비활성화 시 admin users/stats refetch를 entity mutation의 hook-level success effect로 주입한다. 모든 effect를 await하므로 완료 전까지 pending을 유지하고, refetch 오류는 mutation error lifecycle로 전달한다. per-call `mutate(..., { onSuccess })`에는 async 필수 효과를 두지 않는다.
  - 자산 등록 폼 추천 목록은 이 폼이 아니라 유저별 설정이다(`finance/manage-strategy-suggestions` 참고). 종목·ETF 후보와 허용 검증은 메타(전략별 `availableTickers`·`etfBenchmarkSymbols`)를 따르고, 목록 밖 값은 추가 시점에 거절한다 — UI에 종목 목록을 하드코딩하지 않는다.
