# app/ — 라우팅 · proxy · 쿠키 · SSE · PWA

## proxy.ts (Node.js runtime)

- **상태 → 경로**: `shared/lib/auth/session.ts`의 `landingPath`가 정본이다(proxy·로그인 콜백·승인 대기·반려 화면의 `PendingStatusWatcher` 공용). `/admin/**`은 AT의 `role` 클레임이 ADMIN일 때만 — 비ADMIN → `/dashboard`. 역할은 캐시하지 않는다(역할이 바뀌면 api가 옛 AT를 `TOKEN_STALE_ROLE`로 거절해 갱신된다). PENDING·REJECTED는 역할을 읽지 않는다(승인 전 토큰에는 role이 없을 수 있다). admin 화면 추가 시 별도 설정 불필요. `app/(admin)/layout.tsx`와 관리자 페이지는 `requireAdminToken()`(`shared/lib/auth/token.ts`)으로 한 번 더 막고 토큰을 받는다(비ADMIN → `notFound()`) — 미들웨어가 빠지는 경로가 생겨도 관리자 화면이 열리지 않게. 페이지에서 토큰 유무를 다시 검사하지 않는다
- **상태·역할은 AT 클레임(`status`·`role`)에서 읽는다**(서명 미검증 디코드, `shared/lib/auth/jwt.ts`). 상태가 바뀌면 api가 옛 AT를 `TOKEN_STALE_ROLE` 401로 거절 → 브라우저가 refresh·재시도한 뒤 현재 화면을 다시 불러(`fetchWithSession`) proxy가 새 클레임으로 가른다. 대기·반려 화면은 `PendingStatusWatcher`가 `/me`를 30초마다·포커스마다 조회해 이 401을 만든다. `status` 클레임이 없는 AT(api 배포 전 발급)는 proxy가 한 번 갱신한다. 재신청 뒤에는 `reapply()`가 AT를 갱신한다
- **리다이렉트 루프**: slow path 실패 시 무조건 `redirect('/')`하면 셀프 루프 → `ERR_TOO_MANY_REDIRECTS`. 비보호 경로(`/`, `/auth/*`)에선 실패해도 `response` 반환 필요
- **리다이렉트 origin 구성**: `request.url`/`request.nextUrl.origin` 사용 금지 (컨테이너 hostname 반환). `request.nextUrl.clone()` + `url.pathname = '/...'` 패턴 사용

## 쿠키

