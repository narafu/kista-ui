import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { assetCategoryLabel } from '@testing/financeFixtures'
import AssetTrendInner from './AssetTrendInner'

const { useAssetTrendQueryMock } = vi.hoisted(() => ({
  useAssetTrendQueryMock: vi.fn(),
}))

vi.mock('@entities/finance', async () => {
  const actual = await vi.importActual<typeof import('@entities/finance')>('@entities/finance')
  return {
    ...actual,
    useAssetTrendQuery: useAssetTrendQueryMock,
    useAssetCategoryLabel: () => assetCategoryLabel,
  }
})

vi.mock('@entities/meta', () => ({
  useMeta: () => ({
    meta: { assetClasses: [{ code: 'EQUITY', label: '미국주식' }], markets: [] },
    labelOf: (_category: string, code: string) => code,
  }),
}))

const SYSTEM_INVESTMENT_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000403'

// 서버 추이 점 — 순자산·총자산·L1 카테고리별(4개)·자산군별(6개, 0 포함)을 모두 갖는다.
const POINT = {
  month: '2026-08',
  netWorth: 1_000_000,
  totalAssets: 1_000_000,
  byCategory: [{ categoryId: SYSTEM_INVESTMENT_CATEGORY_ID, amount: 1_000_000 }],
  byAssetClass: [{ assetClass: 'EQUITY', amount: 1_000_000 }],
}

describe('AssetTrendInner', () => {
  beforeEach(() => {
    useAssetTrendQueryMock.mockClear()
  })

  it('기간·기준 월로 서버 추이를 조회한다(전체는 그대로 넘겨 쿼리 옵션이 months를 생략한다)', () => {
    useAssetTrendQueryMock.mockReturnValue({ data: { points: [] }, isLoading: false, isError: false })
    render(<AssetTrendInner month="2026-08" range="all" />)
    expect(useAssetTrendQueryMock).toHaveBeenCalledWith('all', '2026-08')
  })

  it('로딩 중에는 스켈레톤을 표시한다', () => {
    useAssetTrendQueryMock.mockReturnValue({ data: undefined, isLoading: true, isError: false })
    render(<AssetTrendInner />)
    expect(screen.getByTestId('asset-trend-skeleton')).toBeInTheDocument()
  })

  it('조회 실패 시 에러 섹션을 표시한다', () => {
    useAssetTrendQueryMock.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    render(<AssetTrendInner />)
    expect(screen.getByText('자산 추이를 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('기록이 없으면 표시할 추이 데이터가 없다는 문구를 보여준다', () => {
    useAssetTrendQueryMock.mockReturnValue({ data: { points: [] }, isLoading: false, isError: false })
    render(<AssetTrendInner />)
    expect(screen.getByText('표시할 추이 데이터가 없습니다.')).toBeInTheDocument()
  })

  it('기록이 있으면 빈 상태 문구 대신 3개의 모드 버튼을 보여준다', () => {
    useAssetTrendQueryMock.mockReturnValue({ data: { points: [POINT] }, isLoading: false, isError: false })
    render(<AssetTrendInner />)

    expect(screen.queryByText('표시할 추이 데이터가 없습니다.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '순자산' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '카테고리별' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '자산군별' })).toBeInTheDocument()
  })

  it('기본 모드(순자산)는 활성 상태이고 보조 선택자를 표시하지 않는다', () => {
    useAssetTrendQueryMock.mockReturnValue({ data: { points: [POINT] }, isLoading: false, isError: false })
    render(<AssetTrendInner />)

    expect(screen.getByRole('button', { name: '순자산' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('카테고리별 모드를 선택하면 보조 카테고리 선택자가 나타난다', async () => {
    const user = userEvent.setup()
    useAssetTrendQueryMock.mockReturnValue({ data: { points: [POINT] }, isLoading: false, isError: false })
    render(<AssetTrendInner />)

    await user.click(screen.getByRole('button', { name: '카테고리별' }))

    expect(screen.getByRole('button', { name: '카테고리별' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('combobox', { name: '카테고리' })).toBeInTheDocument()
  })

  it('자산군별 모드를 선택하면 보조 자산군 선택자가 나타난다', async () => {
    const user = userEvent.setup()
    useAssetTrendQueryMock.mockReturnValue({ data: { points: [POINT] }, isLoading: false, isError: false })
    render(<AssetTrendInner />)

    await user.click(screen.getByRole('button', { name: '자산군별' }))

    expect(screen.getByRole('button', { name: '자산군별' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('combobox', { name: '자산군' })).toBeInTheDocument()
  })

  it('카테고리별 모드의 보조 선택자는 기본값이 전체다', async () => {
    const user = userEvent.setup()
    useAssetTrendQueryMock.mockReturnValue({ data: { points: [POINT] }, isLoading: false, isError: false })
    render(<AssetTrendInner />)

    await user.click(screen.getByRole('button', { name: '카테고리별' }))

    expect(screen.getByRole('combobox', { name: '카테고리' })).toHaveTextContent('전체')
  })

  it('순자산 모드로 되돌아가면 보조 선택자가 다시 사라진다', async () => {
    const user = userEvent.setup()
    useAssetTrendQueryMock.mockReturnValue({ data: { points: [POINT] }, isLoading: false, isError: false })
    render(<AssetTrendInner />)

    await user.click(screen.getByRole('button', { name: '카테고리별' }))
    expect(screen.getByRole('combobox')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '순자산' }))
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
})
