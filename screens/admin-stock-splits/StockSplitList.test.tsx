import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { StockSplit } from './splitApplication'
import { StockSplitList } from './StockSplitList'

const split: StockSplit = {
  id: 's1', ticker: 'TQQQ', exDate: '2027-02-10', fromQuantity: null, toQuantity: null, source: 'BROKER_PRICE', status: 'DETECTED',
  effectiveAt: '2027-02-09T21:00:00Z', pendingCount: 2, appliedCount: 0,
}
const table = () => within(screen.getByRole('table'))
const tickers = { tickers: [{ code: 'TQQQ' }, { code: 'SOXL' }] as never }

describe('StockSplitList', () => {
  it('비율이 미정이면 표시하고 확정 요청을 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ 'GET /api/admin/stock-splits': { items: [split] }, 'PATCH /api/admin/stock-splits/{id}': split })
    renderApp(<StockSplitList />)

    await screen.findByRole('table')
    expect(table().getByText('미정')).toBeInTheDocument()
    expect(table().getByText('증권사 현재가')).toBeInTheDocument()
    await user.click(table().getByRole('button', { name: 'TQQQ 비율 확정' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('실제 분할이 아니면 확정하지 말고 해제하세요.')
    await user.type(await screen.findByLabelText('이전 수량'), '1')
    await user.type(screen.getByLabelText('이후 수량'), '2')
    await user.click(screen.getByRole('button', { name: '확정' }))

    await waitFor(() => expect(requests.find((r) => r.method === 'PATCH')).toMatchObject({
      path: '/api/admin/stock-splits/s1', body: { exDate: '2027-02-10', fromQuantity: 1, toQuantity: 2 },
    }))
  })

  it('등록하면 종목·분할일·비율을 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ 'GET /api/admin/stock-splits': { items: [] }, 'POST /api/admin/stock-splits': split })
    renderApp(<StockSplitList />, { meta: tickers })

    await user.click(screen.getByRole('button', { name: '주식분할 등록' }))
    await user.click(await screen.findByRole('combobox', { name: '종목' }))
    await user.click(await screen.findByRole('option', { name: 'SOXL' }))
    await user.type(screen.getByLabelText('분할일'), '2027-03-01')
    await user.type(screen.getByLabelText('이전 수량'), '2')
    await user.type(screen.getByLabelText('이후 수량'), '1')
    await user.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(requests.find((r) => r.method === 'POST')?.body).toEqual({ ticker: 'SOXL', exDate: '2027-03-01', fromQuantity: 2, toQuantity: 1 }))
  })

  it('반영한 전략이 있으면 확정·해제할 수 없고, 해제한 분할은 다시 확정만 할 수 있다', async () => {
    mockApi({ 'GET /api/admin/stock-splits': { items: [{ ...split, appliedCount: 1 }, { ...split, id: 's2', ticker: 'SOXL', status: 'DISMISSED' }] } })
    renderApp(<StockSplitList />)

    await screen.findByRole('table')
    expect(table().getAllByRole('button').map((b) => b.textContent)).toEqual(['다시 확정'])
    await userEvent.click(table().getByRole('button', { name: /다시 확정/ }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('확정하면 분할이 발효한 뒤부터 반영할 때까지 이 종목의 주문이 막힙니다.')
    await userEvent.clear(screen.getByLabelText('이전 수량'))
    await userEvent.type(screen.getByLabelText('이전 수량'), '0.33333')
    await userEvent.click(screen.getByRole('button', { name: '확정' }))
    expect(await screen.findByText('소수점 아래 4자리까지 입력하세요.')).toBeInTheDocument()
  })

  it('해제는 확인한 뒤에 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ 'GET /api/admin/stock-splits': { items: [split] }, 'PATCH /api/admin/stock-splits/{id}/dismiss': split })
    renderApp(<StockSplitList />)

    await screen.findByRole('table')
    await user.click(table().getByRole('button', { name: 'TQQQ 해제' }))
    expect(requests.some((r) => r.method === 'PATCH')).toBe(false)
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('실제 분할을 해제하면 환산하지 않은 원장으로 주문이 나갈 수 있습니다.')
    await user.click(within(dialog).getByRole('button', { name: '해제' }))
    await waitFor(() => expect(requests.some((r) => r.path === '/api/admin/stock-splits/s1/dismiss')).toBe(true))
  })
})