- **카카오 로그인은 `app/auth/login` Route Handler가 시작한다**: 로그인 버튼은 `/auth/login?next=&prompt=`로 이동하고, 핸들러가 일회용 state(32바이트 난수)를 만들어 `kista-kakao-state` 쿠키(HttpOnly·SameSite=Lax·Path=/auth/callback·10분, 값 `state.next`)에 넣은 뒤 카카오 authorize로 보낸다. 콜백은 쿼리의 state와 쿠키가 같을 때만 code를 api에 넘기고(다르거나 없으면 api를 부르지 않고 `/login?error=state_mismatch`), 결과와 상관없이 쿠키를 지운다 — 로그인 CSRF(공격자 계정의 code가 붙은 콜백을 열게 해 피해자를 공격자 계정으로 로그인시키는 것) 방지. 로그인 뒤 돌아갈 경로는 state가 아니라 쿠키에 싣는다. 직렬화·검증은 `shared/lib/auth/kakaoLogin.ts`, 속성은 `app/auth/sessionCookies.test.ts`가 고정한다. state는 api로 보내지 않는다(api 계약 `{code, redirectUri}` 그대로). 콜백은 들고 있던 `refresh_token` 쿠키도 api에 넘긴다 — kista-api가 이 값으로 이 브라우저의 옛 세션만 끝내므로 지우면 옛 토큰이 만료까지 남는다.
- **카카오 `redirect_uri`는 kista-ui 자신의 현재 도메인에서 동적 생성**(`shared/lib/auth/kakaoLogin.ts`의 `kakaoRedirectUri` — host + x-forwarded-proto. 시작과 콜백이 같은 함수를 써야 카카오의 redirect_uri 일치 검사를 통과한다) — 카카오 개발자 콘솔에 등록되는 값은 kista-api 도메인이 아니라 **kista-ui 도메인**이다. 따라서 kista-api 백엔드 도메인이 바뀌어도 카카오 콘솔 설정은 무관하고, **kista-ui 자신의 배포 도메인이 바뀔 때만** 카카오 콘솔 redirect URI를 갱신하면 된다
- **카카오 로그아웃 리다이렉트 URI도 kista-ui 도메인이다**: `LogoutButton`(직접 로그아웃)은 KISTA 세션을 끝낸 뒤 `kauth.kakao.com/oauth/logout`으로 카카오계정 세션까지 끝내고 `${origin}/dashboard`로 돌아온다(공용 PC에서 다음 사람이 버튼만으로 이 계정에 들어오지 않게). 이 값이 콘솔 [카카오 로그인] > [고급] > [로그아웃 리다이렉트 URI]에 없으면 카카오 오류 화면에 멈춘다 — 도메인이 바뀌면 함께 등록한다. 401 자동 로그아웃은 KISTA 세션만 끝낸다
- **세션 쿠키는 `shared/lib/auth/session.ts`로만 쓰고 지운다**(`writeSession`·`clearSession` — AT·RT 두 쿠키뿐이다). 직렬화는 raw `Set-Cookie` append 하나다 — `response.cookies.set()`/`delete()`는 호출할 때마다 set-cookie 헤더 전체를 재직렬화하면서 먼저 append한 kista-api RT relay를 덮어쓰므로 섞지 않는다. 수명(AT 쿠키 7일 — JWT 수명보다 길어 만료 AT를 proxy가 갱신한다)·`secure` 판정도 이 파일의 상수다. 속성은 `app/auth/sessionCookies.test.ts`가 고정한다
- **Safari `Secure` 쿠키 + HTTP 차단**: Safari는 HTTP 연결의 `Secure` 쿠키 무시. `secure` 플래그는 `NODE_ENV`가 아닌 `x-forwarded-proto === 'https'`로 결정 (`isSecureRequest`)
- **HTTP-only 쿠키 삭제**: Client JS 불가 → 서버에서 `clearSession`(`Max-Age=0`). Route Handler(로그아웃·탈퇴)와, 갱신이 거절된 화면 요청의 proxy가 부른다 — 남기면 링크 prefetch마다 죽은 RT로 갱신을 반복한다. 결과를 알 수 없는 실패(5xx·timeout)와 `/auth/*`(콜백이 같은 응답에 새 쿠키를 쓴다)에서는 지우지 않는다. 브라우저 쪽 로그아웃은 `shared/lib/auth/browserSession.ts`의 `logout()` 하나(LogoutButton·401 처리 공용)
- **쿠키 수정 후 검증**: 재빌드만으로 기존 세션 미적용 — 브라우저 쿠키 삭제 후 카카오 재로그인. kista-api 로그에 `/api/auth/me` 없으면 `kista-token` 없다는 증거
- **kista-api JWT 없는 요청 → 401**: `JwtAuthFilter`는 헤더 없으면 조용히 통과 → Spring Security 401. 로그에 WARN 없는 401 = 헤더 자체가 없는 것. 반대로 헤더가 있는데 디코딩 실패(만료 포함)·블랙리스트·stale role이면 401(`JWT 인증 실패` WARN). 공개 읽기(`/api/market/**`·`/api/meta`)·`/api/client-errors`·로그아웃만 무효 토큰을 익명으로 통과시킨다
- **Spring Security `/error` forward**: 예외 발생 → `/error` forward → anonymous 401. `SecurityConfig`에 `.requestMatchers("/error").permitAll()` 필수. 미설정 시 500이 401로 둔갑 → 브라우저 세션의 자동 로그아웃 유발

## Route Handler

