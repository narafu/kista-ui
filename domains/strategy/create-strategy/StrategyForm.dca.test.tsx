import { act, screen, fireEvent, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { type MetaBundle } from '@domains/meta/model/types'
import type { DcaRule, Strategy } from '@domains/strategy/model/types'
import { strategy } from '@domains/strategy/model/fixtures'
import { StrategyForm } from './StrategyForm'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'

// 네트워크 경계만 대역한다. 검증(POST)은 규칙이 생긴 뒤에야 나가고, 그 전 가용 예수금은 시드 미리보기(GET)가 준다
// 시드 미리보기 응답: undefined면 조회 실패(500), 아니면 그 availableCash
const cashPreview = { data: undefined as number | null | undefined }
// 종목 버튼의 현재가 — 옛 DCA 전용 폼의 prices prop 자리
const prices = { value: [] as { ticker: 'UPRO' | 'QLD'; price: number }[] }
// 검증 응답 — 파생값은 가용 예수금만
const validation = { availableCash: null as number | null, fieldErrors: [] as { field: string | null; detail: string }[] }
// 등록·재설정 응답 보류 — 풀기 전까지 "저장 중"
let saveGate: Promise<void> = Promise.resolve()

// 등록 가능한 유형은 DCA 하나 — 첫 화면이 DCA다(옛 DCA 전용 폼 단독 렌더와 같은 출발점)
const dcaMeta = (tickerCustomizable = true) => ({
  ...testMeta,
  tickers: [{ code: 'UPRO' }, { code: 'QLD' }] as MetaBundle['tickers'],
  strategyTypes: [{
    code: 'DCA', label: 'DCA', description: 'DCA', supportedBrokers: [], availableTickers: ['UPRO', 'QLD'], requiresPrivacyBase: false, tickerFixed: false, supportsReverseMode: false, requiresCapitalSharePrice: true,
    divisionCounts: [], orderTypes: ['MOO', 'MOC'], directions: ['BUY', 'SELL'],
    frequencies: ['DAILY', 'WEEKLY', 'MONTHLY'], conditionIndicators: ['AVG_PRICE', 'SMA', 'RSI', 'FEAR_GREED'],
    enabled: true, fields: { ticker: { customizable: tickerCustomizable, allowedValues: ['UPRO', 'QLD'], defaultValue: 'UPRO' } },
  }],
}) as MetaBundle
const meta = dcaMeta()

function rule(ruleKey: string, amount: number, o: Partial<DcaRule> = {}): DcaRule {
  return {
    ruleKey, direction: 'BUY', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOO',
    sizing: { type: 'AMOUNT', amount, percent: null }, shortfall: 'PARTIAL', conditions: [], nextExecution: null, lastExecution: null, ...o,
  }
}

function existing(rules: DcaRule[]): Strategy {
  return {
    id: 's1', accountId: 'a1', type: 'DCA', status: 'ACTIVE', ticker: 'QLD', cycleAutoStart: false, cycleReinvestPercent: 100, isReverseMode: false, cycleInProgress: true, allowedActions: [], blockedActions: [],
    dca: { rules, currentHoldings: null, avgPrice: null },
  }
}

let requests: ApiRequest[]

// 검증 디바운스(STRATEGY_VALIDATION_DEBOUNCE_MS = 400) 뒤 refetch까지 보는 대기
const pastValidationDebounce = () => act(() => new Promise<void>((r) => setTimeout(r, 500)))

function renderForm(initial?: Strategy) {
  return renderApp(<StrategyForm accountId="a1" initial={initial} />, { meta })
}

const SEED_PREVIEW = '/api/accounts/a1/strategy-seed-preview'
const seedPreviews = () => requests.filter((r) => r.path === SEED_PREVIEW)
const validations = () => requests.filter((r) => r.path === '/api/accounts/a1/trading-cycle-validations')
const created = () => requests.find((r) => r.method === 'POST' && r.path === '/api/accounts/a1/trading-cycles')
const reconfigured = () => requests.find((r) => r.method === 'PUT' && r.path === '/api/trading-cycles/s1/dca-config')

const row = (name: RegExp) => screen.getByRole('button', { name })

describe('StrategyForm(DCA)', () => {
  beforeEach(() => {
    validation.availableCash = null
    validation.fieldErrors = []
    saveGate = Promise.resolve()
    cashPreview.data = undefined
    prices.value = []
    ;({ requests } = mockApi({
      'GET /api/accounts/{accountId}/strategy-seed-preview': (req) =>
        (cashPreview.data === undefined ? apiError(500) : { ticker: req.query.get('ticker') ?? '', availableCash: cashPreview.data }),
      'GET /api/accounts/{accountId}/prices': () => ({ prices: prices.value }),
      'POST /api/accounts/{accountId}/trading-cycle-validations': () => ({
        fieldErrors: validation.fieldErrors, warnings: [],
        derived: { basePrice: null, minSeed: null, skipReason: null, availableCash: validation.availableCash },
      }),
      'POST /api/accounts/{accountId}/trading-cycles': async () => { await saveGate; return strategy({ type: 'DCA' }) },
      'PUT /api/trading-cycles/{id}/dca-config': async () => { await saveGate; return strategy({ type: 'DCA' }) },
      'GET /api/trading-cycles': { items: [] },
      'GET /api/accounts/{accountId}/trading-cycles': { items: [] },
    }))
    // jsdom의 history.back은 popstate를 비동기로 쏘거나 생략할 수 있어 동기 popstate로 고정한다
    vi.spyOn(window.history, 'back').mockImplementation(() => window.dispatchEvent(new PopStateEvent('popstate', { state: null })))
  })
  afterEach(() => {
    window.history.replaceState(null, '')
    vi.restoreAllMocks()
  })

  it('등록: 규칙 0개면 제출을 막고 안내한다', async () => {
    renderForm()
    expect(screen.getByText('규칙을 추가하세요.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(screen.getByText('규칙을 추가하세요.')).toHaveClass('text-status-error'))
    expect(created()).toBeUndefined()
  })

  it('등록: 매수 규칙 추가 → 완료 → 요약 줄 → 등록 payload에 ruleKey 키가 없다', async () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    expect(screen.getByRole('heading', { level: 2, name: '매수 규칙' })).toHaveFocus()
    expect(screen.queryByRole('button', { name: '등록' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))

    const summary = await screen.findByRole('button', { name: /주기 매일 · MOC 금액 \$300/ })
    await waitFor(() => expect(summary).toHaveFocus())
    expect(screen.getByText('규칙 (1/10)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(created()).toBeDefined())
    const payload = created()!.body as { dca: { rules: object[] } }
    expect(created()!.params).toEqual({ accountId: 'a1' })
    expect(payload).toMatchObject({ type: 'DCA', ticker: 'UPRO', dca: { rules: [{ direction: 'BUY', sizing: { type: 'AMOUNT', amount: 300, percent: null } }] } })
    expect(payload.dca.rules[0]).not.toHaveProperty('ruleKey')
    expect(reconfigured()).toBeUndefined()
  })

  it('등록: 평단가·수량 입력이 있고 수정 모드엔 없다', () => {
    const { unmount } = renderForm()
    expect(screen.getByLabelText('평단가')).toBeInTheDocument()
    expect(screen.getByLabelText('수량')).toBeInTheDocument()
    unmount()
    renderForm(existing([rule('a', 100)]))
    expect(screen.queryByLabelText('평단가')).not.toBeInTheDocument()
  })

  it('등록: 가용 예수금을 계좌 통화로 보여주고 100% 채우기 값이 initialDeposit으로 실린다', async () => {
    cashPreview.data = 1500 // 규칙 전에는 시드 미리보기, 규칙 뒤에는 검증 파생값 — 같은 값
    validation.availableCash = 1500
    renderForm()
    expect(await screen.findByText('가용 예수금 $1,500.00')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '100%' }))
    expect(screen.getByLabelText('예수금 (USD)')).toHaveValue('1500')
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (1/10)')
    await waitFor(() => expect(validations()).not.toHaveLength(0), { timeout: 3000 })
    expect(validations()[0].body).toMatchObject({ type: 'DCA', ticker: 'UPRO' })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(created()).toBeDefined())
    expect(created()!.body).toMatchObject({ initialDeposit: 1500 })
  })

  it('등록: 서버 검증이 지금 입력을 거절하면 사유를 보이고 등록하지 않는다', async () => {
    validation.fieldErrors = [{ field: 'ticker', detail: '이미 같은 종목의 전략이 있습니다.' }]
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (1/10)')
    const reason = await screen.findByText('이미 같은 종목의 전략이 있습니다.', {}, { timeout: 3000 })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(reason).toHaveFocus())
    expect(created()).toBeUndefined()
  })

  it('등록: 규칙이 없을 때는 서버의 빈 규칙 거절을 보이지 않는다(손대기 전부터 뜨지 않게)', async () => {
    validation.fieldErrors = [{ field: 'dca', detail: 'DCA 규칙은 1개 이상이어야 합니다.' }]
    cashPreview.data = 1500
    renderForm()
    await screen.findByText('가용 예수금 $1,500.00') // 첫 화면의 조회가 끝난 뒤에 본다
    expect(screen.queryByText('DCA 규칙은 1개 이상이어야 합니다.')).not.toBeInTheDocument()
    expect(validations()).toHaveLength(0)
  })

  it('수정: 예수금은 읽기전용이고 가용 예수금을 조회하지 않는다', async () => {
    prices.value = [{ ticker: 'QLD', price: 91.5 }]
    const { queryClient } = renderForm({ ...existing([rule('a', 100)]), initialDeposit: 1700, ledgerDeposit: 700 })
    expect(await screen.findByText('$91.50')).toBeInTheDocument()
    await pastValidationDebounce()
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(screen.queryByLabelText(/^예수금/)).not.toBeInTheDocument()
    expect(screen.getByText('현재 장부 예수금')).toBeInTheDocument()
    expect(screen.getByText('$700.00')).toBeInTheDocument()
    expect(screen.queryByText('$1,700.00')).not.toBeInTheDocument() // 사이클 시작금액(보유 원가 포함)은 예수금이 아니다
    expect(screen.getByText('예수금은 투자금 추가·인출로 바꿉니다')).toBeInTheDocument()
    // 현재가 말고는 아무것도 조회하지 않는다 — 시드 미리보기도, 서버 검증(DCA 수정은 검증하지 않는다)도
    expect(requests.map((r) => r.path)).toEqual(['/api/accounts/a1/prices'])
  })

  it('등록: 매도 규칙이 있고 수량이 비면 보유 0 캡션, 매수만이면 없다', async () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (1/10)')
    expect(screen.queryByText('보유 0에서 시작합니다. 이미 보유 중이면 입력하세요.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '매도 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (2/10)')
    expect(screen.getByText('보유 0에서 시작합니다. 이미 보유 중이면 입력하세요.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('수량'), { target: { value: '5' } })
    expect(screen.queryByText('보유 0에서 시작합니다. 이미 보유 중이면 입력하세요.')).not.toBeInTheDocument()
  })

  it('등록: 수량·평단가를 입력하면 payload에 initialHoldings·initialAvgPrice', async () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (1/10)')
    fireEvent.change(screen.getByLabelText('평단가'), { target: { value: '45.5' } })
    fireEvent.change(screen.getByLabelText('수량'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(created()).toBeDefined())
    expect(created()!.body).toMatchObject({ initialHoldings: 10, initialAvgPrice: 45.5 })
  })

  it('주식 등록: 규칙 1개를 채워 제출하면 요청 payload 전체가 고정된다', async () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (1/10)')
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(created()).toBeDefined())
    expect(created()!.body).toEqual({
      type: 'DCA', ticker: 'UPRO', scheduledStartDate: expect.any(String),
      dca: { rules: [{
        direction: 'BUY', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOC', shortfall: 'PARTIAL',
        sizing: { type: 'AMOUNT', amount: 300, percent: null }, conditions: [],
      }] },
    })
  })

  it('수정: 편집·삭제·추가 후 기존 ruleKey는 보존하고 새 규칙은 null로 보낸다', async () => {
    renderForm(existing([rule('a', 100), rule('b', 200)]))
    fireEvent.click(row(/\$200/))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '250' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByRole('button', { name: /\$250/ })

    fireEvent.click(row(/\$100/))
    fireEvent.click(screen.getByRole('button', { name: '규칙 삭제' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /\$100/ })).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: '매도 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (2/10)')

    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(reconfigured()).toBeDefined())
    expect(reconfigured()!.body).toEqual({
      rules: [
        expect.objectContaining({ ruleKey: 'b', direction: 'BUY', sizing: { type: 'AMOUNT', amount: 250, percent: null } }),
        expect.objectContaining({ ruleKey: null, direction: 'SELL', sizing: { type: 'AMOUNT', amount: 50, percent: null } }),
      ],
    })
    expect(created()).toBeUndefined()
  })

  it('이전은 고친 내용을 버릴지 물은 뒤 버리고 해당 줄로 포커스를 돌린다', async () => {
    renderForm(existing([rule('a', 100)]))
    fireEvent.click(row(/\$100/))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '999' } })
    fireEvent.click(screen.getByRole('button', { name: '이전' }))
    fireEvent.click(await screen.findByRole('button', { name: '버리기' }))
    await waitFor(() => expect(row(/\$100/)).toHaveFocus())
    expect(screen.queryByRole('button', { name: /\$999/ })).not.toBeInTheDocument()
  })

  it('새 규칙에서 이전을 누르면 규칙이 늘지 않고 누른 추가 버튼으로 포커스가 돌아간다', async () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: '매도 규칙 추가' }))
    fireEvent.click(screen.getByRole('button', { name: '이전' }))
    await waitFor(() => expect(screen.getByRole('button', { name: '매도 규칙 추가' })).toHaveFocus())
    expect(screen.getByText('규칙 (0/10)')).toBeInTheDocument()
  })

  it('브라우저 뒤로가기(표식 없는 popstate)도 이전과 같다', async () => {
    renderForm(existing([rule('a', 100)]))
    fireEvent.click(row(/\$100/))
    expect(screen.getByRole('heading', { level: 2, name: '매수 규칙' })).toBeInTheDocument()
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    await waitFor(() => expect(row(/\$100/)).toHaveFocus())
  })

  it('고친 뒤 브라우저 뒤로가기를 하면 편집 화면에 남아 버릴지 묻고, 버리면 목록으로 돌아간다', async () => {
    renderForm(existing([rule('a', 100)]))
    fireEvent.click(row(/\$100/))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })

    act(() => { window.dispatchEvent(new PopStateEvent('popstate', { state: null })) })

    expect(await screen.findByText('고친 내용을 버리시겠습니까?')).toBeInTheDocument()
    expect(screen.getByLabelText('회차당 금액')).toHaveValue('300')
    fireEvent.click(screen.getByRole('button', { name: '버리기' }))
    await waitFor(() => expect(row(/\$100/)).toHaveFocus())
  })

  it('header(유형 선택)는 목록 화면에만 있고 편집 화면엔 없다', async () => {
    renderForm(existing([rule('a', 100)]))
    expect(screen.getByText('매매 전략')).toBeInTheDocument()
    fireEvent.click(row(/\$100/))
    expect(screen.queryByText('매매 전략')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '이전' }))
    await screen.findByText('매매 전략')
  })

  it('등록: 매수 규칙에 평단가 조건이 있고 수량이 비면 보유 0 캡션', async () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '조건 추가' })) // 메타 첫 지표 = AVG_PRICE
    fireEvent.change(screen.getByRole('spinbutton', { name: '조건 1 기준값' }), { target: { value: '-5' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (1/10)')
    expect(screen.getByText('보유 0에서 시작합니다. 이미 보유 중이면 입력하세요.')).toBeInTheDocument()
  })

  it('완료를 연타해도 규칙은 한 번만 반영된다', async () => {
    // 이력 이동이 끝나기 전(popstate 전) 두 번째 클릭이 들어오는 상황 — back을 no-op으로 두고 popstate는 직접 쏜다
    vi.spyOn(window.history, 'back').mockImplementation(() => {})
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await waitFor(() => expect(window.history.back).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0)) // 두 번째 제출의 비동기 검증까지 끝낸다
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    await screen.findByText('규칙 (1/10)')
    expect(window.history.back).toHaveBeenCalledTimes(1)
  })

  it('등록 시도 후 보유 시작값 오류는 두 필드에 따로 표시되고, 고치면 반대쪽 오류도 사라진다', async () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (1/10)')
    fireEvent.change(screen.getByLabelText('수량'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(screen.getByLabelText('평단가')).toHaveAttribute('aria-invalid', 'true'))
    expect(screen.getByLabelText('평단가')).toHaveAccessibleDescription(/보유 수량을 입력하면 평단가는 0보다 커야 합니다/)
    fireEvent.change(screen.getByLabelText('수량'), { target: { value: '' } })
    await waitFor(() => expect(screen.getByLabelText('평단가')).not.toHaveAttribute('aria-invalid'))
    expect(created()).toBeUndefined()
  })

  it('편집 진입 시 이력을 한 칸 쌓는다', () => {
    const push = vi.spyOn(window.history, 'pushState')
    renderForm(existing([rule('a', 100)]))
    fireEvent.click(row(/\$100/))
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('규칙 10개면 추가 버튼 두 개 모두 숨긴다', () => {
    renderForm(existing(Array.from({ length: 10 }, (_, i) => rule(`r${i}`, 100 + i))))
    expect(screen.getByText('규칙 (10/10)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '매수 규칙 추가' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '매도 규칙 추가' })).not.toBeInTheDocument()
  })

  const addBuyRule = async () => {
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await screen.findByText('규칙 (1/10)')
  }

  it('등록: 검증 파생값이 없으면(규칙 추가 전 400) 시드 미리보기의 가용 예수금으로 채우기 버튼을 보인다', async () => {
    cashPreview.data = 1500 // 규칙 전에는 검증을 보내지 않아 파생값이 없다
    renderForm()
    fireEvent.click(await screen.findByRole('button', { name: '100%' }))
    expect(validations()).toHaveLength(0)
    expect(seedPreviews()[0]).toMatchObject({ path: '/api/accounts/a1/strategy-seed-preview' })
    expect(seedPreviews()[0].query.get('type')).toBe('DCA')
    expect(seedPreviews()[0].query.get('ticker')).toBe('UPRO')
    expect(screen.getByLabelText('예수금 (USD)')).toHaveValue('1500')
  })

  it('등록: 검증 파생값이 있으면 그 값을 쓰고 미리보기를 조회하지 않는다', async () => {
    validation.availableCash = 700
    cashPreview.data = 1500
    const { queryClient } = renderForm()
    await screen.findByText('가용 예수금 $1,500.00') // 규칙 전(파생값 없음)은 미리보기 값
    await addBuyRule()
    expect(await screen.findByText('가용 예수금 $700.00', {}, { timeout: 3000 })).toBeInTheDocument()
    // 파생값이 생긴 뒤에는 미리보기를 다시 조회하지 않는다(규칙 전 한 번뿐)
    await pastValidationDebounce()
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(seedPreviews()).toHaveLength(1)
  })

  it('등록: 미리보기가 값을 못 주면 버튼 없이 입력만 둔다', async () => {
    const { queryClient } = renderForm()
    await waitFor(() => expect(seedPreviews()).toHaveLength(1))
    await waitFor(() => expect(queryClient.isFetching()).toBe(0)) // 실패 응답까지 받은 뒤에 본다
    expect(screen.queryByRole('button', { name: '100%' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('예수금 (USD)')).toBeEnabled()
  })

  it('등록: 예수금은 0에서 시작한다', () => {
    renderForm()
    expect(screen.getByLabelText('예수금 (USD)')).toHaveValue('0')
  })

  it('등록: 종목 버튼에 현재가를 보인다', async () => {
    prices.value = [{ ticker: 'UPRO', price: 80 }, { ticker: 'QLD', price: 91.5 }]
    renderForm()
    await waitFor(() => expect(screen.getByRole('button', { name: /QLD/ })).toHaveTextContent('$91.50'))
  })

  it('등록: 종목이 고정(customizable=false)이면 선택 없이 기본 종목을 보여 주고 payload도 기본 종목이다', async () => {
    // 메타를 바꿔 끼우려고 안쪽 MetaProvider로 감싼다(renderApp의 메타보다 안쪽이 이긴다)
    const { rerender } = renderApp(<MetaProvider meta={meta}><StrategyForm accountId="a1" /></MetaProvider>)
    // 폼이 마운트된 뒤 관리자 설정이 바뀌어도 고정값이 실린다
    fireEvent.click(screen.getByRole('button', { name: 'QLD' }))
    rerender(<MetaProvider meta={dcaMeta(false)}><StrategyForm accountId="a1" /></MetaProvider>)
    expect(screen.queryByRole('button', { name: 'QLD' })).not.toBeInTheDocument()
    expect(screen.getByText('UPRO')).toBeInTheDocument()
    await addBuyRule()
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(created()).toBeDefined())
    expect(created()!.body).toMatchObject({ ticker: 'UPRO' })
    await waitFor(() => expect(validations().at(-1)?.body).toMatchObject({ ticker: 'UPRO' }), { timeout: 3000 })
  })

  it('등록: 막힌 제출은 첫 오류 칸으로 포커스를 옮긴다(보유 → 규칙)', async () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(screen.getByText('규칙을 추가하세요.')).toHaveFocus())
    fireEvent.change(screen.getByLabelText('수량'), { target: { value: '5' } })
    // 제출 전에도 바로 보인다(다른 유형과 같다)
    await waitFor(() => expect(screen.getByLabelText('평단가')).toHaveAttribute('aria-invalid', 'true'))
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(screen.getByLabelText('평단가')).toHaveFocus())
  })

  it.each([
    ['initialAvgPrice', () => screen.getByLabelText('평단가')],
    ['scheduledStartDate', () => screen.getByLabelText('시작예정일')],
    ['dca.rules[0].amount', () => screen.getByText('서버 사유')],
  ])('등록: 서버 거절 %s는 해당 칸에 한 번만 보이고 막힌 제출은 그 칸으로 간다', async (field, target) => {
    validation.fieldErrors = [{ field, detail: '서버 사유' }]
    renderForm()
    await addBuyRule()
    await screen.findByText('서버 사유', {}, { timeout: 3000 })
    expect(screen.getAllByText('서버 사유')).toHaveLength(1)
    expect(screen.getByText('서버 사유')).toHaveAttribute('role', 'alert')
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(target()).toHaveFocus())
    expect(created()).toBeUndefined()
  })

  it('등록 중에는 유형 선택·규칙 줄·추가 버튼을 잠근다', async () => {
    let release = () => {}
    saveGate = new Promise((resolve) => { release = resolve })
    renderForm()
    await addBuyRule()
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    await waitFor(() => expect(created()).toBeDefined()) // 응답을 보류해 저장 중에 머문다
    await waitFor(() => expect(screen.getByText('매매 전략').closest('fieldset')).toBeDisabled())
    expect(row(/\$300/)).toBeDisabled()
    expect(screen.getByRole('button', { name: '매수 규칙 추가' })).toBeDisabled()
    release()
  })

  it('수정: 종목 변경 UI가 없다', () => {
    renderForm(existing([rule('a', 100)]))
    expect(screen.queryByRole('button', { name: 'UPRO' })).not.toBeInTheDocument()
  })

  it('줄 2행에 조건과 부족 시 정책 라벨을 보여 준다', () => {
    renderForm(existing([rule('a', 100, { shortfall: 'REJECT', conditions: [{ indicator: 'RSI', operator: 'LTE', threshold: 30 }] })]))
    expect(row(/RSI\(14\) 30 이하 · 주문하지 않음/)).toBeInTheDocument()
  })
})
