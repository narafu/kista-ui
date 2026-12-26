import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import type { Strategy } from '@domains/strategy/model/types'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import { CapitalForm, type CapitalKind } from './CapitalForm'

const strategy: Strategy = {
  id: 'strategy-1',
  accountId: 'account-1',
  type: 'INFINITE',
  status: 'ACTIVE',
  ticker: 'TQQQ',
  cycleAutoStart: false, cycleReinvestPercent: 100,
  isReverseMode: false,
  cycleInProgress: true,
  allowedActions: [],
  blockedActions: [],
  ledgerDeposit: 1000,
}

// 매수단가 필수 여부는 전략 메타가 정한다 — 서버 StrategyCapability와 같은 값
const meta = {
  strategyTypes: [
    strategyTypeMeta({ code: 'INFINITE', requiresCapitalSharePrice: true }),
    strategyTypeMeta({ code: 'DCA', requiresCapitalSharePrice: true }),
    strategyTypeMeta({ code: 'PRIVACY', requiresCapitalSharePrice: false }),
    strategyTypeMeta({ code: 'VR', requiresCapitalSharePrice: false }),
  ],
}

const CASES = {
  inject: { path: 'capital-injection', label: '추가 예수금', action: '추가', field: 'depositAmount', title: '투자금을 추가하시겠습니까?', empty: '추가할 예수금이나 주식 수를 입력하세요.' },
  withdraw: { path: 'capital-withdrawal', label: '인출 예수금', action: '인출', field: 'amount', title: '투자금을 인출하시겠습니까?', empty: '인출할 예수금이나 주식 수를 입력하세요.' },
} as const

function renderForm(kind: CapitalKind, handlers: Parameters<typeof mockApi>[0] = {}, s: Strategy = strategy) {
  const api = mockApi({
    'POST /api/trading-cycles/{id}/capital-injection': strategy as never,
    'POST /api/trading-cycles/{id}/capital-withdrawal': strategy as never,
    // 저장 뒤 훅이 전략 목록을 다시 맞춘다
    'GET /api/trading-cycles': { items: [strategy] } as never,
    'GET /api/accounts/{accountId}/trading-cycles': { items: [strategy] } as never,
    ...handlers,
  })
  const onDone = vi.fn()
  const view = renderApp(<CapitalForm kind={kind} currency="USD" strategy={s} onDone={onDone} />, { meta })
  return { ...api, onDone, ...view }
}

const posts = <T extends { method: string }>(requests: T[]) => requests.filter((r) => r.method === 'POST')

