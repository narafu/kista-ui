import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { HoldingSummary } from './HoldingSummary'

const PRICES = 'GET /api/accounts/{accountId}/prices' as const

const renderSummary = (over: Partial<React.ComponentProps<typeof HoldingSummary>> = {}) =>
  renderApp(<HoldingSummary accountId="a1" ticker="UPRO" holdings={3} avgPrice={80} {...over} />)

describe('HoldingSummary', () => {
  it('현재가로 평가금액·수익률을 계산하고 재시도 줄은 없다', async () => {
    const { requests } = mockApi({ [PRICES]: { prices: [{ ticker: 'UPRO', price: 100 }] } })
    renderSummary()
    expect(await screen.findByText('+25.0%')).toBeInTheDocument()
    expect(screen.getByText('$300.00')).toBeInTheDocument()
    expect(screen.getByText('보유 3주 · 평단가 $80.00')).toBeInTheDocument()
    expect(screen.queryByText('현재가를 불러오지 못했습니다.')).not.toBeInTheDocument()
    expect(requests[0]).toMatchObject({ path: '/api/accounts/a1/prices' })
    expect(requests[0].query.getAll('tickers')).toEqual(['UPRO'])
  })
  it('시세 조회 실패: 확인 불가 + 다시 시도가 시세를 다시 조회한다', async () => {
    const { requests } = mockApi({ [PRICES]: apiError(500) })
    renderSummary()
    expect(await screen.findByText('확인 불가')).toBeInTheDocument()
    expect(screen.getByText('현재가를 불러오지 못했습니다.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    await waitFor(() => expect(requests).toHaveLength(2))
  })
  it('시세 없음(오류 아님)은 재시도 줄을 보이지 않는다', async () => {
    mockApi({ [PRICES]: { prices: [{ ticker: 'UPRO', price: null }] } })
    renderSummary()
    expect(await screen.findByText('확인 불가')).toBeInTheDocument()
    expect(screen.queryByText('현재가를 불러오지 못했습니다.')).not.toBeInTheDocument()
  })
  it('보유 0주: 시세 실패여도 확인 불가·재시도 없이 -', async () => {
    const { requests } = mockApi({ [PRICES]: apiError(500) })
    renderSummary({ holdings: 0, avgPrice: null })
    await waitFor(() => expect(requests).toHaveLength(1))
    expect(screen.queryByText('확인 불가')).not.toBeInTheDocument()
    expect(screen.queryByText('현재가를 불러오지 못했습니다.')).not.toBeInTheDocument()
    expect(screen.getByText('보유 0주 · 평단가 -')).toBeInTheDocument()
  })
  it('보유 수량을 모르면 0주가 아니라 -', () => {
    mockApi({ [PRICES]: { prices: [] } })
    renderSummary({ holdings: null, avgPrice: null })
    expect(screen.getByText('보유 - · 평단가 -')).toBeInTheDocument()
  })
})
