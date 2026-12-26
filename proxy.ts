import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { KISTA_TOKEN_COOKIE, RT_COOKIE } from '@shared/lib/auth/cookies'
import { isJwtExpired, readJwtClaims } from '@shared/lib/auth/jwt'
import { REFRESH_UNAVAILABLE, refreshAccessToken } from '@shared/lib/auth/refresh'
import { safeRedirectPath } from '@shared/lib/auth/redirectPath'
import { landingPath, SESSION_STATUSES, writeSession } from '@shared/lib/auth/session'
import { NONCE_HEADER, nonceCsp } from '@shared/lib/csp'
// '/dashboard'는 비회원도 접근 가능 — 보호 경로 아님 (감사 A-01·S-01 이후 정책 변경)
// '/stats/benchmark'(본인 투자 성과 비교)·'/stats/backtest'는 '/stats' 서브라우트라 이 prefix로 커버됨
// '/finance'는 개인 자산·부채 수동 기록 — 가장 민감한 데이터라 게스트 노출 없이 보호 경로로 시작
const PROTECTED_PREFIXES = ['/accounts', '/stats', '/settings', '/finance', '/admin']

export async function proxy(request: NextRequest) {
  // API 라우트는 통과
  if (request.nextUrl.pathname.startsWith('/api/')) return NextResponse.next({ request: { headers: request.headers } })

  // 개발 서버는 eval·HMR을 써서 CSP를 붙이지 않는다(next.config.ts와 같은 기준)
  if (process.env.NODE_ENV !== 'production') return routeBySession(request)

  const nonce = btoa(crypto.randomUUID())
  const policy = nonceCsp(nonce)
  // Next.js는 요청의 CSP 헤더에서 nonce를 읽어 자기 스크립트에 붙인다. set이라 브라우저가 보낸 같은 이름의 헤더는 버려진다
  request.headers.set('content-security-policy', policy)
  request.headers.set(NONCE_HEADER, nonce)
  const response = await routeBySession(request)
  response.headers.set('content-security-policy-report-only', policy)
  return response
}

async function routeBySession(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))

  let token = request.cookies.get(KISTA_TOKEN_COOKIE)?.value

  if (!token) {
    if (isProtected) return redirectToLogin(request)
    // '/'는 비보호 경로로 유지 — (auth)/page.tsx가 인증 분기 후 리다이렉트 (감사 A-01·S-01)
    return NextResponse.next({ request: { headers: request.headers } })
  }

  // AT를 갱신했으면 브라우저에 줄 새 AT와 회전된 RT
  let refreshed: { accessToken: string; setCookieHeaders: string[] } | null = null
  // 요청 헤더 (AT 갱신 시 Server Component가 읽는 kista-token 쿠키를 교체)
  const requestHeaders = new Headers(request.headers)

  // 실패/통과 응답 공통 마무리: AT 갱신 쿠키(raw Set-Cookie append)
  const finalize = (dest: NextResponse): NextResponse => {
    if (refreshed) writeSession(dest, request, { accessToken: refreshed.accessToken, upstreamSetCookies: refreshed.setCookieHeaders })
    return dest
  }
  const failDest = (): NextResponse =>
    isProtected
      ? redirectToLogin(request)
      : NextResponse.next({ request: { headers: requestHeaders } })

  // prefetch 요청은 인증 상태를 변형하지 않음 — AT 갱신 스킵
  // Next.js <Link> prefetch가 동시에 여러 refresh를 유발해 RTR 경쟁을 일으키는 것을 방지
  const isPrefetch =
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('purpose') === 'prefetch'
  if (isPrefetch) {
    // 상태·역할 분기는 클레임만 읽으면 돼 prefetch에도 적용한다(만료·클레임 없는 AT는 갱신하지 않고 그대로 둔다)
    const landing = !isJwtExpired(token) && hasSessionStatus(token) ? landingFor(token, request.nextUrl) : null
    return landing ? redirectTo(landing, request) : NextResponse.next({ request: { headers: requestHeaders } })
  }

  // AT 만료 또는 status 클레임 없음(api 13 U1 배포 전에 발급된 AT) → RT로 자동 갱신 (kista-api가 RT를 회전해 새 RT를 Set-Cookie로 돌려줌)
  if (isJwtExpired(token) || !hasSessionStatus(token)) {
    const rt = request.cookies.get(RT_COOKIE)?.value
    const result = rt
      ? await refreshAccessToken({
          rt,
          userAgent: request.headers.get('user-agent') ?? 'unknown',
          timeoutMs: 5000,
        })
      : null
    if (result === REFRESH_UNAVAILABLE) {
      // 갱신 결과를 알 수 없다(5xx·timeout·연결 실패). 세션 쿠키를 지우지 않고 이 요청에서 다시 갱신하지 않는다. 상태를 확인할 수 없어 보호 경로는 열지 않는다
      return finalize(failDest())
    }
    if (!result) {
      // RT 없거나 갱신 실패 → 보호 경로면 로그인 이동
      return finalize(failDest())
    }
    refreshed = result
    token = result.accessToken
    // 요청 쿠키 헤더에 새 AT 반영 — Server Component의 getAuthToken()이 읽음
    const rawCookie = requestHeaders.get('cookie') ?? ''
    const updatedCookie = rawCookie
      .split('; ')
      .filter((c) => c.length > 0 && !c.trim().startsWith(`${KISTA_TOKEN_COOKIE}=`))
      .concat(`${KISTA_TOKEN_COOKIE}=${token}`)
      .join('; ')
    requestHeaders.set('cookie', updatedCookie)
  }

  // 상태·역할은 AT 클레임에서 읽는다(지침서 11의 1절 (나)). 상태가 바뀌면 api가 옛 AT를 TOKEN_STALE_ROLE로 거절해 브라우저가 갱신한다.
  // 갱신하고도 status가 없으면 상태를 알 수 없다 — 이 요청에서 다시 갱신하지 않고 보호 경로는 열지 않는다
  if (!hasSessionStatus(token)) return finalize(failDest())
  const landing = landingFor(token, request.nextUrl)
  if (landing) return finalize(redirectTo(landing, request))
  return finalize(NextResponse.next({ request: { headers: requestHeaders } }))
}

