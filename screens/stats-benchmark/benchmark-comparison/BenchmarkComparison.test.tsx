import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { QueryClient } from '@tanstack/react-query'
import { $api } from '@shared/api/client'
import { SERVER_RESTART_MESSAGE } from '@shared/api/errors'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { type MetaBundle } from '@domains/meta/model/types'
import { testLabelOf, testMeta } from '@domains/meta/__fixtures__/testMeta'
import type { BenchmarkDefinition, BenchmarkComparisonResult as BenchmarkComparisonData } from '@domains/stats/model/types'
import { BenchmarkComparison } from './BenchmarkComparison'

vi.mock('@screens/stats-benchmark/housing-quintile-trend/HousingQuintileTrend', () => ({
  HousingQuintileTrend: ({ enabled, period }: { enabled: boolean; period?: { range?: string } }) => (
    <div data-testid="housing-extras-stub" data-enabled={String(enabled)} data-range={period?.range} />
  ),
}))

const API_QUALITY_NOTICE =
  '전략 운용 기록 기반 근사치입니다. 투자 성과는 USD, 아파트 매매가격지수는 KRW 현지 통화 기준이며 환율은 반영하지 않습니다. 벤치마크 시점은 KB Land 주간 조사일(매주 월요일) 기준이며, 투자 최대 낙폭도 그 주간 시점으로 계산합니다.'

const MOCK_REGIONS = [
  { code: '1100000000', name: '서울' },
  { code: '11680', name: '강남구' },
]

vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  LineChart: ({ children, data }: { children: ReactNode; data: unknown[] }) => (
    <div data-testid="housing-benchmark-chart" data-points={JSON.stringify(data)}>{children}</div>
  ),
  Line: ({ dataKey, name }: { dataKey: string; name: string }) => (
    <span>{name}: {dataKey}</span>
  ),
  XAxis: ({ tickFormatter }: { tickFormatter?: (value: string) => string }) => <span data-testid="x-axis">{tickFormatter?.('2026-07-01')}</span>,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}))

const HOUSING_BENCHMARK: BenchmarkDefinition = {
  assetType: 'HOUSING',
  regionCode: '1100000000',
  regionName: '서울',
  symbol: null,
  label: '서울 아파트 매매가격지수',
  sourceUpdatedDate: '2026-07-01',
}

const COMPARISON: BenchmarkComparisonData = {
  scope: 'PORTFOLIO',
  strategy: null,
  benchmark: HOUSING_BENCHMARK,
  summary: {
    investmentCumulativeReturn: 0.842,
    benchmarkCumulativeReturn: 0.517,
    excessReturn: 0.325,
    investmentAnnualizedReturn: 0.127,
    benchmarkAnnualizedReturn: 0.088,
    investmentMaxDrawdown: -0.184,
    benchmarkMaxDrawdown: -0.032,
  },
  points: [
    {
      baseDate: '2021-07-01',
      investmentIndex: 100,
      benchmarkIndex: 100,
      investmentPeriodReturn: null,
      benchmarkPeriodReturn: null,
    },
    {
      baseDate: '2026-07-01',
      investmentIndex: 184.2,
      benchmarkIndex: 151.7,
      investmentPeriodReturn: 0.031,
      benchmarkPeriodReturn: -0.004,
    },
  ],
  quality: {
    investmentCurrency: 'USD',
    benchmarkCurrency: 'KRW',
    notice: API_QUALITY_NOTICE,
  },
  emptyReason: null,
}

const STRATEGY_COMPARISON: BenchmarkComparisonData = {
  ...COMPARISON,
  scope: 'STRATEGY',
  strategy: {
    id: 'strategy-1',
    type: 'INFINITE',
    ticker: 'SOXL',
  },
}

const GANGNAM_STRATEGY_COMPARISON: BenchmarkComparisonData = {
  ...STRATEGY_COMPARISON,
  benchmark: {
    ...HOUSING_BENCHMARK,
    regionCode: '11680',
    regionName: '강남구',
    label: '강남구 아파트 매매가격지수',
  },
}

const QLD_STRATEGY_COMPARISON: BenchmarkComparisonData = {
  ...STRATEGY_COMPARISON,
  benchmark: {
    assetType: 'ETF',
    regionCode: null,
    regionName: null,
    symbol: 'QLD',
    label: 'QLD',
    sourceUpdatedDate: '2026-07-01',
  },
  quality: {
    investmentCurrency: 'USD',
    benchmarkCurrency: 'USD',
    notice: '전략 운용 기록 기반 근사치입니다. 투자와 ETF 벤치마크 모두 USD 기준이며 환율 변수가 없습니다.',
  },
}

const STRATEGIES = [
  {
    id: 'strategy-1', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE',
    ticker: 'SOXL', cycleAutoStart: false, cycleReinvestPercent: 100, isReverseMode: false,
  },
  {
    id: 'strategy-2', accountId: 'account-1', type: 'VR', status: 'ACTIVE',
    ticker: 'TQQQ', cycleAutoStart: false, cycleReinvestPercent: 100, isReverseMode: false,
  },
]

const ACCOUNTS = [
  { id: 'account-1', nickname: '메인계좌', accountNoMasked: '****0001', broker: 'TOSS' as const },
]

