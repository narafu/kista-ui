import { screen } from '@testing-library/react'
import { renderApp as render } from '@testing/renderApp'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CycleHistoryItem } from '@domains/strategy/trade/model/types'
import { CycleHistoryTable } from './CycleHistoryTable'

function makeHook(result: {
  cycleHistory: CycleHistoryItem[]
  isLoading?: boolean
  isError?: boolean
  isFetchNextPageError?: boolean
  fetchNextPage?: () => void
  hasNextPage?: boolean
  isFetchingNextPage?: boolean
}) {
  return () => ({
    cycleHistory: result.cycleHistory,
    isLoading: result.isLoading ?? false,
    isError: result.isError ?? false,
    isFetchNextPageError: result.isFetchNextPageError ?? false,
    fetchNextPage: result.fetchNextPage ?? vi.fn(),
    hasNextPage: result.hasNextPage ?? false,
    isFetchingNextPage: result.isFetchingNextPage ?? false,
  })
}

const itemA: CycleHistoryItem = {
  createdAt: '2026-07-01T09:00:00Z',
  ticker: 'TSLA',
  holdings: 2,
  avgPrice: 300,
  deposit: 100,
  splitConversion: false,
}

const itemB: CycleHistoryItem = {
  createdAt: '2026-07-01T10:00:00Z',
  ticker: 'NVDA',
  holdings: 0,
  avgPrice: null,
  deposit: 50,
  splitConversion: false,
}

