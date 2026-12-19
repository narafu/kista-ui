import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { testMeta } from '../../domains/meta/__fixtures__/testMeta'
import type { Schema } from '../../shared/lib/api-schema'
import { readClaims } from './fakeToken'

// 스모크용 kista-api 대역 — standalone 서버가 서버 렌더에서 부르는 최소 응답만 준다(API_BASE_URL이 여기를 가리킨다).
// 화면 골격(제목·표 머리)과 인증 분기만 보는 테스트라 목록은 비우고, 등록하지 않은 요청은 404와 로그로 남긴다.
// 응답 모양은 OpenAPI 스키마 타입으로 검사한다 — 스펙이 바뀌면 typecheck가 여기를 짚는다

type Reply = { status: number; body?: unknown }
type Route = (req: IncomingMessage) => Reply

const ok = (body: unknown): Reply => ({ status: 200, body })

const ADMIN_USER: Schema<'AdminUserResponse'> = {
  id: '00000000-0000-0000-0000-00000000e2e1', nickname: 'e2e 사용자', status: 'ACTIVE', role: 'USER', createdAt: '2026-12-01T00:00:00Z',
}

// 계좌가 하나도 없으면 대시보드가 빈 안내(DashboardEmpty)를 그려 개요·오늘의 주문을 볼 수 없다
const MOCK_ACCOUNT: Schema<'AccountResponse'> = {
  id: '00000000-0000-0000-0000-00000000e2ea', nickname: 'e2e 모의계좌', broker: 'MOCK', currency: 'USD', apiKeyExpiry: { status: 'NONE' },
}

// 장 날짜는 KST 오늘 — 시각에 따라 문구가 달라지는 분기는 단언하지 않는다
const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)

// 경로 변수가 있는 경로는 템플릿 그대로 적는다 — handle이 {…}를 한 세그먼트로 맞춘다
const routes: Record<string, Route> = {
  'GET /api/meta': () => ok(testMeta satisfies Schema<'MetaBundle'>),
  'GET /api/market/holidays': () => ok({ items: [] } satisfies Schema<'ItemsString'>),
  'GET /api/market/session': () => ok({ tradeDateKst: kstToday(), tradingDay: true } satisfies Schema<'MarketSessionResponse'>),
  'GET /api/accounts': () => ok({ items: [MOCK_ACCOUNT] } satisfies Schema<'ItemsAccountResponse'>),
  'GET /api/accounts/{accountId}/trading-cycles/previews': () => ok({}),
  'GET /api/trading-cycles': () => ok({ items: [] } satisfies Schema<'ItemsTradingCycleResponse'>),
  'GET /api/auth/me': (req) => {
    const claims = readClaims(req.headers.authorization?.replace(/^Bearer /, ''))
    if (!claims) return { status: 401 }
    return ok({
      id: claims.sub, nickname: 'e2e', status: claims.status, role: claims.role ?? 'USER',
      hasTelegram: false, notificationChannel: 'NONE', notificationPrefs: {}, strategySuggestions: [],
    } satisfies Schema<'UserResponse'>)
  },
  'GET /api/admin/dashboard/stats': () =>
    ok({ totalUsers: 1, pendingCount: 0, activeCount: 1, rejectedCount: 0, totalAccounts: 0 } satisfies Schema<'AdminDashboardResponse'>),
  'GET /api/admin/users': () => ok({ items: [ADMIN_USER], hasMore: false, nextCursor: null } satisfies Schema<'CursorPageAdminUserResponse'>),
  'POST /api/client-errors': () => ({ status: 204 }),
}

const matchers = Object.entries(routes).map(([key, route]) => {
  const [method, template] = key.split(' ')
  const pattern = new RegExp(`^${template.replace(/\{[^}]+\}/g, '[^/]+')}$`)
  return { matches: (m: string, path: string) => m === method && pattern.test(path), route }
})

function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://fake-api')
  const route = matchers.find((m) => m.matches(req.method ?? '', url.pathname))?.route
  const reply = route ? route(req) : { status: 404, body: { detail: 'fake-api: 등록하지 않은 경로' } }
  if (!route) console.log(`[fake-api] 등록하지 않은 요청 ${req.method} ${url.pathname}`)
  req.resume()
  res.writeHead(reply.status, reply.body === undefined ? {} : { 'Content-Type': 'application/json' })
  res.end(reply.body === undefined ? undefined : JSON.stringify(reply.body))
}

/** 대역을 띄우고 닫는 함수를 돌려준다 */
export async function startFakeApi(port: number): Promise<() => Promise<void>> {
  const server = createServer(handle)
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  return () => new Promise((resolve) => server.close(() => resolve()))
}