describe.each(['inject', 'withdraw'] as const)('CapitalForm(%s)', (kind) => {
  const c = CASES[kind]
  const type = (value: string) => fireEvent.change(screen.getByLabelText(c.label), { target: { value } })

  it('빈 값으로 제출하면 칸 아래에 오류를 보이고 포커스·aria를 연결하며 다이얼로그를 열지 않는다', async () => {
    const { requests } = renderForm(kind)
    fireEvent.click(screen.getByRole('button', { name: c.action }))
    expect(await screen.findByText(c.empty)).toBeInTheDocument()
    const input = screen.getByLabelText(c.label)
    await waitFor(() => expect(input).toHaveFocus())
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input.getAttribute('aria-describedby')).toContain(`${c.field}-error`)
    expect(screen.queryByText(c.title)).not.toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('제출 → 확인 다이얼로그 → 확정하면 요청 바디를 보내고, 무효화가 끝난 뒤 onDone을 부른다', async () => {
    const { requests, onDone, queryClient } = renderForm(kind)
    const previewKey = ['get', '/api/trading-cycles/{id}/preview', { params: { path: { id: 'strategy-1' } } }]
    const totalsKey = ['get', '/api/accounts/{accountId}/ledger-totals', { params: { path: { accountId: 'account-1' } } }]
    queryClient.setQueryData(previewKey, {})
    queryClient.setQueryData(totalsKey, {})
    const statsKey = ['get', '/api/stats/summary', { params: { query: { currency: 'USD' } } }]
    queryClient.setQueryData(statsKey, {})
    type('250.5')
    fireEvent.click(screen.getByRole('button', { name: c.action }))
    expect(await screen.findByText(c.title)).toBeInTheDocument()
    expect(requests).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: `${c.action} 확정` }))

    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(posts(requests)).toHaveLength(1)
    expect(posts(requests)[0]).toMatchObject({ path: `/api/trading-cycles/strategy-1/${c.path}` })
    // 빈 칸은 바디에서 뺀다 — 예수금만 넣으면 예수금 한 칸만 간다
    expect(posts(requests)[0].body).toEqual({ [c.field]: 250.5 })
    expect(queryClient.getQueryState(previewKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(totalsKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(statsKey)?.isInvalidated).toBe(true)
  })

  it('확정을 연달아 눌러도 요청은 한 번만 나간다', async () => {
    const { requests, onDone } = renderForm(kind)
    type('100')
    fireEvent.click(screen.getByRole('button', { name: c.action }))
    const confirm = await screen.findByRole('button', { name: `${c.action} 확정` })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    // 폼이 닫히기 전까지 확정은 잠긴 채다
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(screen.getByRole('button', { name: `${c.action} 중…` })).toBeDisabled()
    expect(posts(requests)).toHaveLength(1)
  })

  it('서버가 거절하면 확인창을 닫아 오류를 보이고 onDone을 부르지 않는다', async () => {
    const { onDone, requests } = renderForm(kind, { [`POST /api/trading-cycles/{id}/${c.path}`]: apiError(400, { detail: 'no' }) })
    type('100')
    fireEvent.click(screen.getByRole('button', { name: c.action }))
    fireEvent.click(await screen.findByRole('button', { name: `${c.action} 확정` }))
    await waitFor(() => expect(posts(requests)).toHaveLength(1))
    await waitFor(() => expect(screen.queryByText(c.title)).not.toBeInTheDocument())
    expect(onDone).not.toHaveBeenCalled()
  })

  it('취소하면 onDone을 부른다', () => {
    const { onDone } = renderForm(kind)
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(onDone).toHaveBeenCalledOnce()
  })
})

