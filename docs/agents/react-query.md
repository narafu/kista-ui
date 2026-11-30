## TypeScript / React Query

- **서버 상태를 `useState`에 복사하지 않는다 — React Query가 서버 상태의 SSOT.** 예외 없이 적용한다.
  - 이유: 복사본은 등록·수정 후 자동 반영이 안 되고 화면 간 캐시가 어긋난다.
  - 위반 패턴: Server Component가 넘긴 prop을 `useState(prop)`로 받아 로컬에서 관리, api 함수를 `useEffect`에서 직접 호출해 `useState`/`useReducer`에 담기(cascading select 포함), me 조회(`/api/auth/me`) 값을 prop으로 받아 `useState`로 미러링.
  - `entities/{domain}`에 `hooks/` 디렉토리가 없으면 그 도메인의 소비처가 이 패턴일 가능성이 높다는 신호다(`ls entities/{domain}`로 먼저 확인).
- **낙관적 업데이트는 컴포넌트가 아니라 mutation 훅의 `onMutate`/`onError`에 캡슐화한다**: 롤백은 실패한 필드만 "현재" 캐시에 되돌린다.
  - 이유: 전체 스냅샷을 복원하면 같은 화면에서 동시에 성공한 다른 mutation의 값을 덮어쓰는 레이스가 생긴다(`useUpdateNotificationPrefMutation` 참고).
- **userId처럼 매개변수화된 조회를 공용 키+`select` 필터로 캐싱할 때는(중복 조회 방지) 선택 변경 시점에 명시적 `refetch()`를 챙긴다**: `enabled`만으론 이미 활성화된 키의 에러 상태가 저절로 재시도되지 않는다.
- **오류 화면은 `isError && !data`일 때만 띄운다.** `DataList`를 쓰는 목록은 이 값을 `isError`로 넘기면 `DataList`가 그린다.
  - 이유: React Query는 데이터가 있는 상태에서 재조회가 실패해도 `isError=true`이고 `data`는 남는다. `isError`만 보면 멀쩡한 데이터를 버리고 `SectionError`를 띄운다.
  - RQ 5.101의 `isLoadingError`도 같은 뜻이지만 훅 mock이 `{ data, isError }`만 반환하므로 `isError && !data`로 쓴다.
  - `data: x = []`처럼 기본값을 채우면 "아직 못 받음"과 "빈 목록"을 구분할 수 없다. 원본 `data`를 남겨 두고 파생한다(`useMemo(() => data ?? [], [data])`, 훅 deps에 들어가지 않으면 `data ?? []`로 충분하다).
  - 위젯이 기본값이 채워진 배열과 `isError` prop만 받으면 위젯 안에서는 판정할 수 없다. `data` 유무를 아는 훅이나 호출부에서 계산해 넘긴다(`useFinanceFlowData` 참고).
  - 예외: 금액 계산처럼 이전 값을 쓰면 위험한 곳은 재조회가 실패해도 "확인 불가"로 둔다.
- **무한 쿼리는 "더 보기" 실패도 `isError`가 된다**: 목록 오류는 `isError && !data`로 막고, 다음 페이지 실패는 `isFetchNextPageError`로 목록 아래에 따로 안내한다(`useCursorInfiniteQuery`).
  - RQ의 `isFetchNextPageError`는 포커스·무효화 같은 다른 재조회가 일어나면 꺼진다. 그래서 공용 `useCursorInfiniteQuery`(`@shared/lib/query`)는 "더 보기" 결과를 직접 기록해 다음 시도나 조회 조건 변경 전까지 안내를 유지한다.
- `Promise.all`의 독립 호출은 fail-fast 방지를 위해 각 항목에 `.catch(() => null)`을 붙인다
