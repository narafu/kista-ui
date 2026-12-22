import { describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { ApiError } from '@shared/api/errors'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { invalidateApiPaths, resourcePath } from './cachePolicy'

describe('resourcePath', () => {
  it.each([
    ['/api/finance/transactions', '/api/finance'],
    ['/api/finance/transactions/{id}/share', '/api/finance'],
    ['/api/trading-cycles/{id}/pause', '/api/trading-cycles'],
    ['/api/accounts/{accountId}/trading-cycles', '/api/accounts'],
    ['/api/admin/users/{id}/approve', '/api/admin/users'],
    ['/api/admin/finance/categories/{id}', '/api/admin/finance'],
    ['/api/admin/privacy-trade-bases/{baseId}/orders/{orderId}', '/api/admin/privacy-trade-bases'],
  ])('%s → %s', (path, expected) => {
    expect(resourcePath(path)).toBe(expected)
  })
})

// 전역 MutationCache 규칙 — $api mutation(키 [method, '/api/…'])에만 걸리고 옛 hook mutation은 건드리지 않는다
describe('createQueryClient MutationCache', () => {
  function setup() {
    const qc = createQueryClient()
    const keys = {
      list: ['get', '/api/finance/transactions', { params: { query: { month: '2026-11' } } }],
      detail: ['get', '/api/finance/transactions/{id}', { params: { path: { id: 't1' } } }],
      lookalike: ['get', '/api/financex'],
      other: ['get', '/api/accounts'],
      legacy: ['finance', 'transactions'],
    } as const
    for (const key of Object.values(keys)) qc.setQueryData(key, 1)
    const run = (mutationKey: readonly unknown[], opts: { meta?: Record<string, unknown>; fail?: unknown; variables?: unknown } = {}) =>
      qc.getMutationCache().build(qc, {
        mutationKey,
        meta: opts.meta,
        mutationFn: async () => { if (opts.fail) throw opts.fail; return null },
      }).execute(opts.variables).catch(() => undefined)
    const invalidated = () => Object.entries(keys).filter(([, k]) => qc.getQueryState(k)?.isInvalidated).map(([n]) => n)
    const has = (name: keyof typeof keys) => qc.getQueryState(keys[name]) !== undefined
    return { run, invalidated, has }
  }

  it('성공하면 리소스 경로로 시작하는 GET만 무효화한다(세그먼트 경계)', async () => {
    const { run, invalidated } = setup()
    await run(['patch', '/api/finance/transactions/{id}/share'])
    expect(invalidated()).toEqual(['list', 'detail'])
  })

  it('meta.invalidates로 다른 리소스를 더하고, invalidate:false면 무효화하지 않는다', async () => {
    const a = setup()
    await a.run(['post', '/api/finance/transactions'], { meta: { invalidates: ['/api/accounts'] } })
    expect(a.invalidated()).toEqual(['list', 'detail', 'other'])
    const b = setup()
    await b.run(['post', '/api/finance/transactions'], { meta: { invalidate: false } })
    expect(b.invalidated()).toEqual([])
  })

  it('DELETE는 지운 그 항목의 GET을 캐시에서 빼고(다시 받지 않는다) 나머지를 무효화한다', async () => {
    const { run, invalidated, has } = setup()
    await run(['delete', '/api/finance/transactions/{id}'], { variables: { params: { path: { id: 't1' } } } })
    expect(has('detail')).toBe(false)
    expect(invalidated()).toEqual(['list'])
  })

  it('호출부가 키에 원소를 더해도 $api mutation으로 본다', async () => {
    const { run, invalidated } = setup()
    await run(['post', '/api/finance/transactions', 'scope'])
    expect(invalidated()).toEqual(['list', 'detail'])
  })

  it('409 MONTH_CLOSED로 실패하면 월 마감 목록만 다시 받는다(다른 실패는 무효화하지 않는다)', async () => {
    const qc = createQueryClient()
    const closings = ['get', '/api/finance/monthly-closings'] as const
    const list = ['get', '/api/finance/transactions'] as const
    qc.setQueryData(closings, 1)
    qc.setQueryData(list, 1)
    const run = (fail: unknown) => qc.getMutationCache().build(qc, {
      mutationKey: ['put', '/api/finance/transactions/{id}'],
      mutationFn: async () => { throw fail },
    }).execute(undefined).catch(() => undefined)

    await run(new ApiError(400, { detail: 'x' }))
    expect(qc.getQueryState(closings)?.isInvalidated).toBe(false)

    await run(new ApiError(409, { detail: '기록 점검이 완료된 달입니다.', code: 'MONTH_CLOSED' }))
    expect(qc.getQueryState(closings)?.isInvalidated).toBe(true)
    expect(qc.getQueryState(list)?.isInvalidated).toBe(false)
  })

  it('옛 키 mutation에는 무효화도 토스트도 하지 않는다', async () => {
    const spy = vi.spyOn(toast, 'error')
    const { run, invalidated } = setup()
    await run(['finance', 'save'])
    await run(['finance', 'save'], { fail: new ApiError(400, { detail: 'x' }) })
    expect(invalidated()).toEqual([])
    await new Promise((r) => setTimeout(r, 0)) // 토스트는 sonner를 동적 import한 뒤에 뜬다
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('실패하면 서버 detail을 토스트로 한 번 띄우고, silent면 띄우지 않는다', async () => {
    const spy = vi.spyOn(toast, 'error')
    const { run } = setup()
    await run(['post', '/api/finance/transactions'], { fail: new ApiError(400, { detail: '예산을 넘었습니다.', fieldErrors: [{ field: 'amount', detail: 'x' }] }) })
    await vi.waitFor(() => expect(spy).toHaveBeenCalledExactlyOnceWith('예산을 넘었습니다.'))
    spy.mockClear()
    await run(['post', '/api/finance/transactions'], { fail: new ApiError(500, null) })
    await vi.waitFor(() => expect(spy).toHaveBeenCalledExactlyOnceWith('요청을 처리하지 못했습니다.'))
    spy.mockClear()
    await run(['post', '/api/finance/transactions'], { fail: new ApiError(400, { detail: 'x' }), meta: { silent: true } })
    await new Promise((r) => setTimeout(r, 0))
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})

describe('invalidateApiPaths', () => {
  it('접두는 하위 경로까지, exact는 그 경로만 무효화한다', async () => {
    const qc = createQueryClient()
    const base = ['get', '/api/stats/housing-benchmark', { params: { query: { scope: 'PORTFOLIO' } } }] as const
    const series = ['get', '/api/stats/housing-benchmark/series'] as const
    qc.setQueryData(base, 1)
    qc.setQueryData(series, 1)
    await invalidateApiPaths(qc, ['/api/stats/housing-benchmark'], { exact: true })
    expect([qc.getQueryState(base)?.isInvalidated, qc.getQueryState(series)?.isInvalidated]).toEqual([true, false])
    await invalidateApiPaths(qc, ['/api/stats'])
    expect(qc.getQueryState(series)?.isInvalidated).toBe(true)
  })
})

describe('STALE_TIMES', () => {
  it('경로 키 쿼리에 그 경로의 staleTime이 붙고(init 무관) 다른 경로에는 기본값이 남는다', () => {
    const qc = createQueryClient()
    const holidays = qc.getQueryDefaults(['get', '/api/market/holidays', { params: { query: { year: 2026, month: 11 } } }])
    expect(holidays.staleTime).toBe(24 * 60 * 60_000)
    expect(qc.getQueryDefaults(['get', '/api/market/holidays-x']).staleTime).toBeUndefined()
  })
})
