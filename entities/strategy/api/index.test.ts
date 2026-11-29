import { describe, expect, it, vi } from 'vitest'

const fetchEitherMock = vi.fn()

vi.mock('@shared/lib/api-client', async () => ({
  ...(await vi.importActual<typeof import('@shared/lib/api-client')>('@shared/lib/api-client')),
  fetchEither: (...args: unknown[]) => fetchEitherMock(...args),
  clientFetch: vi.fn(),
  jsonBody: (method: string, body: unknown) => ({ method, body: JSON.stringify(body) }),
}))

vi.mock('@shared/lib/utils', () => ({
  toNum: (value: unknown) => Number(value),
}))

describe('strategy api normalization', () => {
  it('normalizes VR summary numbers including ramp fields, and preserves null divisionCount as undefined-like UI data', async () => {
    const { listStrategies } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ items: [
      {
        id: 'strategy-1',
        accountId: 'account-1',
        type: 'VR',
        status: 'ACTIVE',
        ticker: 'TQQQ',
        initialDeposit: '2000.00',
        cycleSeedType: 'NONE',
        divisionCount: null,
        isReverseMode: false,
        cycleInProgress: true,
        currentRound: null,
        currentHoldings: 4,
        startDate: '2026-08-01',
        vr: {
          value: '3000.00',
          bandWidth: '15.00',
          intervalWeeks: 4,
          recurringAmount: 0,
          poolLimit: '1000.00',
          poolLimitRate: '0.75',
          gradient: 18,
          initialGradient: 10,
          gGraceWeeks: 52,
          gStepWeeks: 26,
          gMax: 20,
          initialPoolLimitRate: '0.75',
          pGraceWeeks: 52,
          pStepWeeks: 26,
          poolLimitFloor: '0.50',
        },
      },
    ] })

    const result = await listStrategies('account-1')

    expect(result[0]).toEqual(expect.objectContaining({
      type: 'VR',
      ticker: 'TQQQ',
      cycleInProgress: true,
      divisionCount: undefined,
      currentHoldings: 4,
      startDate: '2026-08-01',
      vr: {
        value: 3000,
        bandWidth: 15,
        intervalWeeks: 4,
        recurringAmount: 0,
        poolLimit: 1000,
        poolLimitRate: 0.75,
        gradient: 18,
        initialGradient: 10,
        gGraceWeeks: 52,
        gStepWeeks: 26,
        gMax: 20,
        initialPoolLimitRate: 0.75,
        pGraceWeeks: 52,
        pStepWeeks: 26,
        poolLimitFloor: 0.5,
      },
    }))
  })
})

describe('strategy cycleInProgress', () => {
  it('누락되면 false로 정규화한다', async () => {
    const { listStrategies } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ items: [{ id: 's1', accountId: 'a1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TQQQ', cycleSeedType: 'MAX', isReverseMode: false }] })
    expect((await listStrategies('a1'))[0].cycleInProgress).toBe(false)
  })
})

