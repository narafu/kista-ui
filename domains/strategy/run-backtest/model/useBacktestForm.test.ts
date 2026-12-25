import { describe, expect, it } from 'vitest'
import { act, waitFor } from '@testing-library/react'
import { apiError, mockApi, type ApiHandlers, type ApiRequest } from '@testing/mockApi'
import { renderAppHook } from '@testing/renderApp'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import type { DcaRuleFormValues } from '@domains/strategy/model/dcaRuleSchema'
import type { BacktestParams } from '@domains/strategy/backtest/model/types'
import { usLastSettledDate } from '@shared/lib/date-range'
import type { BacktestFormValues } from './backtestFormSchema'
import { useBacktestForm } from './useBacktestForm'

const META = {
  strategyTypes: [
    strategyTypeMeta({
      code: 'INFINITE', availableTickers: ['MAGX', 'USD', 'TQQQ', 'SOXL'], divisionCounts: [20, 30, 40],
      fields: {
        ticker: { customizable: true, allowedValues: ['MAGX', 'TQQQ'], defaultValue: 'MAGX' },
        divisionCount: { customizable: true, allowedValues: [20, 30, 40], defaultValue: 20 },
      },
    }),
    strategyTypeMeta({
      code: 'PRIVACY', availableTickers: ['SOXL'],
      fields: { ticker: { customizable: false, allowedValues: ['SOXL'], defaultValue: 'SOXL' } },
    }),
    strategyTypeMeta({
      code: 'VR', availableTickers: ['TQQQ'],
      fields: {
        ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' },
        recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD', 'WITHDRAW'], defaultValue: 'HOLD' },
        bandWidth: { customizable: true, allowedValues: [10, 15, 20], defaultValue: 15 },
        intervalWeeks: { customizable: true, allowedValues: [1, 2, 4], defaultValue: 2 },
      },
      vrRampDefaults: {
        DEPOSIT: { initialGradient: 10, gGraceWeeks: 52, gStepWeeks: 26, gMax: 20, initialPoolLimitRate: 1.0, pGraceWeeks: 52, pStepWeeks: 26, poolLimitFloor: 0.5 },
        HOLD: { initialGradient: 10, gGraceWeeks: 52, gStepWeeks: 26, gMax: 20, initialPoolLimitRate: 0.75, pGraceWeeks: 52, pStepWeeks: 26, poolLimitFloor: 0.5 },
        WITHDRAW: { initialGradient: 40, gGraceWeeks: 52, gStepWeeks: 26, gMax: 50, initialPoolLimitRate: 0.1, pGraceWeeks: 52, pStepWeeks: 26, poolLimitFloor: 0.1 },
      },
    }),
    strategyTypeMeta({
      code: 'DCA', availableTickers: ['UPRO', 'QLD'],
      fields: { ticker: { customizable: true, allowedValues: ['UPRO', 'QLD'], defaultValue: 'UPRO' } },
    }),
  ],
}

// 매일 종가 $200 매수 — 규칙 편집 화면이 검증해 넘기는 값과 같은 모양
const BUY_RULE: DcaRuleFormValues = {
  ruleKey: null, direction: 'BUY', orderType: 'MOC', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null,
  sizingType: 'AMOUNT', amount: 200, percent: null, shortfall: 'PARTIAL', conditions: [],
}
const FEAR_GREED_RULE: DcaRuleFormValues = {
  ...BUY_RULE,
  conditions: [{ indicator: 'FEAR_GREED', operator: 'LT', threshold: 25, smaPeriod: null }],
}