- **쓰기 요청은 출처를 확인한다**: 세션 쿠키로 상태를 바꾸는 핸들러(`apiProxy`·`auth/logout`·`auth/refresh`·`auth/me` DELETE)는 맨 앞에서 `rejectCrossSiteWrite`(`shared/lib/proxy/originGuard.ts`)를 부른다. `Sec-Fetch-Site`가 same-origin·none이 아니면, 그 헤더가 없을 땐 `Origin` 호스트가 Host(Caddy 뒤에선 `X-Forwarded-Host`)와 다르면 403. SameSite=Lax만으로는 다른 사이트의 최상위 POST 폼이 쿠키 삭제(강제 로그아웃)를 일으키는 것을 못 막는다. 새 쓰기 Route Handler를 만들면 같이 부른다
- **Docker standalone**: Route Handler(Node.js runtime)에서 origin → `request.headers.get('host')` + `request.headers.get('x-forwarded-proto')` 직접 구성. `request.url` 사용 금지
- **API URL**: `getApiBaseUrl()`/`getApiBaseUrlOrNull()`(`@shared/lib/env`) 경유 필수, `process.env.API_BASE_URL` 직접 참조 금지. 대체 주소(`NEXT_PUBLIC_*`)를 두지 않는다 — 설정이 빠지면 다른 환경에 조용히 붙지 않고 실패해야 한다
- **프록시 라우트 인증 게이트**: 브라우저 → 백엔드 프록시는 `app/api/[[...path]]` 하나다. 표(`shared/lib/proxy/upstream.ts`)에 없는 경로는 404, 없는 메서드는 405이고, 기본은 인증 필수(토큰 없으면 백엔드 호출 전에 401)다. 공개(비인증) 엔드포인트는 표의 행에 `public: true`를 명시한다.
  - `public: true`면 쿠키에 토큰이 있어도 Bearer를 붙이지 않는다 — 사용자와 무관한 조회에 주문 권한이 있는 토큰을 실을 이유가 없다. 그래서 로그인 여부로 응답이 달라지는 엔드포인트에는 쓰지 않는다.
  - 신규 프록시 라우트를 추가하면 kista-api 쪽 엔드포인트가 공개인지 확인하고 `public` 플래그를 맞춘다 — 안 맞추면 공개 엔드포인트인데도 401이 나거나, 인증 필요한 엔드포인트를 실수로 열어둔다.
- **SSE 인증**: 브라우저 `EventSource`는 커스텀 헤더 미지원 → Route Handler가 Bearer 토큰 포함 후 kista-api로 중계 (`app/api/trades/stream/route.ts` 참고)
- **SSE 인증 실패 → 401 응답 금지**: `EventSource`는 4xx를 `onerror`로만 받아 상태 코드를 알 수 없음 → 클라이언트가 무한 재연결 루프에 빠짐. 토큰 없을 때 200 SSE 스트림으로 `event: auth-error` 보내고 클라이언트가 이를 받아 세션을 한 번 갱신하고, 그래도 안 되면 재연결 중단 (`app/api/trades/stream/route.ts` 참고)
- **SSE `request.signal` 필수**: 미전달 시 클라이언트가 EventSource 닫아도 스트림 파이핑 계속 → `UND_ERR_SOCKET` 에러. `GET(request: NextRequest)` + `fetch(url, { signal: request.signal })`
- **SSE `UND_ERR_BODY_TIMEOUT`**: undici 기본 timeout(300s)으로 5분마다 500. `import { Agent, fetch as undiciFetch } from 'undici'` + `new Agent({ bodyTimeout: 0, headersTimeout: 0 })` + `undiciFetch(..., { dispatcher: sseAgent })`(전역 fetch는 dispatcher 미지원 TypeError). `undici`는 별도 설치 필요

## Next.js quirk

