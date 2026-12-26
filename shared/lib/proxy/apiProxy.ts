import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getApiBaseUrl } from '@shared/lib/env'
import { getAuthToken } from '@shared/lib/auth/token'
import { fetchUpstream, type HttpMethod, noContent, noStore, relayUpstreamError, unauthorizedJson } from '@shared/lib/proxy/routeHelpers'
import { findProxyRoute, type ProxyRoute } from '@shared/lib/proxy/upstream'
import { rejectCrossSiteWrite } from '@shared/lib/proxy/originGuard'

// 브라우저 → kista-api 단일 프록시(app/api/[[...path]]). 허용 메서드·공개 여부는 upstream.ts 표
export async function apiProxy(request: NextRequest): Promise<NextResponse> {
  const crossSite = rejectCrossSiteWrite(request)
  if (crossSite) return crossSite
  // 인코딩된 원래 경로를 그대로 넘긴다(경로 값을 다시 조립하지 않는다). `/`·`.`가 인코딩된 값은 아래 isSafePath가 404로 막는다 —
  // FCM 토큰은 [A-Za-z0-9_:-]라 걸리지 않는다
  const { pathname, search } = request.nextUrl
  const route = isSafePath(pathname) ? findProxyRoute(pathname) : undefined
  if (!route) return NextResponse.json({ error: 'Not Found' }, { status: 404 })
  const method = request.method as HttpMethod
  if (!route.methods.includes(method)) {
    return NextResponse.json({ error: 'Method Not Allowed' }, { status: 405, headers: { Allow: route.methods.join(', ') } })
  }

  const response = await forward(request, route, method, pathname, search)
  return route.public ? response : noStore(response)
}

// 인코딩된 경로를 그대로 넘기므로 매칭한 문자열과 백엔드가 해석하는 경로가 달라질 여지를 막는다:
// 경로 구분자·dot의 인코딩, 매트릭스 파라미터(`;`와 `%3B`), 역슬래시, 이중 인코딩(`%25`), 제어 문자, 빈 세그먼트.
// 글자 그대로의 dot 세그먼트는 URL 파서가 이미 접어 nextUrl.pathname에 남지 않는다
const UNSAFE_PATH = /;|\\|%2f|%5c|%2e|%3b|%25|%[01][0-9a-f]|%7f|\/\//i

function isSafePath(pathname: string): boolean {
  return !UNSAFE_PATH.test(pathname)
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
    const text = route.maxBodyBytes ? await readLimited(request, route.maxBodyBytes) : await request.text()
    if (text === null) return NextResponse.json({ error: 'Payload Too Large' }, { status: 413 })
    body = text || undefined
  }

  const res = await fetchUpstream(`${getApiBaseUrl()}${pathname}${search}`, {
    method,
    headers,
    body,
    signal: request.signal,
    cache: 'no-store',
  }, label)

  if (!res.ok) return relayUpstreamError(res, label, method)
  if (res.status === 204) return noContent()
  if (route.download) return relayDownload(res, label)
  // 빈 200은 빈 응답으로(파싱 예외로 500이 나지 않게). 본문은 JSON만 넘긴다 — 다른 타입을 그대로 내보내면
  // 같은 출처 응답으로 렌더될 수 있다
  const text = await res.text()
  if (!text) return new NextResponse(null, { status: res.status })
  if (!res.headers.get('content-type')?.includes('json')) {
    console.error(`[${label}] non-JSON ${res.status} response`)
    return NextResponse.json({ error: 'Failed' }, { status: 502 })
  }
  return new NextResponse(text, { status: res.status, headers: { 'Content-Type': 'application/json' } })
}

// 상한을 넘으면 null. Content-Length는 없거나 틀릴 수 있어 실제로 읽은 바이트도 센다
async function readLimited(request: NextRequest, maxBytes: number): Promise<string | null> {
  if (Number(request.headers.get('content-length')) > maxBytes) return null
  const reader = request.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let text = ''
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      return null
    }
    text += decoder.decode(value, { stream: true })
  }
}

// 다운로드 경로는 첨부(attachment) CSV만 넘긴다 — 브라우저가 렌더하지 않고 파일로 받으므로 같은 출처 렌더 위험이 없다.
// 본문은 스트림 그대로 넘긴다(text()로 읽으면 UTF-8 decode가 서버가 Excel용으로 넣은 BOM을 떼어낸다)
function relayDownload(res: Response, label: string): NextResponse {
  const contentType = res.headers.get('content-type') ?? ''
  const disposition = res.headers.get('content-disposition') ?? ''
  if (!contentType.startsWith('text/csv') || !disposition.startsWith('attachment')) {
    console.error(`[${label}] non-attachment ${res.status} response`)
    return NextResponse.json({ error: 'Failed' }, { status: 502 })
  }
  return new NextResponse(res.body, {
    status: res.status,
    headers: { 'Content-Type': contentType, 'Content-Disposition': disposition, 'X-Content-Type-Options': 'nosniff' },
  })
}
