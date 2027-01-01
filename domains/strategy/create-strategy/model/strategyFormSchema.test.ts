import { describe, it, expect } from 'vitest'
import { strategy, dcaRule as buildDcaRule, VR_RAMP_DEFAULTS_FIXTURE } from '@domains/strategy/model/fixtures'
import type { StrategyTypeMeta } from '@domains/meta/model/types'
import { todayKst } from '@shared/lib/format/date'
import { createStrategyFormSchema, strategyFormDefaults } from './strategyFormSchema'
import { buildDcaRuleDefaults } from '@domains/strategy/model/dcaRuleSchema'

const strategyFormSchema = createStrategyFormSchema(VR_RAMP_DEFAULTS_FIXTURE)

describe('strategyFormSchema', () => {
  const valid = {
    type: 'INFINITE',
    ticker: 'SOXL',
    cycleAutoStart: false,
    cycleReinvestPercent: 0,
    divisionCount: 20,
  }
  const vrValid = { type: 'VR', ticker: 'TQQQ', recurringMode: 'HOLD' as const }

  it('유효한 값은 파싱 성공', () => {
    expect(strategyFormSchema.safeParse(valid).success).toBe(true)
    expect(strategyFormSchema.safeParse({ ...valid, type: 'PRIVACY' }).success).toBe(true)
  })

  it('type 빈 문자열이면 실패', () => {
    const result = strategyFormSchema.safeParse({ ...valid, type: '' })
    expect(result.success).toBe(false)
    expect(!result.success && result.error.issues[0].message).toBe('전략 타입을 선택하세요')
  })

  it('ticker 빈 문자열이면 실패', () => {
    expect(strategyFormSchema.safeParse({ ...valid, ticker: '' }).success).toBe(false)
  })

  it('재투자 비율이 0~100 정수가 아니면 실패', () => {
    expect(strategyFormSchema.safeParse({ ...valid, cycleReinvestPercent: 101 }).success).toBe(false)
    expect(strategyFormSchema.safeParse({ ...valid, cycleReinvestPercent: -1 }).success).toBe(false)
    expect(strategyFormSchema.safeParse({ ...valid, cycleReinvestPercent: 12.5 }).success).toBe(false)
    expect(strategyFormSchema.safeParse({ ...valid, cycleReinvestPercent: null }).success).toBe(false)
    expect(strategyFormSchema.safeParse({ ...valid, cycleReinvestPercent: 50 }).success).toBe(true)
  })

  it('divisionCount는 양의 정수면 런타임 허용 목록 검증 전 스키마를 통과한다', () => {
    for (const n of [5, 20, 25, 30, 40, 60]) expect(strategyFormSchema.safeParse({ ...valid, divisionCount: n }).success).toBe(true)
  })

  it('divisionCount가 0 이하·소수면 실패한다', () => {
    expect(strategyFormSchema.safeParse({ ...valid, divisionCount: 0 }).success).toBe(false)
    expect(strategyFormSchema.safeParse({ ...valid, divisionCount: -1 }).success).toBe(false)
    expect(strategyFormSchema.safeParse({ ...valid, divisionCount: 20.5 }).success).toBe(false)
  })

  it('보유 수량은 0 이상 정수, 평단가는 0 이상', () => {
    expect(strategyFormSchema.safeParse({ ...valid, initialHoldings: 0, initialAvgPrice: 0 }).success).toBe(true)
    expect(strategyFormSchema.safeParse({ ...valid, initialHoldings: -1 }).success).toBe(false)
    expect(strategyFormSchema.safeParse({ ...valid, initialHoldings: 1.5 }).success).toBe(false)
    expect(strategyFormSchema.safeParse({ ...valid, initialAvgPrice: -1 }).success).toBe(false)
  })

  it('VR 필수 필드가 유효하면 파싱 성공', () => {
    expect(strategyFormSchema.safeParse({
      ...vrValid, initialAvgPrice: 150, initialHoldings: 20, intervalWeeks: 4, bandWidth: 15, recurringAmount: 0,
    }).success).toBe(true)
  })

  it('VR recurringMode가 없으면 실패', () => {
    expect(strategyFormSchema.safeParse({ type: 'VR', ticker: 'TQQQ' }).success).toBe(false)
  })

  it('VR recurringAmount magnitude는 음수를 허용하지 않는다', () => {
    expect(strategyFormSchema.safeParse({ ...vrValid, recurringMode: 'WITHDRAW', recurringAmount: -100 }).success).toBe(false)
  })

  it('VR 보유 수량·평단가는 0을 허용한다 (빈 포지션에서 시작)', () => {
    expect(strategyFormSchema.safeParse({
      ...vrValid, recurringMode: 'DEPOSIT', recurringAmount: 200, initialAvgPrice: 0, initialHoldings: 0,
    }).success).toBe(true)
  })

  it('VR intervalWeeks는 1 이상 정수여야 한다', () => {
    expect(strategyFormSchema.safeParse({ ...vrValid, intervalWeeks: 0 }).success).toBe(false)
  })

  it('VR 램프 8필드가 유효한 범위면 파싱 성공, 생략해도 성공 (전부 optional)', () => {
    expect(strategyFormSchema.safeParse({
      ...vrValid, initialGradient: 10, gGraceWeeks: 52, gStepWeeks: 26, gMax: 20,
      initialPoolLimitRate: 0.75, pGraceWeeks: 52, pStepWeeks: 26, poolLimitFloor: 0.5,
    }).success).toBe(true)
    expect(strategyFormSchema.safeParse(vrValid).success).toBe(true)
  })

  it('VR 초기 V는 0 이상', () => {
    expect(strategyFormSchema.safeParse({ ...vrValid, initialVrValue: 5000 }).success).toBe(true)
    expect(strategyFormSchema.safeParse({ ...vrValid, initialVrValue: -1 }).success).toBe(false)
  })

  it.each([
    ['initialGradient 0', { initialGradient: 0 }],
    ['gGraceWeeks 음수', { gGraceWeeks: -1 }],
    ['initialPoolLimitRate 1 초과', { initialPoolLimitRate: 1.5 }],
    ['poolLimitFloor 음수', { poolLimitFloor: -0.1 }],
    ['pStepWeeks 음수', { pStepWeeks: -1 }],
    ['gStepWeeks 소수', { gStepWeeks: 26.5 }],
    ['pStepWeeks 소수', { pStepWeeks: 26.5 }],
  ])('VR 램프 범위 밖(%s)이면 실패', (_n, over) => {
    expect(strategyFormSchema.safeParse({ ...vrValid, ...over }).success).toBe(false)
  })

  it('poolLimitFloor 0·pStepWeeks 0·gStepWeeks/gMax/gGraceWeeks 0은 통과한다', () => {
    expect(strategyFormSchema.safeParse({ ...vrValid, poolLimitFloor: 0 }).success).toBe(true)
    expect(strategyFormSchema.safeParse({ ...vrValid, pStepWeeks: 0 }).success).toBe(true)
    expect(strategyFormSchema.safeParse({ ...vrValid, gStepWeeks: 0, gMax: 0, gGraceWeeks: 0 }).success).toBe(true)
  })

  it('gradient 램프가 활성화되어 있으면 gMax가 파생 초기값보다 작은 값을 거부한다', () => {
    expect(strategyFormSchema.safeParse({ ...vrValid, initialGradient: null, gStepWeeks: 26, gMax: 5 }).success).toBe(false)
  })

  it('메타 램프표가 없으면(undefined) initialGradient 빈 칸 + gMax=5도 통과한다', () => {
    expect(createStrategyFormSchema(undefined).safeParse({ ...vrValid, recurringMode: 'DEPOSIT', gMax: 5 }).success).toBe(true)
  })

  it('램프표가 있으면 initialGradient 빈 칸은 표 값(DEPOSIT 10)과 비교해 gMax=5를 거절한다', () => {
    const r = strategyFormSchema.safeParse({ ...vrValid, recurringMode: 'DEPOSIT', gMax: 5 })
    expect(r.success).toBe(false)
    expect(!r.success && r.error.issues.some((i) => i.path[0] === 'gMax')).toBe(true)
  })

  describe('DCA 가지', () => {
    const dca = {
      type: 'DCA', ticker: 'UPRO', scheduledStartDate: null, initialDeposit: null, initialHoldings: null, initialAvgPrice: null,
      rules: [buildDcaRuleDefaults('BUY')].map((r) => ({ ...r, amount: 300 })),
    }
    const issue = (over: object, path: string) => {
      const r = strategyFormSchema.safeParse({ ...dca, ...over })
      return r.success ? undefined : r.error.issues.find((i) => i.path.join('.') === path)?.message
    }
    it('유효하면 성공', () => expect(strategyFormSchema.safeParse(dca).success).toBe(true))
    it('규칙은 1~10개', () => {
      expect(issue({ rules: [] }, 'rules')).toBe('규칙을 추가하세요.')
      expect(issue({ rules: Array(11).fill(dca.rules[0]) }, 'rules')).toBe('규칙은 최대 10개입니다.')
    })
    it('과거 시작예정일을 거부한다', () => {
      expect(issue({ scheduledStartDate: '2000-01-01' }, 'scheduledStartDate')).toBe('시작예정일은 오늘 이후여야 합니다.')
      expect(issue({ scheduledStartDate: todayKst() }, 'scheduledStartDate')).toBeUndefined()
    })
    it('보유 수량과 평단가는 함께 입력한다', () => {
      expect(issue({ initialHoldings: 10 }, 'initialAvgPrice')).toBe('보유 수량을 입력하면 평단가는 0보다 커야 합니다.')
      expect(issue({ initialAvgPrice: 50 }, 'initialHoldings')).toBe('평단가를 입력하면 수량은 0보다 커야 합니다.')
      expect(issue({ initialHoldings: 1.5, initialAvgPrice: 50 }, 'initialHoldings')).toBe('수량은 정수여야 합니다.')
    })
    it('규칙 안 검증(금액)이 경로로 올라온다', () => {
      expect(issue({ rules: [{ ...dca.rules[0], amount: null }] }, 'rules.0.amount')).toBe('금액을 입력하세요.')
    })
  })
})

