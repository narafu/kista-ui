import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { type MetaBundle, type StrategyTypeMeta } from '@domains/meta/model/types'
import { strategyTypeMeta, testMeta } from '@domains/meta/__fixtures__/testMeta'
import type { Strategy } from '@domains/strategy/model/types'
import { strategy } from '@domains/strategy/model/fixtures'
import type { components } from '@shared/lib/api-types'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategyForm } from './StrategyForm'

// 실제 useStrategyForm·섹션을 렌더한다 — 네트워크 경계만 대역(검증 응답·보류, 등록 응답·보류·400을 고른다)
type ValidationReply = components['schemas']['StrategyValidationResponse'] | ReturnType<typeof apiError>
const state: {
  validation: ValidationReply
  // 검증 응답 보류 — 풀기 전까지 "지금 입력의 결과 없음"(대기)
  validationGate: Promise<void>
  // 등록 응답 — undefined면 저장 성공, 보류 중이면 "저장 중"
  createReply: ReturnType<typeof apiError> | undefined
  createGate: Promise<void>
} = {
  validation: { fieldErrors: [], warnings: [], derived: {} },
  validationGate: Promise.resolve(),
  createReply: undefined,
  createGate: Promise.resolve(),
}
let requests: ApiRequest[]

function hold() {
  let release = () => {}
  const gate = new Promise<void>((resolve) => { release = resolve })
  return { gate, release: () => act(async () => release()) }
}

function stageApi() {
  ;({ requests } = mockApi({
    'GET /api/accounts/{accountId}/prices': { prices: [] },
    'GET /api/accounts/{accountId}/strategy-seed-preview': { ticker: 'TQQQ', availableCash: 1000 },
    'POST /api/accounts/{accountId}/trading-cycle-validations': async () => { await state.validationGate; return state.validation },
    'POST /api/trading-cycles/{id}/update-validations': async () => { await state.validationGate; return state.validation },
    'POST /api/accounts/{accountId}/trading-cycles': async () => { await state.createGate; return state.createReply ?? strategy() },
    'GET /api/trading-cycles': { items: [] },
    'GET /api/accounts/{accountId}/trading-cycles': { items: [] },
  }))
}