// 백테스트 실행은 GET /api/backtest(mutation) — 응답은 오지 않게 둔다(폼 hook은 보낸 입력·진행 상태만 다룬다).
// mutate에 넘긴 입력은 hook이 내놓는 resultParams(mutation.variables)로 본다
function setup(extra: ApiHandlers = {}, meta: object = META) {
  const { requests } = mockApi({
    'GET /api/backtest': () => new Promise<never>(() => {}),
    'POST /api/backtest/dca': () => new Promise<never>(() => {}),
    ...extra,
  })
  const { result } = renderAppHook(() => useBacktestForm(), { meta })
  // 폼 값 바꾸기 — 화면 입력과 같은 setValue
  const set = (values: Partial<BacktestFormValues>) => act(() => {
    for (const [name, value] of Object.entries(values)) result.current.form.setValue(name as keyof BacktestFormValues, value as never)
  })
  const submit = () => act(() => result.current.form.submit())
  // n번째 실행 요청이 나간 뒤 hook이 기록한 마지막 실행 입력 — DCA가 아닌 전략(GET /api/backtest) 입력으로 좁혀 돌려준다
  const sent = async (n = 1): Promise<BacktestParams> => {
    await waitFor(() => {
      expect(requests.filter((r) => r.path !== '/api/backtest/dca/coverage')).toHaveLength(n)
      expect(result.current.resultParams).toBeDefined()
    })
    const params = result.current.resultParams!
    if (params.type === 'DCA') throw new Error('DCA가 아닌 전략의 실행 입력을 기대했다')
    return params
  }
  // 칸 오류 — formState 구독 없이 폼 내부 상태에서 읽는다
  const errorOf = (name: string) => result.current.form.getFieldState(name as keyof BacktestFormValues).error
  return { result, requests, set, submit, sent, errorOf }
}

const PERIOD = { from: '2026-01-01', to: '2026-06-01' }

