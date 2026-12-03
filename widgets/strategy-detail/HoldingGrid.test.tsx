import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { HoldingGrid } from './HoldingGrid'

const q = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
vi.mock('@entities/account', () => ({ useAccountPricesQuery: () => q.value }))

const renderGrid = () => render(<HoldingGrid accountId="a1" ticker="UPRO" holdings={3} avgPrice={80} />)

describe('HoldingGrid', () => {
  it('현재가로 평가금액·수익률을 계산하고 재시도 줄은 없다', () => {
    q.value = { data: { UPRO: 100 }, isError: false, refetch: vi.fn() }
    renderGrid()
    expect(screen.getByText('+25.0%')).toBeInTheDocument()
    expect(screen.queryByText('현재가를 불러오지 못했습니다.')).not.toBeInTheDocument()
  })
  it('시세 조회 실패: 확인 불가 + 다시 시도가 refetch를 부른다', async () => {
    const refetch = vi.fn()
    q.value = { data: undefined, isError: true, refetch }
    renderGrid()
    expect(screen.getAllByText('확인 불가')).toHaveLength(2)
    expect(screen.getByText('현재가를 불러오지 못했습니다.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })
  it('시세 없음(오류 아님)은 재시도 줄을 보이지 않는다', () => {
    q.value = { data: {}, isError: false, refetch: vi.fn() }
    renderGrid()
    expect(screen.queryByText('현재가를 불러오지 못했습니다.')).not.toBeInTheDocument()
  })
  it('보유 0주: 시세 실패여도 확인 불가·재시도 없이 -', () => {
    q.value = { data: undefined, isError: true, refetch: vi.fn() }
    render(<HoldingGrid accountId="a1" ticker="UPRO" holdings={0} avgPrice={null} />)
    expect(screen.queryByText('확인 불가')).not.toBeInTheDocument()
    expect(screen.queryByText('현재가를 불러오지 못했습니다.')).not.toBeInTheDocument()
  })
})
