import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getApiBaseUrlOrNull } from '@shared/lib/env'
import { safeRedirectPath } from '@shared/lib/auth/redirectPath'
import { readJwtClaims } from '@shared/lib/auth/jwt'
import { upstreamSetCookies } from '@shared/lib/auth/refresh'
import { landingPath, SESSION_STATUSES, writeSession } from '@shared/lib/auth/session'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const host = request.headers.get('host') ?? 'localhost:3000'
  const proto = request.headers.get('x-forwarded-proto') ?? 'http'
  const origin = `${proto}://${host}`
  const code = searchParams.get('code')
  // 카카오가 그대로 돌려주는 state에 로그인 전 원래 가려던 경로를 실어 보냄 (오픈 리다이렉트 방지 검증 포함)
  const next = safeRedirectPath(searchParams.get('state'))
  const nextQuery = next ? `&next=${encodeURIComponent(next)}` : ''

  if (!code) {
    const error = searchParams.get('error') ?? 'none'
    console.error(`[auth/callback] no code. error=${error}`)
    return NextResponse.redirect(
      new URL(`/login?error=no_code&detail=${encodeURIComponent(error)}${nextQuery}`, origin)
    )
  }

  const apiUrl = getApiBaseUrlOrNull()
  if (!apiUrl) {
    console.error('[auth/callback] API_BASE_URL/NEXT_PUBLIC_API_BASE_URL 미설정')
    return NextResponse.redirect(new URL(`/login?error=server_error${nextQuery}`, origin))
  }

  const redirectUri = `${origin}/auth/callback`

  try {
    const res = await fetch(`${apiUrl}/api/auth/kakao/callback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': request.headers.get('user-agent') ?? 'unknown',
      },
      body: JSON.stringify({ code, redirectUri }),
      cache: 'no-store',
    })

    if (!res.ok) {
      const body = await res.text().catch(() => '')
      console.error(`[auth/callback] kista-api 실패: HTTP ${res.status}`, body)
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
    writeSession(response, request, { accessToken, upstreamSetCookies: upstreamSetCookies(res), status })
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