describe('CapitalForm 종류별 안내', () => {
  it('추가: 전략 유형별 효과 안내를 보여준다', () => {
    const { rerender } = renderForm('inject')
    expect(screen.getByText(/1회 매수금이 커지고 회차가 앞당겨집니다/)).toBeInTheDocument()
    expect(screen.queryByText(/현재 장부 예수금/)).not.toBeInTheDocument()
    rerender(<CapitalForm kind="inject" currency="USD" strategy={{ ...strategy, type: 'PRIVACY' }} onDone={() => {}} />)
    expect(screen.getByText(/추가 금액에 맞춰 배수가 다시 계산됩니다/)).toBeInTheDocument()
  })

  it.each([
    ['리버스모드', true],
    ['일반모드', false],
  ])('INFINITE 추가(%s): 리버스모드 해제 안내는 리버스모드일 때만 보인다', (_, isReverseMode) => {
    renderForm('inject', {}, { ...strategy, isReverseMode })
    const reverse = /추가한 뒤 예수금이 1회 매수금과 1주 가격 이상이면 리버스모드가 해제되고 다음 주문부터 일반모드로 매매합니다\. 오늘 이미 만든 주문은 그대로입니다\./
    const normal = /1회 매수금이 커지고 회차가 앞당겨집니다/
    expect(screen.getByText(isReverseMode ? reverse : normal)).toBeInTheDocument()
    expect(screen.queryByText(isReverseMode ? normal : reverse)).not.toBeInTheDocument()
  })

  it('인출·다른 전략은 리버스모드여도 원래 안내를 유지한다', () => {
    const { rerender } = renderForm('withdraw', {}, { ...strategy, isReverseMode: true })
    expect(screen.getByText(/1회 매수금이 줄고 회차가 뒤로 밀립니다/)).toBeInTheDocument()
    rerender(<CapitalForm kind="inject" currency="USD" strategy={{ ...strategy, type: 'PRIVACY', isReverseMode: true }} onDone={() => {}} />)
    expect(screen.getByText(/추가 금액에 맞춰 배수가 다시 계산됩니다/)).toBeInTheDocument()
  })

  // 배지(상세·카드)는 이 두 캐시의 isReverseMode를 그대로 그린다
  it('추가 응답에서 리버스모드가 풀리면 전략 상세·목록 캐시도 풀린다', async () => {
    const reversed = { ...strategy, isReverseMode: true }
    const { onDone, queryClient } = renderForm('inject', {}, reversed)
    const detailKey = ['get', '/api/trading-cycles/{id}', { params: { path: { id: 'strategy-1' } } }]
    const listKey = ['get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId: 'account-1' } } }]
    queryClient.setQueryData(detailKey, reversed)
    queryClient.setQueryData(listKey, { items: [reversed] })
    fireEvent.change(screen.getByLabelText('추가 예수금'), { target: { value: '500' } })
    fireEvent.click(screen.getByRole('button', { name: '추가' }))
    fireEvent.click(await screen.findByRole('button', { name: '추가 확정' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(queryClient.getQueryData(detailKey)).toMatchObject({ isReverseMode: false })
    expect(queryClient.getQueryData(listKey)).toMatchObject({ items: [{ isReverseMode: false }] })
  })

  it('인출: 장부 예수금과 전략 유형별 효과 안내를 보여준다', () => {
    const { rerender } = renderForm('withdraw')
    expect(screen.getByText('현재 장부 예수금 $1,000.00')).toBeInTheDocument()
    expect(screen.getByText(/1회 매수금이 줄고 회차가 뒤로 밀립니다/)).toBeInTheDocument()
    rerender(<CapitalForm kind="withdraw" currency="USD" strategy={{ ...strategy, type: 'PRIVACY' }} onDone={() => {}} />)
    expect(screen.getByText(/배수가 다시 계산되고/)).toBeInTheDocument()
  })

  it('인출: 장부 예수금을 넘으면 한도 오류를 보이고 요청을 보내지 않는다', async () => {
    const { requests } = renderForm('withdraw')
    fireEvent.change(screen.getByLabelText('인출 예수금'), { target: { value: '1000.5' } })
    fireEvent.click(screen.getByRole('button', { name: '인출' }))
    expect(await screen.findByText('장부 예수금 $1,000.00 이하로 입력하세요.')).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })
})

describe('CapitalForm 주식 추가·인출(전 전략)', () => {
  const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  async function submit(action: string) {
    fireEvent.click(screen.getByRole('button', { name: action }))
    fireEvent.click(await screen.findByRole('button', { name: `${action} 확정` }))
  }

  it.each(['INFINITE', 'DCA'] as const)('%s: 매수단가가 필수라 주식 수만 넣으면 막고, 단가를 넣으면 함께 보낸다', async (type) => {
    const { requests, onDone } = renderForm('inject', {}, { ...strategy, type })
    expect(screen.getByLabelText('매수단가')).toBeInTheDocument()
    set('추가 주식 수', '5')
    fireEvent.click(screen.getByRole('button', { name: '추가' }))
    expect(await screen.findByText('주식을 추가하려면 매수단가를 입력하세요.')).toBeInTheDocument()
    expect(requests).toHaveLength(0)
    set('매수단가', '40')
    await submit('추가')
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(posts(requests)[0].body).toEqual({ shares: 5, sharePrice: 40 })
  })

  it('PRIVACY: 매수단가가 선택이라 비우면 현재가로 넣는다고 안내하고 주식 수만 보낸다', async () => {
    const { requests, onDone } = renderForm('inject', {}, { ...strategy, type: 'PRIVACY' })
    expect(screen.getByText('비우면 현재가로 넣습니다.')).toBeInTheDocument()
    set('추가 주식 수', '5')
    fireEvent.click(screen.getByRole('button', { name: '추가' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('주식 5주(현재가)')
    fireEvent.click(screen.getByRole('button', { name: '추가 확정' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(posts(requests)[0].body).toEqual({ shares: 5 })
  })

  it('메타가 없으면 매수단가를 필수로 본다', async () => {
    const onDone = vi.fn()
    mockApi({})
    renderApp(<CapitalForm kind="inject" currency="USD" strategy={strategy} onDone={onDone} />)
    fireEvent.change(screen.getByLabelText('추가 주식 수'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: '추가' }))
    expect(await screen.findByText('주식을 추가하려면 매수단가를 입력하세요.')).toBeInTheDocument()
  })

  it('INFINITE 인출: 보유 수량을 보이고 전량 인출을 허용한다', async () => {
    const { requests, onDone } = renderForm('withdraw', {}, { ...strategy, currentHoldings: 20 })
    expect(screen.getByText('현재 보유 20주')).toBeInTheDocument()
    set('인출 주식 수', '20')
    await submit('인출')
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(posts(requests)[0].body).toEqual({ shares: 20 })
  })

  it('INFINITE 전량 인출: 확인창이 사이클 종료를 알리고, 저장 응답으로 보유가 0이 돼도 처리 중에 문구가 바뀌지 않는다', async () => {
    const held: Strategy = { ...strategy, currentHoldings: 20 }
    const ended: Strategy = { ...held, currentHoldings: 0, cycleInProgress: false, status: 'PAUSED' }
    const { rerender, onDone } = renderForm('withdraw', {}, held)
    set('인출 주식 수', '19')
    expect(screen.getByText(/회차가 뒤로 밀립니다/)).toBeInTheDocument()
    set('인출 주식 수', '20')
    expect(screen.queryByText(/회차가 뒤로 밀립니다/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '인출' }))
    const dialog = await screen.findByRole('alertdialog')
    const expected = '주식 20주을(를) 인출합니다. 보유 주식을 모두 인출하면 진행 중인 사이클이 끝납니다. 다음 사이클 자동 시작이 꺼져 있어 전략이 일시중지되고'
    expect(dialog).toHaveTextContent(expected)
    expect(dialog).not.toHaveTextContent('다음 거래일 주문부터 반영')
    fireEvent.click(screen.getByRole('button', { name: '인출 확정' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    rerender(<CapitalForm kind="withdraw" currency="USD" strategy={ended} onDone={onDone} />)
    expect(screen.getByRole('alertdialog')).toHaveTextContent(expected)
  })

  it('확인창이 열린 사이 보유가 인출 수량과 같아지면 사이클 종료 안내로 바뀐다', async () => {
    const { rerender, onDone } = renderForm('withdraw', {}, { ...strategy, currentHoldings: 20 })
    set('인출 주식 수', '19')
    fireEvent.click(screen.getByRole('button', { name: '인출' }))
    expect(await screen.findByRole('alertdialog')).not.toHaveTextContent('사이클이 끝납니다')
    rerender(<CapitalForm kind="withdraw" currency="USD" strategy={{ ...strategy, currentHoldings: 19 }} onDone={onDone} />)
    expect(screen.getByRole('alertdialog')).toHaveTextContent('진행 중인 사이클이 끝납니다')
  })

  it.each([
    ['PRIVACY', '20'],
    ['INFINITE', '19'],
  ] as const)('%s %s주 인출(보유 20주): 확인창은 사이클 종료를 말하지 않는다', async (type, shares) => {
    renderForm('withdraw', {}, { ...strategy, type, currentHoldings: 20 })
    set('인출 주식 수', shares)
    fireEvent.click(screen.getByRole('button', { name: '인출' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('진행 중인 사이클에서 인출합니다')
    expect(dialog).not.toHaveTextContent('사이클이 끝납니다')
  })

  it.each([
    ['PAUSED', '투자금을 인출하고 사이클을 끝냈습니다. 전략을 재개하면 새 사이클이 시작됩니다.'],
    ['ACTIVE', '투자금을 인출하고 사이클을 끝냈습니다. 전략을 일시중지했으며, 재개하면 새 사이클이 시작됩니다.'],
  ] as const)('INFINITE 전량 인출 토스트는 덮어쓰기 전 캐시의 상태(%s)로 가른다', async (status, message) => {
    const success = vi.spyOn(toast, 'success')
    const held: Strategy = { ...strategy, currentHoldings: 20, status }
    const { queryClient, onDone } = renderForm('withdraw', {
      'POST /api/trading-cycles/{id}/capital-withdrawal': { ...held, status: 'PAUSED', currentHoldings: 0, cycleInProgress: false } as never,
    }, held)
    queryClient.setQueryData(['get', '/api/trading-cycles/{id}', { params: { path: { id: held.id } } }], held)
    set('인출 주식 수', '20')
    await submit('인출')
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(success).toHaveBeenCalledWith(message)
    success.mockRestore()
  })

  it('INFINITE 인출: 보유 수량을 넘으면 막는다', async () => {
    const { requests } = renderForm('withdraw', {}, { ...strategy, currentHoldings: 20 })
    set('인출 주식 수', '21')
    fireEvent.click(screen.getByRole('button', { name: '인출' }))
    expect(await screen.findByText('보유 수량 20주 이하로 입력하세요.')).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })
})

describe('CapitalForm(VR)', () => {
  const vr: Strategy = { ...strategy, type: 'VR', currentHoldings: 20 }
  const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  async function submit(action: string) {
    fireEvent.click(screen.getByRole('button', { name: action }))
    fireEvent.click(await screen.findByRole('button', { name: `${action} 확정` }))
  }

  it.each([
    ['주식·단가·예수금', { '추가 주식 수': '10', '매수단가': '45.5', '추가 예수금': '500' }, { shares: 10, sharePrice: 45.5, depositAmount: 500 }],
    ['주식·단가', { '추가 주식 수': '10', '매수단가': '45.5' }, { shares: 10, sharePrice: 45.5 }],
    ['주식만(단가 비움 → 현재가)', { '추가 주식 수': '10' }, { shares: 10 }],
    ['예수금만', { '추가 예수금': '500' }, { depositAmount: 500 }],
  ])('추가(%s): 입력한 칸만 요청 바디에 싣는다', async (_, inputs, body) => {
    const { requests, onDone } = renderForm('inject', {}, vr)
    for (const [label, value] of Object.entries(inputs)) set(label, value)
    await submit('추가')
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(posts(requests)).toHaveLength(1)
    expect(posts(requests)[0]).toMatchObject({ path: '/api/trading-cycles/strategy-1/capital-injection' })
    expect(posts(requests)[0].body).toEqual(body)
  })

  it.each([
    ['주식만', { '인출 주식 수': '3' }, { shares: 3 }],
    ['주식·예수금', { '인출 주식 수': '3', '인출 예수금': '200' }, { shares: 3, amount: 200 }],
    ['예수금만', { '인출 예수금': '200' }, { amount: 200 }],
  ])('인출(%s): 입력한 칸만 요청 바디에 싣는다', async (_, inputs, body) => {
    const { requests, onDone } = renderForm('withdraw', {}, vr)
    for (const [label, value] of Object.entries(inputs)) set(label, value)
    await submit('인출')
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(posts(requests)[0]).toMatchObject({ path: '/api/trading-cycles/strategy-1/capital-withdrawal' })
    expect(posts(requests)[0].body).toEqual(body)
  })

  it.each([
    ['inject', '추가', {}, '추가 예수금', '추가할 예수금이나 주식 수를 입력하세요.'],
    ['inject', '추가', { '매수단가': '45.5' }, '추가 주식 수', '추가할 주식 수를 입력하세요.'],
    ['inject', '추가', { '추가 주식 수': '10', '매수단가': '45.5', '추가 예수금': '0' }, '추가 예수금', '0보다 크게 입력하세요.'],
    ['withdraw', '인출', {}, '인출 예수금', '인출할 예수금이나 주식 수를 입력하세요.'],
    ['withdraw', '인출', { '인출 주식 수': '3', '인출 예수금': '0' }, '인출 예수금', '0보다 크게 입력하세요.'],
    ['withdraw', '인출', { '인출 주식 수': '21' }, '인출 주식 수', '보유 수량 20주 이하로 입력하세요.'],
    ['withdraw', '인출', { '인출 주식 수': '20' }, '인출 주식 수', '보유 주식을 모두 인출할 수 없습니다. 1주 이상 남겨 주세요.'],
    ['withdraw', '인출', { '인출 예수금': '1000.5' }, '인출 예수금', '장부 예수금 $1,000.00 이하로 입력하세요.'],
  ] as const)('%s 검증: 입력 %o → %s 칸에 오류, 요청 없음', async (kind, action, inputs, label, message) => {
    const { requests } = renderForm(kind, {}, vr)
    for (const [l, value] of Object.entries(inputs)) set(l, value)
    fireEvent.click(screen.getByRole('button', { name: action }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true'))
    expect(requests).toHaveLength(0)
  })

  it('서버가 주식 수 칸을 거절하면 그 칸 아래에 문장을 붙인다', async () => {
    renderForm('withdraw', {
      'POST /api/trading-cycles/{id}/capital-withdrawal': apiError(400, { detail: 'bad', fieldErrors: [{ field: 'shares', detail: '보유 수량을 넘었습니다.' }] }),
    }, vr)
    set('인출 주식 수', '3')
    await submit('인출')
    expect(await screen.findByText('보유 수량을 넘었습니다.')).toBeInTheDocument()
    expect(screen.getByLabelText('인출 주식 수')).toHaveAttribute('aria-invalid', 'true')
  })

  it('현재 사이클 안에서 바로 반영된다고 안내하고 새 사이클·주문 취소 경고는 없다, 인출은 보유 수량을 보인다', () => {
    const { rerender } = renderForm('inject', {}, vr)
    expect(screen.getByText(/현재 사이클 안에서 바로 반영됩니다. 주식을 추가하면 V가/)).toBeInTheDocument()
    expect(screen.queryByText(/새 사이클이 시작/)).not.toBeInTheDocument()
    expect(screen.queryByText(/미체결 주문이 모두 취소/)).not.toBeInTheDocument()
    expect(screen.queryByText(/다음 거래일 주문부터 반영/)).not.toBeInTheDocument()
    rerender(<CapitalForm kind="withdraw" currency="USD" strategy={vr} onDone={() => {}} />)
    expect(screen.getByText(/주식을 인출하면 V가 남은 수량 비율로 줄어듭니다/)).toBeInTheDocument()
    expect(screen.getByText('현재 보유 20주')).toBeInTheDocument()
    expect(screen.getByText('현재 장부 예수금 $1,000.00')).toBeInTheDocument()
  })

  it('확인 다이얼로그는 보낼 주식·단가·예수금을 모두 보인다', async () => {
    renderForm('inject', {}, vr)
    set('추가 주식 수', '10')
    set('매수단가', '45.5')
    fireEvent.click(screen.getByRole('button', { name: '추가' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('주식 10주(매수단가 $45.50)')
    expect(dialog).not.toHaveTextContent('예수금')
    expect(dialog).not.toHaveTextContent('매수 한도')
  })

  it.each([
    ['inject', '추가', '늘어납니다'],
    ['withdraw', '인출', '줄어듭니다'],
  ] as const)('%s: 예수금 조정은 매수 한도가 다음 롤오버부터, 첫 미국장 개장 전이면 첫 사이클부터 바뀐다고 안내·확인창에 보인다', async (kind, action, verb) => {
    renderForm(kind, {}, vr)
    expect(screen.getByText(new RegExp(`매수 한도는 다음 롤오버부터 ${verb}\\. 전략의 첫 미국장이 열리기 전이면 매수 한도도 첫 사이클부터 ${verb}`))).toBeInTheDocument()
    set(`${action} 예수금`, '200')
    fireEvent.click(screen.getByRole('button', { name: action }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('매수 한도는 다음 롤오버부터 바뀝니다(전략의 첫 미국장이 열리기 전이면 첫 사이클부터)')
  })

  it.each([
    ['inject', '추가', '매수가 바로 늘어날 수 있습니다.'],
    ['withdraw', '인출', '매수가 바로 줄어들 수 있습니다.'],
  ] as const)('%s: 이번 사이클 매수가 바로 바뀔 수 있음을 안내하고, 확인창은 예수금을 넣었을 때만 보인다', async (kind, action, budget) => {
    renderForm(kind, {}, vr)
    expect(screen.getByText(new RegExp(budget))).toBeInTheDocument()
    set(`${action} 주식 수`, '3')
    fireEvent.click(screen.getByRole('button', { name: action }))
    expect(await screen.findByRole('alertdialog')).not.toHaveTextContent(budget)
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    set(`${action} 예수금`, '200')
    fireEvent.click(screen.getByRole('button', { name: action }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(budget)
  })
})
