import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type MetaBundle, type StrategyTypeMeta } from '@domains/meta/model/types'
import { strategyTypeMeta, testMeta } from '@domains/meta/__fixtures__/testMeta'
import type { DcaRule, Strategy } from '@domains/strategy/model/types'
import { strategy } from '@domains/strategy/model/fixtures'
import { mockApi, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategyForm } from './StrategyForm'

// 렌더 수준 제출 바디 고정 — 폼 구조를 바꾸는 리팩토링이 요청 바디를 바꾸지 못하게 한다.
// 네트워크 경계만 대역한다: 검증은 VR이면 최소 시드 없음, 그 밖은 500. 저장 성공 뒤 목록 채우기 GET도 받는다
let requests: ApiRequest[]
const validation = (req: ApiRequest) => {
  const sent = req.body as { type: string } | null
  return { fieldErrors: [], warnings: [], derived: { basePrice: 100, minSeed: sent?.type === 'VR' ? null : 500, skipReason: null, availableCash: 1000.5 } }
}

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

// 첫 검증 응답 전에는 스켈레톤이다 — 제출 버튼이 보일 때까지 기다린다
async function renderForm(initial?: Strategy) {
  renderApp(<StrategyForm accountId="a1" initial={initial} />, { meta })
  await screen.findByRole('button', { name: initial ? '저장' : '등록' })
}

const seed = () => screen.getByLabelText('예수금 (USD)')
const selectType = (code: string) => fireEvent.click(screen.getByRole('button', { name: code }))
const clickSubmit = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const CREATE = 'POST /api/accounts/a1/trading-cycles'
const UPDATE = 'PUT /api/trading-cycles/s1'
const RECONFIGURE = 'PUT /api/trading-cycles/s1/dca-config'
const sent = (key: string) => requests.find((r) => `${r.method} ${r.path}` === key)
const body = (key: string) => sent(key)!.body as Record<string, unknown> & { dca: { rules: object[] } }

const baseStrategy = {
  id: 's1', accountId: 'a1', status: 'ACTIVE', ticker: 'TQQQ', isReverseMode: false, cycleInProgress: true, allowedActions: [], blockedActions: [],
}

