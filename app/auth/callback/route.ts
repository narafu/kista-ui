import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getApiBaseUrlOrNull } from '@shared/lib/env'
import { safeRedirectPath } from '@shared/lib/auth/redirectPath'
import { readJwtClaims } from '@shared/lib/auth/jwt'
import { isSendableToken, RT_COOKIE } from '@shared/lib/auth/cookies'
import { upstreamSetCookies } from '@shared/lib/auth/refresh'
import { landingPath, SESSION_STATUSES, writeSession } from '@shared/lib/auth/session'
import { clearKakaoState, KAKAO_STATE_COOKIE, kakaoRedirectUri, readKakaoState, requestOrigin } from '@shared/lib/auth/kakaoLogin'

// state 쿠키(app/auth/login이 넣은 일회용 난수)는 결과와 상관없이 이 응답에서 지운다
export async function GET(request: NextRequest) {
  const response = await handleCallback(request)
  clearKakaoState(response)
  return response
}

async function handleCallback(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = request.nextUrl
  const origin = requestOrigin(request)
  const code = searchParams.get('code')
  const saved = readKakaoState(request.cookies.get(KAKAO_STATE_COOKIE)?.value)
  // 로그인 전 원래 가려던 경로는 쿠키에서 읽는다(오픈 리다이렉트 방지 검증 포함)
  const next = safeRedirectPath(saved?.next)
  const nextQuery = next ? `&next=${encodeURIComponent(next)}` : ''

  if (!code) {
    const error = searchParams.get('error') ?? 'none'
    // 카카오 동의 화면에서 사용자가 취소했다 — 오류가 아니다
    if (error === 'access_denied') return NextResponse.redirect(new URL(`/login?error=cancelled${nextQuery}`, origin))
    console.error(`[auth/callback] no code. error=${error}`)
    return NextResponse.redirect(
      new URL(`/login?error=no_code&detail=${encodeURIComponent(error)}${nextQuery}`, origin)
    )
  }

  // 로그인 CSRF 방지: 이 브라우저가 시작한 로그인(쿠키의 state)과 카카오가 돌려준 state가 같을 때만 code를 쓴다.
  // 다르면 공격자가 자기 계정의 code를 붙인 콜백 주소를 열게 한 것일 수 있어 api를 부르지 않는다
  const returnedState = searchParams.get('state')
  if (!saved || !returnedState || returnedState !== saved.state) {
    console.warn(`[auth/callback] state 불일치로 거부. cookie=${saved ? 'present' : 'missing'} query=${returnedState ? 'present' : 'missing'}`)
    return NextResponse.redirect(new URL(`/login?error=state_mismatch${nextQuery}`, origin))
  }

  const apiUrl = getApiBaseUrlOrNull()
  if (!apiUrl) {
    console.error('[auth/callback] API_BASE_URL 미설정')
    return NextResponse.redirect(new URL(`/login?error=server_error${nextQuery}`, origin))
  }

  const redirectUri = kakaoRedirectUri(request)
  // 다시 로그인하면 kista-api가 이 브라우저의 옛 세션만 끝내도록 들고 있던 RT를 넘긴다.
  // 형식이 깨진 값은 뺀다 — 그대로 넘기면 fetch가 실패해 로그인이 계속 막힌다
  const rt = request.cookies.get(RT_COOKIE)?.value

  try {
    const res = await fetch(`${apiUrl}/api/auth/kakao/callback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': request.headers.get('user-agent') ?? 'unknown',
        ...(isSendableToken(rt) && { Cookie: `${RT_COOKIE}=${rt}` }),
      },
      body: JSON.stringify({ code, redirectUri }),
      cache: 'no-store',
    })

    if (!res.ok) {
      // 본문은 남기지 않는다 — 사용자 정보가 실릴 수 있다. 거절 이유는 ProblemDetail의 code만 본다
      const code = await res.json().then((body: { code?: unknown }) => (typeof body?.code === 'string' ? body.code : null), () => null)
      console.error(`[auth/callback] kista-api 실패: HTTP ${res.status}${code ? ` code=${code}` : ''}`)
      return NextResponse.redirect(new URL(`/login?error=auth_failed${nextQuery}`, origin))
    }

    const data = await res.json()
    const { accessToken, user } = data as {
      accessToken: string
      user: { status: string }
    }
    const status: string = user.status

    const response = NextResponse.redirect(
      new URL(getRedirectPath(status, readJwtClaims(accessToken)?.role, next), origin)
    )
    writeSession(response, request, { accessToken, upstreamSetCookies: upstreamSetCookies(res) })
    return response
  } catch (e) {
    console.error('[auth/callback] 예외:', e)
    return NextResponse.redirect(new URL(`/login?error=server_error${nextQuery}`, origin))
  }
}

// 상태 → 경로는 proxy와 같은 landingPath. PENDING/REJECTED는 next를 무시하고 고정 화면으로 간다
function getRedirectPath(status: string, role: string | undefined, next: string | null): string {
  if (!SESSION_STATUSES.has(status)) return '/login'
  const target = next ?? '/dashboard'
  return landingPath({ status, role }, target) ?? target
}
