import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { FearGreedCard } from './FearGreedCard'

// 차트는 next/dynamic(ssr: false)으로 늦게 붙는다 — 어떤 이력을 넘기는지만 본다
vi.mock('next/dynamic', () => ({
  default: () => ({ history, title }: { history: unknown[]; title: string }) => <div>{`${title} ${history.length}건`}</div>,
}))

const DAY_MS = 24 * 60 * 60 * 1000
const NOW = Date.parse('2026-10-20T03:00:00Z') // KST 정오
// 하루에 1씩 오른다(오늘 80, 어제 79, 7일 전 73)
const history = Array.from({ length: 365 }, (_, i) => ({ date: new Date(NOW - (364 - i) * DAY_MS).toISOString(), value: Math.max(0, 80 - (364 - i)), rating: 'GREED' }))
const view = { current: history.at(-1), history }
// 전체 기간 응답 — 주별 축약이라 일별 응답과 건수가 다르다
const weekly = { current: history.at(-1), history: history.filter((_, i) => i % 7 === 0) }

// days=0은 전체 기간(주별 축약), 그 외는 일별 응답
function fearGreedApi() {
  return mockApi({
    'GET /api/market/fear-greed': (req) => (req.query.get('days') === '0' ? { cnn: weekly, crypto: weekly } : { cnn: view, crypto: view }),
  })
}
const row = (name: string) => within(screen.getByRole('group', { name }))
const period = (name: string) => screen.getByRole('button', { name })

describe('FearGreedCard', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('1년치를 한 번만 받아 두 지수의 값·증감·최근 1개월 추이를 보인다', async () => {
    const { requests } = fearGreedApi()
    renderApp(<FearGreedCard />)

    expect(await screen.findByText('CNN 공포탐욕지수 추이 31건')).toBeInTheDocument()
    expect(screen.getByText('크립토 공포탐욕지수 추이 31건')).toBeInTheDocument()
    expect(row('CNN').getByText('80')).toBeInTheDocument()
    expect(row('CNN').getByText('극탐욕')).toBeInTheDocument()
    expect(row('CNN').getByText('2026.10.20 KST')).toBeInTheDocument()
    // 증감은 색 없이 부호로만 — 상승 빨강이 극공포 빨강과 뜻이 충돌한다
    expect(row('CNN').getByText('+1')).toHaveClass('text-foreground')
    expect(row('CNN').getByText('+7')).toHaveClass('text-foreground')
    expect(requests.map((r) => r.query.get('days'))).toEqual(['365'])
  })

  it('기간을 바꾸면 두 지수를 함께 자르고 다시 조회하지 않는다', async () => {
    const user = userEvent.setup()
    const { requests } = fearGreedApi()
    renderApp(<FearGreedCard />)
    await screen.findByText('CNN 공포탐욕지수 추이 31건')

    await user.click(period('3개월'))

    expect(screen.getByText('CNN 공포탐욕지수 추이 91건')).toBeInTheDocument()
    expect(screen.getByText('크립토 공포탐욕지수 추이 91건')).toBeInTheDocument()
    expect(requests).toHaveLength(1)
  })

  it('전체를 고르면 그때 주별 이력을 받고, 증감은 일별 이력으로 계산한다', async () => {
    const user = userEvent.setup()
    const { requests } = fearGreedApi()
    renderApp(<FearGreedCard />)
    await screen.findByText('CNN 공포탐욕지수 추이 31건')

    await user.click(period('전체'))

    expect(await screen.findByText(`CNN 공포탐욕지수 추이 ${weekly.history.length}건`)).toBeInTheDocument()
    expect(screen.getByText('주봉')).toBeInTheDocument()
    expect(requests.map((r) => r.query.get('days'))).toEqual(['365', '0'])
    expect(row('CNN').getByText('+1')).toBeInTheDocument()
  })

  it('일별 이력을 받기 전에는 전체 기간에서 증감을 숨긴다', async () => {
    mockApi({
      'GET /api/market/fear-greed': (req) => (req.query.get('days') === '0' ? { cnn: weekly, crypto: weekly } : new Promise<never>(() => {})) as never,
    })
    const user = userEvent.setup()
    renderApp(<FearGreedCard />)

    await user.click(period('전체'))

    expect(await screen.findByText(`CNN 공포탐욕지수 추이 ${weekly.history.length}건`)).toBeInTheDocument()
    expect(screen.queryByText('전일')).not.toBeInTheDocument()
  })

  it.each([
    ['받는 중인 상태', () => new Promise<never>(() => {}), () => screen.findAllByRole('status', { name: '차트 불러오는 중' })],
    ['실패한 상태', () => apiError(500), () => screen.findAllByText('추이를 불러오지 못했습니다.')],
  ])('전체 기간이 %s여도 이미 받은 현재값은 남기고 추이 자리에만 알린다', async (_, allResponse, findNotice) => {
    mockApi({ 'GET /api/market/fear-greed': (req) => (req.query.get('days') === '0' ? allResponse() : { cnn: view, crypto: view }) as never })
    const user = userEvent.setup()
    renderApp(<FearGreedCard />)
    await screen.findByText('CNN 공포탐욕지수 추이 31건')

    await user.click(period('전체'))

    expect(await findNotice()).toHaveLength(2)
    expect(row('CNN').getByText('80')).toBeInTheDocument()
    expect(row('크립토').getByText('+1')).toBeInTheDocument()
  })

  it('한 지수만 비어 있으면 그 줄에만 알리고 다른 지수는 그대로 보인다', async () => {
    mockApi({ 'GET /api/market/fear-greed': { cnn: { history: [] }, crypto: view } as never })
    renderApp(<FearGreedCard />)

    expect(await screen.findByText('크립토 공포탐욕지수 추이 31건')).toBeInTheDocument()
    expect(row('CNN').getByText('표시할 데이터가 없습니다.')).toBeInTheDocument()
    expect(screen.queryByText(/CNN 공포탐욕지수 추이/)).not.toBeInTheDocument()
  })

  it('조회에 실패하면 한 번만 알리고 기간 버튼은 남긴다', async () => {
    mockApi({ 'GET /api/market/fear-greed': apiError(500) })
    renderApp(<FearGreedCard />)

    expect(await screen.findAllByText('공포탐욕지수를 불러오지 못했습니다.')).toHaveLength(1)
    expect(period('1개월')).toBeInTheDocument()
  })
})
