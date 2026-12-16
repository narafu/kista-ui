import { describe, expect, it } from 'vitest'
import { buildDcaRuleDefaults, dcaRuleSchema, toDcaRuleRequest, type DcaRuleFormValues } from './dcaRuleSchema'

const rule: DcaRuleFormValues = {
  ruleKey: null, direction: 'BUY', orderType: 'MOC',
  frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null,
  sizingType: 'AMOUNT', amount: 300, percent: null, shortfall: 'PARTIAL', conditions: [],
}

const ok = (v: Partial<DcaRuleFormValues>) => dcaRuleSchema.safeParse({ ...rule, ...v }).success
const ruleIssue = (v: Partial<DcaRuleFormValues>, path: string) => {
  const r = dcaRuleSchema.safeParse({ ...rule, ...v })
  return r.success ? undefined : r.error.issues.find((i) => i.path.join('.') === path)?.message
}
const cond = { indicator: 'RSI' as const, operator: 'LTE' as const, threshold: 35, smaPeriod: null }

describe('dcaRuleSchema', () => {
  it('기본값 통과', () => expect(ok({})).toBe(true))
  it('금액 0·null 거부', () => {
    expect(ok({ amount: 0 })).toBe(false)
    expect(ruleIssue({ amount: null }, 'amount')).toBe('금액을 입력하세요.')
  })
  it('WEEKLY는 요일 필수', () => {
    expect(ok({ frequency: 'WEEKLY' })).toBe(false)
    expect(ok({ frequency: 'WEEKLY', dayOfWeek: 'MONDAY' })).toBe(true)
  })
  it('MONTHLY는 날짜 필수 (LAST 또는 1~31)', () => {
    expect(ok({ frequency: 'MONTHLY' })).toBe(false)
    expect(ok({ frequency: 'MONTHLY', dayOfMonth: 'LAST' })).toBe(true)
    expect(ok({ frequency: 'MONTHLY', dayOfMonth: '31' })).toBe(true)
  })
  it.each(['0', '32', 'abc', '1.5'])('dayOfMonth "%s"는 거부', (v) => {
    expect(ruleIssue({ frequency: 'MONTHLY', dayOfMonth: v }, 'dayOfMonth')).toBe('1~31일 또는 말일을 선택하세요.')
  })
  it('빈 날짜는 선택 메시지', () => {
    for (const v of ['', null]) expect(ruleIssue({ frequency: 'MONTHLY', dayOfMonth: v }, 'dayOfMonth')).toBe('날짜를 선택하세요.')
  })
  it('RSI·FEAR_GREED는 0~100', () => {
    expect(ok({ conditions: [{ ...cond, threshold: 101 }] })).toBe(false)
    expect(ok({ conditions: [{ ...cond, indicator: 'FEAR_GREED', threshold: -1 }] })).toBe(false)
    expect(ok({ conditions: [cond] })).toBe(true)
  })
  it('AVG_PRICE는 숫자 필수, -100 초과', () => {
    const avg = { ...cond, indicator: 'AVG_PRICE' as const }
    expect(ok({ conditions: [{ ...avg, threshold: null }] })).toBe(false)
    expect(ok({ conditions: [{ ...avg, threshold: -5 }] })).toBe(true)
    expect(ok({ conditions: [{ ...avg, threshold: -100 }] })).toBe(false)
  })
  it('SMA는 기간 필수', () => {
    const sma = { ...cond, indicator: 'SMA' as const, operator: 'LT' as const }
    expect(ok({ conditions: [{ ...sma, threshold: null, smaPeriod: null }] })).toBe(false)
    expect(ok({ conditions: [{ ...sma, threshold: 999, smaPeriod: 200 }] })).toBe(true)
  })
  it('기준값은 소수 둘째 자리까지', () => {
    expect(ok({ conditions: [{ ...cond, threshold: 35.123 }] })).toBe(false)
    expect(ok({ conditions: [{ ...cond, threshold: 35.12 }] })).toBe(true)
  })
  it('조건은 최대 10개', () => {
    expect(ok({ conditions: Array(10).fill(cond) })).toBe(true)
    expect(ok({ conditions: Array(11).fill(cond) })).toBe(false)
  })

  describe('주식', () => {
    it('MARKET 거부, 주말 거부, 소수 USD 허용', () => {
      const market = dcaRuleSchema.safeParse({ ...rule, orderType: 'MARKET' })
      expect(market.success ? undefined : market.error.issues.find((i) => i.path.join('.') === 'orderType')?.message).toBe('주문 방식을 선택하세요.')
      expect(ruleIssue({ frequency: 'WEEKLY', dayOfWeek: 'SATURDAY' }, 'dayOfWeek')).toBe('평일을 선택하세요.')
      expect(ok({ amount: 0.5 })).toBe(true)
    })
  })

  describe('sizing', () => {
    it('BUY + HOLDING_PERCENT는 sizingType 오류', () => {
      expect(ruleIssue({ direction: 'BUY', sizingType: 'HOLDING_PERCENT', percent: 50 }, 'sizingType'))
        .toBe('보유 비율은 매도 규칙에서만 쓸 수 있습니다.')
    })
    const sell = (percent: number | null): Partial<DcaRuleFormValues> =>
      ({ direction: 'SELL', sizingType: 'HOLDING_PERCENT', amount: null, percent })
    it.each([0, 100.5])('percent %s는 범위 오류', (p) => {
      expect(ruleIssue(sell(p), 'percent')).toBe('0 초과 100 이하로 입력하세요.')
    })
    it('percent 33.333은 자릿수 오류', () => {
      expect(ruleIssue(sell(33.333), 'percent')).toBe('소수 둘째 자리까지 입력하세요.')
    })
    it('percent null은 오류', () => expect(ruleIssue(sell(null), 'percent')).toBe('비율을 입력하세요.'))
    it.each([50, 100, 33.33])('percent %s 통과', (p) => expect(ok(sell(p))).toBe(true))
    it('HOLDING_PERCENT면 amount null이어도 통과', () => expect(ok(sell(50))).toBe(true))
  })
})

describe('buildDcaRuleDefaults', () => {
  it('주식은 MOC', () => {
    expect(buildDcaRuleDefaults('BUY')).toMatchObject({ orderType: 'MOC' })
  })
})

describe('toDcaRuleRequest', () => {
  it('주기·금액 방식에 맞지 않는 남은 값은 버리고 말일은 null로 보낸다', () => {
    expect(toDcaRuleRequest({
      ...rule, frequency: 'MONTHLY', dayOfWeek: 'MONDAY', dayOfMonth: 'LAST',
      direction: 'SELL', sizingType: 'HOLDING_PERCENT', amount: 300, percent: 50,
      conditions: [{ indicator: 'SMA', operator: 'LT', threshold: 1, smaPeriod: 200 }],
    })).toEqual({
      direction: 'SELL', frequency: 'MONTHLY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOC',
      sizing: { type: 'HOLDING_PERCENT', amount: null, percent: 50 }, shortfall: 'PARTIAL',
      conditions: [{ indicator: 'SMA', operator: 'LT', smaPeriod: 200 }],
    })
  })
})
