import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { type MetaBundle } from '@domains/meta/model/types'
import { strategyTypeMeta, testMeta } from '@domains/meta/__fixtures__/testMeta'
import type { Strategy } from '@domains/strategy/model/types'
import { strategy } from '@domains/strategy/model/fixtures'
import type { components } from '@shared/lib/api-types'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategyForm } from './StrategyForm'

// 수익 재투자 비율 칸 — 자동 시작과 무관하게 보이고, 범위 밖 거절(로컬·서버 사전 검증·제출 400)을 등록·수정 모두 그 칸에 붙인다
type Reply = components['schemas']['StrategyValidationResponse'] | ReturnType<typeof apiError>
const state: { validation: Reply; validationGate: Promise<void>; saveReply: ReturnType<typeof apiError> | undefined; saveGate: Promise<void> } = {
  validation: { fieldErrors: [], warnings: [], derived: {} },
  validationGate: Promise.resolve(),
  saveReply: undefined,
  saveGate: Promise.resolve(),
}
let requests: ApiRequest[]

function hold() {
  let release = () => {}
  const gate = new Promise<void>((resolve) => { release = resolve })
  return { gate, release: () => act(async () => release()) }
}

const DERIVED = { basePrice: 100, minSeed: null, skipReason: null, availableCash: 1000 }
const RANGE = '재투자 비율은 0~100 사이여야 합니다.'
const LOCAL_RANGE = '수익 재투자 비율은 0~100 사이로 입력하세요.'

beforeEach(() => {
  state.validation = { fieldErrors: [], warnings: [], derived: DERIVED }
  state.validationGate = Promise.resolve()
  state.saveReply = undefined
  state.saveGate = Promise.resolve()
  ;({ requests } = mockApi({
    'GET /api/accounts/{accountId}/prices': { prices: [] },
    'GET /api/accounts/{accountId}/strategy-seed-preview': { ticker: 'TQQQ', availableCash: 1000 },
    'POST /api/accounts/{accountId}/trading-cycle-validations': async () => { await state.validationGate; return state.validation },
    'POST /api/trading-cycles/{id}/update-validations': async () => { await state.validationGate; return state.validation },
    'POST /api/accounts/{accountId}/trading-cycles': async () => { await state.saveGate; return state.saveReply ?? strategy() },
    'PUT /api/trading-cycles/{id}': async () => { await state.saveGate; return state.saveReply ?? strategy() },
    'GET /api/trading-cycles': { items: [] },
    'GET /api/accounts/{accountId}/trading-cycles': { items: [] },
  }))
})

