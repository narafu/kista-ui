import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { RT_COOKIE } from '@shared/lib/auth/cookies'
import { REFRESH_UNAVAILABLE, refreshAccessToken } from '@shared/lib/auth/refresh'
import { writeSession } from '@shared/lib/auth/session'
import { noStore } from '@shared/lib/proxy/routeHelpers'
import { rejectCrossSiteWrite } from '@shared/lib/proxy/originGuard'

// 클라이언트 컴포넌트의 401 재시도용 — RT 쿠키로 AT 갱신 후 새 kista-token 쿠키 세팅
export async function POST(request: NextRequest) {
  return rejectCrossSiteWrite(request) ?? noStore(await refresh(request))
}

async function refresh(request: NextRequest) {
  const cookieStore = await cookies()
  const rt = cookieStore.get(RT_COOKIE)?.value
  if (!rt) return NextResponse.json({ error: 'No refresh token' }, { status: 401 })

  const refreshed = await refreshAccessToken({
    rt,
    userAgent: request.headers.get('user-agent') ?? 'unknown',
    timeoutMs: 5000, // api가 멈추면 $api 호출이 기다리지 않고 503을 받도록(timeout은 재시도 안전)
  })
  if (refreshed === REFRESH_UNAVAILABLE) return NextResponse.json({ error: 'Refresh unavailable' }, { status: 503 })
  if (!refreshed) return NextResponse.json({ error: 'Refresh failed' }, { status: 401 })

  const response = NextResponse.json({ ok: true })
  writeSession(response, request, { accessToken: refreshed.accessToken, upstreamSetCookies: refreshed.setCookieHeaders })
  return response
}
