// DCA 규칙 하나의 폼 값 — 스키마, 기본값, 응답→폼 값, 폼 값→요청 규칙. 전략 등록(create-strategy)과 DCA 백테스트(run-backtest)가 함께 쓴다
import { z } from 'zod'
import { STOCK_WEEKDAYS } from './dcaFormat'
import { type DcaCondition, type DcaOrderType, type DcaRule, type DcaRuleRequest } from './types'

export const LAST_DAY = 'LAST' // 매월 말일 — payload에서 dayOfMonth null로 직렬화
export const DAY_OPTIONS = [...Array.from({ length: 31 }, (_, i) => String(i + 1)), LAST_DAY]
export const MAX_DCA_RULES = 10 // kista-api 상한과 동일
export const MAX_DCA_CONDITIONS = 10 // kista-api 상한과 동일

const conditionSchema = z.object({
  indicator: z.enum(['AVG_PRICE', 'SMA', 'RSI', 'FEAR_GREED']),
  operator: z.enum(['LTE', 'LT', 'GTE', 'GT']),
  threshold: z.number().nullable(),
  smaPeriod: z.number().int().nullable(),
}).superRefine((c, ctx) => {
  if (c.indicator === 'SMA') {
    if (c.smaPeriod == null) ctx.addIssue({ code: 'custom', path: ['smaPeriod'], message: '이동평균 기간을 선택하세요.' })
    return
  }
  if (c.threshold == null) {
    ctx.addIssue({ code: 'custom', path: ['threshold'], message: '기준값을 입력하세요.' })
    return
  }
  if ((c.indicator === 'RSI' || c.indicator === 'FEAR_GREED') && (c.threshold < 0 || c.threshold > 100)) {
    ctx.addIssue({ code: 'custom', path: ['threshold'], message: '0~100 사이로 입력하세요.' })
  }
  if (c.indicator === 'AVG_PRICE' && c.threshold <= -100) {
    ctx.addIssue({ code: 'custom', path: ['threshold'], message: '-100보다 큰 값을 입력하세요.' })
  }
  if (!/^-?\d+(\.\d{1,2})?$/.test(String(c.threshold))) {
    ctx.addIssue({ code: 'custom', path: ['threshold'], message: '소수 둘째 자리까지 입력하세요.' })
  }
})

export const dcaRuleSchema = z.object({
  ruleKey: z.string().nullable(), // 수정 모드의 기존 규칙 식별자. 신규는 null
  direction: z.enum(['BUY', 'SELL']),
  orderType: z.enum(['MOO', 'MOC'], { error: '주문 방식을 선택하세요.' }), // 시가(MOO)·종가(MOC) 외 주문 방식은 거부
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']),
  dayOfWeek: z.enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']).nullable(),
  dayOfMonth: z.string().nullable(),
  sizingType: z.enum(['AMOUNT', 'HOLDING_PERCENT']),
  amount: z.number().nullable(),
  percent: z.number().nullable(),
  shortfall: z.enum(['PARTIAL', 'REJECT']),
  conditions: z.array(conditionSchema).max(MAX_DCA_CONDITIONS, `조건은 최대 ${MAX_DCA_CONDITIONS}개입니다.`),
}).superRefine((v, ctx) => {
  if (v.frequency === 'WEEKLY' && !v.dayOfWeek) {
    ctx.addIssue({ code: 'custom', path: ['dayOfWeek'], message: '요일을 선택하세요.' })
  }
  if (v.frequency === 'MONTHLY' && !v.dayOfMonth) {
    ctx.addIssue({ code: 'custom', path: ['dayOfMonth'], message: '날짜를 선택하세요.' })
  } else if (v.frequency === 'MONTHLY' && !DAY_OPTIONS.includes(v.dayOfMonth ?? '')) {
    ctx.addIssue({ code: 'custom', path: ['dayOfMonth'], message: '1~31일 또는 말일을 선택하세요.' })
  }
  if (v.frequency === 'WEEKLY' && v.dayOfWeek && !STOCK_WEEKDAYS.includes(v.dayOfWeek)) {
    ctx.addIssue({ code: 'custom', path: ['dayOfWeek'], message: '평일을 선택하세요.' })
  }
  if (v.sizingType === 'HOLDING_PERCENT') {
    if (v.direction !== 'SELL') {
      ctx.addIssue({ code: 'custom', path: ['sizingType'], message: '보유 비율은 매도 규칙에서만 쓸 수 있습니다.' })
    }
    if (v.percent == null) {
      ctx.addIssue({ code: 'custom', path: ['percent'], message: '비율을 입력하세요.' })
    } else if (v.percent <= 0 || v.percent > 100) {
      ctx.addIssue({ code: 'custom', path: ['percent'], message: '0 초과 100 이하로 입력하세요.' })
    } else if (!/^\d+(\.\d{1,2})?$/.test(String(v.percent))) {
      ctx.addIssue({ code: 'custom', path: ['percent'], message: '소수 둘째 자리까지 입력하세요.' })
    }
    return
  }
  if (v.amount == null) {
    ctx.addIssue({ code: 'custom', path: ['amount'], message: '금액을 입력하세요.' })
  } else if (v.amount <= 0) {
    ctx.addIssue({ code: 'custom', path: ['amount'], message: '금액은 0보다 커야 합니다.' })
  }
})

