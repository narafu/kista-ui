# domains/finance/manage-strategy-suggestions

- **`finance/manage-strategy-suggestions`**: 자산 등록 폼 추천 목록 — 유저별 설정(`user_settings.strategy_suggestions`, `PUT /api/settings/strategy-suggestions`)이라 ADMIN 게이트 없이 모든 로그인 유저에게 노출된다. `/finance` 설정 탭(계좌관리 아래) 위치는 유지 — 자산 등록 폼 전용 값이라 일반 계정 설정(`/settings`)보다 finance 도메인에 두는 게 자연스럽다는 판단. 값은 `$api.useQuery('get', '/api/auth/me')`의 `data.strategySuggestions`, 저장은 `$api.useMutation('put', '/api/settings/strategy-suggestions')`가 `{suggestions}`만 PUT한다(엔드포인트가 이 필드 하나만 받는 부분 갱신). `SuggestionListEditor`(`domains/finance/ui`) 조작마다 즉시 반영하는 UX는 유지
- **삭제는 확인 없이 저장하고 토스트로 되돌린다**: 서버에 항목 복구 API가 없고 목록 통째 저장(PUT)뿐이라, 실행 취소는 지울 때의 목록이 아니라 지금 캐시의 목록에 그 값을 원래 자리에 끼워 저장한다 — 그 사이의 다른 변경을 덮지 않는다. 저장은 앞선 저장이 끝난 뒤 한 건씩 돈다(`update`)
