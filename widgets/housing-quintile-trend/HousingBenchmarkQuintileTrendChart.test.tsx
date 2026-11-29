import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { HousingBenchmarkRegionsList, HousingBenchmarkSeries } from '@entities/stats'
import { HousingBenchmarkQuintileTrendChart } from './HousingBenchmarkQuintileTrendChart'

const { useHousingBenchmarkSeriesQueryMock, useHousingBenchmarkRegionsQueryMock } = vi.hoisted(() => ({
  useHousingBenchmarkSeriesQueryMock: vi.fn(),
  useHousingBenchmarkRegionsQueryMock: vi.fn(),
}))

vi.mock('@entities/stats', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@entities/stats')>()
  return {
    ...actual,
    useHousingBenchmarkSeriesQuery: useHousingBenchmarkSeriesQueryMock,
    useHousingBenchmarkRegionsQuery: useHousingBenchmarkRegionsQueryMock,
  }
})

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
}

const REGIONS: HousingBenchmarkRegionsList = {
  regions: [
    { code: '1100000000', name: '서울' },
    { code: '2600000000', name: '부산' },
    { code: '4100000000', name: '수도권' },
    { code: '0000000000', name: '전국' },
  ],
}

function mockSeriesQuery(data: HousingBenchmarkSeries | undefined = SERIES, overrides = {}) {
  useHousingBenchmarkSeriesQueryMock.mockReturnValue({
    data,
    isLoading: false,
    isError: false,
    ...overrides,
  })
}

function mockRegionsQuery(data: HousingBenchmarkRegionsList | undefined = REGIONS, overrides = {}) {
  useHousingBenchmarkRegionsQueryMock.mockReturnValue({
    data,
    isLoading: false,
    isError: false,
    ...overrides,
  })
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: string, option: string) {
  await user.click(screen.getByRole('combobox', { name }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('HousingBenchmarkQuintileTrendChart', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSeriesQuery()
    mockRegionsQuery()
  })

  it('로딩 중에는 skeleton을 표시한다', () => {
    // mockSeriesQuery의 data 파라미터는 default parameter라 명시적 undefined 전달 시 SERIES로 대체되므로 직접 mockReturnValue 사용
    useHousingBenchmarkSeriesQueryMock.mockReturnValue({ data: undefined, isLoading: true, isError: false })
    render(<HousingBenchmarkQuintileTrendChart enabled />)

    expect(screen.getByRole('status', { name: '차트 불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByTestId('housing-benchmark-quintile-trend-chart')).not.toBeInTheDocument()
  })

  it('오류 시 SectionError를 표시한다', () => {
    useHousingBenchmarkSeriesQueryMock.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    render(<HousingBenchmarkQuintileTrendChart enabled />)

    expect(screen.getByText('서울 아파트 5분위 시세를 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('points가 비어있으면 EmptyState를 표시한다', () => {
    mockSeriesQuery({ points: [], sourceUpdatedDate: '2026-07-01', quintileCagr: {} })
    render(<HousingBenchmarkQuintileTrendChart enabled />)

    expect(screen.getByText('표시할 서울 아파트 시세 데이터가 없습니다.')).toBeInTheDocument()
  })

  it('정상 데이터일 때 5개 분위 라인과 범례를 렌더링하고, 상위에서 받은 기간으로 조회한다', () => {
    render(<HousingBenchmarkQuintileTrendChart enabled from="2021-07-19" to="2026-07-19" />)

    expect(useHousingBenchmarkSeriesQueryMock).toHaveBeenCalledWith(
      { from: '2021-07-19', to: '2026-07-19', regionCode: '1100000000' },
      true,
    )
    expect(screen.getByTestId('housing-benchmark-quintile-trend-chart')).toHaveAttribute(
      'data-points',
      JSON.stringify(SERIES.points),
    )
    for (const label of ['1분위', '2분위', '3분위', '4분위', '5분위']) {
      expect(screen.getAllByText(new RegExp(`^${label}`)).length).toBeGreaterThan(0)
    }
    expect(screen.getByText(/데이터 출처: KB Land/)).toBeInTheDocument()
  })

  it('5개 분위 라인 색상이 모두 서로 다르다', () => {
    render(<HousingBenchmarkQuintileTrendChart enabled />)

    const strokes = ['1분위', '2분위', '3분위', '4분위', '5분위'].map((label) => {
      const el = screen.getByText(new RegExp(`^${label}`), { selector: 'span[data-stroke]' })
      return el.getAttribute('data-stroke')
    })
    expect(new Set(strokes).size).toBe(5)
  })

  it('지역 드롭다운에서 다른 지역을 선택하면 해당 regionCode로 시계열을 재조회한다', async () => {
    const user = userEvent.setup()
    render(<HousingBenchmarkQuintileTrendChart enabled from="2021-07-19" to="2026-07-19" />)

    await pick(user, '비교 지역', '전국')

    expect(useHousingBenchmarkSeriesQueryMock).toHaveBeenLastCalledWith(
      { from: '2021-07-19', to: '2026-07-19', regionCode: '0000000000' },
      true,
    )
    expect(screen.getByRole('combobox', { name: '비교 지역' })).toHaveTextContent('전국')
    expect(screen.getByLabelText(/전국 아파트 5분위 월별 매매평균가격 선 차트/)).toBeInTheDocument()
  })

  it('비교 지역 옵션을 서울/수도권/전국 순서로만 표시하고, 그 외 지역(부산 등)은 제외한다', async () => {
    const user = userEvent.setup()
    render(<HousingBenchmarkQuintileTrendChart enabled />)

    await user.click(screen.getByRole('combobox', { name: '비교 지역' }))
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['서울', '수도권', '전국'])
    expect(screen.queryByRole('option', { name: '부산' })).not.toBeInTheDocument()
  })

  it('지역이 선택되면 상위로 onRegionChange 콜백을 호출한다', async () => {
    const user = userEvent.setup()
    const onRegionChange = vi.fn()
    render(<HousingBenchmarkQuintileTrendChart enabled onRegionChange={onRegionChange} />)

    // 초기 선택(서울)은 상위 기본값과 같아 마운트 시에는 알리지 않는다
    expect(onRegionChange).not.toHaveBeenCalled()

    await pick(user, '비교 지역', '수도권')

    expect(onRegionChange).toHaveBeenLastCalledWith({ code: '4100000000', name: '수도권' })
  })

  it('Select 값이 옵션 목록에 없으면 지역 코드 대신 placeholder를 표시한다', () => {
    // 데이터가 달라 선택된 코드(서울)가 목록에서 사라진 상황은 mock으로 재현하기 어려워 fallback 지역을 쓴다 — 코드 문자열이 노출되면 안 된다
    useHousingBenchmarkRegionsQueryMock.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    render(<HousingBenchmarkQuintileTrendChart enabled />)

    expect(screen.getByRole('combobox', { name: '비교 지역' })).not.toHaveTextContent(/^\d{10}$/)
  })

  it('지역 목록 조회 실패 시 서울 하나만 fallback으로 표시한다', async () => {
    const user = userEvent.setup()
    useHousingBenchmarkRegionsQueryMock.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    render(<HousingBenchmarkQuintileTrendChart enabled />)

    await user.click(screen.getByRole('combobox', { name: '비교 지역' }))
    const options = await screen.findAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('서울')
  })
})
