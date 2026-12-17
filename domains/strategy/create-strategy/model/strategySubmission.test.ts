import { describe, expect, it } from 'vitest'
import { strategy, VR_RAMP_DEFAULTS_FIXTURE } from '@domains/strategy/model/fixtures'
import type { DcaRuleFormValues } from '@domains/strategy/model/dcaRuleSchema'
import type { StrategyFormValues } from './strategyFormSchema'
import { toStrategySubmission, type SubmissionContext } from './strategySubmission'

const ctx = (o: Partial<SubmissionContext> = {}): SubmissionContext => ({
  canEditSeed: false, usesDivisionCount: false, rampDefaults: null, tickerCustomizable: true, defaultTicker: 'TQQQ', ...o,
})

const vrRuntime: NonNullable<SubmissionContext['runtimeStrategy']> = {
  enabled: true,
  fields: {
    ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' },
    recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD', 'WITHDRAW'], defaultValue: 'HOLD' },
    bandWidth: { customizable: true, allowedValues: [10, 15, 20], defaultValue: 15 },
    intervalWeeks: { customizable: true, allowedValues: [1, 2, 4], defaultValue: 2 },
  },
}

const rule: DcaRuleFormValues = {
  ruleKey: null, direction: 'SELL', orderType: 'MOO',
  frequency: 'MONTHLY', dayOfWeek: 'TUESDAY', dayOfMonth: 'LAST',
  sizingType: 'AMOUNT', amount: 150, percent: null, shortfall: 'PARTIAL', conditions: [],
}
const dca = (o: Partial<Extract<StrategyFormValues, { type: 'DCA' }>> = {}): StrategyFormValues => ({
  type: 'DCA', ticker: 'QLD', scheduledStartDate: null, initialDeposit: null, initialHoldings: null, initialAvgPrice: null, rules: [rule], ...o,
})
const infinite = (o: Record<string, unknown> = {}) => ({
  type: 'INFINITE', ticker: 'TSLA', scheduledStartDate: null, initialDeposit: 1200, initialHoldings: null, initialAvgPrice: null,
  cycleAutoStart: true, cycleReinvestPercent: 100, divisionCount: 20, ...o,
}) as StrategyFormValues
const vr = (o: Record<string, unknown> = {}) => ({
  type: 'VR', ticker: 'TSLA', scheduledStartDate: null, initialDeposit: 2000, initialHoldings: 10, initialAvgPrice: 300,
  recurringMode: 'HOLD', recurringAmount: 0, intervalWeeks: 4, bandWidth: 15, ...o,
}) as StrategyFormValues