describe('전략 폼 제출 바디 고정', () => {
  beforeEach(() => {
    ;({ requests } = mockApi({
      'GET /api/accounts/{accountId}/prices': { prices: [] },
      'GET /api/accounts/{accountId}/strategy-seed-preview': { ticker: 'TQQQ', availableCash: null },
      'POST /api/accounts/{accountId}/trading-cycle-validations': validation,
      'POST /api/trading-cycles/{id}/update-validations': validation,
      'POST /api/accounts/{accountId}/trading-cycles': strategy(),
      'PUT /api/trading-cycles/{id}': strategy(),
      'PUT /api/trading-cycles/{id}/dca-config': strategy({ type: 'DCA' }),
      'GET /api/trading-cycles': { items: [] },
      'GET /api/accounts/{accountId}/trading-cycles': { items: [] },
    }))
  })

  it('INFINITE 등록: 기본값 + 예수금 입력 → 바디 고정', async () => {
    await renderForm()
    fireEvent.change(seed(), { target: { value: '600' } })
    clickSubmit('등록')
    await waitFor(() => expect(sent(CREATE)).toBeDefined())
    expect(sent(CREATE)!.params).toEqual({ accountId: 'a1' })
    expect(body(CREATE)).toEqual({
      type: 'INFINITE', ticker: 'TQQQ', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 600, scheduledStartDate: DATE,
    })
  })

  it('등록이 끝난 뒤 화면이 넘어가기 전까지 다시 등록할 수 없다', async () => {
    const onSuccess = vi.fn()
    renderApp(<StrategyForm accountId="a1" onSuccess={onSuccess} />, { meta })
    await screen.findByRole('button', { name: '등록' })
    fireEvent.change(seed(), { target: { value: '600' } })
    clickSubmit('등록')
    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce())
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(screen.getByRole('button', { name: '등록 중…' })).toBeDisabled()
  })

  it('PRIVACY 등록: 예수금 입력(검증 derived minSeed 충족 stub) → 바디 고정', async () => {
    await renderForm()
    selectType('PRIVACY')
    await screen.findByText('최소 $500.00 (보유 평가금액 포함)', {}, { timeout: 3000 }) // 최소 시드는 검증 파생값이 와야 판정한다(그 전 제출은 막힌다)
    fireEvent.change(seed(), { target: { value: '700' } })
    clickSubmit('등록')
    await waitFor(() => expect(sent(CREATE)).toBeDefined())
    expect(body(CREATE)).toEqual({
      type: 'PRIVACY', ticker: 'TQQQ', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 700, scheduledStartDate: DATE,
    })
  })

  it('VR 등록: 적립 DEPOSIT·적립금·램프 빈 칸 → 바디의 램프 4필드는 메타 vrRampDefaults.DEPOSIT 값', async () => {
    await renderForm()
    selectType('VR')
    fireEvent.change(seed(), { target: { value: '1000' } })
    fireEvent.click(screen.getByRole('button', { name: '+ 적립' }))
    fireEvent.change(screen.getByLabelText('적립금(+)/인출금(-)'), { target: { value: '100' } })
    clickSubmit('등록')
    await waitFor(() => expect(sent(CREATE)).toBeDefined())
    expect(body(CREATE)).toEqual({
      type: 'VR', ticker: 'TQQQ', initialDeposit: 1000, scheduledStartDate: DATE,
      intervalWeeks: 2, bandWidth: 15, recurringAmount: 100,
      initialGradient: 7, gMax: 33, initialPoolLimitRate: 0.9, poolLimitFloor: 0.4,
    })
  })

  it('INFINITE 수정: 자동 시작 끄기 → update 바디 고정', async () => {
    await renderForm({ ...baseStrategy, type: 'INFINITE', cycleAutoStart: true, cycleReinvestPercent: 100, divisionCount: 40 } as Strategy)
    fireEvent.click(screen.getByRole('switch', { name: '다음 사이클 자동 시작' }))
    clickSubmit('저장')
    await waitFor(() => expect(sent(UPDATE)).toBeDefined())
    expect(sent(UPDATE)!.params).toEqual({ id: 's1' })
    expect(body(UPDATE)).toEqual({ type: 'INFINITE', ticker: 'TQQQ', cycleAutoStart: false, cycleReinvestPercent: 100 })
    expect(sent(CREATE)).toBeUndefined()
  })

  it('DCA 등록: 규칙 1개(매수·매일·금액) → 바디 고정 (ruleKey 키 없음)', async () => {
    await renderForm()
    selectType('DCA')
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (1/10)')
    clickSubmit('등록')
    await waitFor(() => expect(sent(CREATE)).toBeDefined())
    const payload = body(CREATE)
    expect(payload).toEqual({
      type: 'DCA', ticker: 'TQQQ', scheduledStartDate: DATE,
      dca: { rules: [{
        direction: 'BUY', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOC', shortfall: 'PARTIAL',
        sizing: { type: 'AMOUNT', amount: 300, percent: null }, conditions: [],
      }] },
    })
    expect(payload.dca.rules[0]).not.toHaveProperty('ruleKey')
  })

  it('DCA 수정: 기존 규칙 금액 변경 → reconfigure-dca 바디 고정 (ruleKey 재전송)', async () => {
    const rule: DcaRule = {
      ruleKey: 'k1', direction: 'BUY', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOO',
      sizing: { type: 'AMOUNT', amount: 100, percent: null }, shortfall: 'PARTIAL', conditions: [], nextExecution: null, lastExecution: null,
    }
    await renderForm({ ...baseStrategy, type: 'DCA', cycleAutoStart: false, cycleReinvestPercent: 100, dca: { rules: [rule], currentHoldings: null, avgPrice: null } } as Strategy)
    fireEvent.click(screen.getByRole('button', { name: /\$100/ }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '250' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByRole('button', { name: /\$250/ })
    clickSubmit('저장')
    await waitFor(() => expect(sent(RECONFIGURE)).toBeDefined())
    expect(body(RECONFIGURE)).toEqual({
      rules: [{
        ruleKey: 'k1', direction: 'BUY', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOO', shortfall: 'PARTIAL',
        sizing: { type: 'AMOUNT', amount: 250, percent: null }, conditions: [],
      }],
    })
    expect(sent(CREATE)).toBeUndefined()
  })
})