describe('DCA api', () => {
  const rawRule = { ruleKey: 'k1', direction: 'BUY', frequency: 'MONTHLY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOC', sizing: { type: 'AMOUNT', amount: '300.00', percent: null }, shortfall: 'PARTIAL', conditions: [], nextExecution: null, lastExecution: null }
  const dcaOf = async (rule: Record<string, unknown>, top: Record<string, unknown> = {}) => {
    const { listStrategies } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ items: [{ id: 's9', accountId: 'a1', type: 'DCA', status: 'ACTIVE', ticker: 'UPRO', cycleSeedType: 'NONE', isReverseMode: false, dca: { rules: [{ ...rawRule, ...rule }], currentHoldings: null, avgPrice: null, ...top } }] })
    return (await listStrategies('a1'))[0].dca
  }

  it('DCA 응답의 rules를 정규화한다 (BigDecimal 문자열 → number, 말일 null 유지)', async () => {
    const dca = await dcaOf({
      ruleKey: 'k1', direction: 'SELL', sizing: { type: 'HOLDING_PERCENT', amount: null, percent: '50.00' }, shortfall: 'REJECT',
      conditions: [{ indicator: 'RSI', operator: 'LTE', threshold: '35' }, { indicator: 'SMA', operator: 'LT', threshold: null, smaPeriod: 200 }],
      nextExecution: { usSessionDate: '2026-10-30', kstTradeDate: '2026-10-31' },
      lastExecution: { kstTradeDate: '2026-10-21', status: 'SKIPPED', skipReason: 'INSUFFICIENT_HOLDINGS' },
    }, { currentHoldings: '0.12345678', avgPrice: '4100000' })
    expect(dca?.currentHoldings).toBe(0.12345678)
    expect(dca?.avgPrice).toBe(4100000)
    expect(dca?.rules).toEqual([{
      ruleKey: 'k1', direction: 'SELL', frequency: 'MONTHLY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOC',
      sizing: { type: 'HOLDING_PERCENT', amount: null, percent: 50 }, shortfall: 'REJECT',
      conditions: [{ indicator: 'RSI', operator: 'LTE', threshold: 35 }, { indicator: 'SMA', operator: 'LT', smaPeriod: 200 }],
      nextExecution: { usSessionDate: '2026-10-30', kstTradeDate: '2026-10-31' },
      lastExecution: { kstTradeDate: '2026-10-21', status: 'SKIPPED', skipReason: 'INSUFFICIENT_HOLDINGS' },
    }])
  })

  it('AMOUNT 규모는 amount를 number로, 보유·평단 null은 null 유지', async () => {
    const dca = await dcaOf({})
    expect(dca?.rules[0].sizing).toEqual({ type: 'AMOUNT', amount: 300, percent: null })
    expect(dca?.currentHoldings).toBeNull()
    expect(dca?.avgPrice).toBeNull()
  })

  it('알 수 없는 dayOfWeek 값은 null로 버린다', async () => {
    expect((await dcaOf({ frequency: 'WEEKLY', dayOfWeek: 'FUNDAY' }))?.rules[0].dayOfWeek).toBeNull()
    expect((await dcaOf({ frequency: 'WEEKLY', dayOfWeek: 'FRIDAY' }))?.rules[0].dayOfWeek).toBe('FRIDAY')
  })

  it('비DCA 응답은 dca undefined', async () => {
    const { listStrategies } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ items: [{ id: 's2', accountId: 'a1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TQQQ', cycleSeedType: 'MAX', isReverseMode: false, dca: null }] })
    const [s] = await listStrategies('a1')
    expect(s.dca).toBeUndefined()
  })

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

  it('listDcaExecutions는 커서 봉투를 풀고 숫자를 정규화한다', async () => {
    const { listDcaExecutions } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ items: [
      { ruleKey: 'k1', direction: 'BUY', kstTradeDate: '2026-09-30', usSessionDate: '2026-09-29', status: 'ORDERED', skipReason: null, detail: null, referencePrice: null, quantity: 3, order: { id: 'o1', status: 'FILLED', filledQuantity: 3, filledPrice: '87.40' } },
      { ruleKey: 'k2', direction: 'SELL', kstTradeDate: '2026-08-29', usSessionDate: '2026-08-28', status: 'SKIPPED', skipReason: 'CONDITION_NOT_MET', detail: 'RSI(14) 48.20 > 35', referencePrice: '86.50', quantity: null, order: null },
    ], nextCursor: 'next1', hasMore: true })
    const res = await listDcaExecutions('s1', { size: 20 })
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/trading-cycles/s1/dca-executions?size=20', undefined, undefined)
    // referencePrice는 주문 기준가(매수: max(전일 종가, 배치 시점 현재가), 매도: 전일 종가) — null은 기존 주문 복구 경로의 ORDERED 행뿐(items[0]이 그 경우)
    expect(res.items[0]).toMatchObject({ ruleKey: 'k1', direction: 'BUY', referencePrice: undefined, quantity: 3, order: { filledPrice: 87.4 } })
    expect(res.items[1]).toMatchObject({ ruleKey: 'k2', direction: 'SELL', referencePrice: 86.5, quantity: undefined, order: null })
    expect(res.nextCursor).toBe('next1')
    expect(res.hasMore).toBe(true)
  })
})

