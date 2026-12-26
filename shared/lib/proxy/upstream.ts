import type { HttpMethod } from '@shared/lib/proxy/routeHelpers'

// 브라우저 프록시(app/api/[[...path]]) allowlist 표.
// 프록시에는 allowlist다 — 표에 없는 경로는 404, 없는 메서드는 405로 막아 kista-api 내부 경로(/api/internal/** 등)를 노출하지 않는다.
// auth/{logout,me,refresh}·trades/stream·health는 더 구체적인 Route Handler가 따로 있어 여기 오지 않는다.
export interface ProxyRoute {
  prefix: string
  methods: readonly HttpMethod[]
  // 하위 경로 없이 prefix 그대로만 받는다(정적 엔드포인트)
  exact?: true
  // 비인증 공개 엔드포인트 — 쿠키 토큰을 읽지도 붙이지도 않는다. kista-api JwtAuthFilter는 permitAll 경로에서도
  // 무효 토큰(만료·블랙리스트·stale role)에 401을 줘, 붙이면 비회원이 브라우저 세션 로그아웃을 맞는다.
  // 이 표시가 없는 경로의 업스트림 응답과 401에는 no-store가 붙는다(apiProxy)
  public?: true
  // 파일 다운로드(CSV) — 2xx에서 업스트림이 text/csv + Content-Disposition: attachment를 줄 때만 본문을 바이트 그대로 넘긴다
  download?: true
  // 요청 본문 상한(바이트). 넘으면 끝까지 읽지 않고 413을 준다
  maxBodyBytes?: number
}

const ALL: readonly HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

// 앞에서부터 첫 일치
const PROXY_ROUTES: readonly ProxyRoute[] = [
  { prefix: '/api/accounts', methods: ALL },
  // 승인 재신청(대기·반려 화면). 성공 뒤 상태 클레임이 바뀌므로 호출부(domains/user reapply)가 AT를 갱신한다
  { prefix: '/api/auth/approval-requests', methods: ['POST'], exact: true },
  { prefix: '/api/admin', methods: ALL },
  { prefix: '/api/backtest', methods: ['GET'], exact: true },
  // DCA 백테스트 — 규칙 목록을 본문으로 받는 실행과 공포탐욕 이력 시작일
  { prefix: '/api/backtest/dca', methods: ['POST'], exact: true },
  { prefix: '/api/backtest/dca/coverage', methods: ['GET'], exact: true },
  // 로그인 전 화면(error.tsx·global-error.tsx)에서도 오류 리포트를 보낸다
  // 누구나 보낼 수 있어 본문을 제한한다(kista-api Caddy도 이 경로를 약 32KB로 제한한다)
  { prefix: '/api/client-errors', methods: ['POST'], exact: true, public: true, maxBodyBytes: 32 * 1024 },
  { prefix: '/api/daily-trades', methods: ['GET'], exact: true },
  { prefix: '/api/fcm/installations', methods: ['POST'], exact: true },
  // 위 행이 정확한 경로를 먼저 받으므로 이 행은 /api/fcm/installations/{fid}만 받는다(아래 tokens도 같다)
  { prefix: '/api/fcm/installations', methods: ['DELETE'] },
  { prefix: '/api/fcm/tokens', methods: ['POST'], exact: true },
  { prefix: '/api/fcm/tokens', methods: ['DELETE'] },
  // 가계부 CSV 내보내기 — 아래 /api/finance 행보다 먼저 받아야 download가 붙는다
  { prefix: '/api/finance/transactions/export', methods: ['GET'], exact: true, download: true },
  { prefix: '/api/finance/asset-snapshots/export', methods: ['GET'], exact: true, download: true },
  { prefix: '/api/finance', methods: ALL },
  // 사용자별 응답 엔드포인트는 여기 두지 않는다(Bearer를 넘기지 않는다)
  { prefix: '/api/market', methods: ['GET'], public: true },
  { prefix: '/api/orders', methods: ['GET', 'DELETE'] },
  { prefix: '/api/settings', methods: ALL },
  { prefix: '/api/stats', methods: ['GET'] },
  { prefix: '/api/trading-cycles', methods: ALL },
]

// pathname은 쿼리 없는 경로. 세그먼트 경계로 맞춘다(/api/accountsx는 /api/accounts가 아니다)
export function findProxyRoute(pathname: string): ProxyRoute | undefined {
  return PROXY_ROUTES.find((r) => pathname === r.prefix || (!r.exact && pathname.startsWith(`${r.prefix}/`)))
}