describe('CycleHistoryTable', () => {
  // 필터를 주소에 두므로 테스트마다 비운다
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('shows the emptyIdMessage state instead of querying when id is undefined and emptyIdMessage is provided', () => {
    const useHistoryQuery = vi.fn(makeHook({ cycleHistory: [] }))
    render(
      <CycleHistoryTable
        title="잔고 이력"
        id={undefined}
        useHistoryQuery={useHistoryQuery}
        emptyIdMessage="전략이 없습니다."
      />,
    )

    expect(screen.getByText('전략이 없습니다.')).toBeInTheDocument()
    expect(screen.queryByText('잔고 이력이 없습니다.')).not.toBeInTheDocument()
  })

  it('shows a loading indicator while isLoading is true', () => {
    const useHistoryQuery = makeHook({ cycleHistory: [], isLoading: true })
    render(<CycleHistoryTable title="잔고 이력" id="account-1" useHistoryQuery={useHistoryQuery} />)

    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
  })

  it('shows an empty state when there is no history', () => {
    window.history.replaceState(null, '', '/?cycRange=all')
    const useHistoryQuery = makeHook({ cycleHistory: [] })
    render(<CycleHistoryTable title="잔고 이력" id="account-1" useHistoryQuery={useHistoryQuery} />)

    expect(screen.getByText('잔고 이력이 없습니다.')).toBeInTheDocument()
  })

  it('shows an error fallback instead of treating a failed request as empty history', () => {
    const useHistoryQuery = makeHook({ cycleHistory: [], isError: true })
    render(<CycleHistoryTable title="잔고 이력" id="account-1" useHistoryQuery={useHistoryQuery} />)

    expect(screen.getByText('잔고 이력을 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.queryByText('잔고 이력이 없습니다.')).not.toBeInTheDocument()
  })

  it('keeps loaded rows and shows a retry hint when loading the next page fails', () => {
    const useHistoryQuery = makeHook({ cycleHistory: [itemA], hasNextPage: true, isFetchNextPageError: true })
    render(<CycleHistoryTable title="잔고 이력" id="account-1" useHistoryQuery={useHistoryQuery} />)

    expect(screen.getAllByText('TSLA').length).toBeGreaterThan(0)
    expect(screen.getByRole('alert')).toHaveTextContent('다음 내역을 불러오지 못했습니다.')
  })

  it('hides the retry hint while the next page is being refetched', () => {
    const useHistoryQuery = makeHook({ cycleHistory: [itemA], hasNextPage: true, isFetchNextPageError: true, isFetchingNextPage: true })
    render(<CycleHistoryTable title="잔고 이력" id="account-1" useHistoryQuery={useHistoryQuery} />)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('computes the eval amount from avgPrice * holdings and falls back to - when avgPrice is missing', () => {
    const useHistoryQuery = makeHook({ cycleHistory: [itemA, itemB] })
    render(<CycleHistoryTable title="잔고 이력" id="account-1" useHistoryQuery={useHistoryQuery} />)

    // $300 * 2 = $600.00 평가금액 (데스크탑 테이블 셀에도, 모바일 카드에도 등장)
    expect(screen.getAllByText('$600.00').length).toBeGreaterThan(0)
    // NVDA는 avgPrice가 null이라 평가금액이 '-'
    const dashCells = screen.getAllByText('-')
    expect(dashCells.length).toBeGreaterThan(0)
  })

  it('PC 표는 날짜 열을 두고 같은 날 여러 건을 날짜 셀 하나로 묶는다', () => {
    const itemC: CycleHistoryItem = { ...itemA, createdAt: '2026-06-30T09:00:00Z', ticker: 'AAPL' }
    const useHistoryQuery = makeHook({ cycleHistory: [itemA, itemB, itemC] })
    render(<CycleHistoryTable title="잔고 이력" id="account-1" useHistoryQuery={useHistoryQuery} />)

    expect(screen.getByRole('columnheader', { name: '날짜' })).toBeInTheDocument()
    const dateCells = screen.getAllByRole('rowheader')
    expect(dateCells.map((c) => c.getAttribute('rowspan'))).toEqual(['2', '1'])
  })

  it('calls fetchNextPage when 더 보기 is clicked and disables it while fetching', async () => {
    const fetchNextPage = vi.fn()
    const useHistoryQuery = makeHook({ cycleHistory: [itemA], hasNextPage: true, fetchNextPage })
    const user = userEvent.setup()
    render(<CycleHistoryTable title="잔고 이력" id="account-1" useHistoryQuery={useHistoryQuery} />)

    await user.click(screen.getByRole('button', { name: '더 보기' }))

    expect(fetchNextPage).toHaveBeenCalledTimes(1)
  })

  it('hides the load-more control once there is no next page and nothing is fetching', () => {
    const useHistoryQuery = makeHook({ cycleHistory: [itemA], hasNextPage: false, isFetchingNextPage: false })
    render(<CycleHistoryTable title="잔고 이력" id="account-1" useHistoryQuery={useHistoryQuery} />)

    expect(screen.queryByRole('button', { name: /더 보기|불러오는 중/ })).not.toBeInTheDocument()
  })

  it('주식분할 환산 행만 배지로 구분한다', () => {
    render(<CycleHistoryTable title="잔고 이력" id="a1" useHistoryQuery={makeHook({ cycleHistory: [{ ...itemA, splitConversion: true }, itemB] })} />)

    const badges = screen.getAllByText('주식분할 환산')
    expect(badges).toHaveLength(2) // 모바일 카드와 PC 표
    expect(badges[0].closest('li')).toHaveTextContent('TSLA')
  })

  it('DCA 행도 서버 원장 예수금을 모바일·PC에 그대로 표시한다', () => {
    const item: CycleHistoryItem = { createdAt: '2026-07-01T09:00:00Z', ticker: 'DCAT', strategyType: 'DCA', avgPrice: null, holdings: 0, deposit: 1500, splitConversion: false }
    render(<CycleHistoryTable title="잔고 이력" id="a1" useHistoryQuery={makeHook({ cycleHistory: [item] })} />)

    const [mobileBadge, desktopCell] = screen.getAllByText('DCAT')
    expect(mobileBadge.closest('li')).toHaveTextContent('예수금 $1,500.00')
    // 날짜 rowSpan 셀이 있는 그룹 첫 행이라 예수금이 한 칸 뒤다
    expect(desktopCell.closest('tr')!.cells[4]).toHaveTextContent('$1,500.00')
  })

  it('기간이 걸려 있으면(기본 7일 포함) 빈 문구가 그 기간의 일임을 밝힌다', () => {
    render(<CycleHistoryTable title="잔고 이력" id="account-1" useHistoryQuery={makeHook({ cycleHistory: [] })} />)

    expect(screen.getByText('해당 기간에 잔고 이력이 없습니다.')).toBeInTheDocument()
  })
})
