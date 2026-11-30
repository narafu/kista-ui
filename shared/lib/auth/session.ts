import { KISTA_TOKEN_COOKIE, RT_COOKIE, STATUS_COOKIE } from './cookies'

// 세션 쿠키를 쓰고 지우는 유일한 곳(proxy·로그인 콜백·auth Route Handler 공용, 지침서 11의 1절).
// 직렬화는 raw `Set-Cookie` append 하나로만 한다 — ResponseCookies.set()은 호출마다 헤더를 재직렬화해
// 먼저 append한 RT relay를 덮어쓰므로 섞어 쓰지 않는 것이 유일하게 안전하다(docs/agents/app.md 쿠키 quirk).

export const SESSION_STATUSES: ReadonlySet<string> = new Set(['PENDING', 'REJECTED', 'ACTIVE'])

const AT_MAX_AGE = 604800 // 7일 — JWT(kista-api AT_TTL 1일)보다 길게 둬 만료된 AT를 proxy가 RT로 갱신할 수 있게 한다
const STATUS_CACHE_MAX_AGE = 3600 // 상태 캐시 1시간 — 지나면 proxy가 /me로 다시 확인한다

// secure는 NODE_ENV가 아닌 실제 프로토콜 기준 — Safari는 HTTP 연결의 Secure 쿠키를 무시한다
export function isSecureRequest(request: Request): boolean {
  return request.headers.get('x-forwarded-proto') === 'https'
}

function sessionCookie(name: string, value: string, maxAge: number, secure: boolean): string {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax; HttpOnly${secure ? '; Secure' : ''}`
}

const clearedCookie = (name: string) => sessionCookie(name, '', 0, false)

// AT + kista-api가 회전한 RT(Set-Cookie 그대로 relay). status를 주면 상태 캐시도 쓴다(PENDING은 캐시하지 않는다 —
// 승인 뒤에도 캐시가 남아 승인 대기 화면에 머무는 버그가 있었다)
export function writeSession(
  response: Response,
  request: Request,
  session: { accessToken: string; upstreamSetCookies?: readonly string[]; status?: string },
): void {
  const secure = isSecureRequest(request)
  response.headers.append('Set-Cookie', sessionCookie(KISTA_TOKEN_COOKIE, session.accessToken, AT_MAX_AGE, secure))
  for (const sc of session.upstreamSetCookies ?? []) response.headers.append('Set-Cookie', sc)
  if (session.status) writeStatusCache(response, request, session.status)
}

export function writeStatusCache(response: Response, request: Request, status: string): void {
  if (status === 'PENDING') return
  response.headers.append('Set-Cookie', sessionCookie(STATUS_COOKIE, status, STATUS_CACHE_MAX_AGE, isSecureRequest(request)))
}

export function clearStatusCache(response: Response): void {
  response.headers.append('Set-Cookie', clearedCookie(STATUS_COOKIE))
}

// 로그아웃·탈퇴 — AT·상태 캐시·RT 전부
export function clearSession(response: Response): void {
  for (const name of [KISTA_TOKEN_COOKIE, STATUS_COOKIE, RT_COOKIE]) response.headers.append('Set-Cookie', clearedCookie(name))
}

// 상태·역할로 가야 할 경로. null이면 그대로 둔다. proxy·로그인 콜백·승인 대기 화면이 같이 쓴다.
// 상태가 PENDING·REJECTED면 역할을 읽지 않는다 — 승인 전 사용자 토큰에는 role 클레임이 없을 수 있다(api 13 U1)
export function landingPath({ status, role }: { status: string; role?: string }, pathname: string): string | null {
  if (status === 'PENDING') return pathname === '/pending' ? null : '/pending'
  if (status === 'REJECTED') return pathname === '/rejected' ? null : '/rejected'
  if (pathname.startsWith('/admin')) return role === 'ADMIN' ? null : '/dashboard'
  if (status === 'ACTIVE' && ['/', '/login', '/pending', '/rejected'].includes(pathname)) return '/dashboard'
  return null
}
