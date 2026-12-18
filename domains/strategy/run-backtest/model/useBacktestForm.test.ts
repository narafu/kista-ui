import { describe, expect, it } from 'vitest'
import { act, waitFor } from '@testing-library/react'
import { apiError, mockApi, type ApiHandlers, type ApiRequest } from '@testing/mockApi'
import { renderAppHook } from '@testing/renderApp'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import type { DcaRuleFormValues } from '@domains/strategy/model/dcaRuleSchema'
import type { BacktestParams } from '@domains/strategy/backtest/model/types'
import { kstDateMinusDays } from '@shared/lib/date-range'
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
function setup(extra: ApiHandlers = {}) {
  const { requests } = mockApi({
    'GET /api/backtest': () => new Promise<never>(() => {}),
    'POST /api/backtest/dca': () => new Promise<never>(() => {}),
    ...extra,
  })
  const { result } = renderAppHook(() => useBacktestForm(), { meta: META })
  // n번째 실행 요청이 나간 뒤 hook이 기록한 마지막 실행 입력 — DCA가 아닌 전략(GET /api/backtest) 입력으로 좁혀 돌려준다
  const sent = async (n = 1): Promise<BacktestParams> => {
    await waitFor(() => {
      expect(requests).toHaveLength(n)
      expect(result.current.resultParams).toBeDefined()
    })
    const params = result.current.resultParams!
    if (params.type === 'DCA') throw new Error('DCA가 아닌 전략의 실행 입력을 기대했다')
    return params
  }
  return { result, requests, sent }
}

