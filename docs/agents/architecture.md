## 인증 상태 라우팅

`proxy.ts`가 토큰이 있는(인증된) 사용자의 `UserStatus`에 따라 강제 분기한다.

- `PENDING`: `/pending`
- `REJECTED`: `/rejected`
- `ACTIVE`: `/`·`/login`·`/pending`·`/rejected` 방문 시 `/dashboard`로

`PROTECTED_PREFIXES`(`/accounts`·`/stats`·`/settings`·`/finance`)는 비인증 시 `/login`으로 강제 리다이렉트한다. `/stats/benchmark`·`/stats/backtest`는 `/stats`의 서브라우트라 이 prefix로 함께 보호된다. `/dashboard`는 이 목록에 없다 — 비회원도 접근 가능한 비보호 경로다. `/`는 `app/(auth)/page.tsx`가 인증 여부와 무관하게 항상 `/dashboard`로 리다이렉트한다.

## 레이아웃 그룹

- `app/(auth)/`: 비인증 전용
- `app/pending/`, `app/rejected/`: `(main)` 밖, Sidebar 미적용
- `app/(main)/`: `DesktopSidebar` + `MobileBottomNav`. `/dashboard`만 비회원도 접근 가능(비보호 경로) — 그 외 경로는 ACTIVE 전용. 비회원 접근을 다루는 Client Component는 서버에서 계산한 `isAuthenticated` prop을 받아 계좌 등 인증 전용 쿼리를 `enabled: isAuthenticated`로 게이팅한다(`screens/dashboard/DashboardContent`, `screens/dashboard/market-holiday-calendar/WeeklyMarketCalendar` 참고 — 게이팅 없이 게스트가 401을 맞으면 `$api`의 전역 401 처리가 로그아웃 후 리로드를 반복하는 루프에 빠진다)
- `app/(admin)/`: ADMIN role 전용

## 범위 구조

코드는 네 범위로 나눈다. 의존 방향은 `app → screens → domains → shared` 하나이고 `eslint.config.mjs`의 경계 규칙이 강제한다.

- `app/`: Next.js 라우팅(page·layout·loading·Route Handler)만 둔다. 라우트 폴더에 조각을 두면 경로의 괄호·대괄호 때문에 셸·git에서 매번 따옴표가 필요하다.
- `screens/<화면>/`: 한 화면의 조립. 화면끼리 import하지 않는다 — 두 화면이 쓰는 조각은 도메인 UI나 `shared/ui`로 내린다.
- `domains/<도메인>/`: 한 도메인의 타입·순수 로직·hook·UI. 도메인은 `eslint.config.mjs`의 `domainDeps`에서 앞선 도메인만 import한다(순환을 막는 규칙은 이것 하나). 거스르는 조합은 화면에서 한다.
- `shared/`: 도메인을 모르는 것.
- `testing/`(`mockApi`·`renderApp`): 테스트 파일·`e2e/`(스모크 대역 api의 `ApiHandlers` 타입)·`vitest.setup.ts`만 import하고, `testing/`은 `domains/meta`와 `shared`만 import한다.

lint가 잡지 않는 구조 규칙:

- **barrel(`index.ts` 재수출)을 두지 않는다**: 파일 경로로 직접 import한다. 공개 범위는 knip(미사용 export 0건)과 경계 lint가 대신한다.
- **한 파일이 서로 다른 이유로 바뀌는 일을 둘 이상 맡으면 나눈다**: 컴포넌트는 그리기, hook은 상태와 서버 연동, 순수 함수는 계산을 맡는다. 줄 수는 점검 신호로만 쓰고 짧은 파일을 기계적으로 쪼개지 않는다 — 한 컴포넌트만 쓰는 작은 헬퍼·상수는 그 파일 안에 둔다. 테스트하려고 뗀 순수 함수는 같은 파일에서 export한다.
- **승격은 두 번째 사용처가 생길 때 한다**: 화면 전용 → 도메인(두 화면이 쓸 때) → shared(도메인을 모를 때). 미리 올리지 않는다.

## 경로 alias

`@domains/*`·`@screens/*`·`@shared/*`·`@testing/*`를 쓴다. `@/lib/*`·`@/components/*`는 shadcn 생성 파일 호환용으로만 둔다. 선언은 `tsconfig.json`의 `paths` 한 곳이다(vitest는 `resolve.tsconfigPaths`로 같은 표를 읽는다).

## API 호출 경로

- `shared/api/client.ts`: OpenAPI 경로가 곧 요청·캐시 키다 — 클라이언트는 `$api.useQuery('get', '/api/…')`·`$api.useMutation(…)`, 서버 prefetch는 `createServerApi(token).queryOptions(…)`(키가 같아 hydration을 공유). mutation 성공 시 같은 리소스 경로(도메인 루트 `/api/<첫 세그먼트>`, 관리자는 `/api/admin/<둘째>`) GET 자동 무효화와 실패 토스트는 `createQueryClient`의 `MutationCache`가 한다(`shared/api/cachePolicy.ts`, `meta.invalidates`·`invalidate: false`·`silent`). 실패는 무효화하지 않지만 낡은 캐시를 뜻하는 오류 코드는 예외다 — `MONTH_CLOSED`(409)면 월 마감 목록을 다시 받는다(`errorInvalidationPrefixes`).
- 에러 타입·헬퍼(`ApiError`·`apiMsg`·`apiFieldErrors` 등)는 `shared/api/errors.ts`. 브라우저 전송은 `fetchWithSession`(`shared/lib/auth/browserSession`)이 401 갱신·로그아웃을 맡고, 스펙 밖 Route Handler(`/api/auth/refresh`·`/api/auth/logout`)는 `refreshSession()`·`logout()`으로만 부른다
- **Server Component**: `getAuthToken()` → token 취득 후 `createServerApi(token)`으로 호출
- **Server Component → Client Component 캐시 이관**: 목록성 서버 상태는 `createQueryClient()` + `prefetchQuery()` + `<HydrationBoundary>`(`@shared/lib/query` 래퍼 — `@tanstack/react-query`의 `HydrationBoundary` 직접 import는 lint가 막는다)로 주입하고, 이후 빈 상태/목록 전환은 Client Component가 React Query 캐시를 SSOT로 소비한다
- **Client Component**: token 없이 `$api` → Route Handler 자동 경유
- **Client Component에서 직접 kista-api 호출 전면 금지** (CORS + 쿠키 문제)
- 서버 측 호출은 `API_BASE_URL` 하나다. 브라우저 요청은 `app/api/[[...path]]` 단일 프록시가 `shared/lib/proxy/upstream.ts`의 allowlist 표로 받는다

범위·도메인·화면별 quirk는 그 디렉토리의 `CLAUDE.md`에 있다(루트 `CLAUDE.md` 목록).
