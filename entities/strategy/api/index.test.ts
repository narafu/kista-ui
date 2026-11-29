import { describe, expect, it, vi } from 'vitest'

const fetchEitherMock = vi.fn()

vi.mock('@shared/lib/api-client', async () => ({
  ...(await vi.importActual<typeof import('@shared/lib/api-client')>('@shared/lib/api-client')),
  fetchEither: (...args: unknown[]) => fetchEitherMock(...args),
  clientFetch: vi.fn(),
  jsonBody: (method: string, body: unknown) => ({ method, body: JSON.stringify(body) }),
}))

describe('DCA api', () => {
  it('reconfigureDca는 PUT /dca-config로 rules 객체만 보낸다', async () => {
    const { reconfigureDca } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ id: 's1', accountId: 'a1', type: 'DCA', status: 'ACTIVE', ticker: 'UPRO', cycleSeedType: 'NONE', isReverseMode: false, dca: null })
    const body = { rules: [{ ruleKey: null, direction: 'BUY' as const, frequency: 'DAILY' as const, dayOfWeek: null, dayOfMonth: null, orderType: 'MOO' as const, sizing: { type: 'AMOUNT' as const, amount: 100, percent: null }, shortfall: 'PARTIAL' as const, conditions: [] }] }
    await reconfigureDca('s1', body)
    expect(fetchEitherMock).toHaveBeenLastCalledWith(
      expect.stringContaining('/api/trading-cycles/s1/dca-config'),
      { method: 'PUT', body: JSON.stringify(body) },
      undefined,
    )
  })

  it('listDcaExecutions는 커서·필터를 쿼리에 싣고 빈 값은 뺀다', async () => {
    const { listDcaExecutions } = await import('./index')
    fetchEitherMock.mockResolvedValue({ items: [], hasMore: false })
    await listDcaExecutions('s1', { size: 10, cursor: 'c1', from: '2026-01-01', to: '2026-01-31', direction: 'SELL', ruleKey: 'k1' }, 'tok')
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/trading-cycles/s1/dca-executions?cursor=c1&size=10&from=2026-01-01&to=2026-01-31&direction=SELL&ruleKey=k1', undefined, 'tok')
    await listDcaExecutions('s1', { size: 10, from: undefined, ruleKey: '' })
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/trading-cycles/s1/dca-executions?size=10', undefined, undefined)
  })

  it('listDcaExecutions는 커서 봉투를 그대로 반환한다', async () => {
    const { listDcaExecutions } = await import('./index')
    const page = { items: [{ ruleKey: 'k1', direction: 'BUY', kstTradeDate: '2026-09-30', usSessionDate: '2026-09-29', status: 'ORDERED', quantity: 3, order: { id: 'o1', status: 'FILLED', filledQuantity: 3, filledPrice: 87.4 } }], nextCursor: 'next1', hasMore: true }
    fetchEitherMock.mockResolvedValueOnce(page)
    expect(await listDcaExecutions('s1', { size: 20 })).toBe(page)
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/trading-cycles/s1/dca-executions?size=20', undefined, undefined)
  })
})