describe('strategyFormDefaults', () => {
  const settings = (over: Partial<StrategyTypeMeta['fields']> = {}): Pick<StrategyTypeMeta, 'enabled' | 'fields'> => ({
    enabled: true,
    fields: { ticker: { customizable: true, allowedValues: ['SOXL'], defaultValue: 'SOXL' }, ...over },
  })

  it('INFINITE 등록: 시드 0·시작예정일 오늘·메타 기본 분할 수', () => {
    expect(strategyFormDefaults(undefined, 'INFINITE', settings({
      divisionCount: { customizable: true, allowedValues: [20, 40], defaultValue: 40 },
    }), 'SOXL')).toEqual({
      type: 'INFINITE', ticker: 'SOXL', scheduledStartDate: todayKst(), initialDeposit: 0, initialHoldings: null, initialAvgPrice: null,
      cycleAutoStart: true, cycleReinvestPercent: 100, divisionCount: 40,
    })
  })

  it('INFINITE 수정: 저장값(시드 포함 — 시드 수정 판정 기준), 보유·시작예정일은 null', () => {
    const initial = strategy({ id: 's', type: 'INFINITE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 0, divisionCount: 30, initialDeposit: 1200 })
    expect(strategyFormDefaults(initial, 'PRIVACY', settings(), 'SOXL')).toEqual({
      type: 'INFINITE', ticker: 'TSLA', scheduledStartDate: null, initialDeposit: 1200, initialHoldings: null, initialAvgPrice: null,
      cycleAutoStart: true, cycleReinvestPercent: 0, divisionCount: 30,
    })
    expect(strategyFormDefaults({ ...initial, cycleAutoStart: false, cycleReinvestPercent: 100 }, 'INFINITE', undefined, 'SOXL')).toMatchObject({ cycleAutoStart: false, cycleReinvestPercent: 100 })
  })

  it('VR 등록: 메타 기본값(적립 방향·간격·밴드), 적립 금액 0, 램프 전부 null', () => {
    expect(strategyFormDefaults(undefined, 'VR', settings({
      recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD'], defaultValue: 'DEPOSIT' },
      intervalWeeks: { customizable: true, allowedValues: [1, 4], defaultValue: 4 },
      bandWidth: { customizable: true, allowedValues: [10, 20], defaultValue: 20 },
    }), 'TQQQ')).toEqual({
      type: 'VR', ticker: 'TQQQ', scheduledStartDate: todayKst(), initialDeposit: 0, initialHoldings: null, initialAvgPrice: null,
      recurringMode: 'DEPOSIT', recurringAmount: 0, intervalWeeks: 4, bandWidth: 20, initialVrValue: null,
      initialGradient: null, gGraceWeeks: null, gStepWeeks: null, gMax: null,
      initialPoolLimitRate: null, pGraceWeeks: null, pStepWeeks: null, poolLimitFloor: null,
    })
  })

  it('VR 메타가 없으면 고정 기본값(HOLD·2주·15%)', () => {
    expect(strategyFormDefaults(undefined, 'VR', undefined, 'TQQQ')).toMatchObject({ recurringMode: 'HOLD', intervalWeeks: 2, bandWidth: 15 })
  })

  it('등록 가능한 유형이 없으면(빈 type) 무한매수 칸 모양으로 두고 zod는 거절한다', () => {
    const v = strategyFormDefaults(undefined, '', undefined, '')
    expect(v).toMatchObject({ type: '', ticker: '', initialDeposit: 0, cycleAutoStart: true, cycleReinvestPercent: 100, divisionCount: 1 })
    expect(createStrategyFormSchema(undefined).safeParse(v).success).toBe(false)
  })

  it('DCA 등록: 규칙 없음, 예수금 0', () => {
    expect(strategyFormDefaults(undefined, 'DCA', settings(), 'UPRO')).toEqual({
      type: 'DCA', ticker: 'UPRO', scheduledStartDate: todayKst(), initialDeposit: 0, initialHoldings: null, initialAvgPrice: null, rules: [],
    })
  })

  it('DCA 수정: 저장 규칙을 폼 값으로(ruleKey 보존), 시작예정일·예수금 null', () => {
    const initial = strategy({
      id: 's', type: 'DCA', ticker: 'QLD',
      dca: { rules: [buildDcaRule({ ruleKey: 'a', direction: 'SELL', dayOfMonth: null, frequency: 'MONTHLY', orderType: 'MOO', sizing: { type: 'AMOUNT', amount: 250, percent: null } })], currentHoldings: null, avgPrice: null },
    })
    const v = strategyFormDefaults(initial, 'DCA', settings(), 'UPRO')
    expect(v).toMatchObject({ type: 'DCA', ticker: 'QLD', scheduledStartDate: null, initialDeposit: null })
    expect(v.type === 'DCA' && v.rules[0]).toMatchObject({ ruleKey: 'a', dayOfMonth: 'LAST', amount: 250 })
  })
})
