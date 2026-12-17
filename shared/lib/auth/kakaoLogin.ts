import { isSecureRequest } from './session'

// 카카오 로그인 시작(app/auth/login)과 콜백(app/auth/callback)이 함께 쓰는 state 쿠키·authorize URL.
// state는 이 브라우저가 시작한 로그인인지 확인하는 일회용 난수다(로그인 CSRF 방지). 카카오는 state를 콜백에 그대로
// 돌려주므로, 시작할 때 같은 값을 HttpOnly 쿠키에 넣고 콜백에서 둘이 같을 때만 진행한다. 로그인 뒤 돌아갈 경로(next)도
// 이 쿠키에 싣는다 — state에 경로를 실으면 공격자가 만든 콜백 주소도 그대로 통과한다.

export const KAKAO_STATE_COOKIE = 'kista-kakao-state'

// 카카오에서 돌아오는 콜백에만 실리면 된다
const STATE_COOKIE_PATH = '/auth/callback'

// 카카오 로그인 화면에서 비밀번호·2단계 인증을 거치는 시간을 넉넉히 둔다
const STATE_MAX_AGE = 600

const KAKAO_AUTHORIZE_URL = 'https://kauth.kakao.com/oauth/authorize'

// 32바이트 난수(base64url 43자). '.'이 없어 쿠키 값 구분자와 겹치지 않는다
export function newKakaoState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Buffer.from(bytes).toString('base64url')
}

// Route Handler는 request.url이 컨테이너 hostname을 돌려줄 수 있어 host + x-forwarded-proto로 구성한다(app/CLAUDE.md).
// 시작과 콜백이 같은 함수로 만들어야 카카오가 요구하는 redirect_uri 일치가 지켜진다
export function requestOrigin(request: Request): string {
  const host = request.headers.get('host') ?? 'localhost:3000'
  const proto = request.headers.get('x-forwarded-proto') ?? 'http'
  return `${proto}://${host}`
}

export function kakaoRedirectUri(request: Request): string {
  return `${requestOrigin(request)}/auth/callback`
}

export function kakaoAuthorizeUrl({
  clientId,
  redirectUri,
  state,
  prompt,
}: {
  clientId: string
  redirectUri: string
  state: string
  prompt?: 'login'
}): string {
  const url = new URL(KAKAO_AUTHORIZE_URL)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('state', state)
  if (prompt) url.searchParams.set('prompt', prompt)
  return url.toString()
}

// SameSite=Lax: 카카오에서 돌아오는 최상위 GET 이동에는 실리고, 다른 사이트의 하위 요청에는 실리지 않는다
function stateCookie(value: string, maxAge: number, secure: boolean): string {
  return `${KAKAO_STATE_COOKIE}=${value}; Path=${STATE_COOKIE_PATH}; Max-Age=${maxAge}; SameSite=Lax; HttpOnly${secure ? '; Secure' : ''}`
}

export function writeKakaoState(response: Response, request: Request, { state, next }: { state: string; next: string | null }): void {
  response.headers.append('Set-Cookie', stateCookie(`${state}.${encodeURIComponent(next ?? '')}`, STATE_MAX_AGE, isSecureRequest(request)))
}

// 콜백은 결과와 상관없이 쿠키를 지운다 — 같은 state를 두 번 쓰지 못하게 한다
export function clearKakaoState(response: Response): void {
  response.headers.append('Set-Cookie', stateCookie('', 0, false))
}

export function readKakaoState(cookieValue: string | undefined): { state: string; next: string | null } | null {
  if (!cookieValue) return null
  const dot = cookieValue.indexOf('.')
  if (dot <= 0) return null
  const state = cookieValue.slice(0, dot)
  let next: string
  try {
    next = decodeURIComponent(cookieValue.slice(dot + 1))
  } catch {
    return null
  }
  return { state, next: next || null }
}
