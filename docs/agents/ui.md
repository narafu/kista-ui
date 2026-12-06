## 화면 공통 규칙 — 카피·접근성·서버 상태

도구(lint·프리미티브·전역 처리)가 잡지 못하는 것만 적는다. 실제로 발견된 드리프트만 규칙화한다 — 새 규칙은 실제 사례를 근거로 남긴다.

### 카피(한국어 UI 문구)

- **종결 패턴은 역할별로 고정한다**: 전체 합니다체로 통일하고 해요체("~해요", "~드려요")는 쓰지 않는다.
  - 카드·리스트·토글 항목의 짧은 설명은 명사구로 끝내고 마침표를 붙이지 않는다(예: "매매 체결 결과 알림").
  - 섹션 부제·다이얼로그 설명·경고문 같은 완전한 문장은 "~습니다."로 끝내고 마침표를 붙인다.
  - 화면 안에 내용 대신 표시되는 에러·빈 상태 문구(`SectionError`·`EmptyState` message, 차트 자리의 "~불러오지 못했습니다"·"표시할 ~가 없습니다")도 완전한 문장이라 마침표를 붙인다 — 같은 화면의 빈 상태 문구와 섞여 보이지 않게 맞춘다.
  - 사용자에게 행동을 요청·안내하는 문장은 UI 관행대로 "~하세요."/"~해주세요."를 쓰되 역할로 나눈다. 입력 안내·검증 오류·다음 행동 안내는 "~하세요."(예: "별칭을 입력하세요."), 시스템 실패 뒤 재시도·재확인 요청은 "~해주세요."(예: "잠시 후 다시 시도해주세요.").
- **토스트**: 호출부 인라인 토스트는 한 문장이면 마침표를 붙이지 않고(예: `'계좌를 추가했습니다'`), 두 문장 이상일 때만 문장마다 붙인다(예: `'복사에 실패했습니다. 코드를 직접 선택해 복사해주세요.'`).
  - 성공 토스트는 능동 "~했습니다"에 마침표 없이 쓴다(`successMessage` 포함). `$api` mutation의 실패 토스트 문구는 전역 `MutationCache`가 서버 `detail`로 띄운다.
- **같은 사실을 두 곳 이상에서 설명할 때 열거 방식을 맞춘다**: 쉼표 나열과 가운뎃점(·) 나열을 같은 대상에 섞지 않고 항목 구성(개수·단어)도 일치시킨다 — 다이얼로그 설명과 보조 캡션이 같은 삭제 대상을 다르게 나열한 적이 있다(`DeleteAccountButton.tsx`).
- **같은 개념·행위는 한 플로우 안에서 하나의 용어로 통일한다**: "등록/추가", "재요청/재신청" 같은 동의어가 한 폼의 트리거 버튼·다이얼로그 제목·성공 토스트에서 다르게 쓰이기 쉽다 — 폼을 만들거나 고칠 때 세 곳의 동사가 일치하는지 확인한다.
  - 코드에 "의도적으로 다름" 주석이 있으면 통일하지 않고, 그 경계 안의 진짜 자기모순(관리자 화면 안에서 자기 버튼과 다른 단어)만 고친다. 새 분리가 필요하면 이유를 주석으로 남긴다.
- **새 카피를 쓰기 전에 기존 문구를 grep한다**(`git grep -n "<키워드>" -- '*.tsx'`): 같은 개념의 문구가 있으면 재사용한다. 좁은 화면·도메인 단위로만 비교하면 역할이 다른 정당한 차이를 "불일치"로 오판하기 쉬우니 앱 전역 grep으로 실제 다수 패턴을 확인한 뒤 고친다.
- **nav/메뉴 라벨과 `PageHeader` eyebrow는 전부 한글로 쓴다**: 영문 라벨(예: "Overview", "Dashboard")이 섞여 들어가면 바로 한글화한다.
- **개별 자산 단위는 앱 공통 용어 "종목"을 쓴다**: "보유 종목" — "보유 자산"은 가계부 "자산"과 혼동돼 기각.
- **`PageHeader` eyebrow·제목은 화면 위치로 정한다**:
  - 사이드바 메뉴 화면은 eyebrow를 사이드바 라벨 그대로(링크 없음) 쓰고, 제목은 그 화면이 보여주는 내용으로 쓴다(탭이 있으면 탭 라벨과 똑같이 — "가계부 / 자산", "통계 / 성과"). 제목만으로 뜻이 모호하면(대시보드 "개요", 가계부 탭들) 섹션 이름을 쓴다.
  - 하위 화면은 eyebrow를 `eyebrowHref`가 있는 `← 상위 화면 제목` 링크로 쓴다(예: 계좌 상세 "← 계좌 목록", 계좌 수정 "← {계좌 별칭}"). 관리자 영역은 사이드바 화면에 eyebrow를 두지 않고(제목 = 사이드바 라벨) 하위 화면 규칙만 같다(승인 대기 "← 개요").
  - 브라우저 탭 제목은 `제목 | KISTA`이다(접미사·중첩 layout `{ default, template: TITLE_TEMPLATE }` 규칙은 `eslint.config.mjs`가 강제).
  - 제목이 사용자 데이터인 상세 화면(계좌 상세 = 계좌 별칭, 전략 상세 = 티커)은 탭 제목 때문에 `generateMetadata`에서 다시 조회하지 않고 "계좌 상세"·"전략 상세" 같은 일반 명칭을 쓴다. 등록·복제를 한 화면이 겸하면 탭 제목은 기본 동작("예산 추가", "자산 기록 등록")으로 둔다.
