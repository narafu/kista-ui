import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { type MetaBundle, type StrategyTypeMeta } from '@domains/meta/model/types'
import { strategyTypeMeta, testMeta } from '@domains/meta/__fixtures__/testMeta'
import { strategy } from '@domains/strategy/model/fixtures'
import { mockApi, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategyForm } from './StrategyForm'

// 실제 useStrategyForm·섹션을 함께 렌더해 등록 화면의 경고 표시 시점과 가용 예수금을 본다 — 네트워크 경계만 대역한다
const cash = { value: 1000.5 as number | null }
let fieldErrors: { field: string; detail: string }[]
let requests: ApiRequest[]
const created = () => requests.find((r) => r.method === 'POST' && r.path === '/api/accounts/a1/trading-cycles')

const type = (code: string, fields: Partial<StrategyTypeMeta['fields']> = {}) => strategyTypeMeta({
  code, availableTickers: ['TQQQ'],
  fields: { ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' }, ...fields },
})
const meta = {
  ...testMeta,
  tickers: [{ code: 'TQQQ' }] as MetaBundle['tickers'],
  strategyTypes: [
    type('INFINITE'),
    type('VR', {
      recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD'], defaultValue: 'HOLD' },
      bandWidth: { customizable: false, allowedValues: [15], defaultValue: 15 },
      intervalWeeks: { customizable: false, allowedValues: [2], defaultValue: 2 },
    }),
  ],
}

// 첫 검증 응답 전에는 스켈레톤이다 — 제출 버튼이 보일 때까지 기다린다
async function renderForm(broker?: React.ComponentProps<typeof StrategyForm>['broker']) {
  renderApp(<StrategyForm accountId="a1" broker={broker} />, { meta })
  await screen.findByRole('button', { name: '등록' })
}

const seed = () => screen.getByLabelText('예수금 (USD)')
const submit = () => screen.getByRole('button', { name: '등록' })
const selectType = (code: string) => fireEvent.click(screen.getByRole('button', { name: code }))

describe('전략 등록 화면의 입력값 경고', () => {
  beforeEach(() => {
    cash.value = 1000.5
    fieldErrors = []
    ;({ requests } = mockApi({
      'GET /api/accounts/{accountId}/prices': { prices: [] },
      'POST /api/accounts/{accountId}/trading-cycle-validations': (req) => {
        const sent = req.body as { type: string } | null
        return { fieldErrors, warnings: [], derived: { basePrice: 100, minSeed: sent?.type === 'VR' ? null : 500, skipReason: null, availableCash: cash.value } }
      },
      'POST /api/accounts/{accountId}/trading-cycles': strategy(),
      'GET /api/trading-cycles': { items: [] },
      'GET /api/accounts/{accountId}/trading-cycles': { items: [] },
    }))
  })

  it('처음에는 경고가 없고, 제출하면 사유를 보이며 포커스를 옮기고, 유형을 바꾸면 다시 숨긴다', async () => {
    await renderForm()
    expect(screen.queryByText(/이상이 필요합니다/)).not.toBeInTheDocument()
    expect(screen.queryByText('최소 투자금 미달')).not.toBeInTheDocument()
    expect(await screen.findByText('최소 $500.00 (보유 평가금액 포함)', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(submit()).toBeEnabled()

    fireEvent.click(submit())
    // 오류가 있는 칸으로 간다 — 사유는 칸의 설명(aria-describedby)으로도 읽힌다
    await waitFor(() => expect(seed()).toHaveFocus())
    expect(seed()).toHaveAccessibleDescription(/최소 투자금 미달/)
    expect(screen.getByText('최소 투자금 미달')).toBeInTheDocument()
    // 사유는 칸 아래 한 번만 — 버튼 위에 되풀이하지 않는다
    expect(screen.queryByText(/이상이 필요합니다/)).not.toBeInTheDocument()
    expect(created()).toBeUndefined()

    selectType('VR')
    await screen.findByText('가용 예수금 $1,000.50', {}, { timeout: 3000 }) // VR 검증 응답 뒤에 본다
    expect(screen.queryByText(/0보다 커야 합니다/)).not.toBeInTheDocument()
    selectType('INFINITE')
    await screen.findByText('최소 $500.00 (보유 평가금액 포함)', {}, { timeout: 3000 })
    expect(screen.queryByText(/이상이 필요합니다/)).not.toBeInTheDocument()
    expect(screen.queryByText('최소 투자금 미달')).not.toBeInTheDocument()
  })

  it('종목 거절은 예수금 미달로 제출이 막혀도 함께 보이고, 먼저 나오는 종목 사유로 포커스한다', async () => {
    const detail = '같은 계좌에 이미 해당 종목 전략이 있습니다.'
    fieldErrors = [{ field: 'ticker', detail }]
    await renderForm()
    expect(await screen.findByText(detail, {}, { timeout: 3000 })).toBeInTheDocument()

    fireEvent.click(submit())
    await waitFor(() => expect(screen.getByText(detail)).toHaveFocus())
    expect(screen.getByText('최소 투자금 미달')).toBeInTheDocument()
  })

  it('미달 금액을 입력하면 바로 보인다', async () => {
    await renderForm()
    await screen.findByText('최소 $500.00 (보유 평가금액 포함)', {}, { timeout: 3000 })
    fireEvent.change(seed(), { target: { value: '100' } })
    expect(screen.getByText('최소 투자금 미달')).toBeInTheDocument()
    // 사유는 칸 아래 한 번만 — 버튼 위에 되풀이하지 않는다
    expect(screen.queryByText(/이상이 필요합니다/)).not.toBeInTheDocument()
  })

  it('VR 적립 금액을 입력하면 경고를 보인다 — 방식 선택만으로는 보이지 않는다', async () => {
    await renderForm()
    selectType('VR')
    fireEvent.click(screen.getByRole('button', { name: '거치' }))
    fireEvent.click(screen.getByRole('button', { name: '+ 적립' }))
    expect(screen.queryByText(/0보다 크게 입력하세요/)).not.toBeInTheDocument()

    const amount = screen.getByLabelText('적립금(+)/인출금(-)')
    fireEvent.change(amount, { target: { value: '100' } })
    fireEvent.change(amount, { target: { value: '' } })
    expect(screen.getByText('적립금을 0보다 크게 입력하세요.')).toBeInTheDocument()
  })

  it('보유 수량이 남아 있으면 유형을 바꿔도 경고를 보인다', async () => {
    await renderForm()
    selectType('VR')
    fireEvent.change(screen.getByLabelText('평단가'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('수량'), { target: { value: '1' } })
    selectType('INFINITE')
    expect(await screen.findByText('최소 투자금 미달', {}, { timeout: 3000 })).toBeInTheDocument()
  })

  it.each([
    [undefined, true],
    ['MOCK', false],
  ] as const)('VR 등록은 가용 예수금과 비율 버튼을, 모의계좌(%s)는 배지를 보인다', async (broker, hasCash) => {
    cash.value = broker ? null : 1000.5
    await renderForm(broker)
    selectType('VR')
    await waitFor(() => expect(requests.filter((r) => (r.body as { type?: string } | undefined)?.type === 'VR')).not.toHaveLength(0), { timeout: 3000 })
    expect(screen.queryByText(/0보다 커야 합니다/)).not.toBeInTheDocument()
    if (!hasCash) {
      expect(screen.getByText('모의계좌')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '100%' })).not.toBeInTheDocument()
      return
    }
    expect(await screen.findByText('가용 예수금 $1,000.50', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '25%' })).toBeInTheDocument()
    // 100%는 내림해 채운다
    fireEvent.click(screen.getByRole('button', { name: '100%' }))
    expect(seed()).toHaveValue('1000')
  })

  it('스키마만 거르는 VR 고급 설정 값은 칸 오류를 붙이고, 접힌 설정을 펼쳐 그 칸으로 포커스한다', async () => {
    await renderForm()
    selectType('VR')
    fireEvent.change(seed(), { target: { value: '1000' } })
    const gradient = screen.getByLabelText('초기 G값')
    const grace = screen.getByLabelText('Pool 한도 유예')
    fireEvent.change(gradient, { target: { value: '0' } })
    fireEvent.change(grace, { target: { value: '-1' } })
    const details = gradient.closest('details')!
    expect(details).not.toHaveAttribute('open')
    expect(gradient).not.toHaveAttribute('aria-invalid')

    fireEvent.click(submit())
    await waitFor(() => expect(gradient).toHaveFocus())
    // RHF 포커스는 제출 처리 중 동기로, 펼침은 오류 렌더 뒤 effect·focusReason 다음 프레임에서 일어나 순서가 보장되지 않는다(CI에서 간헐 실패)
    await waitFor(() => expect(details).toHaveAttribute('open'))
    expect(gradient).toHaveAccessibleDescription('0보다 크게 입력하세요.')
    expect(grace).toHaveAccessibleDescription(/0 이상으로 입력하세요\./)
    expect(created()).toBeUndefined()

    // RHF가 칸에 먼저 포커스하므로, 막힌 제출 포커스(focusReason)의 다음 프레임 작업이 끝난 뒤에 접는다
    await new Promise((resolve) => requestAnimationFrame(resolve))
    // 접어도 입력만으로는 다시 펼치지 않고, 고친 칸의 오류는 바로 사라진다
    details.open = false
    fireEvent.change(gradient, { target: { value: '10' } })
    await waitFor(() => expect(gradient).not.toHaveAttribute('aria-invalid'))
    expect(details).not.toHaveAttribute('open')

    // 유형을 바꾸면 남은 값이 보이지 않는 칸에서 제출을 막지 않는다
    selectType('INFINITE')
    fireEvent.change(seed(), { target: { value: '600' } })
    fireEvent.click(submit())
    await waitFor(() => expect(created()).toBeDefined())
  })
})
