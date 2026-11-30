import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getApiBaseUrlOrNull } from '@shared/lib/env'
import { STATUS_COOKIE, KISTA_TOKEN_COOKIE, RT_COOKIE } from '@shared/lib/auth/cookies'
import { isJwtExpired, readJwtClaims } from '@shared/lib/auth/jwt'
import { REFRESH_UNAVAILABLE, refreshAccessToken } from '@shared/lib/auth/refresh'
import { clearStatusCache, landingPath, SESSION_STATUSES, writeSession, writeStatusCache } from '@shared/lib/auth/session'
// '/dashboard'는 비회원도 접근 가능 — 보호 경로 아님 (감사 A-01·S-01 이후 정책 변경)
// '/stats/benchmark'(본인 투자 성과 비교)·'/stats/backtest'는 '/stats' 서브라우트라 이 prefix로 커버됨
// '/finance'는 개인 자산·부채 수동 기록 — 가장 민감한 데이터라 게스트 노출 없이 보호 경로로 시작
const PROTECTED_PREFIXES = ['/accounts', '/stats', '/settings', '/finance', '/admin']

// 상태 확정 결과: 성공(캐시 히트 or /me) 또는 실패(clearCache 여부만 전달)
// clearCache 비대칭: /me 비정상(!ok) → 캐시 삭제, /me 예외 → 삭제 안 함 (기존 동작 그대로 보존)
type ResolveResult =
  | { ok: true; status: string; needsCacheUpdate: boolean }
  | { ok: false; clearCache: boolean }

// 인증된 토큰의 상태 확정: 쿠키 캐시 히트(fast path) 우선, 없으면 kista-api /me 호출(slow path).
// 역할은 캐시하지 않고 AT의 role 클레임에서 읽는다(지침서 11의 2)
async function resolveStatus(
  request: NextRequest,
  token: string,
  apiUrl: string | null,
  skipCache: boolean,
): Promise<ResolveResult> {
  const cachedStatus = request.cookies.get(STATUS_COOKIE)?.value

  // AT를 방금 갱신했으면 캐시를 쓰지 않는다 — 상태·역할 변경으로 옛 AT가 거절(TOKEN_STALE_ROLE)된 뒤라 캐시가 낡았을 수 있다
  if (!skipCache && cachedStatus && SESSION_STATUSES.has(cachedStatus)) {
    return { ok: true, status: cachedStatus, needsCacheUpdate: false }
  }

  // 느린 경로: kista-api /me 호출
  try {
    const meRes = await fetch(`${apiUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    })
    // JWT 만료/무효 → 캐시 쿠키 초기화하여 다음 방문 시 재검증 강제
    if (!meRes.ok) return { ok: false, clearCache: true }
    const userData = await meRes.json() as { status: string }
    return { ok: true, status: userData.status, needsCacheUpdate: true }
  } catch {
    // 일시적 네트워크 오류(timeout/연결 실패)로 보고 캐시를 보존하는 원본 선택 — 재방문 시 다시 검증.
    // app.md가 요구하는 "JWT 무효 시 캐시 삭제"는 위 !ok(401) 경로(clearCache:true)가 담당한다.
    return { ok: false, clearCache: false }
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // API 라우트는 통과
  if (pathname.startsWith('/api/')) return NextResponse.next({ request: { headers: request.headers } })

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

  // 실패/통과 응답 공통 마무리: 상태 캐시 삭제(옵션) + AT 갱신 쿠키 — 모두 raw Set-Cookie append라 순서가 섞여도 덮어쓰지 않는다
  const finalize = (dest: NextResponse, opts: { clearCache?: boolean } = {}): NextResponse => {
    if (opts.clearCache) clearStatusCache(dest)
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
  if (isPrefetch) return NextResponse.next({ request: { headers: requestHeaders } })

  // AT 만료 감지 → RT로 자동 갱신 (kista-api가 RT를 회전해 새 RT를 Set-Cookie로 돌려줌)
  if (isJwtExpired(token)) {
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
      // RT 없거나 갱신 실패 → 상태 캐시 삭제 후 보호 경로면 로그인 이동
      return finalize(failDest(), { clearCache: true })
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

  // 인증됨: 상태 확정 (캐시 fast path / /me slow path)
  const resolved = await resolveStatus(request, token, getApiBaseUrlOrNull(), refreshed !== null)

  if (!resolved.ok) {
    // AT 갱신이 선행된 경우 새 AT·회전된 RT 쿠키를 반드시 적용
    return finalize(failDest(), { clearCache: resolved.clearCache })
  }

  const { status, needsCacheUpdate } = resolved
  const landing = landingPath({ status, role: readJwtClaims(token)?.role }, pathname)
  if (landing) return finalize(redirectTo(landing, request))

  const response = NextResponse.next({ request: { headers: requestHeaders } })
  // 상태 캐시는 통과 응답에만 쓴다(리다이렉트에는 쓰지 않는 기존 동작 그대로). PENDING은 writeStatusCache가 거른다
  if (needsCacheUpdate) writeStatusCache(response, request, status)
  return finalize(response)
}

function redirectTo(pathname: string, request: NextRequest): NextResponse {
  const url = request.nextUrl.clone()
  url.pathname = pathname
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
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)'],
}