// hasSessionStatus가 참인 토큰에만 부른다
function landingFor(token: string, { pathname, searchParams }: NextRequest['nextUrl']): string | null {
  const claims = readJwtClaims(token)!
  const user = { status: claims.status!, role: claims.role }
  const landing = landingPath(user, pathname)
  // 이미 로그인한 사용자가 로그인 화면을 열면 원래 가려던 곳으로 — 갈 수 없는 곳이면(대기·반려·비관리자) 상태가 정한 화면으로
  const next = landing && pathname === '/login' ? safeRedirectPath(searchParams.get('next')) : null
  return next && !landingPath(user, next.split('?')[0]) ? next : landing
}

function hasSessionStatus(token: string): boolean {
  const status = readJwtClaims(token)?.status
  return !!status && SESSION_STATUSES.has(status)
}

// 원래 주소의 쿼리는 버린다 — /login?error=…가 /dashboard까지 따라가면 로그인돼 있는데 세션 만료 안내가 뜬다
function redirectTo(path: string, request: NextRequest): NextResponse {
  const { pathname, search } = new URL(path, request.nextUrl)
  const url = request.nextUrl.clone()
  url.pathname = pathname
  url.search = search
  return NextResponse.redirect(url)
}

// 보호 경로에서 미인증/세션만료로 /login에 보낼 때, 로그인 후 원래 경로로 돌아갈 수 있도록 ?next=에 실어 보낸다
function redirectToLogin(request: NextRequest): NextResponse {
  const original = request.nextUrl
  const next = `${original.pathname}${original.search}`
  const url = original.clone()
  url.pathname = '/login'
  url.search = ''
  url.searchParams.set('next', next)
  return NextResponse.redirect(url)
}

export const config = {
  // 정적 파일만 이름으로 뺀다 — 점이 든 주소를 통째로 빼면 `/no.such` 같은 404 화면에 인증 가드와 nonce 정책이 붙지 않는다.
  // public/에 파일을 더하면 여기에도 더한다(proxy.test.ts가 잡는다)
  // api/client-errors도 뺀다 — 여기를 지나는 요청은 Next가 본문을 최대 10MB까지 모은 뒤 넘겨, 로그인 없이 받는 오류 리포트의 상한(apiProxy)이 늦게 돈다
  matcher: ['/((?!_next/static/|_next/image$|api/client-errors$|(?:favicon\\.ico|manifest\\.webmanifest|firebase-messaging-sw\\.js|apple-touch-icon(?:-precomposed)?\\.png|icon-(?:192|512)\\.png|logo\\.png)$).*)'],
}
