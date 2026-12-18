import { NextResponse } from 'next/server'

// 쓰기 요청의 출처 확인 — 세션 쿠키(SameSite=Lax) 위에 CSRF 방어를 한 겹 더한다.
// Lax만으로는 다른 사이트의 최상위 POST 폼이 응답의 쿠키 삭제(강제 로그아웃)를 일으키는 것을 막지 못한다
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
// same-site(다른 서브도메인)도 막는다 — 이 앱을 부를 정당한 다른 출처가 없다. none은 주소창 입력·북마크
const ALLOWED_FETCH_SITES = new Set(['same-origin', 'none'])

export function rejectCrossSiteWrite(request: Request): NextResponse | null {
  if (SAFE_METHODS.has(request.method)) return null

  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite) return ALLOWED_FETCH_SITES.has(fetchSite) ? null : forbidden()

  // Sec-Fetch-Site를 보내지 않는 브라우저는 Origin을 Host와 비교한다. 둘 다 없으면 브라우저 요청이 아니라 쿠키 CSRF 대상이 아니다
  const origin = request.headers.get('origin')
  if (!origin) return null
  // 리버스 프록시(Caddy) 뒤에서는 원래 Host가 X-Forwarded-Host 첫 값에 온다
  const host = request.headers.get('x-forwarded-host')?.split(',')[0].trim() || request.headers.get('host')
  return host && originHost(origin) === host ? null : forbidden()
}

function originHost(origin: string): string | null {
  try {
    return new URL(origin).host
  } catch {
    return null // `Origin: null`(샌드박스 iframe·리다이렉트 체인) 포함
  }
}

function forbidden(): NextResponse {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}
