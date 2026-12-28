import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { HousingBenchmarkRegionsList, HousingBenchmarkSeries } from '@domains/stats/model/types'
import { HousingQuintileTrend } from './HousingQuintileTrend'

vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  LineChart: ({ children, data }: { children: ReactNode; data: unknown[] }) => (
    <div data-testid="housing-benchmark-quintile-trend-chart" data-points={JSON.stringify(data)}>{children}</div>
  ),
  Line: ({ dataKey, name, stroke }: { dataKey: string; name: string; stroke: string }) => (
    <span data-stroke={stroke}>{name}: {dataKey}</span>
  ),
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}))

const SERIES: HousingBenchmarkSeries = {
  points: [
    {
      baseMonth: '2021-07-01',
      firstQuintilePrice: 30000,
      secondQuintilePrice: 60000,
      thirdQuintilePrice: 90000,
      fourthQuintilePrice: 150000,
      fifthQuintilePrice: 344468.13,
    },
    {
      baseMonth: '2026-07-01',
      firstQuintilePrice: 35000,
      secondQuintilePrice: 70000,
      thirdQuintilePrice: 100000,
      fourthQuintilePrice: 170000,
      fifthQuintilePrice: 400000,
    },
  ],
  sourceUpdatedDate: '2026-07-01',
  quintileCagr: {},
  quintilePeriodReturn: {},
}

const REGIONS: HousingBenchmarkRegionsList = {
  regions: [
    { code: '1100000000', name: '서울' },
    { code: '2600000000', name: '부산' },
    { code: '4100000000', name: '수도권' },
    { code: '0000000000', name: '전국' },
  ],
}

const pending = () => new Promise<never>(() => {})

