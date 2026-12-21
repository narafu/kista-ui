import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { assetCategoriesReply } from '@domains/finance/model/fixtures'
import AssetCompositionInner from './AssetCompositionInner'
import type { AssetCompositionColumn } from '@domains/finance/model/types'

const SYSTEM_INVESTMENT_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000403'

// basis별 응답을 따로 준다 — 서버가 카테고리(대출 포함)·자산군(대출 제외) 구성비를 나눠 계산한다.
function setup({ category = [], assetClass = [], composition, categories = assetCategoriesReply() }: {
  category?: AssetCompositionColumn[]
  assetClass?: AssetCompositionColumn[]
  composition?: Parameters<typeof mockApi>[0]['GET /api/finance/asset-snapshots/composition']
  categories?: ReturnType<typeof assetCategoriesReply>
} = {}) {
  return mockApi({
    'GET /api/finance/categories': categories,
    'GET /api/finance/asset-snapshots/composition':
      composition ?? ((req) => ({ columns: req.query.get('basis') === 'CATEGORY' ? category : assetClass })),
  })
}

function column(entries: { item: string; amount: number }[]): AssetCompositionColumn {
  const total = entries.reduce((sum, entry) => sum + entry.amount, 0)
  return {
    month: '2026-07',
    total,
    entries: entries.map((entry) => ({ ...entry, percent: total ? Math.round((entry.amount / total) * 10000) / 100 : 0 })),
  }
}

describe('AssetCompositionInner', () => {
  it('카테고리·자산군 basis로 기간·기준 월을 넘겨 조회한다', async () => {
    const { requests } = setup()
    renderApp(<AssetCompositionInner month="2026-07" range={24} />)

    await screen.findAllByText('표시할 구성비 데이터가 없습니다.')
    const queries = requests
      .filter((r) => r.path === '/api/finance/asset-snapshots/composition')
      .map((r) => Object.fromEntries(r.query))
    expect(queries).toEqual(expect.arrayContaining([
      { basis: 'CATEGORY', months: '24', endMonth: '2026-07' },
      { basis: 'ASSET_CLASS', months: '24', endMonth: '2026-07' },
    ]))
  })

  it('로딩 중에는 스켈레톤을 표시한다', () => {
    setup({ composition: () => new Promise<never>(() => {}) })
    renderApp(<AssetCompositionInner />)
    expect(screen.getByTestId('asset-composition-skeleton')).toBeInTheDocument()
  })

  it('조회 실패 시 에러 섹션을 표시한다', async () => {
    setup({ composition: apiError(500) })
    renderApp(<AssetCompositionInner />)
    expect(await screen.findByText('구성비 데이터를 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('자산 기록이 없으면 두 차트 모두 빈 상태 문구를 표시한다', async () => {
    setup()
    renderApp(<AssetCompositionInner />)
    expect(await screen.findAllByText('표시할 구성비 데이터가 없습니다.')).toHaveLength(2)
    expect(screen.getByText('카테고리별 구성비')).toBeInTheDocument()
    expect(screen.getByText('자산군별 구성비')).toBeInTheDocument()
  })

  it('카테고리 구성비는 L1 카테고리 4개를 항상 범례에 표시한다', async () => {
    setup({ category: [column([{ item: SYSTEM_INVESTMENT_CATEGORY_ID, amount: 1_000_000 }])] })
    renderApp(<AssetCompositionInner />)

    expect(await screen.findByText('투자')).toBeInTheDocument()
    expect(screen.getByText('예적금')).toBeInTheDocument()
    expect(screen.getByText('대출')).toBeInTheDocument()
    expect(screen.getByText('부동산')).toBeInTheDocument()
  })

  it('고정 L1 뒤에 붙은 사용자 루트·삭제된 루트도 범례에 그리고, 금액 없는 사용자 루트는 뺀다', async () => {
    const userRoot = { id: 'user-root', type: 'ASSET' as const, name: '가상자산', sortOrder: 10, system: false, children: [] }
    const idleRoot = { id: 'idle-root', type: 'ASSET' as const, name: '빈 루트', sortOrder: 11, system: false, children: [] }
    setup({
      categories: assetCategoriesReply([userRoot, idleRoot]),
      category: [column([
        { item: SYSTEM_INVESTMENT_CATEGORY_ID, amount: 1_000_000 },
        { item: 'user-root', amount: 500_000 },
        { item: 'idle-root', amount: 0 },
        { item: 'deleted-root', amount: 250_000 },
      ])],
    })
    renderApp(<AssetCompositionInner />)

    expect(await screen.findByText('가상자산')).toBeInTheDocument()
    expect(screen.getByText('삭제된 카테고리')).toBeInTheDocument()
    expect(screen.queryByText('빈 루트')).not.toBeInTheDocument()
    expect(screen.getByText('투자')).toBeInTheDocument()
  })

  it('자산군 구성비는 실제로 금액이 있는 자산군만 범례에 표시한다', async () => {
    setup({
      assetClass: [column([
        { item: 'CASH', amount: 500_000 },
        { item: 'EQUITY', amount: 1_000_000 },
        { item: 'COMMODITY', amount: 0 },
        { item: 'CRYPTO', amount: 0 },
      ])],
    })
    renderApp(<AssetCompositionInner />)

    expect(await screen.findByText('주식')).toBeInTheDocument()
    expect(screen.getByText('현금성')).toBeInTheDocument()
    expect(screen.queryByText('원자재')).not.toBeInTheDocument()
    expect(screen.queryByText('크립토')).not.toBeInTheDocument()
  })
})
