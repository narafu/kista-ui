import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { DcaRule, Strategy } from '@domains/strategy/model/types'
import { dcaRule as buildDcaRule, strategy as buildStrategy } from '@domains/strategy/model/fixtures'
import { MAX_DCA_RULES, type DcaRuleFormValues } from '@domains/strategy/model/dcaRuleSchema'
import { todayKst } from '@shared/lib/format/date'
import { dcaFormShape, refineDcaForm, strategyFormDefaults } from './strategyFormSchema'

// 판별 유니언의 DCA 가지(type 칸 제외) — 옛 DCA 폼 스키마와 같은 조각
const dcaBranchSchema = z.object(dcaFormShape).superRefine(refineDcaForm)
type DcaFormValues = z.infer<typeof dcaBranchSchema>
const dcaDefaults = (initial: Strategy | undefined, defaultTicker: string) => strategyFormDefaults(initial, 'DCA', undefined, defaultTicker) as Extract<ReturnType<typeof strategyFormDefaults>, { type: 'DCA' }>

const rule: DcaRuleFormValues = {
  ruleKey: null, direction: 'BUY', orderType: 'MOC',
  frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null,
  sizingType: 'AMOUNT', amount: 300, percent: null, shortfall: 'PARTIAL', conditions: [],
}
const base: DcaFormValues = {
  ticker: 'UPRO', scheduledStartDate: null, initialDeposit: null, initialHoldings: null, initialAvgPrice: null, rules: [rule],
}

const formIssue = (v: Partial<DcaFormValues>, path: string) => {
  const r = dcaBranchSchema.safeParse({ ...base, ...v })
  return r.success ? undefined : r.error.issues.find((i) => i.path.join('.') === path)?.message
}
const formOk = (v: Partial<DcaFormValues>) => dcaBranchSchema.safeParse({ ...base, ...v }).success

describe('DCA 가지 스키마', () => {
  it('기본값 통과', () => expect(formOk({})).toBe(true))
  it('시작예정일은 오늘 이후만 허용', () => {
    expect(formOk({ scheduledStartDate: todayKst() })).toBe(true)
    expect(formOk({ scheduledStartDate: '2000-01-01' })).toBe(false)
  })
  it('규칙 0개는 오류, 최대 개수까지 허용, 초과 거부', () => {
    expect(formIssue({ rules: [] }, 'rules')).toBe('규칙을 추가하세요.')
    expect(formOk({ rules: Array(MAX_DCA_RULES).fill(rule) })).toBe(true)
    expect(formOk({ rules: Array(MAX_DCA_RULES + 1).fill(rule) })).toBe(false)
  })
  it('규칙 오류 경로에 인덱스가 붙는다', () => {
    expect(formIssue({ rules: [rule, { ...rule, amount: null }] }, 'rules.1.amount')).toBe('금액을 입력하세요.')
  })

  describe('보유 시작값', () => {
    it('수량만 입력하면 평단가 오류', () => {
      expect(formIssue({ initialHoldings: 10 }, 'initialAvgPrice')).toBe('보유 수량을 입력하면 평단가는 0보다 커야 합니다.')
    })
    it('평단가만 입력하면 수량 오류', () => {
      expect(formIssue({ initialAvgPrice: 10 }, 'initialHoldings')).toBe('평단가를 입력하면 수량은 0보다 커야 합니다.')
    })
    it('둘 다 입력하면 통과, 둘 다 null도 통과', () => {
      expect(formOk({ initialHoldings: 10, initialAvgPrice: 50 })).toBe(true)
      expect(formOk({})).toBe(true)
    })
    it('주식 수량 소수는 거부', () => {
      expect(formIssue({ initialHoldings: 1.5, initialAvgPrice: 50 }, 'initialHoldings')).toBe('수량은 정수여야 합니다.')
    })
    it('음수는 거부', () => {
      expect(formIssue({ initialHoldings: -1, initialAvgPrice: 50 }, 'initialHoldings')).toBe('수량은 0 이상이어야 합니다.')
      expect(formIssue({ initialHoldings: 1, initialAvgPrice: -1 }, 'initialAvgPrice')).toBe('평단가는 0 이상이어야 합니다.')
    })
  })
})

describe('strategyFormDefaults(DCA)', () => {
  const dcaRule = (o: Partial<DcaRule>) => buildDcaRule({
    direction: 'SELL', dayOfMonth: 15, orderType: 'MOO', sizing: { type: 'AMOUNT', amount: 250, percent: null }, nextExecution: null, ...o,
  })
  const strategy = (rules: DcaRule[]): Strategy => buildStrategy({
    type: 'DCA', ticker: 'QLD', dca: { rules, currentHoldings: null, avgPrice: null },
  })

  it('등록 기본값은 규칙 없음', () => {
    expect(dcaDefaults(undefined, 'UPRO')).toEqual({
      type: 'DCA', ticker: 'UPRO', scheduledStartDate: todayKst(), initialDeposit: 0, initialHoldings: null, initialAvgPrice: null, rules: [],
    })
  })
  it('dca가 없는 initial도 기본값', () => {
    expect(dcaDefaults({ ...strategy([]), dca: undefined } as Strategy, 'UPRO').ticker).toBe('UPRO')
  })
  it('수정 기본값은 순서·ruleKey·sizing을 보존한다', () => {
    const v = dcaDefaults(strategy([
      dcaRule({ ruleKey: 'a' }),
      dcaRule({ ruleKey: 'b', sizing: { type: 'HOLDING_PERCENT', amount: null, percent: 50 }, dayOfMonth: null }),
    ]), 'UPRO')
    expect(v).toMatchObject({ ticker: 'QLD', scheduledStartDate: null, initialHoldings: null, initialAvgPrice: null })
    expect(v.rules.map((r) => r.ruleKey)).toEqual(['a', 'b'])
    expect(v.rules[0]).toMatchObject({ direction: 'SELL', sizingType: 'AMOUNT', amount: 250, percent: null, dayOfMonth: '15', shortfall: 'PARTIAL' })
    expect(v.rules[1]).toMatchObject({ sizingType: 'HOLDING_PERCENT', amount: null, percent: 50, dayOfMonth: 'LAST' })
  })
  it('MONTHLY가 아니면 dayOfMonth는 null', () => {
    const v = dcaDefaults(strategy([dcaRule({ frequency: 'WEEKLY', dayOfWeek: 'FRIDAY' })]), 'UPRO')
    expect(v.rules[0]).toMatchObject({ dayOfMonth: null, dayOfWeek: 'FRIDAY' })
  })
  it('조건의 누락된 threshold·smaPeriod는 null', () => {
    const v = dcaDefaults(strategy([dcaRule({ conditions: [
      { indicator: 'SMA', operator: 'LT', smaPeriod: 200 }, { indicator: 'RSI', operator: 'LTE', threshold: 35 },
    ] })]), 'UPRO')
    expect(v.rules[0].conditions).toEqual([
      { indicator: 'SMA', operator: 'LT', threshold: null, smaPeriod: 200 },
      { indicator: 'RSI', operator: 'LTE', threshold: 35, smaPeriod: null },
    ])
  })
})