describe('reconfigureVr', () => {
  it('reconfigureVr는 PUT /api/trading-cycles/{id}/vr-config 로 요청하고 응답을 그대로 반환한다', async () => {
    const { reconfigureVr } = await import('./index')
    const saved = { id: 'strategy-1', type: 'VR' }
    fetchEitherMock.mockResolvedValueOnce(saved)
    expect(await reconfigureVr('strategy-1', { bandWidth: 20 })).toBe(saved)
    expect(fetchEitherMock).toHaveBeenCalledWith(
      '/api/trading-cycles/strategy-1/vr-config',
      { method: 'PUT', body: JSON.stringify({ bandWidth: 20 }) },
      undefined,
    )
  })

  it('injectCapital은 POST /api/trading-cycles/{id}/capital-injection 로 요청한다', async () => {
    const { injectCapital } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ id: 'strategy-1' })
    await injectCapital('strategy-1', { depositAmount: 500, shares: 10, sharePrice: 62.5 })
    expect(fetchEitherMock).toHaveBeenCalledWith(
      '/api/trading-cycles/strategy-1/capital-injection',
      { method: 'POST', body: JSON.stringify({ depositAmount: 500, shares: 10, sharePrice: 62.5 }) },
      undefined,
    )
  })

  it('validateStrategy는 대상별 경로로 바디를 POST하고 200 응답을 그대로 반환한다', async () => {
    const { validateStrategy } = await import('./index')
    const response = {
      fieldErrors: [{ field: 'ticker', detail: '이미 등록된 종목입니다.' }],
      warnings: [],
      derived: { basePrice: 50, minSeed: 1000, skipReason: null, availableCash: 1234.5 },
    }
    fetchEitherMock.mockResolvedValueOnce(response)
    const result = await validateStrategy({ kind: 'create', accountId: 'a1' }, { type: 'INFINITE' })
    expect(fetchEitherMock).toHaveBeenLastCalledWith(
      '/api/accounts/a1/trading-cycle-validations',
      { method: 'POST', body: JSON.stringify({ type: 'INFINITE' }) },
    )
    expect(result).toBe(response)

    fetchEitherMock.mockResolvedValueOnce({ fieldErrors: [], warnings: [], derived: {} })
    await validateStrategy({ kind: 'update', strategyId: 's1' }, {})
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/trading-cycles/s1/update-validations', expect.anything())
    fetchEitherMock.mockResolvedValueOnce({ fieldErrors: [], warnings: [], derived: {} })
    await validateStrategy({ kind: 'vr-config', strategyId: 's1' }, {})
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/trading-cycles/s1/vr-config-validations', expect.anything())
  })

  it('getDcaAvailableCash는 시드 미리보기에서 가용 예수금만 받고 없으면 null이다', async () => {
    const { getDcaAvailableCash } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ ticker: 'QLD', availableCash: 1234.5 })
    expect(await getDcaAvailableCash('a1', 'QLD')).toBe(1234.5)
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/accounts/a1/strategy-seed-preview?type=DCA&ticker=QLD', { method: 'GET' })
    fetchEitherMock.mockResolvedValueOnce({ ticker: 'QLD', availableCash: null })
    expect(await getDcaAvailableCash('a1', 'QLD')).toBeNull()
    fetchEitherMock.mockResolvedValueOnce({ ticker: 'QLD' })
    expect(await getDcaAvailableCash('a1', 'QLD')).toBeNull()
  })

  it('validateStrategy는 Bean Validation 400을 필드 없는 거절로 받고 그 밖의 오류는 던진다', async () => {
    const { validateStrategy } = await import('./index')
    const { ApiError } = await import('@shared/lib/api-client')
    fetchEitherMock.mockRejectedValueOnce(new ApiError(400, { title: 'Validation Failed', detail: '밴드 폭은 0보다 커야 합니다.' }))
    expect(await validateStrategy({ kind: 'create', accountId: 'a1' }, {})).toEqual({
      fieldErrors: [{ field: null, detail: '밴드 폭은 0보다 커야 합니다.' }], warnings: [], derived: null,
    })
    fetchEitherMock.mockRejectedValueOnce(new ApiError(503, null))
    await expect(validateStrategy({ kind: 'create', accountId: 'a1' }, {})).rejects.toBeInstanceOf(ApiError)
  })
})

describe('withdrawCapital', () => {
  it('withdrawCapital은 POST /api/trading-cycles/{id}/capital-withdrawal 로 요청한다', async () => {
    const { withdrawCapital } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ id: 'strategy-1' })
    await withdrawCapital('strategy-1', { amount: 100 })
    expect(fetchEitherMock).toHaveBeenCalledWith(
      '/api/trading-cycles/strategy-1/capital-withdrawal',
      { method: 'POST', body: JSON.stringify({ amount: 100 }) },
      undefined,
    )
  })
})

describe('strategy api archive', () => {
  it('listAllStrategies adds includeArchived only when requested', async () => {
    const { listAllStrategies } = await import('./index')
    fetchEitherMock.mockResolvedValue({ items: [] })
    await listAllStrategies()
    await listAllStrategies(undefined, true)
    expect(fetchEitherMock).toHaveBeenCalledWith('/api/trading-cycles', undefined, undefined)
    expect(fetchEitherMock).toHaveBeenCalledWith('/api/trading-cycles?includeArchived=true', undefined, undefined)
  })

  it('listStrategies는 목록 봉투의 items를 그대로 반환한다', async () => {
    const { listStrategies } = await import('./index')
    const items = [{ id: 's1' }]
    fetchEitherMock.mockResolvedValueOnce({ items })
    expect(await listStrategies('a1')).toBe(items)
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/accounts/a1/trading-cycles', undefined, undefined)
  })

  it('archiveStrategy PATCHes the archive endpoint', async () => {
    const { archiveStrategy } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce(undefined)
    await archiveStrategy('s1')
    expect(fetchEitherMock).toHaveBeenCalledWith('/api/trading-cycles/s1/archive', { method: 'PATCH' }, undefined)
  })
})

describe('validateStrategy 400', () => {
  it('fieldErrors가 있으면 그대로, 없으면 detail을 필드 없는 거절로 받는다', async () => {
    const { validateStrategy } = await import('./index')
    const { ApiError } = await import('@shared/lib/api-client')
    const target = { kind: 'create', accountId: 'a1' } as const

    fetchEitherMock.mockRejectedValueOnce(new ApiError(400, {
      detail: '입력값을 확인해 주세요.',
      fieldErrors: [{ field: 'dca.rules[0].amount', detail: '금액은 0보다 커야 합니다.' }],
    }))
    expect(await validateStrategy(target, {})).toEqual({
      fieldErrors: [{ field: 'dca.rules[0].amount', detail: '금액은 0보다 커야 합니다.' }], warnings: [], derived: null,
    })

    fetchEitherMock.mockRejectedValueOnce(new ApiError(400, { detail: 'DCA 규칙은 필수입니다.' }))
    expect((await validateStrategy(target, {})).fieldErrors).toEqual([{ field: null, detail: 'DCA 규칙은 필수입니다.' }])
  })
})