describe('toStrategySubmission', () => {
  it('INFINITE 등록 → create, 옛 buildStrategyPayload 바디', () => {
    expect(toStrategySubmission(infinite(), ctx({ usesDivisionCount: true }))).toEqual({
      kind: 'create',
      body: { type: 'INFINITE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 1200, divisionCount: 20 },
    })
  })

  it('중간부터 시작 값 이름 대응: initialHoldings·initialAvgPrice가 그대로 실린다', () => {
    expect(toStrategySubmission(infinite({ initialHoldings: 10, initialAvgPrice: 45.5 }), ctx()).body)
      .toMatchObject({ initialHoldings: 10, initialAvgPrice: 45.5 })
  })

  it('VR 등록 인출 → recurringAmount -250, 종목 고정이면 메타 기본 종목', () => {
    const s = toStrategySubmission(
      vr({ recurringMode: 'WITHDRAW', recurringAmount: 250, initialVrValue: 5000 }),
      ctx({ runtimeStrategy: vrRuntime, rampDefaults: VR_RAMP_DEFAULTS_FIXTURE.WITHDRAW }),
    )
    expect(s).toEqual({
      kind: 'create',
      body: {
        type: 'VR', ticker: 'TQQQ', initialDeposit: 2000,
        initialHoldings: 10, initialAvgPrice: 300, intervalWeeks: 4, bandWidth: 15, recurringAmount: -250, initialVrValue: 5000,
        initialGradient: 40, gMax: 50, initialPoolLimitRate: 0.1, poolLimitFloor: 0.1,
      },
    })
  })

  it('VR 수정 → 사이클 재시작 두 칸을 보내지 않는다(서버가 현재 값 유지)', () => {
    const initial = strategy({ id: 's', type: 'VR', ticker: 'TQQQ', cycleAutoStart: false, cycleReinvestPercent: 100 })
    const s = toStrategySubmission(vr(), ctx({ initial, runtimeStrategy: vrRuntime, rampDefaults: VR_RAMP_DEFAULTS_FIXTURE.HOLD }))
    expect(s.kind).toBe('update')
    expect(s.body).not.toHaveProperty('cycleAutoStart')
    expect(s.body).not.toHaveProperty('cycleReinvestPercent')
  })

  it('DCA 등록 → create, ruleKey 키 없음', () => {
    const s = toStrategySubmission(dca({ rules: [{ ...rule, ruleKey: 'x' }] }), ctx())
    expect(s.kind).toBe('create')
    expect(s.body).toEqual({ type: 'DCA', ticker: 'QLD', dca: { rules: [expect.any(Object)] } })
    expect('ruleKey' in (s.body as { dca: { rules: object[] } }).dca.rules[0]).toBe(false)
  })

  it('DCA 등록 종목 고정이면 defaultTicker', () => {
    expect(toStrategySubmission(dca(), ctx({ tickerCustomizable: false, defaultTicker: 'UPRO' })).body)
      .toMatchObject({ ticker: 'UPRO' })
  })

  it('DCA 수정 → dca-config, ruleKey 재전송', () => {
    const initial = strategy({ id: 's', type: 'DCA', ticker: 'QLD' })
    const s = toStrategySubmission(dca({ rules: [{ ...rule, ruleKey: 'b' }, { ...rule, ruleKey: null }] }), ctx({ initial }))
    expect(s.kind).toBe('dca-config')
    expect((s.body as { rules: { ruleKey: string | null }[] }).rules.map((r) => r.ruleKey)).toEqual(['b', null])
  })

  it('INFINITE 수정 → update, 시드 수정 불가면 initialDeposit 없음', () => {
    const initial = strategy({ id: 's', type: 'INFINITE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100 })
    expect(toStrategySubmission(infinite({ initialDeposit: 777 }), ctx({ initial }))).toEqual({
      kind: 'update', body: { type: 'INFINITE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100 },
    })
    expect(toStrategySubmission(infinite({ initialDeposit: 1800 }), ctx({ initial, canEditSeed: true })).body)
      .toEqual({ type: 'INFINITE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 1800 })
  })

  it('자동 시작 여부와 재투자 비율을 그대로 싣는다 — 자동 시작을 꺼도 고른 비율은 함께 보낸다', () => {
    expect(toStrategySubmission(infinite({ cycleAutoStart: false, cycleReinvestPercent: 30 }), ctx()).body).toMatchObject({ cycleAutoStart: false, cycleReinvestPercent: 30 })
    expect(toStrategySubmission(infinite({ cycleReinvestPercent: 0 }), ctx()).body).toMatchObject({ cycleAutoStart: true, cycleReinvestPercent: 0 })
    expect(toStrategySubmission(infinite({ cycleReinvestPercent: 50 }), ctx()).body).toMatchObject({ cycleAutoStart: true, cycleReinvestPercent: 50 })
  })

  it('유형 누수: VR·DCA 값이 남은 INFINITE 값 → 바디에 그 키 없음', () => {
    const leaked = infinite({
      recurringMode: 'WITHDRAW', recurringAmount: 250, intervalWeeks: 4, bandWidth: 15, initialVrValue: 5000, gMax: 30,
      rules: [rule],
    })
    const body = toStrategySubmission(leaked, ctx({ rampDefaults: VR_RAMP_DEFAULTS_FIXTURE.WITHDRAW })).body
    expect(body).toEqual({ type: 'INFINITE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 1200 })
  })

  it('유형 누수: INFINITE 값이 남은 DCA 값 → 바디에 사이클 재시작 값·분할 수 없음', () => {
    const body = toStrategySubmission({ ...dca(), cycleAutoStart: true, cycleReinvestPercent: 100, divisionCount: 20 } as StrategyFormValues, ctx({ usesDivisionCount: true })).body
    expect(body).toEqual({ type: 'DCA', ticker: 'QLD', dca: { rules: [expect.any(Object)] } })
  })
})
