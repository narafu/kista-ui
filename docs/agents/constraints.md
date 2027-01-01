## 작업 방식

- `/code-review` effort level은 diff 규모에 맞춰 고른다: 파일 10개·수백 줄 이하면 `medium`으로 충분. `high`(8앵글 병렬 파인더 + 검증) 이상은 인증/토큰/쿠키 흐름 등 보안·세션 민감 변경이 섞였거나 diff가 큰(수십 개 파일) 경우로 아낀다 — `high`는 파인더·검증 서브에이전트가 각자 콜드 스타트로 diff와 관련 파일을 중복해서 다시 읽어 토큰 비용이 크다.

## Git 규칙

- author 확인: `narafu <narafu@kakao.com>`
- 커밋 메시지는 한글로 작성한다.
- 괄호가 포함된 경로는 `git add "app/(main)/layout.tsx"`처럼 큰따옴표로 감싼다.

## 프론트엔드 코딩 가이드라인

### 시각 설계

- 새 화면·컴포넌트, 새 시각 상태(빈 상태·배지·강조·구분 표시), 레이아웃·타이포·색 변경이 들어가는 작업은 사용자가 언급하지 않아도 `frontend-design` 스킬을 먼저 호출한다. 계획·구현을 서브에이전트에 맡길 때도 프롬프트에 이 스킬 사용을 적는다
- 스킬의 "독창적인 미학" 지향보다 앱 일관성이 우선한다 — 기존 디자인 토큰·공용 컴포넌트·같은 상태의 기존 패턴을 grep으로 확인해 따르고, 스킬은 위계·구분·카피 판단에 쓴다. 문구 치환·로직 수정처럼 시각 변화가 없는 작업에는 호출하지 않는다

### 포맷

- `.prettierrc` 기준(에디터가 저장할 때 읽는다. 의존성에 prettier가 없어도 지우지 않는다)
- 기능 작업 중 기존 파일 포맷을 일괄 변경하지 않는다. 포맷 변경이 필요하면 별도 커밋으로 분리한다.

### 스타일링

- 인라인 `style={{ ... }}`는 원칙적으로 금지한다
- 예외는 픽셀 계산·런타임 색처럼 Tailwind로 대체하기 어려운 경우다
- 디자인 토큰은 이름 유틸리티로 쓴다(`text-status-error`, `rounded-xl`). `-[var(--…)]` 임의값은 lint가 막는다 — 없으면 `app/globals.css` `@theme`에 별칭을 더한다
- 동적 클래스는 `cn()`을 우선 사용하고, 복잡한 변형은 `cva`로 정의한다

카피·접근성·폼·서버 상태·공용 UI는 `ui.md` — 범위별 `CLAUDE.md`가 import한다.

## 구현 quirk

- API 경로를 추가·변경하면(`gen:types`로 생성했든 생성 타입을 손으로 맞췄든) `shared/lib/proxy/upstream.ts` 표와 typecheck가 가리키는 `$api` 호출부를 고친다(호출부가 경로를 직접 쓴다). 표 누락은 `shared/lib/proxy/upstream.test.ts`가 `openapi.json`의 경로·메서드를 돌며 잡는다 — 브라우저가 부르지 않는 경로는 그 파일의 예외 목록에 이유와 함께 더한다
- `openapi.json`이 kista-api main의 스펙 스냅샷과 어긋나면 매주 월요일 `Spec Drift` 워크플로가 실패한다(`npm run spec:drift`로 로컬 확인). 일부러 둔 차이는 `scripts/spec-drift/diff.mjs`의 `KNOWN_DIFFERENCES`에 끝나는 조건(`until`)과 예정일(`due`, YYYY-MM-DD)을 함께 적는다. 예정일이 지났는데 차이가 남아 있으면 실패하니, 그때 조건을 다시 보고 날짜를 고치거나 화면을 맞춘다
- 단위 테스트는 CI에서 `npm run test:coverage`로 돌고 `vitest.config.mts`의 `coverage.thresholds`보다 떨어지면 실패한다. 기준선과 실제 값의 여유가 1%p 안팎이라, 테스트 없이 코드를 크게 더하면 막힐 수 있다 — 새 코드에 테스트를 함께 두고, 올라가면 기준선도 올린다(내리지 않는다)
