import createFetchClient, { type Client, type Middleware } from 'openapi-fetch'
import createClient from 'openapi-react-query'
import type { paths } from '@shared/lib/api-types'
import { ApiError } from '@shared/api/errors'
import { fetchWithSession } from '@shared/lib/auth/browserSession'
import { getApiBaseUrl } from '@shared/lib/env'
import { findProxyRoute } from '@shared/lib/proxy/upstream'

// OpenAPI 경로가 곧 요청·캐시 키다(지침서 02). `$api.useQuery('get', '/api/…')`·`$api.queryOptions(…)`·`$api.useMutation(…)`.
// 키는 [method, 템플릿 경로, init]이고 클라이언트와 무관하다 — 서버 prefetch(createServerApi)와 브라우저 $api가 같은 키를 만든다.
// init에는 params·body만 넣는다(토큰·헤더·signal을 넣으면 키가 갈라진다).

// !ok 응답을 ApiError로 던진다 — openapi-fetch는 빈 본문 실패를 성공으로 넘기고, 기존 apiMsg·isServerRestarting·apiFieldErrors는 ApiError를 본다
const throwOnError: Middleware = {
  async onResponse({ response }) {
    if (response.ok) return undefined
    let body: unknown = null
    try { body = await response.clone().json() } catch {}
    throw new ApiError(response.status, body)
  },
}

// 브라우저 전송: 같은 origin의 Route Handler(단일 프록시)를 부른다. 401 갱신·로그아웃은 fetchWithSession이 맡는다.
// 호출 시점의 globalThis.fetch를 읽는다(테스트 mockApi가 전역 fetch를 바꾼다)
async function browserFetch(request: Request): Promise<Response> {
  if (typeof window === 'undefined') throw new Error('$api는 브라우저 전용이다 — 서버는 createServerApi(token)로 prefetch한다')
  const original = request.clone() // 본문은 한 번만 읽힌다 — 보낼 때마다 사본을 뜬다
  return fetchWithSession(() => globalThis.fetch(original.clone()), { reloadOnStale: request.method === 'GET' })
}

// openapi-fetch는 new Request(baseUrl + path)를 만든다 — Node의 Request는 상대 URL을 받지 않아 origin을 붙인다
const browserOrigin = () => (typeof window === 'undefined' ? 'http://localhost' : window.location.origin)

function withErrors(client: Client<paths>): Client<paths> {
  client.use(throwOnError)
  return client
}

export const api = withErrors(createFetchClient<paths>({ baseUrl: browserOrigin(), fetch: browserFetch }))
export const $api = createClient(api)
// $api와 createServerApi(token)의 공통 모양 — 서버·브라우저가 같은 queryOptions 빌더를 쓸 때 인자 타입
export type ApiQueryClient = typeof $api

// 서버 컴포넌트 prefetch용 — 요청마다 토큰을 넣은 클라이언트를 만든다(queryFn은 QueryClient를 받지 않아 토큰을 키 밖에서 넣는다).
// 공개 경로(프록시 표의 public 행)에는 토큰을 붙이지 않는다 — 만료 AT를 붙이면 permitAll 경로도 401이다.
// 인증 데이터라 Next Data Cache를 쓰지 않는다
export function createServerApi(token: string | undefined) {
  const client = withErrors(createFetchClient<paths>({
    baseUrl: getApiBaseUrl(),
    fetch: (request: Request) => globalThis.fetch(request, { cache: 'no-store' }),
  }))
  // 공개 판정은 템플릿 경로(schemaPath)로 — 실제 URL은 API_BASE_URL의 경로 접두가 붙을 수 있다
  if (token) client.use({
    onRequest({ request, schemaPath }) {
      if (!findProxyRoute(schemaPath)?.public) request.headers.set('Authorization', `Bearer ${token}`)
      return request
    },
  })
  return createClient(client)
}