const type = (code: string, fields: Partial<StrategyTypeMeta['fields']> = {}, over: Partial<StrategyTypeMeta> = {}) => strategyTypeMeta({
  code, availableTickers: ['TQQQ'],
  fields: { ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' }, ...fields },
  ...over,
})
const VR_FIELDS: Partial<StrategyTypeMeta['fields']> = {
  recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD'], defaultValue: 'HOLD' },
  bandWidth: { customizable: false, allowedValues: [15], defaultValue: 15 },
  intervalWeeks: { customizable: false, allowedValues: [2], defaultValue: 2 },
}
const meta = (strategyTypes: StrategyTypeMeta[] = [
  type('INFINITE'),
  type('PRIVACY', {}, { requiresPrivacyBase: true }),
  type('VR', VR_FIELDS), // 램프표(vrRampDefaults) 없음 — 타입상 optional
  type('DCA', {}, { orderTypes: ['MOO', 'MOC'], directions: ['BUY', 'SELL'], frequencies: ['DAILY'], conditionIndicators: ['RSI'] }),
]) => ({ ...testMeta, tickers: [{ code: 'TQQQ' }] as MetaBundle['tickers'], strategyTypes })

// 첫 검증 응답 전에는 스켈레톤이다 — 제출 버튼이 보일 때까지 기다린다
async function renderForm(initial?: Strategy, strategyTypes?: StrategyTypeMeta[]) {
  const r = renderApp(<StrategyForm accountId="a1" initial={initial} />, { meta: meta(strategyTypes) })
  await screen.findByRole('button', { name: initial ? '저장' : '등록' })
  return r
}

const seed = () => screen.getByLabelText('예수금 (USD)')
const submit = (name = '등록') => screen.getByRole('button', { name })
const selectType = (code: string) => fireEvent.click(screen.getByRole('button', { name: code }))
const created = () => requests.find((r) => r.method === 'POST' && r.path === '/api/accounts/a1/trading-cycles')
const body = () => created()!.body
const validations = () => requests.filter((r) => r.path.endsWith('-validations'))
const badRequest = (fieldErrors: { field: string | null; detail: string }[]) =>
  apiError(400, { status: 400, detail: '입력값을 확인해 주세요.', fieldErrors })

const baseStrategy = {
  id: 's1', accountId: 'a1', status: 'ACTIVE', ticker: 'TQQQ', isReverseMode: false, cycleInProgress: true, blockedActions: [],
} as const
const infiniteStrategy = (o: Partial<Strategy> = {}) =>
  ({ ...baseStrategy, type: 'INFINITE', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 1200, divisionCount: 40, allowedActions: [], ...o }) as Strategy

function resetState(derived: components['schemas']['StrategyValidationDerived']) {
  state.validation = { fieldErrors: [], warnings: [], derived }
  state.validationGate = Promise.resolve()
  state.createReply = undefined
  state.createGate = Promise.resolve()
  stageApi()
}

describe('StrategyForm 섹션 구성', () => {
  beforeEach(() => resetState({ basePrice: 100, minSeed: 500, skipReason: null, availableCash: 1000 }))

  it('등록은 보유·시작예정일·편집 가능한 예수금을 보이고, 무한매수는 사이클 설정, VR은 VR 설정을 보인다', async () => {
    await renderForm()
    expect(screen.getByLabelText('평단가')).toBeInTheDocument()
    expect(screen.getByLabelText('시작예정일')).toBeInTheDocument()
    expect(seed()).toBeEnabled()
    expect(screen.getByRole('switch', { name: '다음 사이클 자동 시작' })).toBeInTheDocument()
    expect(screen.queryByText('밸류 리밸런싱 설정')).not.toBeInTheDocument()

    selectType('VR')
    expect(screen.getByLabelText('평단가')).toBeInTheDocument()
    expect(screen.getByText('밸류 리밸런싱 설정')).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: '다음 사이클 자동 시작' })).not.toBeInTheDocument()
  })

  it('수정은 보유·시작예정일이 없고, 시드 수정 불가면 읽기전용 예수금이다', async () => {
    await renderForm(infiniteStrategy({ ledgerDeposit: 950 }))
    expect(screen.queryByLabelText('평단가')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('시작예정일')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('예수금 (USD)')).not.toBeInTheDocument()
    expect(screen.getByText('예수금은 투자금 추가·인출로 바꿉니다')).toBeInTheDocument()
    // 시작 금액이 아니라 지금 장부 예수금을 보인다
    expect(screen.getByText('현재 장부 예수금')).toBeInTheDocument()
    expect(screen.getByText('$950.00')).toBeInTheDocument()
    expect(screen.queryByText('$1,200.00')).not.toBeInTheDocument()
  })

  it('수정에서 서버가 시드 수정을 허용하면 저장값이 든 예수금 입력을 보인다', async () => {
    await renderForm(infiniteStrategy({ allowedActions: ['EDIT_SEED'], currentHoldings: 0 }))
    expect(seed()).toHaveValue('1200')
    expect(screen.getByText(/첫 매매 전이라 예수금 수정이 가능합니다/)).toBeInTheDocument()
  })

  it('DCA는 규칙 목록을 보이고 분할 수·사이클 설정은 없다', async () => {
    await renderForm()
    selectType('DCA')
    expect(screen.getByText('규칙 (0/10)')).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: '다음 사이클 자동 시작' })).not.toBeInTheDocument()
  })

  it('등록 가능한 유형이 없을 때만 제출 버튼을 잠그고 이유를 보인다', async () => {
    await renderForm(undefined, [type('INFINITE', {}, { enabled: false })])
    expect(submit()).toBeDisabled()
    expect(screen.getAllByText('현재 등록 가능한 전략이 없습니다.').length).toBeGreaterThan(0)
  })

  it('칸에 붙는 사유는 그 칸 아래 한 번만 보이고, 칸을 모르는 서버 거절은 하단에 보인다', async () => {
    // 파생값 없는 거절 — 서버 Bean Validation 400(검증 훅이 fieldErrors로 받는다)
    state.validation = badRequest([{ field: 'scheduledStartDate', detail: '필드 사유입니다.' }])
    const { queryClient } = await renderForm()
    await waitFor(() => expect(screen.getAllByText('필드 사유입니다.')).toHaveLength(1))
    expect(screen.getByLabelText('시작예정일')).toHaveAccessibleDescription('필드 사유입니다.')

    // 같은 입력의 검증을 다시 받아 서버 답이 바뀐 것으로 친다
    state.validation = badRequest([{ field: 'ticker', detail: '이미 같은 종목의 전략이 있습니다.' }])
    await act(() => queryClient.refetchQueries({ queryKey: ['post'] }))
    const tickerReason = await screen.findByText('이미 같은 종목의 전략이 있습니다.')
    expect(tickerReason).toHaveAttribute('data-submit-reason')
    // 하단이 아니라 종목 칩 바로 아래(같은 구역)에 보인다
    expect(tickerReason.parentElement).toHaveTextContent('종목')
  })

  it('PRIVACY 최소 투자금 확인이 실패하면 다시 시도 버튼으로 검증을 다시 부른다', async () => {
    state.validation = apiError(500)
    await renderForm()
    selectType('PRIVACY')
    expect(await screen.findByText('최소 투자금을 확인하지 못했습니다. 다시 시도해주세요.', {}, { timeout: 3000 })).toBeInTheDocument()
    const before = validations().length
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    await waitFor(() => expect(validations().length).toBeGreaterThan(before))
  })

  it('서버 검증 경고를 서버 문장 그대로 보인다', async () => {
    state.validation = {
      fieldErrors: [], warnings: [{ code: 'AVAILABLE_CASH_EXCEEDED', detail: '입력 예수금이 가용 예수금 $1,000.00보다 큽니다.' }],
      derived: { basePrice: 100, minSeed: 500, skipReason: null, availableCash: 1000 },
    }
    await renderForm()
    expect(await screen.findByText('입력 예수금이 가용 예수금 $1,000.00보다 큽니다.')).toBeInTheDocument()
  })

  it('사유 문장 없이 막는 조합(허용값 밖 분할 수)은 하단에 일반 문구를 남긴다', async () => {
    await renderForm(undefined, [type('INFINITE', { divisionCount: { customizable: true, allowedValues: [20, 40], defaultValue: 30 } })])
    fireEvent.change(seed(), { target: { value: '600' } })
    fireEvent.click(submit())
    await waitFor(() => expect(screen.getByText('입력값을 다시 확인하세요.')).toHaveFocus())
    expect(created()).toBeUndefined()
  })
})