export type DcaRuleFormValues = z.infer<typeof dcaRuleSchema>
export type DcaConditionFormValue = DcaRuleFormValues['conditions'][number]

export function buildDcaRuleDefaults(direction: DcaRuleFormValues['direction']): DcaRuleFormValues {
  return {
    ruleKey: null, direction, orderType: 'MOC',
    frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null,
    sizingType: 'AMOUNT', amount: null, percent: null, shortfall: 'PARTIAL', conditions: [],
  }
}

export function ruleToFormValue(r: DcaRule): DcaRuleFormValues {
  return {
    ruleKey: r.ruleKey,
    direction: r.direction,
    // DCA 폼은 MOO·MOC만 고른다 — 스펙은 공용 OrderType 5값이라 좁힌다(그 밖의 값은 제출 시 zod가 거부)
    orderType: r.orderType as DcaOrderType,
    frequency: r.frequency,
    dayOfWeek: r.dayOfWeek ?? null,
    dayOfMonth: r.frequency === 'MONTHLY' ? (r.dayOfMonth == null ? LAST_DAY : String(r.dayOfMonth)) : null,
    sizingType: r.sizing.type,
    amount: r.sizing.amount ?? null,
    percent: r.sizing.percent ?? null,
    shortfall: r.shortfall,
    conditions: r.conditions.map((c) => ({
      indicator: c.indicator, operator: c.operator, threshold: c.threshold ?? null, smaPeriod: c.smaPeriod ?? null,
    })),
  }
}

function toCondition(c: DcaConditionFormValue): DcaCondition {
  return c.indicator === 'SMA'
    ? { indicator: c.indicator, operator: c.operator, smaPeriod: c.smaPeriod ?? undefined }
    : { indicator: c.indicator, operator: c.operator, threshold: c.threshold ?? undefined }
}

// 주기 전환 후 남은 요일/날짜, sizing 전환 후 남은 반대 값은 버린다. ruleKey는 호출부가 붙인다
export function toDcaRuleRequest(r: DcaRuleFormValues): DcaRuleRequest {
  // 스키마가 null을 거부하므로 도달 불가 — 0 폴백으로 조용히 0원 주문을 보내지 않도록 실패시킨다
  if (r.sizingType === 'AMOUNT' ? r.amount == null : r.percent == null) {
    throw new Error('sizing 값은 스키마 검증을 통과한 값이어야 합니다')
  }
  return {
    direction: r.direction,
    frequency: r.frequency,
    dayOfWeek: r.frequency === 'WEEKLY' ? r.dayOfWeek : null,
    dayOfMonth: r.frequency === 'MONTHLY' && r.dayOfMonth && r.dayOfMonth !== LAST_DAY ? Number(r.dayOfMonth) : null,
    orderType: r.orderType,
    sizing: r.sizingType === 'AMOUNT'
      ? { type: 'AMOUNT', amount: r.amount, percent: null }
      : { type: 'HOLDING_PERCENT', amount: null, percent: r.percent },
    shortfall: r.shortfall,
    conditions: r.conditions.map(toCondition),
  }
}
