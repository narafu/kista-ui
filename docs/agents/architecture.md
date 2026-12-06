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

## FSD 계층 구조

표준 FSD 단방향 의존(`app -> widgets -> features -> entities -> shared`), 동일 계층 cross-import 금지. `app/`은 Next.js 라우팅 전용(Server Component 프리페치/하이드레이션 + 레이아웃)이 추가 제약이다.

## tsconfig 경로 alias

각 FSD 계층에 alias(`@app/*` 등)가 있다 — 목록은 `tsconfig.json` 참고. `@/lib/*`, `@/components/*`는 shadcn 자동생성 파일 호환용으로만 유지하고 새 코드는 FSD alias를 우선 사용한다.

## API 계층

- `shared/api/client.ts`(새 경로, 02 지침서): OpenAPI 경로가 곧 요청·캐시 키다 — 클라이언트는 `$api.useQuery('get', '/api/…')`·`$api.useMutation(…)`, 서버 prefetch는 `createServerApi(token).queryOptions(…)`(키가 같아 hydration을 공유). mutation 성공 시 같은 리소스 경로(도메인 루트 `/api/<첫 세그먼트>`, 관리자는 `/api/admin/<둘째>`) GET 자동 무효화와 실패 토스트는 `createQueryClient`의 `MutationCache`가 한다(`shared/api/cachePolicy.ts`, `meta.invalidates`·`invalidate: false`·`silent`).
- 에러 타입·헬퍼(`ApiError`·`apiMsg`·`apiFieldErrors` 등)는 `shared/api/errors.ts`. 브라우저 전송은 `fetchWithSession`(`shared/lib/auth/browserSession`)이 401 갱신·로그아웃을 맡고, 스펙 밖 Route Handler(`/api/auth/refresh`·`/api/auth/logout`)는 `refreshSession()`·`logout()`으로만 부른다
- `entities/{domain}/api/`: 도메인별 API 함수(`api`·`$api` 래퍼)
- **Server Component**: `getAuthToken()` → token 취득 후 `createServerApi(token)`으로 호출
- **Server Component → Client Component 캐시 이관**: 목록성 서버 상태는 `createQueryClient()` + `prefetchQuery()` + `<HydrationBoundary>`(`@shared/lib/query` 래퍼 — `@tanstack/react-query`의 `HydrationBoundary` 직접 import는 lint가 막는다)로 주입하고, 이후 빈 상태/목록 전환은 Client Component가 React Query 캐시를 SSOT로 소비한다
- **Client Component**: token 없이 `$api`(또는 `entities/{domain}/api` 함수) → Route Handler 자동 경유
- **Client Component에서 직접 kista-api 호출 전면 금지** (CORS + 쿠키 문제)
- 서버 측 호출은 `API_BASE_URL` 하나다. 브라우저 요청은 `app/api/[[...path]]` 단일 프록시가 `shared/lib/proxy/upstream.ts`의 allowlist 표로 받는다

레이어별 세부 quirk는 각 FSD 디렉토리의 `CLAUDE.md` 참고 (CLAUDE.md 진입점에 목록).
