import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { ApiHandlers } from '@testing/mockApi'
import { account } from '@domains/account/model/fixtures'
import { strategyTypeMeta, testMeta } from '@domains/meta/__fixtures__/testMeta'
import { readJwtClaims } from '@shared/lib/auth/jwt'

// 스모크용 kista-api 대역 — standalone 서버의 API_BASE_URL이 여기를 가리킨다. 스모크 테스트가 실제로 기대는 응답만 둔다.
// 등록하지 않은 조회는 404라 일부 구역(차트·체결 등)이 오류 상태로 그려지는 것은 의도한 것이다 — 테스트는 그 구역을 보지 않는다.
// 경로와 응답 모양은 ApiHandlers(OpenAPI paths)로 타입 검사한다 — 스펙에서 경로가 사라지거나 모양이 바뀌면 typecheck가 여기를 짚는다

// 관리자 개요 카드 값 — 화면의 다른 숫자와 겹치지 않게 골라 fake-api.spec.ts가 그대로 찾는다
export const FAKE_TOTAL_USERS = 4729

const routes: ApiHandlers = {
  // 전략 등록 폼은 유형·종목 메타가 있어야 칸을 그린다
  'GET /api/meta': {
    ...testMeta,
    tickers: [{ code: 'TQQQ', description: 'TQQQ', targetProfitRate: 0 }],
    strategyTypes: [
      strategyTypeMeta({
        code: 'INFINITE', label: '무한매수법', availableTickers: ['TQQQ'], divisionCounts: [20, 40],
        fields: { ticker: { customizable: true, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' } },
      }),
      strategyTypeMeta({
        code: 'DCA', label: '적립식', availableTickers: ['TQQQ'], orderTypes: ['MOO', 'MOC'], directions: ['BUY', 'SELL'],
        frequencies: ['DAILY', 'WEEKLY', 'MONTHLY'],
        fields: { ticker: { customizable: true, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' } },
      }),
    ],
  },
  // 계좌가 하나도 없으면 대시보드가 빈 안내(DashboardEmpty)를 그려 개요·오늘의 주문을 볼 수 없다
  'GET /api/accounts': { items: [account()] },
  // 전략 등록 화면은 서버에서 계좌를 먼저 받는다
  'GET /api/accounts/{id}': account(),
  // 빈 목록이면 사용자 표가 그려지지 않는다
  // 관리자 스모크의 로그인 계정 — 사용자 목록의 본인 행과 id가 같다
  'GET /api/auth/me': {
    id: 'e2e-admin', nickname: 'e2e 관리자', status: 'ACTIVE', role: 'ADMIN',
    hasTelegram: false, notificationChannel: 'NONE', notificationPrefs: {}, strategySuggestions: [],
  },
  'GET /api/admin/users': {
    items: [
      { id: 'e2e-user', nickname: 'e2e 사용자', status: 'ACTIVE', role: 'USER', createdAt: '2026-12-01T00:00:00Z' },
      { id: 'e2e-admin', nickname: 'e2e 관리자', status: 'ACTIVE', role: 'ADMIN', createdAt: '2026-12-01T00:00:00Z' },
    ],
    hasMore: false,
    nextCursor: null,
  },
  'GET /api/admin/dashboard/stats': { totalUsers: FAKE_TOTAL_USERS, pendingCount: 0, activeCount: 3, rejectedCount: 1, totalAccounts: 0 },
}

// 경로 변수는 값을 가리지 않는다 — 없는 자원의 화면은 등록하지 않은 경로로 본다
const matchers = Object.entries(routes).map(([key, body]) => ({
  pattern: new RegExp(`^${key.replace(/\{\w+\}/g, '[^/]+')}$`), body: body as unknown,
}))

function handle(req: IncomingMessage, res: ServerResponse) {
  const { pathname } = new URL(req.url ?? '/', 'http://fake-api')
  const body = matchers.find(({ pattern }) => pattern.test(`${req.method} ${pathname}`))?.body
  req.resume()
  if (body === undefined) {
    console.log(`[fake-api] 등록하지 않은 요청 ${req.method} ${pathname}`)
    res.writeHead(404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ detail: 'fake-api: 등록하지 않은 경로' }))
    return
  }
  // 내 정보의 상태는 토큰을 따른다 — 어긋나면 승인 대기 화면이 대시보드로 가려다 proxy에 되돌려진다
  const status = pathname === '/api/auth/me' ? readJwtClaims(req.headers.authorization ?? '')?.status : undefined
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(status ? { ...body, status } : body))
}

/** 대역을 띄우고 닫는 함수를 돌려준다 */
export async function startFakeApi(port: number): Promise<() => Promise<void>> {
  const server = createServer(handle)
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  return () => new Promise((resolve) => server.close(() => resolve()))
}