describe('reconfigureVr', () => {
  it('PUT /api/trading-cycles/{id}/vr-config 로 요청하고 응답을 정규화한다', async () => {
    const { reconfigureVr } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({
      id: 'strategy-1',
      accountId: 'account-1',
      type: 'VR',
      status: 'ACTIVE',
      ticker: 'TQQQ',
      cycleSeedType: 'NONE',
      isReverseMode: false,
      startDate: '2026-08-01',
      vr: {
        value: '3200.00',
        bandWidth: '20.00',
        intervalWeeks: 4,
        recurringAmount: 0,
        poolLimit: '1200.00',
        poolLimitRate: '0.75',
        gradient: 10,
        initialGradient: 10,
        gGraceWeeks: 52,
        gStepWeeks: 26,
        gMax: 20,
        initialPoolLimitRate: '0.75',
        pGraceWeeks: 52,
        pStepWeeks: 26,
        poolLimitFloor: '0.50',
      },
    })

    const result = await reconfigureVr('strategy-1', { bandWidth: 20 })

    expect(fetchEitherMock).toHaveBeenCalledWith(
      '/api/trading-cycles/strategy-1/vr-config',
      { method: 'PUT', body: JSON.stringify({ bandWidth: 20 }) },
      undefined,
    )
    expect(result.vr?.bandWidth).toBe(20)
    expect(result.startDate).toBe('2026-08-01')
  })

  it('injectCapital은 POST /api/trading-cycles/{id}/capital-injection 로 요청하고 응답을 정규화한다', async () => {
    const { injectCapital } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({
      id: 'strategy-1',
      accountId: 'account-1',
      type: 'INFINITE',
      status: 'ACTIVE',
      ticker: 'TQQQ',
      cycleSeedType: 'NONE',
      isReverseMode: false,
      initialDeposit: '1500.00',
    })

    const result = await injectCapital('strategy-1', { depositAmount: 500, shares: 10, sharePrice: 62.5 })

    expect(fetchEitherMock).toHaveBeenCalledWith(
      '/api/trading-cycles/strategy-1/capital-injection',
      { method: 'POST', body: JSON.stringify({ depositAmount: 500, shares: 10, sharePrice: 62.5 }) },
      undefined,
    )
    expect(result.initialDeposit).toBe(1500)
  })

  it('validateStrategy는 대상별 경로로 바디를 POST하고 derived 금액을 숫자로 정규화한다', async () => {
    const { validateStrategy } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({
      fieldErrors: [{ field: 'ticker', detail: '이미 등록된 종목입니다.' }],
      warnings: [],
      derived: { basePrice: '50', minSeed: '1000', skipReason: null, availableCash: '1234.5' },
    })
    const result = await validateStrategy({ kind: 'create', accountId: 'a1' }, { type: 'INFINITE' })
    expect(fetchEitherMock).toHaveBeenLastCalledWith(
      '/api/accounts/a1/trading-cycle-validations',
      { method: 'POST', body: JSON.stringify({ type: 'INFINITE' }) },
    )
    expect(result).toEqual({
      fieldErrors: [{ field: 'ticker', detail: '이미 등록된 종목입니다.' }],
      warnings: [],
      derived: { basePrice: 50, minSeed: 1000, skipReason: null, availableCash: 1234.5 },
    })

    fetchEitherMock.mockResolvedValueOnce({ fieldErrors: [], warnings: [], derived: {} })
    await validateStrategy({ kind: 'update', strategyId: 's1' }, {})
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/trading-cycles/s1/update-validations', expect.anything())
    fetchEitherMock.mockResolvedValueOnce({ fieldErrors: [], warnings: [], derived: {} })
    await validateStrategy({ kind: 'vr-config', strategyId: 's1' }, {})
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/trading-cycles/s1/vr-config-validations', expect.anything())
  })

  it('getDcaAvailableCash는 시드 미리보기에서 가용 예수금만 숫자로 받고 없으면 null이다', async () => {
    const { getDcaAvailableCash } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ ticker: 'QLD', availableCash: '1234.5' })
    expect(await getDcaAvailableCash('a1', 'QLD')).toBe(1234.5)
    expect(fetchEitherMock).toHaveBeenLastCalledWith('/api/accounts/a1/strategy-seed-preview?type=DCA&ticker=QLD', { method: 'GET' })
    fetchEitherMock.mockResolvedValueOnce({ ticker: 'QLD', availableCash: null })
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
  it('withdrawCapital은 POST /api/trading-cycles/{id}/capital-withdrawal 로 요청하고 ledgerDeposit을 정규화한다', async () => {
    const { withdrawCapital } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({
      id: 'strategy-1', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TQQQ',
      cycleSeedType: 'NONE', isReverseMode: false, ledgerDeposit: '1234.50',
    })
    const result = await withdrawCapital('strategy-1', { amount: 100 })
    expect(fetchEitherMock).toHaveBeenCalledWith(
      '/api/trading-cycles/strategy-1/capital-withdrawal',
      { method: 'POST', body: JSON.stringify({ amount: 100 }) },
      undefined,
    )
    expect(result.ledgerDeposit).toBe(1234.5)
    fetchEitherMock.mockResolvedValueOnce({ id: 's', accountId: 'a', type: 'INFINITE', status: 'ACTIVE', ticker: 'TQQQ', ledgerDeposit: null })
    expect((await withdrawCapital('s', { amount: 1 })).ledgerDeposit).toBeUndefined()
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
