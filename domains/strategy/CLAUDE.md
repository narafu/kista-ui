# domains/strategy — 전략·주문·체결

전략 폼·DCA·VR·백테스트·전략 화면 규칙은 `docs/agents/strategy.md`를 먼저 Read한다(자동 로드 아님).

- **strategy**: 단건은 `GET /api/trading-cycles/{id}`다(목록에서 찾지 않는다).
  - 저장·상태 변경·삭제·보관 hook은 `meta.invalidate:false`로 단건·목록(전체·계좌별) 캐시를 직접 고친다. 전역 규칙을 쓰면 등록이 `/api/accounts` 전체, 곧 입력 중인 폼의 시드 미리보기까지 다시 받는다.
  - 보관 포함 목록은 다시 받고, 종속 조회(주문 미리보기·주문·사이클 이력·DCA 실행 이력·포트폴리오·원장 합산·일별 체결·통계)를 다시 받은 뒤(기다린다) 호출부 `onSuccess`가 돈다.
  - 검증(`useStrategyValidationQuery`)은 POST 키라 전역·체결 무효화에 닿지 않는다.
- **order**: 주문 취소는 소비처 인라인 `$api.useMutation`이다. 개별은 `meta.invalidates`로 미리보기, 전체(`DELETE …/execute`)는 `invalidate:false` + 미리보기만 다시 받는다(`/api/trading-cycles` 전체를 휩쓸지 않게). 계좌 상세 page는 배치 미리보기를 `seedOrderPreviews`로 전략별 미리보기 키에 심는다.
- **trade/providers**: `TradeNotificationProvider`는 SSE `/api/trades/stream` 구독용이다. 다른 도메인 캐시 무효화는 `onTrade`·`onResync` 콜백으로 주입받는다(`screens/shell/layout/TradeNotificationBridge`, 이유는 `ui.md` "캐시·체결 갱신").
  - 화면이 30초 넘게 가려지면 닫고(잠깐의 창 전환은 유지) 다시 보이면 연다.
  - 끊기면 1초부터 두 배씩 30초까지 늘려 다시 연결한다(열린 연결이 10초 버텨야 간격을 되돌린다). 다시 열려 1초 버티면(첫 연결 제외) `onResync`로 체결 의존 조회를 한 번 다시 받는다 — 끊긴 동안의 이벤트를 따로 받지 않는다.
  - `replaced`(같은 사용자의 연결이 상한을 넘어 서버가 밀어냄)면 30초 뒤에 다시 연결한다 — 바로 붙으면 화면끼리 서로 밀어낸다. 그 전에 다시 보이면 바로 연결한다.
  - `auth-error`면 `refreshSession()`으로 갱신해 바로 다시 연결한다. 갱신 결과를 모르면(`unavailable`) 위 간격으로 다시 시도하고, 갱신이 거절되거나, 갱신한 연결이 안정되기 전에 또 `auth-error`거나, 상태·역할이 바뀌었으면(`TOKEN_STALE_ROLE` — 갱신과 화면 새로고침을 `fetchWithSession`에 맡긴다) 멈췄다가 다시 보일 때 한 번 더 시도한다.
- **cycle-history**: 계좌·전략 양쪽에서 쓴다. 예수금은 전략 유형과 무관하게 서버 원장 값을 그대로 보인다 — DCA의 원장 전환 전 행은 0으로 온다.