describe('useBacktestForm', () => {
  it('기간 기본값은 확정 일봉이 있는 마지막 날까지 1년이고, 지운 칸은 제출할 때 칸 오류로 막는다', async () => {
    const { result, set, submit, requests, errorOf } = setup()
    const to = usLastSettledDate()
    expect(result.current.values.to).toBe(to)
    expect(result.current.maxTo).toBe(to)
    expect(result.current.values.from < to).toBe(true)

    set({ from: '', seed: 1000 })
    await submit()
    expect(errorOf('from')?.message).toBe('시작일을 선택하세요.')
    expect(requests).toHaveLength(0)
  })

  it('전략 타입 전환 시 종목·VR 필드가 새 타입의 meta 기본값으로 초기화된다', () => {
    const { result, set } = setup()

    act(() => result.current.setType('VR'))
    set({ vrBandWidth: 20, vrRamp: { ...result.current.values.vrRamp, gMax: 30 } })
    act(() => {
      result.current.setType('INFINITE')
      result.current.setType('VR')
    })

    expect(result.current.options.ticker).toBe('TQQQ')
    expect(result.current.options.vrBandWidth).toBe(15)
    expect(result.current.options.vrIntervalWeeks).toBe(2)
    expect(result.current.options.vrRecurringMode).toBe('HOLD')
    expect(result.current.values.vrRamp.gMax).toBeNull()
  })

  it('예수금·보유 요건과 기간 순서는 서버가 판정하고, 칸 오류가 없는 400은 detail을 오류 문구로 보인다', async () => {
    const detail = '예수금 또는 기존 보유(수량·평균단가) 중 하나는 있어야 합니다.'
    const { result, set, submit, sent } = setup({ 'GET /api/backtest': apiError(400, { status: 400, title: 'Bad Request', detail }) })

    set({ from: '2026-06-01', to: '2026-01-01', initialHoldings: 5 })
    await submit()
    expect(await sent()).toMatchObject({ seed: 0, initialHoldings: 5, from: '2026-06-01', to: '2026-01-01' })
    await waitFor(() => expect(result.current.errorMessage).toBe(detail))
  })

  describe('지난 실행 오류', () => {
    const detail = '예수금 또는 기존 보유(수량·평균단가) 중 하나는 있어야 합니다.'
    const rejectSeed = apiError(400, { status: 400, title: 'Bad Request', detail })

    it('새 제출을 시작하면 지운다 — 검증에서 막혀 요청이 나가지 않아도', async () => {
      const { result, requests, set, submit } = setup({ 'GET /api/backtest': rejectSeed })

      set({ ...PERIOD })
      await submit()
      await waitFor(() => expect(result.current.errorMessage).toBe(detail))

      // 예수금을 채웠지만 다른 칸(시작일)이 비어 검증에서 막힌다
      set({ seed: 10000, from: '' })
      await submit()

      expect(requests).toHaveLength(1)
      expect(result.current.errorMessage).toBeNull()
    })

    it('전략을 바꾸면 지운다 — DCA "회차마다 입금"과 모순된 예수금 문구가 남지 않는다', async () => {
      const { result, set, submit } = setup({ 'GET /api/backtest': rejectSeed })

      set({ ...PERIOD })
      await submit()
      await waitFor(() => expect(result.current.errorMessage).toBe(detail))

      act(() => result.current.setType('DCA'))

      expect(result.current.errorMessage).toBeNull()
    })

    it('칸에 붙지 않은 서버 칸 오류(root.server)도 새 제출·전략 전환에서 지운다', async () => {
      const unmatched = '알 수 없는 칸의 오류입니다.'
      const { result, set, submit, errorOf } = setup({
        'GET /api/backtest': apiError(400, { status: 400, title: 'Bad Request', detail: 'Validation Failed', fieldErrors: [{ field: 'unknownParam', detail: unmatched }] }),
      })
      const rootError = () => errorOf('root.server')?.message

      set({ ...PERIOD })
      await submit()
      await waitFor(() => expect(rootError()).toBe(unmatched))
      set({ from: '' })
      await submit()
      expect(rootError()).toBeUndefined()

      set({ ...PERIOD })
      await submit()
      await waitFor(() => expect(rootError()).toBe(unmatched))
      act(() => result.current.setType('VR'))
      expect(rootError()).toBeUndefined()
    })

    it('새 실행이 다시 실패하면 그 오류는 보인다', async () => {
      const { result, requests, set, submit } = setup({ 'GET /api/backtest': rejectSeed })

      set({ ...PERIOD })
      await submit()
      await waitFor(() => expect(result.current.errorMessage).toBe(detail))
      await submit()

      await waitFor(() => expect(requests).toHaveLength(2))
      await waitFor(() => expect(result.current.errorMessage).toBe(detail))
    })

    it('지난 결과와 낡음 표시는 막힌 제출 뒤에도 남는다', async () => {
      const { result, set, submit } = setup({ 'GET /api/backtest': {} as never })

      set({ ...PERIOD, seed: 10000 })
      await submit()
      await waitFor(() => expect(result.current.result).toBeDefined())

      set({ from: '' })
      await submit()

      expect(result.current.result).toBeDefined()
      expect(result.current.isResultStale).toBe(true)
    })
  })

  it('평단가·수량만으로도(예수금 0) 보낸다', async () => {
    const { set, submit, sent } = setup()

    set({ ...PERIOD, divisionCount: 20, initialHoldings: 10, initialAvgPrice: 87.5 })
    await submit()
    expect(await sent()).toEqual(expect.objectContaining({ seed: 0, initialHoldings: 10, initialAvgPrice: 87.5 }))
  })

  // 서버는 보유 없는 평단가를 거절하지 않는다 — 막지 않으면 평단가가 조용히 빠진 결과가 나온다
  it.each([['INFINITE', null], ['INFINITE', 0], ['DCA', null]] as const)('평단가만 넣고 수량을 비우면(%s, %s) 수량 칸 오류로 막는다', async (type, initialHoldings) => {
    const { result, set, submit, requests, errorOf } = setup()

    act(() => result.current.setType(type))
    set({ ...PERIOD, seed: 10000, initialAvgPrice: 87.5, initialHoldings, dcaRules: [BUY_RULE] })
    await submit()
    expect(errorOf('initialHoldings')?.message).toBe('평단가를 입력했다면 수량도 입력하세요.')
    expect(requests).toHaveLength(0)
  })

  it('VR은 밴드폭·주기를 meta 기본값으로 채워 초기V값 없이도 보낸다', async () => {
    const { result, set, submit, sent } = setup()

    act(() => result.current.setType('VR'))
    set({ ...PERIOD, seed: 10000 })
    await submit()
    const params = await sent()
    expect(params.vrInitialValue).toBeUndefined()
    expect(params).toMatchObject({ vrBandWidth: 15, vrIntervalWeeks: 2, vrRecurringAmount: 0 })
  })

  it('고르지 않은 선택값은 meta 기본값으로 채워 보낸다', async () => {
    const { set, submit, sent } = setup()

    set({ ...PERIOD, seed: 10000 })
    await submit()
    expect(await sent()).toEqual({
      type: 'INFINITE',
      ticker: 'MAGX',
      from: '2026-01-01',
      to: '2026-06-01',
      seed: 10000,
      divisionCount: 20,
      cycleAutoStart: true, cycleReinvestPercent: 100,
    })
  })

  it('VR 인출 모드는 vrRecurringAmount를 음수로 보내고, 금액이 비면 칸 오류로 막는다', async () => {
    const { result, set, submit, sent, requests, errorOf } = setup()

    act(() => result.current.setType('VR'))
    set({ ...PERIOD, seed: 10000, vrInitialValue: 5000, vrRecurringMode: 'WITHDRAW' })
    await submit()
    expect(errorOf('vrRecurringAmountAbs')?.message).toBe('인출금을 입력하세요.')
    expect(requests).toHaveLength(0)

    set({ vrRecurringAmountAbs: 500 })
    await submit()
    expect(await sent()).toEqual(expect.objectContaining({ vrRecurringAmount: -500 }))
  })

  it('VR 기본 방식이 적립이면 방식을 고르지 않아도 빈 금액을 막는다', async () => {
    const strategyTypes = META.strategyTypes.map((t) => (t.code === 'VR'
      ? { ...t, fields: { ...t.fields, recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD'], defaultValue: 'DEPOSIT' } } }
      : t))
    const { result, set, submit, requests, errorOf } = setup({}, { ...META, strategyTypes })

    act(() => result.current.setType('VR'))
    set({ ...PERIOD, seed: 10000 })
    await submit()
    expect(errorOf('vrRecurringAmountAbs')?.message).toBe('적립금을 입력하세요.')
    expect(requests).toHaveLength(0)
  })

  it('reset()은 폼을 처음 값으로 되돌리고 mutation 결과를 지운다', async () => {
    const { result, set, submit, sent } = setup()
    const initial = result.current.values

    act(() => result.current.setType('VR'))
    set({ ...PERIOD, seed: 10000, vrBandWidth: 20 })
    await submit()
    await sent()

    act(() => result.current.reset())

    expect(result.current.values).toEqual(initial)
    expect(result.current.options.ticker).toBe('MAGX')
    await waitFor(() => expect(result.current.resultParams).toBeUndefined())
    expect(result.current.result).toBeUndefined()
  })

  it('VR 램프 입력값은 vr 접두 파라미터로, 미입력은 생략해 보낸다', async () => {
    const { result, set, submit, sent } = setup()

    act(() => result.current.setType('VR'))
    set({ ...PERIOD, seed: 10000, vrInitialValue: 5000 })
    set({ vrRamp: { ...result.current.values.vrRamp, gMax: 25, initialPoolLimitRate: 0.6 } })
    await submit()

    const params = await sent()
    expect(params).toMatchObject({ vrBandWidth: 15, vrIntervalWeeks: 2, vrGMax: 25, vrInitialPoolLimitRate: 0.6 })
    expect(params.vrInitialGradient).toBeUndefined()
  })

  it('램프 정수 필드에 소수를 입력하면 그 칸에 오류를 붙이고 보내지 않는다', async () => {
    const { result, set, submit, requests, errorOf } = setup()

    act(() => result.current.setType('VR'))
    set({ ...PERIOD, seed: 10000 })
    set({ vrRamp: { ...result.current.values.vrRamp, initialGradient: 10.5 } })
    await submit()
    expect(errorOf('vrRamp.initialGradient')?.message).toBe('올바른 정수를 입력하세요.')
    expect(requests).toHaveLength(0)
  })

  it('램프 값이 초기값과 모순되면 그 칸에 오류를 붙이고 보내지 않는다 — 비운 초기 G는 적립 모드의 자동 값으로 본다', async () => {
    const { result, set, submit, requests, errorOf } = setup()

    act(() => result.current.setType('VR'))
    // 거치(meta 기본 모드) 자동 초기 G = 10 — G값 상한 5는 그보다 작다
    set({ ...PERIOD, seed: 10000, vrInitialValue: 5000 })
    set({ vrRamp: { ...result.current.values.vrRamp, gMax: 5 } })
    await submit()
    expect(errorOf('vrRamp.gMax')?.message).toBe('G값 상한은 초기값 이상이어야 합니다.')
    expect(requests).toHaveLength(0)

    // 인출 모드 자동 초기 G = 40 — 상한 30도 모순
    set({ vrRecurringMode: 'WITHDRAW', vrRecurringAmountAbs: 100, vrRamp: { ...result.current.values.vrRamp, gMax: 30 } })
    await submit()
    expect(errorOf('vrRamp.gMax')?.message).toBe('G값 상한은 초기값 이상이어야 합니다.')
    expect(requests).toHaveLength(0)
  })

  it('Pool 한도 하한은 초기값 이하이고, 단계 주기가 0이 아니면 0보다 커야 한다', async () => {
    const { result, set, submit, requests, errorOf } = setup()

    act(() => result.current.setType('VR'))
    // 거치 자동 초기 Pool 한도 0.75 — 하한 0.8은 그보다 크다
    set({ ...PERIOD, seed: 10000 })
    set({ vrRamp: { ...result.current.values.vrRamp, poolLimitFloor: 0.8 } })
    await submit()
    expect(errorOf('vrRamp.poolLimitFloor')?.message).toBe('Pool 한도 하한은 초기값 이하여야 합니다.')

    set({ vrRamp: { ...result.current.values.vrRamp, poolLimitFloor: 0, pStepWeeks: 26 } })
    await submit()
    expect(errorOf('vrRamp.poolLimitFloor')?.message).toBeTruthy()
    expect(requests).toHaveLength(0)
  })

  it('마지막 실행 입력과 현재 입력이 다르면 결과를 낡음으로 표시한다', async () => {
    const { result, set, submit, sent } = setup()

    set({ ...PERIOD, seed: 10000 })
    await submit()
    await sent()
    expect(result.current.isResultStale).toBe(false)

    set({ seed: 20000 })
    expect(result.current.isResultStale).toBe(true)
  })

  it('사이클 재시작 정책은 INFINITE·PRIVACY에만 보내고 VR에선 생략한다', async () => {
    const { result, set, submit, sent } = setup()

    set({ ...PERIOD, seed: 10000, cycleReinvestPercent: 50 })
    await submit()
    expect(await sent()).toMatchObject({ cycleAutoStart: true, cycleReinvestPercent: 50 })

    act(() => result.current.setType('VR'))
    expect(result.current.values.cycleAutoStart).toBe(true)
    expect(result.current.values.cycleReinvestPercent).toBe(100)
    await submit()
    const vr = await sent(2)
    expect(vr.cycleAutoStart).toBeUndefined()
    expect(vr.cycleReinvestPercent).toBeUndefined()
  })

  it('연속 안 함이면 자동 시작 false만 보내고 비율은 생략한다', async () => {
    const { set, submit, sent } = setup()

    set({ ...PERIOD, seed: 10000, cycleAutoStart: false })
    await submit()
    const body = await sent()
    expect(body.cycleAutoStart).toBe(false)
    expect(body.cycleReinvestPercent).toBeUndefined()
  })
})

describe('useBacktestForm 재투자 비율 범위', () => {
  it.each([-1, 101, 12.5])('이어가기에서 비율 %s는 칸 오류로 막는다', async (bad) => {
    const { set, submit, requests, errorOf } = setup()
    set({ ...PERIOD, seed: 10000, cycleReinvestPercent: bad })
    await submit()
    expect(errorOf('cycleReinvestPercent')?.message).toBe('0~100 사이 정수로 입력하세요.')
    expect(requests).toHaveLength(0)
  })

  it('비율 0은 그대로 보내고, 연속 안 함이면 범위 밖 비율도 막지 않는다(보내지 않는다)', async () => {
    const { set, submit, sent } = setup()
    set({ ...PERIOD, seed: 10000, cycleReinvestPercent: 0 })
    await submit()
    expect(await sent()).toMatchObject({ cycleAutoStart: true, cycleReinvestPercent: 0 })

    set({ cycleReinvestPercent: 150, cycleAutoStart: false })
    await submit()
    expect(await sent(2)).toMatchObject({ cycleAutoStart: false, cycleReinvestPercent: undefined })
  })
})

describe('useBacktestForm DCA', () => {
  // DCA는 규칙 목록을 본문으로 보내는 POST — 실행 요청만 센다(공포탐욕 범위 조회 제외)
  const dcaRuns = (requests: ApiRequest[]) =>
    requests.filter((r) => r.method === 'POST' && r.path === '/api/backtest/dca')

  it('회차마다 입금이 기본이라 예수금 없이 규칙만으로 실행하고, 규칙을 운영 등록과 같은 모양으로 보낸다', async () => {
    const { result, requests, set, submit } = setup()

    act(() => result.current.setType('DCA'))
    set({ from: '2025-01-02', to: '2025-06-30', dcaRules: [BUY_RULE] })
    await submit()

    await waitFor(() => expect(dcaRuns(requests)).toHaveLength(1))
    expect(dcaRuns(requests)[0].body).toEqual({
      ticker: 'UPRO',
      from: '2025-01-02',
      to: '2025-06-30',
      seed: 0,
      cashFlowMode: 'DEPOSIT_PER_ROUND',
      rules: [{
        direction: 'BUY', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOC',
        sizing: { type: 'AMOUNT', amount: 200, percent: null }, shortfall: 'PARTIAL', conditions: [],
      }],
    })
    expect(result.current.resultParams).toMatchObject({ type: 'DCA' })
  })

  it('규칙이 없으면 규칙 목록에 오류를 붙이고 보내지 않는다', async () => {
    const { result, set, submit, requests, errorOf } = setup()

    act(() => result.current.setType('DCA'))
    set({ ...PERIOD })
    await submit()
    expect(errorOf('dcaRules')?.message).toBe('규칙을 추가하세요.')
    expect(dcaRuns(requests)).toHaveLength(0)
  })

  it('시작 예수금만 쓰는 방식에서 예수금이 없어도 실행 요청을 보내고, 서버 400의 detail을 오류 문구로 보인다', async () => {
    const detail = '시작 예수금만 사용하는 방식은 예수금이나 보유 수량이 있어야 합니다.'
    const { result, requests, set, submit } = setup({
      'POST /api/backtest/dca': apiError(400, { status: 400, title: 'Bad Request', detail }),
    })

    act(() => result.current.setType('DCA'))
    set({ from: '2025-01-02', to: '2025-06-30', dcaRules: [BUY_RULE], dcaCashFlowMode: 'SEED_ONLY' })
    await submit()

    await waitFor(() => expect(result.current.errorMessage).toBe(detail))
    expect(dcaRuns(requests)[0].body).toMatchObject({ seed: 0, cashFlowMode: 'SEED_ONLY' })
  })

  it('공포탐욕 조건이 있으면 지수 이력 시작일을 최소 시작일로 주고, 더 이른 시작일 거부는 서버 400 detail로 보인다', async () => {
    const detail = '공포탐욕 조건이 있으면 시작일은 2021-01-23 이후여야 합니다.'
    const { result, requests, set, submit } = setup({
      'GET /api/backtest/dca/coverage': { fearGreedFrom: '2021-01-23' },
      'POST /api/backtest/dca': apiError(400, { status: 400, title: 'Bad Request', detail }),
    })

    act(() => result.current.setType('DCA'))
    set({ from: '2021-01-04', to: '2021-06-30', dcaRules: [BUY_RULE] })
    // 공포탐욕 조건이 없으면 범위를 조회하지 않는다
    expect(requests).toHaveLength(0)
    expect(result.current.dcaMinFrom).toBeNull()

    set({ dcaRules: [FEAR_GREED_RULE] })
    await waitFor(() => expect(result.current.dcaMinFrom).toBe('2021-01-23'))
    expect(result.current.dcaFearGreedUnavailable).toBe(false)

    // 시작일 제한은 날짜 입력의 min으로만 안내하고 제출은 막지 않는다
    await submit()
    await waitFor(() => expect(result.current.errorMessage).toBe(detail))
    expect(dcaRuns(requests)).toHaveLength(1)
  })

  it('공포탐욕 이력이 없으면 공포탐욕 조건을 쓸 수 없다고 알린다', async () => {
    const { result, set } = setup({ 'GET /api/backtest/dca/coverage': { fearGreedFrom: null } })

    act(() => result.current.setType('DCA'))
    set({ dcaRules: [FEAR_GREED_RULE] })
    await waitFor(() => expect(result.current.dcaFearGreedUnavailable).toBe(true))
    expect(result.current.dcaMinFrom).toBeNull()
  })

  it('현금 흐름 방식은 고르기 전까지 meta 기본값을 따른다', () => {
    const { result } = setup({}, { ...META, dcaCashFlowModeDefault: 'SEED_ONLY' })

    expect(result.current.options.dcaCashFlowMode).toBe('SEED_ONLY')
  })

  it('reset()은 DCA 규칙과 현금 흐름 방식도 되돌린다', () => {
    const { result, set } = setup()

    act(() => result.current.setType('DCA'))
    set({ dcaRules: [BUY_RULE], dcaCashFlowMode: 'SEED_ONLY' })
    act(() => result.current.reset())
    expect(result.current.values.dcaRules).toEqual([])
    expect(result.current.options.dcaCashFlowMode).toBe('DEPOSIT_PER_ROUND')
  })
})
