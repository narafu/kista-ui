import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getKakaoClientId } from '@shared/lib/env'
import { safeRedirectPath } from '@shared/lib/auth/redirectPath'
import { kakaoAuthorizeUrl, kakaoRedirectUri, newKakaoState, requestOrigin, writeKakaoState } from '@shared/lib/auth/kakaoLogin'

// 카카오 로그인 시작. 서버에서 일회용 state를 만들어 HttpOnly 쿠키에 넣고 카카오로 보낸다 — 콜백이 둘을 비교한다
// ?next=로그인 뒤 돌아갈 경로, ?prompt=login이면 브라우저에 남은 카카오 세션 대신 로그인 화면을 띄운다
export function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const next = safeRedirectPath(searchParams.get('next'))
  const prompt = searchParams.get('prompt') === 'login' ? 'login' : undefined

  const clientId = getKakaoClientId()
  if (!clientId) {
    console.error('[auth/login] NEXT_PUBLIC_KAKAO_CLIENT_ID 미설정')
    const nextQuery = next ? `&next=${encodeURIComponent(next)}` : ''
    return noStore(NextResponse.redirect(new URL(`/login?error=kakao_config${nextQuery}`, requestOrigin(request))))
  }

  const state = newKakaoState()
  const response = NextResponse.redirect(
    kakaoAuthorizeUrl({ clientId, redirectUri: kakaoRedirectUri(request), state, prompt }),
  )
  writeKakaoState(response, request, { state, next })
  return noStore(response)
}

// 요청마다 새 state를 내야 해서 어떤 캐시에도 남기지 않는다
function noStore(response: NextResponse): NextResponse {
  response.headers.set('Cache-Control', 'no-store')
  return response
}