// 지금 입력의 검증 결과가 없는(대기) 채 제출하도록 — 첫 응답으로 폼을 띄운 뒤 이후 검증 응답을 보류한다
async function renderWithValidationHeld() {
  await renderForm()
  const held = hold()
  state.validationGate = held.gate
  return held
}

describe('StrategyForm 통합 동작', () => {
  beforeEach(() => resetState({ basePrice: 100, minSeed: null, skipReason: null, availableCash: 1000 }))

  it('저장 중에는 유형 선택과 제출 버튼이 비활성', async () => {
    const saving = hold()
    state.createGate = saving.gate
    await renderForm()
    fireEvent.change(seed(), { target: { value: '600' } })
    fireEvent.click(submit())
    await waitFor(() => expect(created()).toBeDefined())
    expect(screen.getByRole('button', { name: 'VR' })).toBeDisabled()
    expect(await screen.findByRole('button', { name: /등록 중/ })).toBeDisabled()
    selectType('VR')
    expect(screen.queryByText('밸류 리밸런싱 설정')).not.toBeInTheDocument()
  })

  it('서버 400 fieldErrors: initialHoldings는 그 칸에, dca.rules[0].amount는 버튼 위 한 줄', async () => {
    await renderWithValidationHeld() // 지금 입력의 검증 결과 없음(대기) — 제출 400 문장을 숨기지 않는다
    state.createReply = badRequest([
      { field: 'initialHoldings', detail: '보유 수량이 너무 큽니다.' },
      { field: 'dca.rules[0].amount', detail: '금액이 너무 큽니다.' },
    ])
    fireEvent.change(seed(), { target: { value: '600' } })
    fireEvent.click(submit())
    await waitFor(() => expect(created()).toBeDefined())
    expect(await screen.findByText('보유 수량이 너무 큽니다.')).toBeInTheDocument()
    expect(screen.getByLabelText('수량')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('수량')).toHaveAccessibleDescription(/보유 수량이 너무 큽니다\./)
    const serverLine = screen.getByText('금액이 너무 큽니다.')
    expect(serverLine).toHaveAttribute('role', 'alert')
    expect(serverLine.compareDocumentPosition(submit()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('지금 입력의 검증 결과가 오면 이전 제출의 root.server 문장을 숨긴다', async () => {
    const validationHeld = await renderWithValidationHeld()
    state.createReply = badRequest([{ field: null, detail: '이 증권사에서 등록할 수 없습니다.' }])
    fireEvent.change(seed(), { target: { value: '600' } })
    fireEvent.click(submit())
    await waitFor(() => expect(created()).toBeDefined())
    expect(await screen.findByText('이 증권사에서 등록할 수 없습니다.')).toBeInTheDocument()

    await validationHeld.release()
    await waitFor(() => expect(screen.queryByText('이 증권사에서 등록할 수 없습니다.')).not.toBeInTheDocument())
  })

  it('검증 결과가 이미 있는 채 받은 제출 400의 root.server 문장은 남는다(새 결과가 도착할 때만 지운다)', async () => {
    state.createReply = badRequest([{ field: null, detail: '이 증권사에서 등록할 수 없습니다.' }])
    await renderForm()
    fireEvent.change(seed(), { target: { value: '600' } })
    // 지금 입력(600)의 검증 결과를 받은 뒤 제출한다
    await waitFor(() => expect(validations().at(-1)?.body).toMatchObject({ initialDeposit: 600 }), { timeout: 3000 })
    await act(() => new Promise((r) => setTimeout(r, 20)))
    fireEvent.click(submit())
    await waitFor(() => expect(created()).toBeDefined())
    expect(await screen.findByText('이 증권사에서 등록할 수 없습니다.')).toBeInTheDocument()
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.getByText('이 증권사에서 등록할 수 없습니다.')).toBeInTheDocument()
  })

  it('지금 입력의 검증 결과가 오면 이전 제출의 칸 server 오류도 지운다', async () => {
    const validationHeld = await renderWithValidationHeld()
    state.createReply = badRequest([{ field: 'initialHoldings', detail: '보유 수량이 너무 큽니다.' }])
    fireEvent.change(seed(), { target: { value: '600' } })
    fireEvent.click(submit())
    await waitFor(() => expect(created()).toBeDefined())
    expect(await screen.findByText('보유 수량이 너무 큽니다.')).toBeInTheDocument()

    await validationHeld.release()
    await waitFor(() => expect(screen.queryByText('보유 수량이 너무 큽니다.')).not.toBeInTheDocument())
  })

  it('메타에 VR 램프표가 없으면 램프 칸은 숫자 없이 "자동"이고 바디에 자동값을 싣지 않는다', async () => {
    await renderForm()
    selectType('VR')
    fireEvent.change(seed(), { target: { value: '1000' } })
    expect(screen.getByLabelText('초기 G값')).toHaveAttribute('placeholder', '자동')
    expect(screen.getByLabelText('G값 상한')).toHaveAttribute('placeholder', '자동')
    // 표가 있으면 막혔을 값(상한 < 표의 초기 gradient)도 교차검증 없이 서버에 맡긴다
    fireEvent.change(screen.getByLabelText('G값 상한'), { target: { value: '1' } })
    fireEvent.click(submit())
    await waitFor(() => expect(created()).toBeDefined())
    expect(body()).toEqual({
      type: 'VR', ticker: 'TQQQ', initialDeposit: 1000, scheduledStartDate: expect.any(String),
      intervalWeeks: 2, bandWidth: 15, recurringAmount: 0, gMax: 1,
    })
  })
})

describe('StrategyForm VR 숫자 칸 서버 400', () => {
  beforeEach(() => resetState({ basePrice: 100, minSeed: 500, skipReason: null, availableCash: 1000 }))

  // 검증 결과 대기 중 제출 — 제출 400 문장을 숨기지 않는다
  async function submitVr(fieldErrors: { field: string | null; detail: string }[], depositAmount?: string) {
    await renderWithValidationHeld()
    state.createReply = badRequest(fieldErrors)
    selectType('VR')
    fireEvent.change(seed(), { target: { value: '1000' } })
    if (depositAmount !== undefined) {
      fireEvent.click(screen.getByRole('button', { name: /^\+/ }))
      if (depositAmount) fireEvent.change(screen.getByLabelText('적립금(+)/인출금(-)'), { target: { value: depositAmount } })
    }
    // 400 응답을 보류해 제출과 400 사이를 본다 — 돌려준 함수로 400을 도착시킨다
    const saving = hold()
    state.createGate = saving.gate
    fireEvent.click(submit())
    await waitFor(() => expect(created()).toBeDefined())
    return saving.release
  }

  it('initialGradient 400은 접힌 고급 설정을 열고 그 칸에 문장·포커스를 둔다', async () => {
    const reject = await submitVr([{ field: 'initialGradient', detail: '초기 gradient가 너무 큽니다.' }])
    const gradient = screen.getByLabelText('초기 G값')
    const details = gradient.closest('details')!
    expect(details.open).toBe(false)
    await reject()
    expect(await screen.findByText('초기 gradient가 너무 큽니다.')).toBeInTheDocument()
    await waitFor(() => expect(gradient).toHaveFocus())
    expect(details.open).toBe(true)
    expect(gradient).toHaveAccessibleDescription(/초기 gradient가 너무 큽니다\./)
  })

  it('initialVrValue 400은 초기 V 칸으로 포커스한다', async () => {
    await (await submitVr([{ field: 'initialVrValue', detail: '초기 V가 너무 큽니다.' }]))()
    const initialV = screen.getByLabelText('초기 V')
    await waitFor(() => expect(initialV).toHaveFocus())
    expect(initialV.closest('details')!.open).toBe(true)
    expect(screen.getByText('초기 V가 너무 큽니다.')).toBeInTheDocument()
  })

  it('recurringAmount 400은 적립금 칸 아래에 한 번만 보이고 그 칸으로 포커스한다', async () => {
    await (await submitVr([{ field: 'recurringAmount', detail: '적립금이 너무 큽니다.' }], '100'))()
    const amount = screen.getByLabelText('적립금(+)/인출금(-)')
    await waitFor(() => expect(amount).toHaveFocus())
    const lines = screen.getAllByText('적립금이 너무 큽니다.')
    expect(lines).toHaveLength(1)
    expect(lines[0].compareDocumentPosition(submit()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(amount).toHaveAccessibleDescription(/적립금이 너무 큽니다\./)
  })

  it('칸이 없는 bandWidth 400은 버튼 위 한 줄로 보인다', async () => {
    await (await submitVr([{ field: 'bandWidth', detail: '밴드 폭이 맞지 않습니다.' }]))()
    const line = await screen.findByText('밴드 폭이 맞지 않습니다.')
    expect(line).toHaveAttribute('role', 'alert')
    expect(line.closest('details')).toBeNull()
  })

  it('zod recurringAmount 오류(적립 모드·금액 비움)는 적립금 칸 아래에만 보이고 하단 사유를 띄우지 않는다', async () => {
    await renderWithValidationHeld()
    selectType('VR')
    fireEvent.change(seed(), { target: { value: '1000' } })
    fireEvent.click(screen.getByRole('button', { name: /^\+/ }))
    fireEvent.click(submit())
    const amount = screen.getByLabelText('적립금(+)/인출금(-)')
    await waitFor(() => expect(amount).toHaveAttribute('aria-invalid', 'true'))
    expect(amount.closest('div')!.parentElement!.querySelector('p[role="alert"]')).not.toBeNull()
    expect(screen.queryByText('입력값을 다시 확인하세요.')).not.toBeInTheDocument()
    expect(created()).toBeUndefined()
  })
})