- **말줄임표는 `…`(U+2026) 한 글자로 쓴다**: 마침표 세 개(`...`)를 섞지 않는다. 진행 중 라벨이 공용 기본값(`FormActions`는 `{label} 중…`, `ConfirmDialog`는 `{confirmLabel} 중…`)과 같으면 `pendingLabel`을 넘기지 않는다 — 같은 값을 따로 넘기면 두 표기가 섞인다.
- **값이 없을 때(null·미조회) 자리 표기는 하이픈 "-" 하나로 통일한다**: 긴 줄표 "—"를 섞지 않는다. 새 자리도 앱 전역 표기(`AccountSummaryCard`, `fmtSignedPercent`류 포맷터, 표 셀)를 따른다.

### 접근성

`eslint-plugin-jsx-a11y` strict가 lint에 걸려 있다. 화면 단위 회귀는 `npm run a11y-check`(axe·포커스 링·다이얼로그, `scripts/a11y-check/README.md`)로 확인한다. 아래는 lint로 잡히지 않는 규칙이다.

- **아이콘만 있는 버튼·링크, `SelectTrigger`에는 `aria-label`을 단다**: `role="combobox"`는 안의 텍스트(선택값)로 이름이 계산되지 않는다.
- **색 토큰 대비는 실제로 놓이는 배경 기준으로 4.5:1을 맞춘다**: 흰 배경만 확인하면 `bg-*-bg` 배지(예: `bg-pos-bg text-pos`)나 `bg-muted` 위에서 깨진다. 토큰을 바꿀 때 해당 `*-bg` 조합까지 계산한다.
  - 포커스 링(`--ring`)은 배경 대비 3:1 이상이다. 텍스트 링크 hover는 `hover:underline`을 쓴다.
  - 텍스트에 `opacity-*`·`/40` 같은 투명도나 `hover:opacity-*`를 걸면 대비가 떨어진다. 비활성 상태가 아니면 쓰지 않는다.
  - 이전 값을 보여주는 동안(placeholderData)도 비활성이 아니다 — 값 영역은 흐리지 않고 aria-busy만 걸며, 제목 옆에 `RefreshingStatus`(`@shared/ui/RefreshingStatus`, "갱신 중")를 둔다(가계부 집계·성과 차트·DCA 실행 이력).
- **`DataList` 밖의 가로 스크롤 표 컨테이너는 `role="region"` + `aria-label` + `tabIndex={0}`**: 키보드로 스크롤할 수 있어야 한다(`DataList`는 스스로 한다). lint의 `no-noninteractive-tabindex`는 `region`을 허용하도록 설정돼 있다.
- **차트에는 이름을 준다**: recharts 3의 `accessibilityLayer`(기본 켜짐)가 svg를 탭 순서에 넣는데, 이름이 없으면 이름 없는 포커스 지점이 된다. `ChartFrame`은 `title`이 필수 prop이고 svg `title`과 `figure`의 `aria-label`에 같이 쓴다.
- **가린 금액**: `Amount`는 ● 글자를 `aria-hidden`으로 숨기고 sr 전용 문구("금액 보기" 버튼 이름, 버튼이 없으면 "숨긴 금액")를 둔다.
- **모달을 여는 트리거에 `disabled`를 걸지 않는다**: 트랜지션 대기 중 `disabled`가 되면 포커스가 body로 빠져, 모달을 닫은 뒤 트리거로 돌아오지 못한다.
  - 공용 `Button`은 `disabled` + `focusableWhenDisabled`를 쓴다 — Base UI가 native `disabled` 대신 `aria-disabled`를 걸고 클릭·키 입력을 막는다(`NewStrategyButton`). 흐림은 공용 버튼 variant에 내장돼 따로 붙이지 않는다.
  - 확인 다이얼로그(`ConfirmDialog`)의 열기 버튼은 `trigger` prop에 `<button aria-disabled={처리중} onClick={blockTriggerWhile(처리중)}>`로 넘긴다 — Base UI 트리거로 그려져 포커스 복귀와 `aria-haspopup`·`aria-expanded`를 얻고, `onClick`이 열기 핸들러를 막는다(`shared/ui/blockTriggerWhile`, `ChangeRoleButton`).