- **에러 페이지**: `app/error.tsx`(전체화면) + `app/(main)/error.tsx`(사이드바 유지) 모두 `'use client'`. 재시도 버튼은 `reset` 대신 `unstable_retry`를 쓴다(`router.refresh()` 허용 근거는 `docs/agents/ui.md` "캐시·체결 갱신"). 실험 prop이라 `unstable_retry ?? reset`으로 폴백한다. `app/global-error.tsx`는 `<html><body>` 직접 포함
- **Next.js Image + Tailwind preflight**: `img { height: auto }` preflight + 비정사각형 이미지를 정사각형으로 지정 시 경고. 해결: `<Image>` 컴포넌트 `style` prop에 `height: N, width: N` 직접 명시
- **`loading.tsx`**: `app/**/loading.tsx`(main·admin·pending·rejected) — `export { X as default } from '@shared/ui/skeletons'` 한 줄, 또는 `Skeleton`·`CardSkeleton` 조각으로 실제 레이아웃을 모방한 골격. 새 라우트를 추가하면 같이 둔다
- **인증 레이아웃의 동적 렌더링 명시 필요**: 레이아웃에서 `cookies()`/`getAuthToken()` 등 동적 API 호출을 모두 제거하면 Next.js가 정적 프리렌더 대상으로 오인해 빌드 타임에 인증 없는 fetch가 실행되며 빌드가 깨질 수 있다. `(admin)/layout.tsx`는 `export const dynamic = 'force-dynamic'`을 명시하고, `(main)/layout.tsx`는 export 없이 `getAuthToken()`(안에서 `cookies()`)으로 동적 렌더된다(관리자 메뉴는 AT `role` 클레임으로 정해 `getMe()` 왕복이 없다)
- **폼 형태는 다이얼로그 아니면 페이지**: 한 화면에 들어오고 하위 뷰·단계가 없는 폼은 `shared/ui/FormDialog`(PC 가운데, 모바일 전체 화면 시트)로 그 자리에서 연다 — 투자금 추가·인출, 예산. 섹션이 여럿이거나 하위 뷰·단계가 있는 폼은 일반 페이지다 — 전략 등록·수정, VR 재설정, 자산 기록, 계좌 등록·수정, 일괄 등록. 인터셉트 라우트(`@modal`)·`?dialog=` 같은 라우트 장치로 다이얼로그를 URL에 묶지 않는다 — 깊은 링크가 필요하면 그 폼은 페이지다(`docs/superpowers/fable-review/guides/04-routes-and-forms.md` 결정 1).
- **`FormDialog` 닫기와 뒤로 가기**: 열 때 `shared/lib/subviewHistory`로 이력 한 칸을 쌓아 모바일 뒤로 가기가 폼만 닫는다. 폼은 children 함수가 넘기는 `close`로만 닫는다(X·ESC·배경과 같은 `history.back()` 경로) — 부모가 open을 직접 false로 내리면 쌓은 칸이 남는다. 본문은 열려 있는 동안만 마운트돼 열 때마다 초기값이 새로 잡힌다. 페이지 폼 안 하위 뷰(DCA 규칙 편집)도 같은 훅을 쓴다.

## 캐싱 (Server Component)

- **가변 인증 데이터**: `accounts`·`strategies`·`me`는 Next.js persistent cache 없이 요청별 `createQueryClient()` + `prefetchQuery()` + `<HydrationBoundary>`로 넘기고 Client Content가 목록/빈 상태를 결정한다. 서버는 `createServerApi(token).queryOptions(…)`로 클라이언트 `$api`와 같은 키를 만든다
- **`HydrationBoundary`는 `@shared/lib/query` 래퍼를 쓴다**: TanStack 원본은 캐시에 이미 있는 쿼리를 useEffect에서야 채운다. 레이아웃의 `FcmBridge`가 `$api.useQuery('get', '/api/auth/me')`로 `me`를 먼저 만들면(레이아웃은 페이지 Suspense 구간보다 먼저 hydrate된다) 브라우저 첫 렌더에 데이터가 없어 hydration 불일치가 난다(`/settings`·`/finance/settings`). 래퍼는 이미 있지만 데이터가 없는 쿼리만 렌더 중에 채운다

## Toaster · UI 전역