describe('useBacktestForm', () => {
  it('기간을 고르지 않으면 최근 1년(어제까지)으로 채우고, 지운 칸은 비워 둔다', () => {
    const { result } = setup()
    expect(result.current.from).toBe(kstDateMinusDays(366))
    expect(result.current.to).toBe(kstDateMinusDays(1))

    act(() => {
      result.current.setFrom('')
      result.current.setSeed(1000)
    })
    expect(result.current.from).toBe('')
    expect(result.current.submitDisabledReason).toBe('기간을 선택하세요.')
  })

  it('전략 타입 전환 시 종목·VR 필드가 새 타입의 meta 기본값으로 초기화된다', async () => {
    const { result } = setup()

    act(() => {
      result.current.setType('VR')
    })
    act(() => {
      result.current.setVrBandWidth(20)
      result.current.setVrRampField('gMax', 30)
    })
    act(() => {
      result.current.setType('INFINITE')
      result.current.setType('VR')
    })

    expect(result.current.ticker).toBe('TQQQ')
    expect(result.current.vrBandWidth).toBe(15)
    expect(result.current.vrIntervalWeeks).toBe(2)
    expect(result.current.vrRecurringMode).toBe('HOLD')
    expect(result.current.vrRamp.gMax).toBeNull()
  })

  it('예수금과 평단가·수량이 모두 없으면 제출을 막는다', async () => {
    const { result } = setup()

    act(() => {
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setDivisionCount(20)
    })

    expect(result.current.submitDisabledReason).toBe('예수금 또는 평단가·수량 중 하나는 입력하세요.')
  })

  it('수량만 입력하고 평단가를 비우면 제출을 막는다', async () => {
    const { result } = setup()

    act(() => {
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setDivisionCount(20)
      result.current.setQuantity(10)
    })

    expect(result.current.submitDisabledReason).toBe('수량을 입력했다면 평단가도 입력하세요.')
  })

  it('평단가·수량만으로도(예수금 0) 제출 가능하다', async () => {
    const { result, sent } = setup()

    act(() => {
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setDivisionCount(20)
      result.current.setQuantity(10)
      result.current.setAvgPrice(87.5)
    })

    expect(result.current.submitDisabledReason).toBeNull()

    act(() => {
      result.current.run()
    })
    expect(await sent()).toEqual(
      expect.objectContaining({ seed: 0, initialHoldings: 10, initialAvgPrice: 87.5 })
    )
  })

  it('시작일이 종료일보다 늦으면 제출을 막는다', async () => {
    const { result } = setup()

    act(() => {
      result.current.setSeed(10000)
      result.current.setDivisionCount(20)
      result.current.setFrom('2026-06-01')
      result.current.setTo('2026-01-01')
    })

    expect(result.current.submitDisabledReason).toBe('시작일이 종료일보다 늦을 수 없습니다.')
  })

  it('VR은 밴드폭·주기를 meta 기본값으로 채워 초기V값 없이도 제출 가능하다', async () => {
    const { result, sent } = setup()

    act(() => {
      result.current.setType('VR')
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
    })
    expect(result.current.submitDisabledReason).toBeNull()

    act(() => {
      result.current.run()
    })
    expect((await sent()).vrInitialValue).toBeUndefined()
  })

  it('run()은 유효할 때만 mutate를 호출한다', async () => {
    const { result, sent, requests } = setup()

    act(() => {
      result.current.run()
    })
    expect(requests).toHaveLength(0)
    expect(result.current.resultParams).toBeUndefined()

    act(() => {
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setDivisionCount(20)
    })
    act(() => {
      result.current.run()
    })
    expect(await sent()).toEqual({
      type: 'INFINITE',
      ticker: 'MAGX',
      from: '2026-01-01',
      to: '2026-06-01',
      seed: 10000,
      divisionCount: 20,
      cycleAutoStart: true, cycleReinvestPercent: 100,
      vrBandWidth: undefined,
      vrIntervalWeeks: undefined,
      vrRecurringAmount: undefined,
      vrInitialValue: undefined,
    })
  })

  it('VR 인출 모드는 vrRecurringAmount를 음수로 변환해 mutate에 전달한다', async () => {
    const { result, sent } = setup()

    act(() => {
      result.current.setType('VR')
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setVrInitialValue(5000)
      result.current.setVrRecurringMode('WITHDRAW')
      result.current.setVrRecurringAmountAbs(500)
    })
    act(() => {
      result.current.run()
    })

    expect(await sent()).toEqual(
      expect.objectContaining({ vrRecurringAmount: -500 })
    )
  })

  it('reset()은 타입·기간·시드·VR 필드를 초기값으로 되돌리고 mutation 결과를 지운다', async () => {
    const { result, sent } = setup()

    act(() => {
      result.current.setType('VR')
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setSeed(10000)
      result.current.setVrBandWidth(20)
    })
    act(() => {
      result.current.run()
    })
    await sent()

    act(() => {
      result.current.reset()
    })

    expect(result.current.type).toBe('INFINITE')
    expect(result.current.ticker).toBe('MAGX')
    expect(result.current.from).toBe(kstDateMinusDays(366))
    expect(result.current.to).toBe(kstDateMinusDays(1))
    expect(result.current.seed).toBeNull()
    expect(result.current.vrBandWidth).toBeNull()
    // mutation.reset() — 실행 입력·결과가 지워진다
    await waitFor(() => expect(result.current.resultParams).toBeUndefined())
    expect(result.current.result).toBeUndefined()
  })

  it('VR 램프 입력값은 vr 접두 파라미터로, 미입력은 생략해 전달한다', async () => {
    const { result, sent } = setup()

    act(() => {
      result.current.setType('VR')
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setVrInitialValue(5000)
      result.current.setVrRampField('gMax', 25)
      result.current.setVrRampField('initialPoolLimitRate', 0.6)
    })
    act(() => {
      result.current.run()
    })

    const params = await sent()
    expect(params).toMatchObject({ vrBandWidth: 15, vrIntervalWeeks: 2, vrGMax: 25, vrInitialPoolLimitRate: 0.6 })
    expect(params.vrInitialGradient).toBeUndefined()
  })

  it('램프 값이 초기값과 모순되면 제출을 막는다', async () => {
    const { result } = setup()

    act(() => {
      result.current.setType('VR')
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setVrInitialValue(5000)
      result.current.setVrRampField('gMax', 5)
    })
    expect(result.current.submitDisabledReason).toBe('G값 상한은 초기값 이상이어야 합니다.')
  })

  it('마지막 실행 입력과 현재 입력이 다르면 결과를 낡음으로 표시한다', async () => {
    const { result, sent } = setup()

    act(() => {
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
    })
    act(() => {
      result.current.run()
    })
    await sent()
    expect(result.current.isResultStale).toBe(false)

    act(() => {
      result.current.setSeed(20000)
    })
    expect(result.current.isResultStale).toBe(true)
  })

  it('램프 정수 필드에 소수를 입력하면 제출을 막는다', async () => {
    const { result } = setup()

    act(() => {
      result.current.setType('VR')
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setVrRampField('initialGradient', 10.5)
    })
    expect(result.current.submitDisabledReason).toBe('G값과 주 단위 값은 정수로 입력하세요.')
  })

  it('사이클 재시작 정책은 INFINITE·PRIVACY에만 전달하고 VR에선 생략한다', async () => {
    const { result, sent } = setup()

    act(() => {
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setCycleReinvestPercent(50)
    })
    act(() => {
      result.current.run()
    })
    expect(await sent()).toMatchObject({ cycleAutoStart: true, cycleReinvestPercent: 50 })

    act(() => {
      result.current.setType('VR')
    })
    expect(result.current.cycleAutoStart).toBe(true)
    expect(result.current.cycleReinvestPercent).toBe(100)
    act(() => {
      result.current.run()
    })
    const vr = await sent(2)
    expect(vr.cycleAutoStart).toBeUndefined()
    expect(vr.cycleReinvestPercent).toBeUndefined()
  })

  it('연속 안 함이면 자동 시작 false만 보내고 비율은 생략한다', async () => {
    const { result, sent } = setup()

    act(() => {
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setCycleAutoStart(false)
    })
    act(() => {
      result.current.run()
    })
    const body = await sent()
    expect(body.cycleAutoStart).toBe(false)
    expect(body.cycleReinvestPercent).toBeUndefined()
  })
})