- **heading 레벨을 건너뛰지 않는다**: 페이지 `h1`(`PageHeader`) 바로 아래 섹션 제목은 `h2`다. 섹션 제목은 `SectionTitle`(h2)이다.
- **페이지 최상위에 `<main>` 랜드마크가 하나 있어야 한다**: `(main)`/`(admin)` 레이아웃 밖의 화면(`(auth)`, `/pending`, `/rejected`)은 각 layout이 `<main>`으로 감싼다.
- **체크박스·라디오는 raw `<input>` 대신 `@/components/ui/checkbox`·`radio-group`을 쓴다**: 미체크 테두리(`border-muted-foreground`, 3:1 이상)·포커스 링·비활성(`data-disabled:`)·indeterminate(`indeterminate` prop, Minus 아이콘)가 컴포넌트에 들어 있고, `after:` 히트 영역(약 40×32px)이 내장돼 따로 label로 감싸 터치 영역을 넓히지 않는다.
  - 텍스트 없는 label로 감싸지 않는다 — Base UI는 감싼 `<label>`을 찾아 `aria-labelledby`로 연결해 `aria-label`을 덮는다.
  - 보이는 텍스트 label로 감쌌는데 이름에 맥락을 더해야 하면 명시 `aria-labelledby`를 준다(`ErrorLogsSectionClient` 전체 선택).

### 폼

- **폼은 `useAppForm`·`FormField`로 만든다**: 폼의 판정 기준은 입력값을 검증해 mutation 하나로 제출하는 것이다. 확인 단계·검증할 입력이 없는 실행·제어 편집기는 폼이 아니다.
- **제출 버튼은 진행 중·잠금(`locked`)일 때만 비활성이다**: 빈 필수 값·형식 오류로 비활성화하지 않는다 — 제출하면 zod가 필드에 오류를 붙이고 첫 오류 필드로 포커스가 간다. 잠금이면 이유 문장을 폼에 보인다.
- **필수는 `FormField`의 `required`(`*`)로만 표기한다**: 선택 필드에는 표기를 두지 않고 라벨에 "(선택)"·"(필수)"를 쓰지 않는다.

### 서버 상태(React Query)

- **서버 상태를 `useState`에 복사하지 않는다 — React Query가 서버 상태의 SSOT.** 예외 없이 적용한다.
  - 이유: 복사본은 등록·수정 후 자동 반영이 안 되고 화면 간 캐시가 어긋난다.
  - 위반 패턴: Server Component가 넘긴 prop을 `useState(prop)`로 받아 로컬에서 관리, api 함수를 `useEffect`에서 직접 호출해 `useState`/`useReducer`에 담기(cascading select 포함), me 조회(`/api/auth/me`) 값을 prop으로 받아 `useState`로 미러링.
- **`$api` mutation 호출부에 `onError`를 넣지 않는다**: 실패 토스트는 전역 `MutationCache`가 띄워서 호출부 `onError`가 토스트를 띄우면 두 번 뜬다. 성공 토스트·이동은 `mutate(vars, { onSuccess })`에 둔다.
- **낙관적 업데이트는 컴포넌트가 아니라 mutation 훅의 `onMutate`/`onError`에 캡슐화한다**: 롤백은 실패한 필드만 "현재" 캐시에 되돌린다.
  - 이유: 전체 스냅샷을 복원하면 같은 화면에서 동시에 성공한 다른 mutation의 값을 덮어쓰는 레이스가 생긴다(`useUpdateNotificationPrefMutation` 참고).
- **userId처럼 매개변수화된 조회를 공용 키+`select` 필터로 캐싱할 때는(중복 조회 방지) 선택 변경 시점에 명시적 `refetch()`를 챙긴다**: `enabled`만으론 이미 활성화된 키의 에러 상태가 저절로 재시도되지 않는다.
- **로딩·실패·빈 상태는 `AsyncSection`·`DataList`로 그린다.** `AsyncSection`은 `data`를 받아 "보여 줄 데이터가 없는 실패"만 실패로 그린다. `DataList`의 `isError`는 호출부나 훅이 `isError && !data`로 계산해 넘긴다.
  - 이유: React Query는 데이터가 있는 상태에서 재조회가 실패해도 `isError=true`이고 `data`는 남는다. `isError`만 보면 멀쩡한 데이터를 버리고 `SectionError`를 띄운다.
  - `data: x = []`처럼 기본값을 채우면 "아직 못 받음"과 "빈 목록"을 구분할 수 없다. 원본 `data`를 남겨 두고 파생한다(`data ?? []`).
  - 예외: 금액 계산처럼 이전 값을 쓰면 위험한 곳은 재조회가 실패해도 "확인 불가"로 둔다.
- **무한 쿼리는 "더 보기" 실패도 `isError`가 된다**: 목록 오류는 `isError && !data`로 막고, 다음 페이지 실패는 공용 `useCursorInfiniteQuery`(`@shared/lib/query`)가 기록해 목록 아래에 따로 안내한다(RQ의 `isFetchNextPageError`는 다른 재조회가 일어나면 꺼져서 직접 기록한다).
- `Promise.all`의 독립 호출은 fail-fast 방지를 위해 각 항목에 `.catch(() => null)`을 붙인다
