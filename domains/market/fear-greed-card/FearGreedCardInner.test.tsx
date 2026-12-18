import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { FearGreedSourceView } from '@domains/market/model/types'
import FearGreedCardInner from './FearGreedCardInner'
import { FEAR_GREED_RANGES } from './fearGreedRanges'

describe('FearGreedCardInner', () => {
  it('shows a 데이터 없음 placeholder and no gauge when data is undefined', () => {
    render(
      <FearGreedCardInner
        title="CNN 공포탐욕지수"
        data={undefined}
        days={365}
        onDaysChange={vi.fn()}
        daysOptions={FEAR_GREED_RANGES}
      />,
    )

    expect(screen.getByText('표시할 데이터가 없습니다.')).toBeInTheDocument()
    expect(screen.queryByText('중립')).not.toBeInTheDocument()
  })

  it('shows a loading message instead of 데이터 없음 while the query is pending', () => {
    render(
      <FearGreedCardInner
        title="CNN 공포탐욕지수"
        data={undefined}
        loading
        days={365}
        onDaysChange={vi.fn()}
        daysOptions={FEAR_GREED_RANGES}
      />,
    )

    expect(screen.getByRole('status', { name: '차트 불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByText('표시할 데이터가 없습니다.')).not.toBeInTheDocument()
  })

  it('renders the current gauge value when data.current is present', () => {
    const data: FearGreedSourceView = {
      current: { date: '2026-07-01', value: 80, rating: 'EXTREME_GREED' },
      history: [],
    }
    render(
      <FearGreedCardInner
        title="CNN 공포탐욕지수"
        data={data}
        days={365}
        onDaysChange={vi.fn()}
        daysOptions={FEAR_GREED_RANGES}
      />,
    )

    expect(screen.getByText('극탐욕')).toBeInTheDocument()
    expect(screen.queryByText('표시할 데이터가 없습니다.')).not.toBeInTheDocument()
  })

  it('calls onDaysChange with the clicked option', async () => {
    const onDaysChange = vi.fn()
    const user = userEvent.setup()
    render(
      <FearGreedCardInner
        title="CNN 공포탐욕지수"
        data={undefined}
        days={365}
        onDaysChange={onDaysChange}
        daysOptions={FEAR_GREED_RANGES}
      />,
    )

    await user.click(screen.getByRole('button', { name: '3개월' }))

    expect(onDaysChange).toHaveBeenCalledWith(90)
  })

  it('shows day-over-day and week-over-week deltas from history', () => {
    const data: FearGreedSourceView = {
      current: { date: '2026-07-10T03:00:01.038742Z', value: 60, rating: 'GREED' },
      history: [
        { date: '2026-07-02T03:00:01.038742Z', value: 70, rating: 'GREED' },
        { date: '2026-07-03T03:00:01.038742Z', value: 65, rating: 'GREED' },
        { date: '2026-07-09T03:00:01.038742Z', value: 55, rating: 'NEUTRAL' },
        { date: '2026-07-10T03:00:01.038742Z', value: 60, rating: 'GREED' },
      ],
    }
    render(
      <FearGreedCardInner
        title="CNN 공포탐욕지수"
        data={data}
        days={365}
        onDaysChange={vi.fn()}
        daysOptions={FEAR_GREED_RANGES}
      />,
    )

    expect(screen.getByText('+5')).toHaveClass('text-foreground')
    expect(screen.getByText('-5')).toHaveClass('text-foreground')
  })

  it('labels the full-period option ALL and marks the chart as weekly', () => {
    render(
      <FearGreedCardInner
        title="크립토 공포탐욕지수"
        data={undefined}
        days={0}
        onDaysChange={vi.fn()}
        daysOptions={FEAR_GREED_RANGES}
      />,
    )

    expect(screen.getByRole('button', { name: '전체', pressed: true })).toBeInTheDocument()
    expect(screen.getByText('주봉')).toBeInTheDocument()
  })

  it('computes deltas from the daily deltaHistory instead of the weekly chart history', () => {
    const current = { date: '2026-07-10T00:00:00Z', value: 60, rating: 'GREED' }
    render(
      <FearGreedCardInner
        title="크립토 공포탐욕지수"
        data={{ current, history: [{ date: '2026-07-03T00:00:00Z', value: 40, rating: 'FEAR' }, current] }}
        deltaHistory={[
          { date: '2026-07-03T00:00:00Z', value: 40, rating: 'FEAR' },
          { date: '2026-07-09T00:00:00Z', value: 55, rating: 'NEUTRAL' },
          current,
        ]}
        days={0}
        onDaysChange={vi.fn()}
        daysOptions={FEAR_GREED_RANGES}
      />,
    )

    expect(screen.getByText('+5')).toBeInTheDocument()
    expect(screen.getByText('+20')).toBeInTheDocument()
  })
})
