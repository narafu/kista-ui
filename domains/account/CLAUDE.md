# domains/account — 증권사 계좌

- **목록 캐시**: `accountNo`는 8자리만. 계좌 목록은 `GET /api/accounts`(`useAccountsQuery()`가 모의계좌를 뒤로 정렬) 캐시가 SSOT다.
  - 생성·수정·삭제·자격증명 mutation(`meta.invalidate:false`)은 `{items}` 목록 캐시가 있으면 직접 반영하고, 없으면 목록 전체 조회를 await한다(`synchronizeListQueries` — 비워 두면 Router Cache의 옛 RSC payload가 hydrate된다).
  - 단건 `GET /api/accounts/{id}`는 생성·수정 시 직접 쓰고, 삭제 시 단건과 그 계좌 아래 조회(`/api/accounts/{accountId}/…`)를 지운 뒤 전략·통계·일별 체결을 다시 받는다(기다린다).
  - 등록·자격증명 실패는 폼이 인라인으로 보여 `silent`다.
  - account-cache E2E(`e2e/support/account-cache-lock.ts`)는 고정 개발 USER UUID를 key로 OS temp directory에 cross-process lock을 건다 — 계좌 캐시 회귀 스펙이 다른 실행과 동시에 계좌를 바꾸지 않게 한다.
- **create-account**: TOSS/MERITZ는 4단계 `BrokerStep` → `ApiStep` → `AccountInfoStep` → `ConfirmStep`. MOCK(모의계좌)은 `CreateAccountStepper`가 3단계로 줄인다(API 키·계좌번호 단계를 건너뛴다).
  - `CreateAccountStepper`는 `useAppForm` 하나(broker를 보는 `superRefine` 하나)와 단계 번호 `useState`만 갖는다. "다음"은 `form.trigger([그 단계 칸])`가 통과해야 넘어가고 버튼을 막지 않는다. Api 단계는 연결 테스트 성공도 요구한다(없으면 `root.connection` 안내).
  - 요청 바디는 `toPayload`가 만든다(MOCK은 `{ nickname, broker }`, MERITZ는 accountNo 생략). `useCreateAccountMutation`을 감싼 어댑터가 캐시 동기화 뒤 `/accounts/{id}`로 이동한다. `<form>`이 없어 Enter로 제출되지 않는다.
- **edit-account**: `EditAccountForm`이 수정·삭제 성공 토스트와 라우팅을 맡는다. 삭제 성공 뒤 hook이 전략·통계·주문·거래를 다시 받은 다음(기다린다) `/accounts`로 이동한다. MOCK 외 broker는 API 키 재등록 섹션(`PUT /api/accounts/{id}/credentials`, `useUpdateCredentialsMutation`)을 갖고, 계좌번호가 없는 MERITZ는 계좌번호 행을 숨긴다.