// 서버 응답 상태 — 테스트가 값을 바꾸면 mockApi 핸들러가 읽는다(mockApi는 한 테스트에 한 번만 부르므로 핸들러는 이 객체를 본다).
// PENDING은 응답이 오지 않는 상태(로딩), apiError는 실패
const PENDING = Symbol('pending')
type Reply<T> = T | Promise<T> | typeof PENDING | 'error'
const net: {
  benchmark: (query: URLSearchParams) => Reply<BenchmarkComparisonData>
  strategies: Reply<unknown[]>
  accounts: Reply<unknown[]>
  etfSeries: (query: URLSearchParams) => Reply<unknown>
  indexSeries: (query: URLSearchParams) => Reply<unknown>
  currencies: string[]
} = { benchmark: () => COMPARISON, strategies: STRATEGIES, accounts: ACCOUNTS, etfSeries: () => PENDING, indexSeries: () => PENDING, currencies: ['USD'] }

function resetNet() {
  net.benchmark = (query) => (query.get('scope') === 'STRATEGY' ? STRATEGY_COMPARISON : COMPARISON)
  net.strategies = STRATEGIES
  net.accounts = ACCOUNTS
  net.etfSeries = () => PENDING
  net.indexSeries = () => PENDING
  net.currencies = ['USD']
}

function respond<T>(reply: Reply<T>) {
  if (reply === PENDING) return new Promise<never>(() => {})
  return reply === 'error' ? apiError(500) : reply
}

function mockQuery(data: BenchmarkComparisonData = COMPARISON) {
  net.benchmark = () => data
}

let requests: ApiRequest[] = []
const benchmarkRequests = () => requests.filter((r) => r.method === 'GET' && r.path === '/api/stats/housing-benchmark')
const lastBenchmarkQuery = () => Object.fromEntries(benchmarkRequests().at(-1)?.query ?? [])
// 화면이 마지막으로 보낸 벤치마크 비교 요청의 쿼리(옛 "훅이 마지막으로 받은 인자"). 응답·렌더 뒤에 나가므로 기다린다
const expectBenchmark = (expected: Record<string, string>) => waitFor(() => expect(lastBenchmarkQuery()).toEqual(expected))
const expectBenchmarkContaining = (expected: Record<string, string>) => waitFor(() => expect(lastBenchmarkQuery()).toMatchObject(expected))

// 지역 목록·'없음' 선택 시의 시계열은 $api 경로 키 캐시로 채운다(동기 렌더 유지). 시계열 키는 화면이 보내야 하는 요청 파라미터와 같아야 적중한다 —
// 어긋나면 요청이 나가 mockApi가 등록되지 않은 요청으로 실패시킨다
const REGIONS_KEY = $api.queryOptions('get', '/api/stats/housing-benchmark/regions').queryKey
const indexSeriesKey = (query: { range: 'LAST_1_YEAR'; regionCode: string }) =>
  $api.queryOptions('get', '/api/stats/housing-benchmark/index-series', { params: { query } }).queryKey
const etfSeriesKey = (query: { range: 'LAST_3_MONTHS'; symbol: 'SPY' }) =>
  $api.queryOptions('get', '/api/stats/housing-benchmark/etf-series', { params: { query } }).queryKey

