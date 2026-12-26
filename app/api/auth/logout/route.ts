import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getApiBaseUrlOrNull } from '@shared/lib/env'
import { isSendableToken, KISTA_TOKEN_COOKIE, RT_COOKIE } from '@shared/lib/auth/cookies'
import { clearSession } from '@shared/lib/auth/session'
import { rejectCrossSiteWrite } from '@shared/lib/proxy/originGuard'

export async function POST(request: NextRequest) {
  // 다른 사이트의 POST 폼이 쿠키를 지워 강제 로그아웃시키지 못하게 한다
  const crossSite = rejectCrossSiteWrite(request)
  if (crossSite) return crossSite

  const cookieStore = await cookies()
  const rt = cookieStore.get(RT_COOKIE)?.value
  const at = cookieStore.get(KISTA_TOKEN_COOKIE)?.value
  const apiUrl = getApiBaseUrlOrNull()

  // 백엔드 logout — RT DB 삭제 + AT 블랙리스트 등재 (실패해도 클라이언트 쿠키는 삭제).
  // 블랙리스트는 Authorization의 AT로 한다 — 빠뜨리면 로그아웃 뒤에도 AT가 만료까지 유효하다. RT가 없어도 AT는 막는다.
  // 형식이 깨진 쪽은 빼고 나머지만 보낸다
  if ((isSendableToken(rt) || isSendableToken(at)) && apiUrl) {
    await fetch(`${apiUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        ...(isSendableToken(rt) && { 'Cookie': `${RT_COOKIE}=${rt}` }),
        ...(isSendableToken(at) && { 'Authorization': `Bearer ${at}` }),
        'User-Agent': request.headers.get('user-agent') ?? 'unknown',
      },
      cache: 'no-store',
      // api가 멈춰도 쿠키는 지워야 한다
      signal: AbortSignal.timeout(3000),
    }).catch(() => {})
  }

  const response = NextResponse.json({ success: true })
  clearSession(response)
  return response
}
