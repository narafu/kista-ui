import { getApiBaseUrl, getTradingApiBaseUrl } from '@shared/lib/env'
import type { HttpMethod } from '@shared/lib/proxy/routeHelpers'

// 경로 → 백엔드 프로세스 표. 브라우저 프록시(app/api/[[...path]])와 서버 직결(apiFetch)이 함께 쓴다.
// 프록시에는 allowlist다 — 표에 없는 경로는 404, 없는 메서드는 405로 막아 kista-api 내부 경로(/api/internal/** 등)를 노출하지 않는다.
// auth/*·trades/stream·health는 더 구체적인 Route Handler가 따로 있어 여기 오지 않는다.
export interface ProxyRoute {
  prefix: string
  target: 'api' | 'trading'
  methods: readonly HttpMethod[]
  // 하위 경로 없이 prefix 그대로만 받는다(정적 엔드포인트)
  exact?: true
  // 비인증 공개 엔드포인트 — 쿠키 토큰을 읽지도 붙이지도 않는다. kista-api JwtAuthFilter는 permitAll 경로에서도
  // 무효 토큰(만료·블랙리스트·stale role)에 401을 줘, 붙이면 비회원이 clientFetch 로그아웃을 맞는다
  public?: true
  // 운영 판단용 가변 데이터 — 브라우저 HTTP 캐시에 남기지 않는다
  noStore?: true
}

const ALL: readonly HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

// 앞에서부터 첫 일치. housing-benchmark는 /api/stats보다 먼저 와야 한다
const PROXY_ROUTES: readonly ProxyRoute[] = [
  { prefix: '/api/accounts', target: 'trading', methods: ALL },
  { prefix: '/api/admin', target: 'api', methods: ALL, noStore: true },
  { prefix: '/api/backtest', target: 'trading', methods: ['GET'], exact: true },
  // 로그인 전 화면(error.tsx·global-error.tsx)에서도 오류 리포트를 보낸다
  { prefix: '/api/client-errors', target: 'api', methods: ['POST'], exact: true, public: true },
  { prefix: '/api/daily-trades', target: 'trading', methods: ['GET'], exact: true },
  { prefix: '/api/fcm/tokens', target: 'api', methods: ['POST'], exact: true },
  // 위 행이 정확한 경로를 먼저 받으므로 이 행은 /api/fcm/tokens/{token}만 받는다
  { prefix: '/api/fcm/tokens', target: 'api', methods: ['DELETE'] },
  { prefix: '/api/finance', target: 'api', methods: ALL },
  // 사용자별 응답 엔드포인트는 여기 두지 않는다(Bearer를 넘기지 않는다)
  { prefix: '/api/market', target: 'api', methods: ['GET'], public: true },
  { prefix: '/api/orders', target: 'trading', methods: ['GET', 'DELETE'] },
  { prefix: '/api/settings', target: 'api', methods: ALL },
  { prefix: '/api/stats/housing-benchmark', target: 'api', methods: ['GET'] },
  { prefix: '/api/stats', target: 'trading', methods: ['GET'] },
  { prefix: '/api/trading-cycles', target: 'trading', methods: ALL },
]

// pathname은 쿼리 없는 경로. 세그먼트 경계로 맞춘다(/api/accountsx는 /api/accounts가 아니다)
export function findProxyRoute(pathname: string): ProxyRoute | undefined {
  return PROXY_ROUTES.find((r) => pathname === r.prefix || (!r.exact && pathname.startsWith(`${r.prefix}/`)))
}

export function upstreamBaseUrl(target: ProxyRoute['target']): string {
  return target === 'trading' ? getTradingApiBaseUrl() : getApiBaseUrl()
}

// 서버 직결용. 표에 없는 경로(/api/meta 등)는 kista-api
export function resolveUpstream(path: string): string {
  return upstreamBaseUrl(findProxyRoute(path.split('?')[0])?.target ?? 'api')
}