// 메타는 testMeta(benchmarkEtf SPY 기본, strategyTypes 비어 있어 전략 유형은 코드 그대로 표시) — ETF 설정만 테스트가 바꾼다
function render(
  ui: ReactElement,
  seed?: (queryClient: QueryClient) => void,
  { regions = true, benchmarkEtf }: { regions?: boolean; benchmarkEtf?: MetaBundle['benchmarkEtf'] } = {},
) {
  const queryClient = createQueryClient()
  if (regions) queryClient.setQueryData(REGIONS_KEY, { regions: MOCK_REGIONS })
  seed?.(queryClient)
  return renderApp(ui, { queryClient, meta: benchmarkEtf && { benchmarkEtf } })
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: string, option: string) {
  await user.click(screen.getByRole('combobox', { name }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('BenchmarkComparison', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.replaceState(null, '', '/stats/benchmark') // 필터가 주소에 남아 다음 테스트로 새지 않게
    resetNet()
    // 캐시에 채우지 않은 요청은 응답이 오지 않는 상태로 둔다(옛 mock의 "데이터 없음·로딩 끝" 대신 pending)
    const pending = () => new Promise<never>(() => {})
    ;({ requests } = mockApi({
      'GET /api/stats/housing-benchmark/regions': pending,
      'GET /api/stats/housing-benchmark/index-series': (req) => respond(net.indexSeries(req.query)) as never,
      'GET /api/stats/housing-benchmark/etf-series': (req) => respond(net.etfSeries(req.query)) as never,
      'GET /api/stats/housing-benchmark': (req) => respond(net.benchmark(req.query)) as never,
      'GET /api/trading-cycles': () => respond(net.strategies === PENDING || net.strategies === 'error' ? net.strategies : { items: net.strategies }) as never,
      'GET /api/accounts': () => respond(net.accounts === PENDING || net.accounts === 'error' ? net.accounts : { items: net.accounts }) as never,
      'GET /api/stats/summary': () => ({ availableCurrencies: net.currencies }) as never,
    }))
  })

  it('기본 렌더링은 ETF 탭·3개월 기간이 활성화된다', async () => {
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    // 전략 드롭다운이 두 자산 탭 모두 항상 노출되므로 진입 즉시 전략 목록(보관 제외)을 불러온다
    await waitFor(() => expect(requests.find((r) => r.path === '/api/trading-cycles')?.query.has('includeArchived')).toBe(false))
    expect(screen.getByRole('combobox', { name: '전략' })).toHaveTextContent('전체')
    await expectBenchmark({
      scope: 'PORTFOLIO',
      currency: 'USD',
      benchmarkType: 'ETF',
      symbol: 'SPY',
      range: 'LAST_3_MONTHS',
    })
    expect(screen.getByRole('button', { name: 'ETF' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '3개월' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('아파트 탭에서 포트폴리오·서울·1년 비교와 서버 지수 및 장기 요약을 표시한다', async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    await user.click(screen.getByRole('button', { name: '아파트' }))

    await expectBenchmark({
      scope: 'PORTFOLIO',
      currency: 'USD',
      benchmarkType: 'HOUSING',
      regionCode: '1100000000',
      range: 'LAST_1_YEAR',
    })
    expect(screen.getByRole('combobox', { name: '전략' })).toHaveTextContent('전체')
    expect(screen.getByRole('button', { name: '1년' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('combobox', { name: '벤치마크 자산' })).toHaveTextContent('서울')

    expect(screen.getByText('+32.5%p')).toBeInTheDocument()
    expect(screen.getByText('+84.2%')).toBeInTheDocument()
    expect(screen.getByText('+51.7%')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: '장기 성과 지표 비교' })).toBeInTheDocument()
    expect(screen.getByText('전체 포트폴리오 (USD): investmentIndex')).toBeInTheDocument()
    expect(screen.getByText('서울 아파트 매매가격지수 (KRW): benchmarkIndex')).toBeInTheDocument()
    expect(screen.getByTestId('housing-benchmark-chart')).toHaveAttribute(
      'data-points',
      JSON.stringify(COMPARISON.points),
    )
  })

  it('전략 범위와 전략·지역·기간 필터를 요청에 반영한다', async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await user.click(screen.getByRole('button', { name: '아파트' }))

    const strategySelect = screen.getByRole('combobox', { name: '전략' })
    expect(strategySelect).toHaveTextContent('전체')

    await pick(user, '전략', '[메인계좌] INFINITE · SOXL')
    expect(strategySelect).toHaveTextContent('[메인계좌] INFINITE · SOXL')
    await expectBenchmarkContaining({
      scope: 'STRATEGY', strategyId: 'strategy-1',
    })

    await pick(user, '전략', '[메인계좌] VR · TQQQ')
    await pick(user, '벤치마크 자산', '강남구')
    await user.click(screen.getByRole('button', { name: '1년' }))

    await expectBenchmark({
      scope: 'STRATEGY',
      strategyId: 'strategy-2',
      benchmarkType: 'HOUSING',
      regionCode: '11680',
      range: 'LAST_1_YEAR',
    })

    await user.click(screen.getByRole('button', { name: '전체' }))
    await expectBenchmark({
      scope: 'STRATEGY',
      strategyId: 'strategy-2',
      benchmarkType: 'HOUSING',
      regionCode: '11680',
      range: 'ALL',
    })
  })

  it('ETF 탭에서 ETF 옵션을 선택하면 훅에 benchmarkType·symbol을 반영해 요청한다', async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    await pick(user, '벤치마크 자산', 'QLD')

    await expectBenchmark({
      scope: 'PORTFOLIO',
      currency: 'USD',
      benchmarkType: 'ETF',
      symbol: 'QLD',
      range: 'LAST_3_MONTHS',
    })
  })

  it('meta의 ETF 기본값과 목록으로 벤치마크 자산을 렌더링한다', async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />, undefined, {
      benchmarkEtf: { allowedValues: ['QQQ', 'IBIT'], defaultValue: 'IBIT' },
    })

    await expectBenchmark({
      scope: 'PORTFOLIO',
      currency: 'USD',
      benchmarkType: 'ETF',
      symbol: 'IBIT',
      range: 'LAST_3_MONTHS',
    })
    expect(screen.getByRole('combobox', { name: '벤치마크 자산' })).toHaveTextContent('IBIT')
    await user.click(screen.getByRole('combobox', { name: '벤치마크 자산' }))
    await screen.findAllByRole('option')
    expect(screen.queryByRole('option', { name: /SPY/ })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    await pick(user, '벤치마크 자산', 'QQQ')
    await expectBenchmarkContaining({
      benchmarkType: 'ETF',
      symbol: 'QQQ',
    })
  })

  it('meta가 갱신돼(router.refresh) 새 ETF 기본값이 오면 아직 직접 선택하지 않은 선택값을 갱신한다', () => {
    // 레이아웃이 새 meta로 MetaProvider를 다시 그리는 상황 — 같은 트리 모양으로 감싸 컴포넌트 상태를 유지한 채 meta만 바꾼다
    const withEtf = (benchmarkEtf: MetaBundle['benchmarkEtf']) => (
      <MetaProvider meta={{ ...testMeta, benchmarkEtf }}>
        <BenchmarkComparison enabled defaultTo="2026-07-17" />
      </MetaProvider>
    )
    const { rerender } = render(withEtf(testMeta.benchmarkEtf))
    expect(screen.getByRole('combobox', { name: '벤치마크 자산' })).toHaveTextContent('SPY')

    rerender(withEtf({ allowedValues: ['SPY', 'QQQ', 'QLD', 'IBIT', 'ETHA'], defaultValue: 'QQQ' }))

    expect(screen.getByRole('combobox', { name: '벤치마크 자산' })).toHaveTextContent('QQQ')
  })

  // api가 심볼을 먼저 더하고 ui 생성 타입이 아직 모르는 경우라 타입을 우회한다
  it('ui가 모르는 ETF 심볼도 티커만으로 옵션에 표시한다', async () => {
    const voo = 'VOO' as never
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />, undefined, {
      benchmarkEtf: { allowedValues: [voo], defaultValue: voo },
    })

    await userEvent.setup().click(screen.getByRole('combobox', { name: '벤치마크 자산' }))
    expect(await screen.findByRole('option', { name: 'VOO' })).toBeInTheDocument()
    await expectBenchmarkContaining({
      benchmarkType: 'ETF',
      symbol: 'VOO',
    })
  })

  it("전략 드롭다운에서 '전체'/'없음'/개별 전략을 전환하면 scope와 canQuery가 함께 바뀐다", async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await user.click(screen.getByRole('button', { name: '아파트' }))

    const strategySelect = screen.getByRole('combobox', { name: '전략' })
    expect(strategySelect).toHaveTextContent('전체')
    await expectBenchmarkContaining({ scope: 'PORTFOLIO' })

    await pick(user, '전략', '없음 (벤치마크만 보기)')
    expect(screen.queryByText('전체 포트폴리오 (USD): investmentIndex')).not.toBeInTheDocument()

    await pick(user, '전략', '[메인계좌] INFINITE · SOXL')
    await expectBenchmarkContaining({ scope: 'STRATEGY', strategyId: 'strategy-1' })
  })

  it("전략 드롭다운에서 '없음'을 선택하면 비교 대신 선택 지역의 매매가격지수만 표시한다", async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />, (queryClient) => {
      queryClient.setQueryData(indexSeriesKey({ range: 'LAST_1_YEAR', regionCode: '1100000000' }), {
        points: [
          { baseDate: '2026-01-05', indexValue: 100.5 },
          { baseDate: '2026-07-06', indexValue: 108.2 },
        ],
        sourceUpdatedDate: '2026-07-06',
      })
    })
    await user.click(screen.getByRole('button', { name: '아파트' }))

    await pick(user, '전략', '없음 (벤치마크만 보기)')

    expect(screen.getByText('서울 아파트 매매가격지수')).toBeInTheDocument()
    expect(screen.getByText('매매가격지수: indexValue')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: '장기 성과 지표 비교' })).not.toBeInTheDocument()
    // 아파트 5분위 원본 시세 섹션(HousingQuintileTrend)은 '없음' 선택과 무관하게 항상 렌더된다
    expect(screen.getByTestId('housing-extras-stub')).toHaveAttribute('data-enabled', 'true')
    expect(screen.getByTestId('housing-extras-stub')).toHaveAttribute('data-range', 'LAST_1_YEAR')
  })

  it('ETF 탭(기본 탭)에서는 HousingQuintileTrend를 렌더하지 않는다', () => {
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    expect(screen.queryByTestId('housing-extras-stub')).not.toBeInTheDocument()
  })

  it("전략 드롭다운에서 '없음'에서 다시 '전체'로 되돌리면 비교 화면이 복원된다", async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await user.click(screen.getByRole('button', { name: '아파트' }))

    await pick(user, '전략', '없음 (벤치마크만 보기)')
    expect(screen.queryByText('전체 포트폴리오 (USD): investmentIndex')).not.toBeInTheDocument()

    await pick(user, '전략', '전체')

    await expectBenchmarkContaining({ scope: 'PORTFOLIO' })
    expect(screen.getByText('전체 포트폴리오 (USD): investmentIndex')).toBeInTheDocument()
  })

  it('아파트 탭은 ETF 안내 박스 대신 통화·환율 기준 notice만 표시한다', async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await user.click(screen.getByRole('button', { name: '아파트' }))

    expect(screen.queryByText('서울 3분위 안내')).not.toBeInTheDocument()
    expect(await screen.findByText(API_QUALITY_NOTICE)).toBeInTheDocument()
  })

  it('scope 변경 중에는 필터만 즉시 바꾸고 응답 라벨은 이전 스냅샷을 유지한 뒤 함께 갱신한다', async () => {
    const user = userEvent.setup()
    // 전략 범위 응답은 테스트가 풀어 줄 때까지 오지 않는다 — 그동안 hook의 placeholderData가 이전(포트폴리오) 응답을 보여 준다
    let release!: (data: BenchmarkComparisonData) => void
    const strategyReply = new Promise<BenchmarkComparisonData>((resolve) => { release = resolve })
    net.benchmark = (query) => (query.get('scope') === 'STRATEGY' ? strategyReply : COMPARISON)
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await user.click(screen.getByRole('button', { name: '아파트' }))
    await screen.findByText('전체 포트폴리오 (USD): investmentIndex')

    const strategySelect = screen.getByRole('combobox', { name: '전략' })
    await pick(user, '전략', '[메인계좌] INFINITE · SOXL')
    await pick(user, '벤치마크 자산', '강남구')

    expect(strategySelect).toHaveTextContent('[메인계좌] INFINITE · SOXL')
    expect(screen.getByRole('combobox', { name: '벤치마크 자산' })).toHaveTextContent('강남구')
    expect(screen.getByRole('status', { name: '갱신 중' })).toBeInTheDocument()
    expect(screen.getByText('+32.5%p')).toBeInTheDocument()
    expect(screen.getByText('전체 포트폴리오 · USD')).toBeInTheDocument()
    expect(screen.getByText('전체 포트폴리오 (USD): investmentIndex')).toBeInTheDocument()
    expect(screen.getByText('서울 아파트 매매가격지수 (KRW): benchmarkIndex')).toBeInTheDocument()

    release(GANGNAM_STRATEGY_COMPARISON)
    await screen.findByText('INFINITE · SOXL · USD')
    expect(screen.getByText('INFINITE · SOXL · USD')).toBeInTheDocument()
    expect(screen.getByText('INFINITE · SOXL (USD): investmentIndex')).toBeInTheDocument()
    expect(screen.getByText('강남구 아파트 매매가격지수 (KRW): benchmarkIndex')).toBeInTheDocument()
    expect(screen.queryByText('전체 포트폴리오 · USD')).not.toBeInTheDocument()
  })

  it('자산 탭을 바꾸면 새 응답이 올 때까지 이전 자산의 비교 결과를 보이지 않는다', async () => {
    const user = userEvent.setup()
    const QLD_PORTFOLIO = { ...QLD_STRATEGY_COMPARISON, scope: 'PORTFOLIO' as const, strategy: null }
    net.benchmark = (query) => (query.get('benchmarkType') === 'ETF' ? QLD_PORTFOLIO : (PENDING as never))
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    expect(await screen.findByText('QLD (USD): benchmarkIndex')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '아파트' }))

    // 아파트 응답이 오기 전 — ETF 결과를 아파트 탭 아래에 남기지 않고 로딩으로 둔다
    expect(await screen.findByRole('status', { name: '벤치마크 비교 불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByText('QLD (USD): benchmarkIndex')).not.toBeInTheDocument()
  })

  it('아파트에서 ETF로 돌아와도 아파트 비교 결과를 ETF 탭에 보이지 않는다', async () => {
    const user = userEvent.setup()
    net.benchmark = (query) => (query.get('benchmarkType') === 'HOUSING' ? COMPARISON : (PENDING as never))
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await user.click(screen.getByRole('button', { name: '아파트' }))
    expect(await screen.findByText('서울 아파트 매매가격지수 (KRW): benchmarkIndex')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'ETF' }))

    expect(await screen.findByRole('status', { name: '벤치마크 비교 불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByText('서울 아파트 매매가격지수 (KRW): benchmarkIndex')).not.toBeInTheDocument()
  })

  it("ETF 탭에서 '없음'을 고르면 안내 박스에 직전 비교 응답의 통화 안내를 쓰지 않는다", async () => {
    const user = userEvent.setup()
    const COMPARISON_NOTICE = '비교 응답에서 온 안내 문구'
    mockQuery({
      ...QLD_STRATEGY_COMPARISON,
      scope: 'PORTFOLIO',
      strategy: null,
      benchmark: { ...QLD_STRATEGY_COMPARISON.benchmark, symbol: 'SPY', label: 'SPY' },
      quality: { ...QLD_STRATEGY_COMPARISON.quality, notice: COMPARISON_NOTICE },
    })
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    expect(await screen.findByText(COMPARISON_NOTICE)).toBeInTheDocument()

    await pick(user, '전략', '없음 (벤치마크만 보기)')

    expect(screen.queryByText(COMPARISON_NOTICE)).not.toBeInTheDocument()
    expect(screen.getByText('SPY 안내')).toBeInTheDocument()
  })

  it('ETF 벤치마크 응답은 USD 통화 표기와 ETF 안내 문구를 표시한다', async () => {
    const user = userEvent.setup()
    mockQuery(QLD_STRATEGY_COMPARISON)
    // 안내 박스는 지금 고른 심볼을 따른다 — 응답 심볼(QLD)과 맞추려고 QLD를 기본값으로 둔다
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />, undefined, {
      benchmarkEtf: { allowedValues: ['SPY', 'QLD'], defaultValue: 'QLD' },
    })
    await user.click(screen.getByRole('button', { name: 'ETF' }))

    // 서버 label은 티커만이고 정식 명칭은 보이지 않는다
    expect(await screen.findByText('QLD · USD')).toBeInTheDocument()
    expect(screen.getByText('QLD 안내')).toBeInTheDocument()
    expect(screen.getByText('나스닥100 일일 수익률의 2배를 추종하는 레버리지 ETF입니다.')).toBeInTheDocument()
    expect(screen.getByText(/Alpaca Market Data/)).toBeInTheDocument()
    expect(screen.queryByText(/1 USD =/)).not.toBeInTheDocument()
    expect(screen.getByText('QLD (USD)')).toBeInTheDocument()
    expect(screen.queryByText('QLD (KRW)')).not.toBeInTheDocument()
    expect(screen.queryByText(/ProShares/)).not.toBeInTheDocument()
  })

  it('투자 쪽 요약·범례 통화는 서버 quality.investmentCurrency를 따른다', async () => {
    mockQuery({ ...QLD_STRATEGY_COMPARISON, quality: { ...QLD_STRATEGY_COMPARISON.quality, investmentCurrency: 'KRW' } })
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    expect(await screen.findByText('INFINITE · SOXL · KRW')).toBeInTheDocument()
    expect(screen.getByText('INFINITE · SOXL (KRW): investmentIndex')).toBeInTheDocument()
    expect(screen.queryByText('INFINITE · SOXL (USD): investmentIndex')).not.toBeInTheDocument()
  })

  it("ETF 탭 전략 드롭다운에서 '전체'/'없음'/개별 전략을 전환하면 scope와 canQuery가 함께 바뀐다", async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    const strategySelect = screen.getByRole('combobox', { name: '전략' })
    expect(strategySelect).toHaveTextContent('전체')
    await expectBenchmarkContaining({ scope: 'PORTFOLIO', benchmarkType: 'ETF' })

    await pick(user, '전략', '없음 (벤치마크만 보기)')
    expect(screen.queryByText('전체 포트폴리오 (USD): investmentIndex')).not.toBeInTheDocument()

    await pick(user, '전략', '[메인계좌] INFINITE · SOXL')
    await expectBenchmarkContaining({ scope: 'STRATEGY', strategyId: 'strategy-1', benchmarkType: 'ETF' })

    // 포트폴리오 응답은 캐시에 있어 다시 요청하지 않는다 — 화면이 포트폴리오 비교로 돌아왔는지로 본다
    await pick(user, '전략', '전체')
    expect(await screen.findByText('전체 포트폴리오 (USD): investmentIndex')).toBeInTheDocument()
  })

  it("ETF 탭에서 '없음'을 선택하면 비교 대신 선택 심볼의 가격 추이만 표시한다", async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />, (queryClient) => {
      queryClient.setQueryData(etfSeriesKey({ range: 'LAST_3_MONTHS', symbol: 'SPY' }), {
        points: [
          { tradeDate: '2026-01-05', close: 400.5 },
          { tradeDate: '2026-07-06', close: 440.2 },
        ],
      })
    })

    await pick(user, '전략', '없음 (벤치마크만 보기)')

    expect(screen.getByText('SPY 가격 추이')).toBeInTheDocument()
    expect(screen.getByText('종가: close')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: '장기 성과 지표 비교' })).not.toBeInTheDocument()
    // ETF 탭 위험 안내 박스는 '없음' 선택과 무관하게 항상 유지된다
    expect(screen.getByText('SPY 안내')).toBeInTheDocument()
  })

  it('전략 목록 로딩 중에는 드롭다운에 안내 옵션을 표시한다', async () => {
    net.strategies = PENDING
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    await userEvent.setup().click(screen.getByRole('combobox', { name: '전략' }))
    expect(await screen.findByRole('option', { name: '전략 목록 불러오는 중' })).toBeInTheDocument()
  })

  it('전략 목록 조회 실패 시 드롭다운에 안내 옵션을 표시한다', async () => {
    net.strategies = 'error'
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    await userEvent.setup().click(screen.getByRole('combobox', { name: '전략' }))
    expect(await screen.findByRole('option', { name: '전략 목록 조회 실패' })).toBeInTheDocument()
  })

  it('전략 목록 갱신이 실패해도 stale 데이터가 있으면 선택·비교를 계속할 수 있다', async () => {
    const user = userEvent.setup()
    net.strategies = 'error'
    mockQuery(STRATEGY_COMPARISON)
    // 캐시에 오래된 목록이 있으면 마운트 때 다시 받다가 실패한다 — 데이터는 그대로 두고 error만 켜진다
    const { queryClient } = render(<BenchmarkComparison enabled defaultTo="2026-07-17" />, (client) => {
      client.setQueryData($api.queryOptions('get', '/api/trading-cycles').queryKey, { items: STRATEGIES } as never, { updatedAt: 0 })
    })
    await waitFor(() => expect(queryClient.getQueryState($api.queryOptions('get', '/api/trading-cycles').queryKey)?.error).not.toBeNull())

    await pick(user, '전략', '[메인계좌] INFINITE · SOXL')

    expect(screen.getByRole('combobox', { name: '전략' })).toHaveTextContent('[메인계좌] INFINITE · SOXL')
    expect(screen.getByTestId('housing-benchmark-chart')).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: '전략 목록 조회 실패' })).not.toBeInTheDocument()
  })

  it('실제 빈 전략 목록이면 드롭다운에 안내 옵션을 표시한다', async () => {
    net.strategies = []
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    await userEvent.setup().click(screen.getByRole('combobox', { name: '전략' }))
    expect(await screen.findByRole('option', { name: '등록된 전략이 없습니다' })).toBeInTheDocument()
  })

  it('계좌 목록이 아직 로딩 중이면 모의계좌 필터링 전에는 전략 목록을 확정하지 않는다', async () => {
    net.accounts = PENDING
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    await userEvent.setup().click(screen.getByRole('combobox', { name: '전략' }))
    expect(await screen.findByRole('option', { name: '전략 목록 불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /INFINITE|VR/ })).not.toBeInTheDocument()
  })

  it('계좌 목록 조회가 실패하면 전략 목록도 오류로 표시한다', async () => {
    net.accounts = 'error'
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    await userEvent.setup().click(screen.getByRole('combobox', { name: '전략' }))
    expect(await screen.findByRole('option', { name: '전략 목록 조회 실패' })).toBeInTheDocument()
  })

  it('전략 선택 드롭다운 옵션 라벨 앞에 계좌 닉네임을 표시한다', async () => {
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    await userEvent.setup().click(screen.getByRole('combobox', { name: '전략' }))
    expect(await screen.findByRole('option', { name: '[메인계좌] INFINITE · SOXL' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '[메인계좌] VR · TQQQ' })).toBeInTheDocument()
  })

  it('지역 목록이 아직 없으면 아파트 자산 Select에 지역 코드 대신 안내 placeholder를 표시한다', async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />, undefined, { regions: false })
    await user.click(screen.getByRole('button', { name: '아파트' }))

    const trigger = screen.getByRole('combobox', { name: '벤치마크 자산' })
    expect(trigger).toHaveTextContent('지역 목록 불러오는 중')
    expect(trigger).not.toHaveTextContent('1100000000')
  })

  it('모의계좌 소속 전략은 전략 드롭다운에서 제외한다', async () => {
    net.accounts = [
      ...ACCOUNTS,
      { id: 'account-2', nickname: '연습계좌', accountNoMasked: '****0002', broker: 'MOCK' as const },
    ]
    net.strategies = [
      ...STRATEGIES,
      {
        id: 'strategy-3', accountId: 'account-2', type: 'INFINITE', status: 'ACTIVE',
        ticker: 'MAGX', cycleAutoStart: false, cycleReinvestPercent: 100, isReverseMode: false,
      },
    ]
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    const user = userEvent.setup()
    await user.click(screen.getByRole('combobox', { name: '전략' }))
    expect(screen.queryByRole('option', { name: /MAGX/ })).not.toBeInTheDocument()
    // 전체/없음 옵션 2개 + 모의계좌 제외 전략 2개
    expect(await screen.findAllByRole('option')).toHaveLength(4)
  })

  it('선택된 전략이 목록에서 사라지면 전체로 되돌아간다', async () => {
    const user = userEvent.setup()
    const { queryClient } = render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await pick(user, '전략', '[메인계좌] INFINITE · SOXL')
    await expectBenchmarkContaining({ scope: 'STRATEGY', strategyId: 'strategy-1' })
    await screen.findByText('INFINITE · SOXL (USD): investmentIndex')

    // 전략이 삭제되어 목록에서 사라진 상황을 재조회 결과로 재현한다
    await act(async () => {
      queryClient.setQueryData($api.queryOptions('get', '/api/trading-cycles').queryKey, { items: [STRATEGIES[1]] } as never)
    })

    // 셀렉트 표시값은 목록에 없는 값이면 폴백해 보일 수 있으므로(우연히 'ALL'과 같을 수 있음) 신뢰하지 않고
    // 실제 파생 상태(비교 응답이 전체 포트폴리오로 돌아왔는지)로 복구 여부를 검증한다
    expect(await screen.findByText('전체 포트폴리오 (USD): investmentIndex')).toBeInTheDocument()
    expect(screen.queryByText('INFINITE · SOXL (USD): investmentIndex')).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '전략' })).toHaveTextContent('전체')
  })

  it('빈 사유는 메타 라벨과 다음 행동 안내로 보인다', async () => {
    mockQuery({ ...COMPARISON, summary: null, points: [], emptyReason: 'NO_INVESTMENT_DATA' })
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    expect(await screen.findByText(`${testLabelOf('benchmarkEmptyReasons', 'NO_INVESTMENT_DATA')}. 기간을 넓히거나 전략을 '없음'으로 바꾸면 벤치마크 시세만 볼 수 있습니다.`)).toBeInTheDocument()
  })

  it('비교 섹션 조회가 실패하면 오류를 표시한다', async () => {
    net.benchmark = () => 'error'
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    expect(await screen.findByRole('alert')).toHaveTextContent('벤치마크 비교를 불러오지 못했습니다.')
    expect(screen.queryByText('종료 사이클 손익')).not.toBeInTheDocument()
  })

  it('최초 로딩 중 차트 높이를 보존하는 상태를 표시한다', () => {
    net.benchmark = () => PENDING
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    expect(screen.getByLabelText('벤치마크 비교 불러오는 중')).toBeInTheDocument()
    expect(screen.getByTestId('housing-benchmark-chart-skeleton')).toHaveClass('min-h-[240px]')
  })

  it('전체 포트폴리오는 고른 합산 통화로 요청하고 통화가 2개 이상이면 통화 선택을 보여준다', async () => {
    net.currencies = ['KRW', 'USD']
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    const group = await screen.findByRole('group', { name: '통화' })
    await userEvent.setup().click(within(group).getByRole('button', { name: 'KRW' }))
    await expectBenchmarkContaining({ scope: 'PORTFOLIO', currency: 'KRW' })
  })

  it("'없음'에서 자산을 바꾸면 새 시세가 올 때까지 이전 자산의 차트와 수익률을 보이지 않는다", async () => {
    const user = userEvent.setup()
    net.etfSeries = (query) => (query.get('symbol') === 'SPY'
      ? { points: [{ tradeDate: '2026-07-06', close: 440.2 }], periodReturn: -0.05 }
      : PENDING)
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await pick(user, '전략', '없음 (벤치마크만 보기)')
    expect(await screen.findByText('-5.0% (기간)')).toBeInTheDocument()

    await pick(user, '벤치마크 자산', 'QQQ')

    expect(screen.getByText('QQQ 가격 추이')).toBeInTheDocument()
    expect(screen.queryByText('-5.0% (기간)')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { name: '차트 불러오는 중' })).toBeInTheDocument()
  })

  it("'없음'에서 지역을 바꾸면 새 지수가 올 때까지 이전 지역의 차트와 수익률을 보이지 않는다", async () => {
    const user = userEvent.setup()
    net.indexSeries = (query) => (query.get('regionCode') === '1100000000'
      ? { points: [{ baseDate: '2026-07-06', indexValue: 108.2 }], periodReturn: 0.02 }
      : PENDING)
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await user.click(screen.getByRole('button', { name: '아파트' }))
    await pick(user, '전략', '없음 (벤치마크만 보기)')
    expect(await screen.findByText('+2.0% (기간)')).toBeInTheDocument()

    await pick(user, '벤치마크 자산', '강남구')

    expect(screen.getByText('강남구 아파트 매매가격지수')).toBeInTheDocument()
    expect(screen.queryByText('+2.0% (기간)')).not.toBeInTheDocument()
  })

  it('직접 입력의 시작일이 종료일보다 늦으면 요청하지 않고 이유를 보이며, 고치면 요청한다', async () => {
    const user = userEvent.setup()
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await user.click(screen.getByRole('button', { name: '직접 입력' }))
    await expectBenchmarkContaining({ from: '2026-04-17', to: '2026-07-17' })
    const sent = benchmarkRequests().length

    const from = screen.getByLabelText('시작일')
    fireEvent.change(from, { target: { value: '2027-05-01' } })

    expect(from).toHaveValue('2027-05-01')
    expect(from).toHaveAccessibleDescription('시작일은 종료일보다 늦을 수 없습니다.')
    expect(from).toBeInvalid()
    expect(benchmarkRequests()).toHaveLength(sent)

    fireEvent.change(from, { target: { value: '2026-05-01' } })

    await expectBenchmarkContaining({ from: '2026-05-01', to: '2026-07-17' })
    expect(from).toBeValid()
  })

  it('비교 조회가 서버 재시작으로 실패하면 재시작 안내를 보인다', async () => {
    net.benchmark = () => apiError(503) as never
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    expect(await screen.findByRole('alert')).toHaveTextContent(SERVER_RESTART_MESSAGE)
  })

  it('비교 기간이 1년을 넘으면 차트 날짜축에 연도를 붙인다', async () => {
    mockQuery({ ...QLD_STRATEGY_COMPARISON, points: COMPARISON.points })
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    expect(await screen.findByTestId('x-axis')).toHaveTextContent('26.07')
  })

  it('고른 자산·전략·기간을 주소에 남겨 다시 열어도 유지하고, 탭마다 따로 기억한다', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)
    await pick(user, '벤치마크 자산', 'QLD')
    await user.click(screen.getByRole('button', { name: '1년' }))
    await user.click(screen.getByRole('button', { name: '아파트' }))
    await pick(user, '벤치마크 자산', '강남구')
    await pick(user, '전략', '[메인계좌] VR · TQQQ')
    unmount()

    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    await expectBenchmark({
      scope: 'STRATEGY', strategyId: 'strategy-2', benchmarkType: 'HOUSING', regionCode: '11680', range: 'LAST_1_YEAR',
    })
    await user.click(screen.getByRole('button', { name: 'ETF' }))
    await expectBenchmark({ scope: 'PORTFOLIO', currency: 'USD', benchmarkType: 'ETF', symbol: 'QLD', range: 'LAST_1_YEAR' })
  })

  it('주소의 지역이 목록에 없으면 기본 지역으로 조회한다', async () => {
    window.history.replaceState(null, '', '?asset=HOUSING&region=gone')
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />)

    expect(screen.getByRole('combobox', { name: '벤치마크 자산' })).toHaveTextContent('서울')
    await expectBenchmarkContaining({ regionCode: '1100000000' })
  })

  it('주소로 연 지역의 이름을 아직 모르면 다른 지역 이름을 붙이지 않는다', async () => {
    window.history.replaceState(null, '', '?asset=HOUSING&region=11680&aptStrategy=NONE')
    render(<BenchmarkComparison enabled defaultTo="2026-07-17" />, undefined, { regions: false })

    expect(screen.getByRole('heading', { name: '아파트 매매가격지수' })).toBeInTheDocument()
  })
})
