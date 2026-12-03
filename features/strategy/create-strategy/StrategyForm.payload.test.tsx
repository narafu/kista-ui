import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MetaProvider, type MetaBundle, type StrategyTypeMeta } from '@entities/meta'
import { strategyTypeMeta, testMeta } from '@entities/meta/__fixtures__/testMeta'
import type { DcaRule, Strategy } from '@entities/strategy'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { mockApi } from '@testing/mockApi'
import { StrategyForm } from './StrategyForm'

// 렌더 수준 제출 바디 고정 — 폼 구조를 바꾸는 리팩토링이 요청 바디를 바꾸지 못하게 한다
const createMutate = vi.fn()
const updateMutate = vi.fn()
const reconfigureMutate = vi.fn()

vi.mock('@entities/account', async (orig) => ({
  ...(await orig<typeof import('@entities/account')>()),
  useAccountPricesQuery: () => ({ data: undefined, isError: false }),
}))

vi.mock('@entities/strategy', async (orig) => ({
  ...(await orig<typeof import('@entities/strategy')>()),
  useCreateStrategyMutation: () => ({ mutate: createMutate, isPending: false }),
  useUpdateStrategyMutation: () => ({ mutate: updateMutate, isPending: false }),
  useReconfigureDcaMutation: () => ({ mutate: reconfigureMutate, isPending: false }),
  useStrategyValidationQuery: (_target: unknown, body: { type: string } | null) => {
    const derived = { basePrice: 100, minSeed: body?.type === 'VR' ? null : 500, skipReason: null, availableCash: 1000.5 }
    const data = { fieldErrors: [], warnings: [], derived }
    return { data, current: data, isLoading: false, isError: false, refetch: vi.fn() }
  },
}))

const type = (code: string, fields: Partial<StrategyTypeMeta['fields']> = {}, over: Partial<StrategyTypeMeta> = {}) => strategyTypeMeta({
  code, availableTickers: ['TQQQ'],
  fields: { ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' }, ...fields },
  ...over,
})
const DATE = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)
const RAMP_STEPS = { gGraceWeeks: 52, gStepWeeks: 26, pGraceWeeks: 52, pStepWeeks: 26 }
const meta = {
  ...testMeta,
  tickers: [{ code: 'TQQQ' }] as MetaBundle['tickers'],
  strategyTypes: [
    type('INFINITE'),
    type('PRIVACY', {}, { requiresPrivacyBase: true }),
    type('VR', {
      recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD'], defaultValue: 'HOLD' },
      bandWidth: { customizable: false, allowedValues: [15], defaultValue: 15 },
      intervalWeeks: { customizable: false, allowedValues: [2], defaultValue: 2 },
    }, {
      // 일부러 서버 기본 표(VR_RAMP_DEFAULTS_FIXTURE)와 다른 값 — 바디가 메타 값을 쓰는지 가른다
      vrRampDefaults: {
        DEPOSIT: { initialGradient: 7, gMax: 33, initialPoolLimitRate: 0.9, poolLimitFloor: 0.4, ...RAMP_STEPS },
        HOLD: { initialGradient: 8, gMax: 34, initialPoolLimitRate: 0.8, poolLimitFloor: 0.3, ...RAMP_STEPS },
        WITHDRAW: { initialGradient: 9, gMax: 35, initialPoolLimitRate: 0.7, poolLimitFloor: 0.2, ...RAMP_STEPS },
      },
    }),
    type('DCA', {}, {
      orderTypes: ['MOO', 'MOC'], directions: ['BUY', 'SELL'], frequencies: ['DAILY', 'WEEKLY', 'MONTHLY'],
      conditionIndicators: ['AVG_PRICE', 'SMA', 'RSI', 'FEAR_GREED'],
    }),
  ],
}

let queryClient: QueryClient

function renderForm(initial?: Strategy) {
  return render(
    <QueryClientProvider client={queryClient}><MetaProvider meta={meta}>
      <StrategyForm accountId="a1" initial={initial} />
    </MetaProvider></QueryClientProvider>,
  )
}

const seed = () => screen.getByLabelText('예수금 (USD)')
const selectType = (code: string) => fireEvent.click(screen.getByRole('button', { name: code }))
const clickSubmit = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const body = (m: typeof createMutate) => m.mock.calls[0][0].body

const baseStrategy = {
  id: 's1', accountId: 'a1', status: 'ACTIVE', ticker: 'TQQQ', isReverseMode: false, cycleInProgress: true, allowedActions: [], blockedActions: [],
}