- **Toaster 스코프**: `<Toaster richColors position="top-right" />`는 루트 `app/layout.tsx`에 단 하나만 — 하위 레이아웃에 추가 금지. 중복 시 `toast()` 호출 하나에 두 개 동시 표시

## PWA · FCM

- **iOS 푸시 알림**: iOS는 WebKit → `PushManager` 미지원. iOS 16.4+ Safari + 홈화면 추가 PWA만 가능. `'PushManager' in window` 사전 체크 필수
- **PWA 구성**: `app/manifest.ts` + `app/layout.tsx` metadata에 `manifest`/`icons.apple`/`appleWebApp`. 아이콘: `public/icon-192.png`, `icon-512.png`, `apple-touch-icon.png`
- **`firebase-messaging-sw.js`는 정적 파일이 아니다**: `app/firebase-messaging-sw.js/route.ts` Route Handler가 런타임에 생성한다. 진짜 위험은 빌드타임에 `NEXT_PUBLIC_FIREBASE_*` 환경변수가 주입되지 않으면 빈 config로 서비스워커가 생성되어 FCM이 조용히 실패하는 것이다
- **FCM 마운트**: `screens/shell/layout/FcmBridge.tsx`(Client Component)가 me 조회(`/api/auth/me`)로 `notificationChannel`을 소비해 `domains/user/fcm/providers/FcmAutoRegister.tsx`/`FcmForegroundListener.tsx`를 렌더링하고, `(main)/layout.tsx`가 `FcmBridge`를 마운트한다. 두 컴포넌트 코드는 화면이 뜬 뒤에 받고, 못 받으면 화면 이동·`online` 이벤트 때 다시 받는다(`dynamic()`은 실패를 새로고침 전까지 기억해 쓰지 않는다). FCM/ALL + 권한 granted 기기에서 FID(Firebase 설치 ID) 자동 등록(멱등), 등록 못 하면(미결정·차단·미지원) 토스트로 안내하고 미결정은 토스트 버튼으로 권한 요청(닫으면 7일 숨김), FCM/ALL이면 `onMessage()` 구독 후 granted 시 서비스 워커 `showNotification()`으로 표시
- **FCM 토큰 → FID 전환**: 등록은 SDK `onRegistered` + `register()`로 받은 FID를 `/api/fcm/installations`에 보낸다. SDK는 옛 토큰을 서버에서 지우지 않아 토큰과 FID가 함께 남으면 알림이 두 번 온다 — `domains/user/fcm/api`가 `register()` 전에 옛 토큰을 읽어 `replacedToken`으로 보낸다. deprecated `getToken()`은 이 읽기 한 곳에만 둔다(전환한 기기에서 부르면 토큰이 새로 생긴다). 되돌린 옛 ui가 만든 토큰은 값이 달라 SDK의 IndexedDB(`firebase-messaging-database`)에서 읽어 알아낸다 — firebase를 올릴 때 이 이름이 그대로인지 확인한다. api에서 `/api/fcm/tokens`를 지울 때 함께 걷어낸다
- **푸시 해지**: 알림 끄기·로그아웃은 서버 등록 삭제와 SDK `unregister()`를 나란히 부른다(FID로 전환한 기기만). `PushSubscription.unsubscribe()`는 부르지 않는다 — SDK `register()`가 7일 안의 저장된 등록을 보고 재구독을 건너뛰어 다시 로그인해도 푸시가 오지 않는다. `unregister()`도 응답을 받은 뒤에야 그 기록을 지우므로, 요청 전에 SDK의 IndexedDB(`firebase-messaging-fid-registration-store`)에서 직접 지운다(firebase를 올릴 때 이름과 동작을 다시 확인한다). 401 자동 로그아웃은 등록을 유지한다
- **PENDING 사용자 API 접근**: kista-api `RootSecurityPolicy`가 승인 전 계정에 여는 경로는 `/api/auth/me`·승인 요청·`/api/settings/telegram`·알림 수단 변경·푸시 토큰 삭제뿐이다. 나머지는 승인된 계정만 쓴다