function setup(handlers: ApiHandlers = {}) {
  return mockApi({
    'GET /api/stats/housing-benchmark/series': SERIES,
    'GET /api/stats/housing-benchmark/regions': REGIONS,
    ...handlers,
  })
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: string, option: string) {
  await user.click(screen.getByRole('combobox', { name }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('HousingQuintileTrend', () => {
  // 필터를 주소에 두므로 테스트마다 비운다
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('로딩 중에는 skeleton을 표시한다', () => {
    setup({ 'GET /api/stats/housing-benchmark/series': pending })
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_1_YEAR' }} />)

    expect(screen.getByRole('status', { name: '차트 불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByTestId('housing-benchmark-quintile-trend-chart')).not.toBeInTheDocument()
  })

  it('오류 시 SectionError를 표시한다', async () => {
    setup({ 'GET /api/stats/housing-benchmark/series': apiError(500) })
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_1_YEAR' }} />)

    expect(await screen.findByText('서울 아파트 5분위 시세를 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('points가 비어있으면 EmptyState를 표시한다', async () => {
    setup({ 'GET /api/stats/housing-benchmark/series': { points: [], sourceUpdatedDate: '2026-07-01', quintileCagr: {}, quintilePeriodReturn: {} } })
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_1_YEAR' }} />)

    expect(await screen.findByText('표시할 서울 아파트 시세 데이터가 없습니다.')).toBeInTheDocument()
  })

  it('정상 데이터일 때 5개 분위 라인과 범례를 렌더링하고, 상위에서 받은 기간으로 조회한다', async () => {
    const { requests } = setup()
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_5_YEARS' }} />)

    expect(await screen.findByTestId('housing-benchmark-quintile-trend-chart')).toHaveAttribute(
      'data-points',
      JSON.stringify(SERIES.points),
    )
    const series = requests.find((r) => r.path === '/api/stats/housing-benchmark/series')
    expect(Object.fromEntries(series?.query ?? [])).toEqual({ range: 'LAST_5_YEARS', regionCode: '1100000000' })
    for (const label of ['1분위', '2분위', '3분위', '4분위', '5분위']) {
      expect(screen.getAllByText(new RegExp(`^${label}`)).length).toBeGreaterThan(0)
    }
    expect(screen.getByText(/데이터 출처: KB Land/)).toBeInTheDocument()
  })

  it('최신 기준월이 지난달이어도 그 달에서 N개월 전부터 다시 받아 최근 1년 상승률을 보인다', async () => {
    const point = (baseMonth: string) => ({ ...SERIES.points[0], baseMonth })
    const { requests } = setup({
      // 서버 range는 오늘 기준이라 월간 자료는 11개월치만 온다 — 1년 상승률(cagr)이 비어 있다
      'GET /api/stats/housing-benchmark/series': (req) => (req.query.get('from') === '2025-11-01'
        ? { ...SERIES, points: [point('2025-11-01'), point('2026-11-01')], quintileCagr: { fifthQuintile: 0.024 } }
        : { ...SERIES, points: [point('2026-01-01'), point('2026-11-01')], quintilePeriodReturn: { fifthQuintile: 0.002 } }),
    })
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_1_YEAR' }} />)

    expect(await screen.findByText('+2.4%/년')).toBeInTheDocument()
    expect(screen.queryByText('+0.2% (기간)')).not.toBeInTheDocument()
    expect(Object.fromEntries(requests.filter((r) => r.path === '/api/stats/housing-benchmark/series').at(-1)?.query ?? []))
      .toEqual({ from: '2025-11-01', regionCode: '1100000000' })
  })

  it.each([{ range: 'ALL' as const }, { from: '2025-06-01', to: '2026-07-17' }])('전체·직접 입력 기간(%o)은 받은 그대로 한 번만 조회한다', async (period) => {
    const { requests } = setup()
    renderApp(<HousingQuintileTrend period={period} />)

    await screen.findByTestId('housing-benchmark-quintile-trend-chart')
    expect(requests.filter((r) => r.path === '/api/stats/housing-benchmark/series').map((r) => Object.fromEntries(r.query)))
      .toEqual([{ ...period, regionCode: '1100000000' }])
  })

  it('5개 분위 라인 색상이 모두 서로 다르다', async () => {
    setup()
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_1_YEAR' }} />)

    await screen.findByTestId('housing-benchmark-quintile-trend-chart')
    const strokes = ['1분위', '2분위', '3분위', '4분위', '5분위'].map((label) => {
      const el = screen.getByText(new RegExp(`^${label}`), { selector: 'span[data-stroke]' })
      return el.getAttribute('data-stroke')
    })
    expect(new Set(strokes).size).toBe(5)
  })

  it('지역 드롭다운에서 다른 지역을 선택하면 해당 regionCode로 시계열을 재조회한다', async () => {
    const user = userEvent.setup()
    const { requests } = setup()
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_5_YEARS' }} />)

    await pick(user, '5분위 지역', '전국')

    await waitFor(() => expect(requests.some((r) => r.path === '/api/stats/housing-benchmark/series'
      && r.query.get('range') === 'LAST_5_YEARS' && r.query.get('regionCode') === '0000000000')).toBe(true))
    expect(screen.getByRole('combobox', { name: '5분위 지역' })).toHaveTextContent('전국')
    expect(await screen.findByLabelText(/전국 아파트 5분위 월별 매매평균가격 선 차트/)).toBeInTheDocument()
  })

  it('지역을 바꾸면 새 시세가 올 때까지 이전 지역의 차트와 상승률을 보이지 않는다', async () => {
    const user = userEvent.setup()
    setup({
      'GET /api/stats/housing-benchmark/series': (req) => (req.query.get('regionCode') === '1100000000'
        ? { ...SERIES, quintilePeriodReturn: { fifthQuintile: 0.002 } }
        : pending()),
    })
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_1_YEAR' }} />)
    expect(await screen.findByText('+0.2% (기간)')).toBeInTheDocument()

    await pick(user, '5분위 지역', '전국')

    expect(screen.queryByText('+0.2% (기간)')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { name: '차트 불러오는 중' })).toBeInTheDocument()
  })

  it('5분위 지역 옵션을 서울/수도권/전국 순서로만 표시하고, 그 외 지역(부산 등)은 제외한다', async () => {
    const user = userEvent.setup()
    setup()
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_1_YEAR' }} />)

    await user.click(screen.getByRole('combobox', { name: '5분위 지역' }))
    await waitFor(async () => expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['서울', '수도권', '전국']))
    expect(screen.queryByRole('option', { name: '부산' })).not.toBeInTheDocument()
  })

  it('지역 목록 조회 실패 시 서울 하나만 fallback으로 표시한다', async () => {
    const user = userEvent.setup()
    setup({ 'GET /api/stats/housing-benchmark/regions': apiError(500) })
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_1_YEAR' }} />)

    await screen.findByTestId('housing-benchmark-quintile-trend-chart')
    await user.click(screen.getByRole('combobox', { name: '5분위 지역' }))
    const options = await screen.findAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('서울')
  })

  it('차트에서 지역을 변경하면 아래 안내 섹션의 지역명도 함께 바뀐다', async () => {
    const user = userEvent.setup()
    setup()

    renderApp(<HousingQuintileTrend period={{ range: 'LAST_1_YEAR' }} />)

    expect(screen.getByText('서울 아파트 5분위 안내')).toBeInTheDocument()

    await pick(user, '5분위 지역', '수도권')

    expect(await screen.findByText('수도권 아파트 5분위 안내')).toBeInTheDocument()
  })

  it('지역을 주소에서 읽고, 고르면 주소에 남긴다', async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, '', '/stats/benchmark?aptQuintile=4100000000')
    const { requests } = setup()
    renderApp(<HousingQuintileTrend period={{ range: 'LAST_1_YEAR' }} />)

    await waitFor(() => expect(requests.filter((r) => r.path === '/api/stats/housing-benchmark/series').at(-1)?.query.get('regionCode')).toBe('4100000000'))
    await pick(user, '5분위 지역', '전국')
    expect(window.location.search).toBe('?aptQuintile=0000000000')
  })
})