const meta = {
  ...testMeta,
  tickers: [{ code: 'TQQQ' }] as MetaBundle['tickers'],
  strategyTypes: [strategyTypeMeta({
    code: 'INFINITE', availableTickers: ['TQQQ'],
    fields: { ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' } },
  })],
}
const infinite = (o: Partial<Strategy> = {}) => ({
  id: 's1', accountId: 'a1', status: 'ACTIVE', ticker: 'TQQQ', isReverseMode: false, cycleInProgress: true, blockedActions: [],
  type: 'INFINITE', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 1200, divisionCount: 40, allowedActions: [], ...o,
}) as Strategy

async function renderForm(initial?: Strategy) {
  renderApp(<StrategyForm accountId="a1" initial={initial} />, { meta })
  await screen.findByRole('button', { name: initial ? '저장' : '등록' })
}

const ratio = () => screen.getByLabelText('수익 재투자 비율')
const autoStart = () => screen.getByRole('switch', { name: '다음 사이클 자동 시작' })
const seed = () => screen.getByLabelText('예수금 (USD)')
const saved = (method: 'POST' | 'PUT') => requests.find((r) => r.method === method && /trading-cycles(\/s1)?$/.test(r.path))
const badRequest = (detail = RANGE) => apiError(400, { status: 400, detail: '입력값을 확인해 주세요.', fieldErrors: [{ field: 'cycleReinvestPercent', detail }] })

describe('재투자 비율 칸 — 자동 시작 끔', () => {
  it('자동 시작을 꺼도 비율 칸이 보이고, 빈 비율은 그 칸에만 오류를 띄워 저장을 막는다', async () => {
    await renderForm()
    fireEvent.change(seed(), { target: { value: '600' } })
    fireEvent.change(ratio(), { target: { value: '' } })
    fireEvent.click(autoStart())
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(ratio()).toHaveAttribute('aria-invalid', 'true'))
    await waitFor(() => expect(ratio()).toHaveFocus())
    expect(screen.getAllByText(LOCAL_RANGE)).toHaveLength(1)
    expect(screen.queryByText('입력값을 다시 확인하세요.')).not.toBeInTheDocument()
    expect(saved('POST')).toBeUndefined()
  })

  it('자동 시작을 끈 채 비율 0을 그대로 등록한다', async () => {
    await renderForm()
    fireEvent.change(seed(), { target: { value: '600' } })
    fireEvent.click(autoStart())
    fireEvent.change(ratio(), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(saved('POST')).toBeDefined())
    expect(saved('POST')!.body).toMatchObject({ cycleAutoStart: false, cycleReinvestPercent: 0 })
  })

  it('수정에서 손대지 않으면 저장된 자동 시작·비율을 그대로 보낸다', async () => {
    await renderForm(infinite({ cycleAutoStart: false, cycleReinvestPercent: 30 }))
    expect(autoStart()).not.toBeChecked()
    expect(ratio()).toHaveValue('30')
    fireEvent.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() => expect(saved('PUT')).toBeDefined())
    expect(saved('PUT')!.body).toEqual({ type: 'INFINITE', ticker: 'TQQQ', cycleAutoStart: false, cycleReinvestPercent: 30 })
  })
})

describe('재투자 비율 서버 거절은 비율 칸에 붙는다', () => {
  it.each([
    ['등록', undefined],
    ['수정', infinite()],
  ])('%s 사전 검증 거절: 칸 아래 한 번, aria-invalid, 제출하면 그 칸으로 포커스', async (_, initial) => {
    state.validation = badRequest()
    await renderForm(initial)
    if (!initial) fireEvent.change(seed(), { target: { value: '600' } })

    await waitFor(() => expect(screen.getAllByText(RANGE)).toHaveLength(1))
    expect(ratio()).toHaveAttribute('aria-invalid', 'true')
    expect(ratio()).toHaveAccessibleDescription(/재투자 비율은 0~100 사이여야 합니다\./)

    fireEvent.click(screen.getByRole('button', { name: initial ? '저장' : '등록' }))
    await waitFor(() => expect(ratio()).toHaveFocus())
    expect(screen.getAllByText(RANGE)).toHaveLength(1)
  })

  it.each([
    ['등록', undefined, 'POST'],
    ['수정', infinite(), 'PUT'],
  ] as const)('%s 제출 400: 칸 아래 한 번, aria-invalid, 포커스', async (_, initial, method) => {
    await renderForm(initial)
    if (!initial) fireEvent.change(seed(), { target: { value: '600' } })
    // 지금 입력의 검증 결과를 보류해 제출 400 문장이 지워지지 않게 한다
    state.validationGate = hold().gate
    fireEvent.change(ratio(), { target: { value: '50' } })
    state.saveReply = badRequest()
    fireEvent.click(screen.getByRole('button', { name: initial ? '저장' : '등록' }))
    await waitFor(() => expect(saved(method)).toBeDefined())

    await waitFor(() => expect(ratio()).toHaveAttribute('aria-invalid', 'true'))
    await waitFor(() => expect(ratio()).toHaveFocus())
    expect(screen.getAllByText(RANGE)).toHaveLength(1)
    expect(ratio()).toHaveAccessibleDescription(/재투자 비율은 0~100 사이여야 합니다\./)
  })
})
