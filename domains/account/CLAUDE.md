# domains/account — 증권사 계좌

- **목록 캐시**: `accountNo`는 8자리만. 계좌 목록은 `GET /api/accounts`(`useAccountsQuery()`가 모의계좌를 뒤로 정렬) 캐시가 SSOT다.
  - 생성·수정·삭제·자격증명 mutation(`meta.invalidate:false`)은 `{items}` 목록 캐시가 있으면 직접 반영하고, 없으면 목록 전체 조회를 await한다(`synchronizeListQueries` — 비워 두면 Router Cache의 옛 RSC payload가 hydrate된다).
  - 단건 `GET /api/accounts/{id}`는 생성·수정 시 직접 쓰고, 삭제 시 단건과 그 계좌 아래 조회(`/api/accounts/{accountId}/…`)를 지운 뒤 전략·통계·일별 체결을 다시 받는다(기다린다).
  - 등록·자격증명 실패는 폼이 인라인으로 보여 `silent`다.
  - account-cache E2E(`e2e/support/account-cache-lock.ts`)는 고정 개발 USER UUID를 key로 OS temp directory에 cross-process lock을 건다 — 계좌 캐시 회귀 스펙이 다른 실행과 동시에 계좌를 바꾸지 않게 한다.
- **create-account**: TOSS/MERITZ는 4단계 `BrokerStep` → `ApiStep` → `AccountInfoStep` → `ConfirmStep`. MOCK(모의계좌)은 `CreateAccountStepper`가 3단계로 줄인다(API 키·계좌번호 단계를 건너뛴다).
  - 폼 모양(스키마·빈 값·요청 바디)은 `createAccountForm.ts`, 화면 조립은 `CreateAccountStepper`가 맡는다. 증권사별 키 이름은 `model/brokerCredentials.ts`, 계좌번호 형식은 `model/accountNo.ts` 하나뿐이다.
  - `CreateAccountStepper`는 폼 하나, 단계 번호, 연결 테스트 mutation을 갖는다. 연결 테스트 성공은 단계를 오가도 남고, 키나 증권사를 바꾸면 지운다. 단계가 바뀌면 새 단계 제목(`StepHeading`)으로 포커스를 옮긴다. "다음"은 `form.trigger([그 단계 칸])`가 통과해야 넘어가고 버튼을 막지 않는다. Api 단계는 연결 테스트 성공도 요구한다(없으면 `root.connection` 안내).
  - 요청 바디는 `toAccountRequest`가 만든다(MOCK은 `{ nickname, broker }`, MERITZ는 accountNo 생략). `useCreateAccountMutation`을 감싼 어댑터가 캐시 동기화 뒤 `/accounts/{id}`로 이동한다. `<form>`이 없어 Enter로 제출되지 않는다.
- **비밀 키 입력칸은 `shared/ui/SecretInput`**: 등록과 키 재등록, 텔레그램 봇 토큰이 함께 쓴다(`autoComplete="new-password"` — 비밀번호 칸의 `off`는 브라우저가 무시한다).
- **edit-account**: `EditAccountForm`은 `accountId`만 받아 단건 캐시(`GET /api/accounts/{id}`, 페이지가 hydrate)를 읽는다 — 키를 재등록하면 만료일 안내가 바로 바뀐다. 폼이 수정·삭제 성공 토스트와 라우팅을 맡는다. 삭제 성공 뒤 hook이 전략·통계·주문·거래를 다시 받은 다음(기다린다) `/accounts`로 이동한다. MOCK 외 broker는 API 키 재등록 섹션(`PUT /api/accounts/{id}/credentials`, `useUpdateCredentialsMutation`)을 갖고, 계좌번호가 없는 MERITZ는 계좌번호 행을 숨긴다.
