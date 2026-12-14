import { describe, expect, it } from 'vitest'
import { act, waitFor } from '@testing-library/react'
import { mockApi } from '@testing/mockApi'
import { renderAppHook } from '@testing/renderApp'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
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
  ],
}

// 백테스트 실행은 GET /api/backtest(mutation) — 응답은 오지 않게 둔다(폼 hook은 보낸 입력·진행 상태만 다룬다).
// mutate에 넘긴 입력은 hook이 내놓는 resultParams(mutation.variables)로 본다
function setup() {
  const { requests } = mockApi({ 'GET /api/backtest': () => new Promise<never>(() => {}) })
  const { result } = renderAppHook(() => useBacktestForm(), { meta: META })
  // n번째 실행 요청이 나간 뒤 hook이 기록한 마지막 실행 입력
  const sent = async (n = 1) => {
    await waitFor(() => {
      expect(requests).toHaveLength(n)
      expect(result.current.resultParams).toBeDefined()
    })
    return result.current.resultParams!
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
      cycleSeedType: 'MAX',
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
    expect(result.current.submitDisabledReason).toBe('gradient 상한은 초기값 이상이어야 합니다.')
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
    expect(result.current.submitDisabledReason).toBe('gradient와 주 단위 값은 정수로 입력하세요.')
  })

  it('사이클 연속 정책은 INFINITE·PRIVACY에만 전달하고 VR에선 생략한다', async () => {
    const { result, sent } = setup()

    act(() => {
      result.current.setSeed(10000)
      result.current.setFrom('2026-01-01')
      result.current.setTo('2026-06-01')
      result.current.setCycleSeedType('NONE')
    })
    act(() => {
      result.current.run()
    })
    expect((await sent()).cycleSeedType).toBe('NONE')

    act(() => {
      result.current.setType('VR')
    })
    expect(result.current.cycleSeedType).toBe('MAX')
    act(() => {
      result.current.run()
    })
    expect((await sent(2)).cycleSeedType).toBeUndefined()
  })
})
