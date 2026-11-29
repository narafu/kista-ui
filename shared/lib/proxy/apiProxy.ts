import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getAuthToken } from '@shared/lib/auth/token'
import { fetchUpstream, type HttpMethod, noContent, relayUpstreamError, unauthorizedJson } from '@shared/lib/proxy/routeHelpers'
import { findProxyRoute, type ProxyRoute, upstreamBaseUrl } from '@shared/lib/proxy/upstream'

// 브라우저 → kista-api/kista-trading 단일 프록시(app/api/[[...path]]). 대상·허용 메서드·공개 여부는 upstream.ts 표
export async function apiProxy(request: NextRequest): Promise<NextResponse> {
  // 인코딩된 원래 경로를 그대로 넘긴다(FCM 토큰 등 경로 값의 `:`·`%2F`를 다시 조립하지 않는다)
  const { pathname, search } = request.nextUrl
  const route = findProxyRoute(pathname)
  if (!route) return NextResponse.json({ error: 'Not Found' }, { status: 404 })
  const method = request.method as HttpMethod
  if (!route.methods.includes(method)) {
    return NextResponse.json({ error: 'Method Not Allowed' }, { status: 405, headers: { Allow: route.methods.join(', ') } })
  }

  const response = await forward(request, route, method, pathname, search)
  if (route.noStore) response.headers.set('Cache-Control', 'no-store')
  return response
}

async function forward(
  request: NextRequest,
  route: ProxyRoute,
  method: HttpMethod,
  pathname: string,
  search: string,
): Promise<NextResponse> {
  const token = route.public ? undefined : await getAuthToken()
  if (!token && !route.public) return unauthorizedJson()

  // 경로 값(FCM 토큰 등)이 서버 로그에 남지 않게 표의 prefix로 적는다
  const label = `${route.prefix.replace(/^\/api\//, '')} ${method}`
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
  let body: string | undefined
  if (method !== 'GET' && method !== 'DELETE') {
    const ct = request.headers.get('content-type')
    if (ct) headers['Content-Type'] = ct
    body = (await request.text()) || undefined
  }

  const res = await fetchUpstream(`${upstreamBaseUrl(route.target)}${pathname}${search}`, {
    method,
    headers,
    body,
    signal: request.signal,
    cache: 'no-store',
  }, label)

  if (!res.ok) return relayUpstreamError(res, label, method)
  if (res.status === 204) return noContent()
  // 본문은 그대로 넘긴다 — 빈 200·JSON 아닌 응답에서 파싱 예외로 500이 나지 않게
  const text = await res.text()
  if (!text) return new NextResponse(null, { status: res.status })
  return new NextResponse(text, { status: res.status, headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' } })
}