describe('useBacktestForm 재투자 비율 범위', () => {
  it.each([-1, 101, 12.5])('이어가기에서 비율 %s는 보내기 전에 막는다', (bad) => {
    const { result, requests } = setup()
    act(() => {
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setCycleReinvestPercent(bad)
    })
    expect(result.current.submitDisabledReason).toBe('수익 재투자 비율은 0~100 사이 정수로 입력하세요.')
    act(() => {
      result.current.run()
    })
    expect(requests).toHaveLength(0)
  })

  it('비율 0은 그대로 보내고, 연속 안 함이면 범위 밖 비율도 막지 않는다(보내지 않는다)', async () => {
    const { result, sent } = setup()
    act(() => {
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setCycleReinvestPercent(0)
    })
    expect(result.current.submitDisabledReason).toBeNull()
    act(() => {
      result.current.run()
    })
    expect(await sent()).toMatchObject({ cycleAutoStart: true, cycleReinvestPercent: 0 })

    act(() => {
      result.current.setCycleReinvestPercent(150)
      result.current.setCycleAutoStart(false)
    })
    expect(result.current.submitDisabledReason).toBeNull()
  })
})

describe('useBacktestForm DCA', () => {
  // DCA는 규칙 목록을 본문으로 보내는 POST — 실행 요청만 센다(공포탐욕 범위 조회 제외)
  const dcaRuns = (requests: ApiRequest[]) =>
    requests.filter((r) => r.method === 'POST' && r.path === '/api/backtest/dca')

  it('회차마다 입금이 기본이라 예수금 없이 규칙만으로 실행하고, 규칙을 운영 등록과 같은 모양으로 보낸다', async () => {
    const { result, requests } = setup()

    act(() => {
      result.current.setType('DCA')
      result.current.setFrom('2025-01-02')
      result.current.setTo('2025-06-30')
    })
    expect(result.current.submitDisabledReason).toBe('규칙을 추가하세요.')

    act(() => {
      result.current.addDcaRule(BUY_RULE)
    })
    expect(result.current.dcaCashFlowMode).toBe('DEPOSIT_PER_ROUND')
    expect(result.current.submitDisabledReason).toBeNull()

    act(() => {
      result.current.run()
    })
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
    expect(result.current.resultParams?.type).toBe('DCA')
  })

  // 시작 자금 요건(현금 흐름 방식·매수 규칙 유무)은 서버가 판정한다 — 폼은 막지 않고 400 detail을 폼 안 오류로 보인다
  it('시작 예수금만 쓰는 방식에서 예수금이 없어도 실행 요청을 보내고, 서버 400의 detail을 오류 문구로 보인다', async () => {
    const detail = '시작 예수금만 사용하는 방식은 예수금이나 보유 수량이 있어야 합니다.'
    const { result, requests } = setup({
      'POST /api/backtest/dca': apiError(400, { status: 400, title: 'Bad Request', detail }),
    })

    act(() => {
      result.current.setType('DCA')
      result.current.setFrom('2025-01-02')
      result.current.setTo('2025-06-30')
      result.current.addDcaRule(BUY_RULE)
      result.current.setDcaCashFlowMode('SEED_ONLY')
    })
    expect(result.current.submitDisabledReason).toBeNull()

    act(() => {
      result.current.run()
    })
    await waitFor(() => expect(result.current.errorMessage).toBe(detail))
    expect(dcaRuns(requests)[0].body).toMatchObject({ seed: 0, cashFlowMode: 'SEED_ONLY' })
  })

  it('매도 규칙만 있어도 예수금 요건은 폼이 판정하지 않는다', () => {
    const { result } = setup()

    act(() => {
      result.current.setType('DCA')
      result.current.setFrom('2025-01-02')
      result.current.setTo('2025-06-30')
      result.current.addDcaRule({ ...BUY_RULE, direction: 'SELL' })
    })
    expect(result.current.submitDisabledReason).toBeNull()
  })

  it('공포탐욕 조건이 있으면 지수 이력 시작일을 최소 시작일로 주고, 더 이른 시작일 거부는 서버 400 detail로 보인다', async () => {
    const detail = '공포탐욕 조건이 있으면 시작일은 2021-01-23 이후여야 합니다.'
    const { result, requests } = setup({
      'GET /api/backtest/dca/coverage': { fearGreedFrom: '2021-01-23' },
      'POST /api/backtest/dca': apiError(400, { status: 400, title: 'Bad Request', detail }),
    })

    act(() => {
      result.current.setType('DCA')
      result.current.setFrom('2021-01-04')
      result.current.setTo('2021-06-30')
      result.current.addDcaRule(BUY_RULE)
    })
    // 공포탐욕 조건이 없으면 범위를 조회하지 않는다
    expect(requests).toHaveLength(0)
    expect(result.current.dcaMinFrom).toBeNull()

    act(() => {
      result.current.updateDcaRule(0, FEAR_GREED_RULE)
    })
    await waitFor(() => expect(result.current.dcaMinFrom).toBe('2021-01-23'))
    expect(result.current.dcaFearGreedUnavailable).toBe(false)
    // 시작일 제한은 날짜 입력의 min으로만 안내하고 제출은 막지 않는다
    expect(result.current.submitDisabledReason).toBeNull()

    act(() => {
      result.current.run()
    })
    await waitFor(() => expect(result.current.errorMessage).toBe(detail))
    expect(dcaRuns(requests)).toHaveLength(1)
  })

  it('공포탐욕 이력이 없으면 공포탐욕 조건을 쓸 수 없다고 알린다', async () => {
    const { result } = setup({ 'GET /api/backtest/dca/coverage': { fearGreedFrom: null } })

    act(() => {
      result.current.setType('DCA')
      result.current.addDcaRule(FEAR_GREED_RULE)
    })
    await waitFor(() => expect(result.current.dcaFearGreedUnavailable).toBe(true))
    expect(result.current.dcaMinFrom).toBeNull()
  })

  it('현금 흐름 방식은 고르기 전까지 meta 기본값을 따른다', () => {
    mockApi({})
    const { result } = renderAppHook(() => useBacktestForm(), { meta: { ...META, dcaCashFlowModeDefault: 'SEED_ONLY' } })

    expect(result.current.dcaCashFlowMode).toBe('SEED_ONLY')
  })

  it('reset()은 DCA 규칙과 현금 흐름 방식도 되돌린다', () => {
    const { result } = setup()

    act(() => {
      result.current.setType('DCA')
      result.current.addDcaRule(BUY_RULE)
      result.current.setDcaCashFlowMode('SEED_ONLY')
    })
    act(() => {
      result.current.reset()
    })
    expect(result.current.dcaRules).toEqual([])
    expect(result.current.dcaCashFlowMode).toBe('DEPOSIT_PER_ROUND')
  })
})