describe('전략 폼 제출 바디 고정', () => {
  beforeEach(() => {
    createMutate.mockClear()
    updateMutate.mockClear()
    reconfigureMutate.mockClear()
    queryClient = createQueryClient()
    mockApi({})
  })

  it('INFINITE 등록: 기본값 + 예수금 입력 → 바디 고정', async () => {
    renderForm()
    fireEvent.change(seed(), { target: { value: '600' } })
    clickSubmit('등록')
    await waitFor(() => expect(createMutate).toHaveBeenCalled())
    expect(createMutate.mock.calls[0][0].params).toEqual({ path: { accountId: 'a1' } })
    expect(body(createMutate)).toEqual({
      type: 'INFINITE', ticker: 'TQQQ', cycleSeedType: 'MAX', initialDeposit: 600, scheduledStartDate: DATE,
    })
  })

  it('PRIVACY 등록: 예수금 입력(검증 derived minSeed 충족 stub) → 바디 고정', async () => {
    renderForm()
    selectType('PRIVACY')
    fireEvent.change(seed(), { target: { value: '700' } })
    clickSubmit('등록')
    await waitFor(() => expect(createMutate).toHaveBeenCalled())
    expect(body(createMutate)).toEqual({
      type: 'PRIVACY', ticker: 'TQQQ', cycleSeedType: 'MAX', initialDeposit: 700, scheduledStartDate: DATE,
    })
  })

  it('VR 등록: 적립 DEPOSIT·적립금·램프 빈 칸 → 바디의 램프 4필드는 메타 vrRampDefaults.DEPOSIT 값', async () => {
    renderForm()
    selectType('VR')
    fireEvent.change(seed(), { target: { value: '1000' } })
    fireEvent.click(screen.getByRole('button', { name: '+ 적립' }))
    fireEvent.change(screen.getByLabelText('적립금(+)/인출금(-)'), { target: { value: '100' } })
    clickSubmit('등록')
    await waitFor(() => expect(createMutate).toHaveBeenCalled())
    expect(body(createMutate)).toEqual({
      type: 'VR', ticker: 'TQQQ', cycleSeedType: 'NONE', initialDeposit: 1000, scheduledStartDate: DATE,
      intervalWeeks: 2, bandWidth: 15, recurringAmount: 100,
      initialGradient: 7, gMax: 33, initialPoolLimitRate: 0.9, poolLimitFloor: 0.4,
    })
  })

  it('INFINITE 수정: 자동 시작 끄기 → update 바디 고정', async () => {
    renderForm({ ...baseStrategy, type: 'INFINITE', cycleSeedType: 'MAX', divisionCount: 40 } as Strategy)
    fireEvent.click(screen.getByRole('switch', { name: '다음 사이클 자동 시작' }))
    clickSubmit('수정')
    await waitFor(() => expect(updateMutate).toHaveBeenCalled())
    expect(updateMutate.mock.calls[0][0].params).toEqual({ path: { id: 's1' } })
    expect(body(updateMutate)).toEqual({ type: 'INFINITE', ticker: 'TQQQ', cycleSeedType: 'NONE' })
    expect(createMutate).not.toHaveBeenCalled()
  })

  it('DCA 등록: 규칙 1개(매수·매일·금액) → 바디 고정 (ruleKey 키 없음)', async () => {
    renderForm()
    selectType('DCA')
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (1/10)')
    clickSubmit('등록')
    await waitFor(() => expect(createMutate).toHaveBeenCalled())
    const sent = body(createMutate)
    expect(sent).toEqual({
      type: 'DCA', ticker: 'TQQQ', cycleSeedType: 'NONE', scheduledStartDate: DATE,
      dca: { rules: [{
        direction: 'BUY', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOC', shortfall: 'PARTIAL',
        sizing: { type: 'AMOUNT', amount: 300, percent: null }, conditions: [],
      }] },
    })
    expect(sent.dca.rules[0]).not.toHaveProperty('ruleKey')
  })

  it('DCA 수정: 기존 규칙 금액 변경 → reconfigure-dca 바디 고정 (ruleKey 재전송)', async () => {
    const rule: DcaRule = {
      ruleKey: 'k1', direction: 'BUY', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOO',
      sizing: { type: 'AMOUNT', amount: 100, percent: null }, shortfall: 'PARTIAL', conditions: [], nextExecution: null, lastExecution: null,
    }
    renderForm({ ...baseStrategy, type: 'DCA', cycleSeedType: 'NONE', dca: { rules: [rule], currentHoldings: null, avgPrice: null } } as Strategy)
    fireEvent.click(screen.getByRole('button', { name: /\$100/ }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '250' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByRole('button', { name: /\$250/ })
    clickSubmit('수정')
    await waitFor(() => expect(reconfigureMutate).toHaveBeenCalled())
    expect(body(reconfigureMutate)).toEqual({
      rules: [{
        ruleKey: 'k1', direction: 'BUY', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOO', shortfall: 'PARTIAL',
        sizing: { type: 'AMOUNT', amount: 250, percent: null }, conditions: [],
      }],
    })
    expect(createMutate).not.toHaveBeenCalled()
  })
})
