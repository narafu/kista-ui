// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { HttpMethod } from '@shared/lib/proxy/routeHelpers'
import { findProxyRoute } from './upstream'

// API 경로를 추가·변경하고 표를 빠뜨리면 브라우저 요청이 운영에서 404·405로 막힌다(타입·호출부 테스트는 mockApi라 못 잡는다).
// shared/lib/api-types.ts는 openapi.json에서 생성하므로(npm run gen:types) 같은 경로·메서드를 openapi.json에서 읽는다.
// 생성 타입을 손으로 맞췄다면 openapi.json도 함께 맞춰야 이 검사가 의미가 있다.
const HTTP_METHODS: readonly HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

// 표를 거치지 않는 경로 — 메서드별로 적고 이유를 단다
const NOT_PROXIED: Record<string, { methods: readonly HttpMethod[]; reason: string }> = {
  // 더 구체적인 Route Handler(app/api/**)가 받는다
  '/api/auth/refresh': { methods: ['POST'], reason: 'Route Handler app/api/auth/refresh' },
  '/api/auth/logout': { methods: ['POST'], reason: 'Route Handler app/api/auth/logout' },
  '/api/auth/me': { methods: ['GET', 'DELETE'], reason: 'Route Handler app/api/auth/me' },
  '/api/trades/stream': { methods: ['GET'], reason: 'SSE Route Handler app/api/trades/stream' },
  // 서버(Server Component·Route Handler)만 직접 부른다 — 브라우저가 부르지 않는다
  '/api/meta': { methods: ['GET'], reason: '서버 전용 fetch(domains/meta/api)' },
  '/api/auth/kakao/callback': { methods: ['POST'], reason: '서버 전용 fetch(app/auth/callback)' },
  // 의도적으로 막는다 — 브라우저에 노출하지 않는다
  '/api/auth/dev-token': { methods: ['POST'], reason: 'local 프로파일 개발용(scripts가 api를 직접 부른다)' },
  '/api/auth/dev-admin-token': { methods: ['POST'], reason: 'local 프로파일 개발용' },
  '/api/auth/dev-e2e-token': { methods: ['POST'], reason: 'local 프로파일 개발용' },
  '/api/auth/dev-approve/{userId}': { methods: ['POST'], reason: 'local 프로파일 개발용' },
  // 옛 FCM 토큰 경로 — ui는 FID(/api/fcm/installations)만 쓴다. 운영 옛 토큰 0건(2027-01-01)이라 브라우저에서 막고, api가 경로를 지우면 이 두 줄도 지운다
  '/api/fcm/tokens': { methods: ['POST'], reason: '옛 FCM 토큰 등록(쓰지 않음)' },
  '/api/fcm/tokens/{token}': { methods: ['DELETE'], reason: '옛 FCM 토큰 삭제(쓰지 않음)' },
}

interface SpecPaths { paths: Record<string, Record<string, unknown>> }

function specOperations(): [HttpMethod, string][] {
  const spec = JSON.parse(readFileSync(new URL('../../../openapi.json', import.meta.url), 'utf8')) as SpecPaths
  return Object.entries(spec.paths).flatMap(([pathKey, ops]) =>
    HTTP_METHODS.filter((m) => m.toLowerCase() in ops).map((m): [HttpMethod, string] => [m, pathKey]))
}

const operations = specOperations()
const proxied = operations.filter(([method, pathKey]) => !NOT_PROXIED[pathKey]?.methods.includes(method))

describe('프록시 allowlist와 OpenAPI 경로', () => {
  it('스펙을 읽는다', () => {
    expect(operations.length).toBeGreaterThan(0)
  })

  it.each(proxied)('%s %s는 표가 허용한다', (method, pathKey) => {
    // 경로 변수 자리에 아무 세그먼트나 넣어 실제 요청 경로로 맞춘다
    const route = findProxyRoute(pathKey.replace(/\{[^}]+\}/g, 'x'))
    expect(route, `표에 ${pathKey} 행이 없다`).toBeDefined()
    expect(route?.methods).toContain(method)
  })

  it('예외 목록은 스펙에 있는 경로·메서드만 적는다', () => {
    const inSpec = new Set(operations.map(([m, p]) => `${m} ${p}`))
    const stale = Object.entries(NOT_PROXIED).flatMap(([p, { methods }]) =>
      methods.map((m) => `${m} ${p}`)).filter((op) => !inSpec.has(op))
    expect(stale).toEqual([])
  })
})
