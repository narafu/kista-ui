import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { assetCategoriesReply } from '@domains/finance/model/fixtures'
import AssetTrendInner from './AssetTrendInner'

const SYSTEM_INVESTMENT_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000403'

// 서버 추이 점 — 순자산·총자산·L1 카테고리별(4개)·자산군별(6개, 0 포함)을 모두 갖는다.
const POINT = {
  month: '2026-08',
  netWorth: 1_000_000,
  totalAssets: 1_000_000,
  byCategory: [{ categoryId: SYSTEM_INVESTMENT_CATEGORY_ID, amount: 1_000_000 }],
  byAssetClass: [{ assetClass: 'EQUITY' as const, amount: 1_000_000 }],
}

type TrendReply = Parameters<typeof mockApi>[0]['GET /api/finance/asset-snapshots/trend']

function setup(trend: TrendReply) {
  return mockApi({
    'GET /api/finance/categories': assetCategoriesReply(),
    'GET /api/finance/asset-snapshots/trend': trend,
  })
}

describe('AssetTrendInner', () => {
  it('로딩 중에는 스켈레톤을 표시한다', () => {
    setup(() => new Promise<never>(() => {}))
    renderApp(<AssetTrendInner />)
    expect(screen.getByTestId('asset-trend-skeleton')).toBeInTheDocument()
  })

  it('조회 실패 시 에러 섹션을 표시한다', async () => {
    setup(apiError(500))
    renderApp(<AssetTrendInner />)
    expect(await screen.findByText('자산 추이를 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('기록이 없으면 표시할 추이 데이터가 없다는 문구를 보여준다', async () => {
    setup({ points: [] })
    renderApp(<AssetTrendInner />)
    expect(await screen.findByText('표시할 추이 데이터가 없습니다.')).toBeInTheDocument()
  })

  it('기록이 있으면 빈 상태 문구 대신 3개의 모드 버튼을 보여준다', async () => {
    setup({ points: [POINT] })
    renderApp(<AssetTrendInner />)

    expect(await screen.findByRole('button', { name: '순자산' })).toBeInTheDocument()
    expect(screen.queryByText('표시할 추이 데이터가 없습니다.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '카테고리별' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '자산군별' })).toBeInTheDocument()
  })

  it('기본 모드(순자산)는 활성 상태이고 보조 선택자를 표시하지 않는다', async () => {
    setup({ points: [POINT] })
    renderApp(<AssetTrendInner />)

    expect(await screen.findByRole('button', { name: '순자산' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('카테고리별 모드를 선택하면 보조 카테고리 선택자가 나타난다', async () => {
    const user = userEvent.setup()
    setup({ points: [POINT] })
    renderApp(<AssetTrendInner />)

    await user.click(await screen.findByRole('button', { name: '카테고리별' }))

    expect(screen.getByRole('button', { name: '카테고리별' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('combobox', { name: '카테고리' })).toBeInTheDocument()
  })

  it('자산군별 모드를 선택하면 보조 자산군 선택자가 나타난다', async () => {
    const user = userEvent.setup()
    setup({ points: [POINT] })
    renderApp(<AssetTrendInner />)

    await user.click(await screen.findByRole('button', { name: '자산군별' }))

    expect(screen.getByRole('button', { name: '자산군별' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('combobox', { name: '자산군' })).toBeInTheDocument()
  })

  it('카테고리별 모드의 보조 선택자는 기본값이 전체다', async () => {
    const user = userEvent.setup()
    setup({ points: [POINT] })
    renderApp(<AssetTrendInner />)

    await user.click(await screen.findByRole('button', { name: '카테고리별' }))

    expect(screen.getByRole('combobox', { name: '카테고리' })).toHaveTextContent('전체')
  })

  it('순자산 모드로 되돌아가면 보조 선택자가 다시 사라진다', async () => {
    const user = userEvent.setup()
    setup({ points: [POINT] })
    renderApp(<AssetTrendInner />)

    await user.click(await screen.findByRole('button', { name: '카테고리별' }))
    expect(screen.getByRole('combobox')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '순자산' }))
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('카테고리 선택지는 응답의 루트 순서를 따라 고정 L1 뒤의 사용자 루트·삭제된 루트까지 담는다', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /api/finance/categories': assetCategoriesReply([{ id: 'user-root', type: 'ASSET', name: '가상자산', sortOrder: 10, system: false, children: [] }]),
      'GET /api/finance/asset-snapshots/trend': {
        points: [{ ...POINT, byCategory: [...POINT.byCategory, { categoryId: 'user-root', amount: 300_000 }, { categoryId: 'deleted-root', amount: 100_000 }] }],
      },
    })
    renderApp(<AssetTrendInner />)

    await user.click(await screen.findByRole('button', { name: '카테고리별' }))
    await user.click(screen.getByRole('combobox', { name: '카테고리' }))

    const options = (await screen.findAllByRole('option')).map((option) => option.textContent)
    expect(options).toEqual(['전체', '투자', '예적금', '대출', '부동산', '가상자산', '삭제된 카테고리'])
  })
})
