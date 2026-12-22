import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { assetCategoriesReply } from '@domains/finance/model/fixtures'
import { AssetOverview } from './AssetOverview'
import type { AssetMonthlySummary } from '@domains/finance/model/types'

const SYSTEM_INVESTMENT_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000403'
const SYSTEM_SAVINGS_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000401'
const SYSTEM_LOAN_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000404'
const SYSTEM_REAL_ESTATE_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000402'

// 서버 MonthlySummary — categoryBreakdown은 L1 4개를 0 포함 고정 순서로, assetClassBreakdown은 금액이 있는 자산군만 준다.
function monthSummary(
  month: string,
  { invest = 0, savings = 0, loan = 0, realEstate = 0, assetClasses = [] }: {
    invest?: number
    savings?: number
    loan?: number
    realEstate?: number
    assetClasses?: AssetMonthlySummary['assetClassBreakdown']
  },
): AssetMonthlySummary {
  const totalAssets = invest + savings + realEstate
  const largest = [...assetClasses].sort((a, b) => b.amount - a.amount)[0] ?? null
  return {
    month,
    netWorth: totalAssets - loan,
    totalAssets,
    totalLiabilities: loan,
    largestAssetClass: largest,
    recordCount: [invest, savings, loan, realEstate].filter((amount) => amount > 0).length,
    categoryBreakdown: [
      { categoryId: SYSTEM_INVESTMENT_CATEGORY_ID, amount: invest },
      { categoryId: SYSTEM_SAVINGS_CATEGORY_ID, amount: savings },
      { categoryId: SYSTEM_LOAN_CATEGORY_ID, amount: loan },
      { categoryId: SYSTEM_REAL_ESTATE_CATEGORY_ID, amount: realEstate },
    ],
    assetClassBreakdown: assetClasses,
  }
}

type SummaryReply = Parameters<typeof mockApi>[0]['GET /api/finance/asset-snapshots/summary']

function mockSummary(current: AssetMonthlySummary | null, previous: AssetMonthlySummary | null = null, summary?: SummaryReply) {
  return mockApi({
    'GET /api/finance/categories': assetCategoriesReply(),
    'GET /api/finance/asset-snapshots/summary': summary ?? { month: current?.month ?? null, availableMonths: [], current, previous },
  })
}

const onMonthChange = vi.fn()
const TODAY = '2026-08-15'
const noop = vi.fn()

function renderOverview(props: Partial<React.ComponentProps<typeof AssetOverview>> = {}) {
  return renderApp(<AssetOverview month="2026-08" summaryMonth="2026-08" onMonthChange={onMonthChange} today={TODAY} onCategorySelect={noop} {...props} />)
}

describe('AssetOverview', () => {
  beforeEach(() => {
    onMonthChange.mockClear()
  })

  it('summaryMonth로 서버 요약을 조회한다 — 사용자가 월을 안 골랐으면 월 없이(최근 기록 월) 페이지와 같은 키로', async () => {
    const { requests } = mockSummary(monthSummary('2026-08', { invest: 1_000_000 }))
    const { unmount } = renderOverview({ summaryMonth: '2026-08' })
    await screen.findAllByText('1,000,000원')
    expect(requests.filter((r) => r.path.endsWith('/summary')).map((r) => r.query.get('month'))).toEqual(['2026-08'])
    unmount()
    requests.length = 0

    renderOverview({ summaryMonth: undefined })
    await screen.findAllByText('1,000,000원')
    const summaryRequests = requests.filter((r) => r.path.endsWith('/summary'))
    expect(summaryRequests).toHaveLength(1)
    expect(summaryRequests[0].query.has('month')).toBe(false)
  })

  it('로딩 중에는 로딩 문구를 표시한다', () => {
    mockSummary(null, null, () => new Promise<never>(() => {}))
    renderOverview()
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
  })

  it('조회 실패 시 에러 섹션을 표시한다', async () => {
    mockSummary(null, null, apiError(500))
    renderOverview()
    expect(await screen.findByText('자산 요약을 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('재조회가 실패해도 이미 받은 요약은 오류로 덮지 않는다', async () => {
    let calls = 0
    mockSummary(null, null, () => {
      calls += 1
      return calls === 1
        ? { month: '2026-08', availableMonths: ['2026-08'], current: monthSummary('2026-08', { invest: 1_000_000 }), previous: null }
        : apiError(500)
    })
    const { queryClient } = renderOverview()
    await screen.findByText('투자')

    await queryClient.refetchQueries({ queryKey: ['get', '/api/finance/asset-snapshots/summary'] })

    await waitFor(() => expect(queryClient.getQueryCache().findAll({ queryKey: ['get', '/api/finance/asset-snapshots/summary'] })[0]?.state.status).toBe('error'))
    expect(screen.queryByText('자산 요약을 불러오지 못했습니다.')).not.toBeInTheDocument()
    expect(screen.getByText('투자')).toBeInTheDocument()
  })

  it('선택한 월에 기록이 없으면 크래시 없이 안내 문구를 표시한다(자유 선택이라 데이터 없는 달도 고를 수 있다)', async () => {
    mockSummary(monthSummary('2026-01', {}))
    renderOverview({ month: '2026-01', summaryMonth: '2026-01' })
    expect(await screen.findByText('표시할 자산 기록이 없습니다.')).toBeInTheDocument()
  })

  it('기록이 전혀 없어도(current null) 월 선택기와 안내 문구를 렌더링한다', async () => {
    mockSummary(null)
    renderOverview()
    expect(await screen.findByText('표시할 자산 기록이 없습니다.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /기준 연월/ })).toBeInTheDocument()
  })

  it('KPI 카드에 순자산·총자산·총부채·가장 큰 자산군을 포맷팅해 표시한다', async () => {
    mockSummary(monthSummary('2026-08', {
      invest: 3_000_000,
      savings: 1_000_000,
      loan: 500_000,
      assetClasses: [{ assetClass: 'CASH', amount: 1_000_000 }, { assetClass: 'EQUITY', amount: 3_000_000 }],
    }))
    renderOverview()

    expect(await screen.findByText('3,500,000원')).toBeInTheDocument()
    expect(screen.getByText('4,000,000원')).toBeInTheDocument()
    // 총부채 (카테고리별 현황의 '대출' 행에도 같은 금액이 나타나므로 개수만 확인)
    expect(screen.getAllByText('500,000원').length).toBeGreaterThan(0)
    // 가장 큰 자산군 = 주식(EQUITY) — 자산군별 현황 행에도 같은 라벨이 나타난다
    expect(screen.getAllByText('주식').length).toBeGreaterThan(0)
  })

  it('카테고리별 현황은 데이터가 없는 카테고리를 포함해 4개 모두 한글 라벨로 표시한다', async () => {
    mockSummary(monthSummary('2026-08', { invest: 1_000_000, assetClasses: [{ assetClass: 'EQUITY', amount: 1_000_000 }] }))
    renderOverview()

    expect(await screen.findByText('투자')).toBeInTheDocument()
    expect(screen.getByText('예적금')).toBeInTheDocument()
    expect(screen.getByText('대출')).toBeInTheDocument()
    expect(screen.getByText('부동산')).toBeInTheDocument()
  })

  it('전월 요약이 없으면 카테고리별 현황 각 행에 -를 표시한다', async () => {
    mockSummary(monthSummary('2026-08', { invest: 3_000_000, savings: 1_000_000 }))
    renderOverview()

    expect((await screen.findAllByText('-')).length).toBeGreaterThan(0)
  })

  it('전월 요약이 있으면 카테고리·자산군 행에 전월 대비 증감(부호 포함 금액)을 표시한다', async () => {
    mockSummary(
      monthSummary('2026-08', { invest: 3_000_000, assetClasses: [{ assetClass: 'EQUITY', amount: 3_000_000 }] }),
      monthSummary('2026-07', { invest: 2_000_000, assetClasses: [{ assetClass: 'EQUITY', amount: 2_000_000 }] }),
    )
    renderOverview()

    // 투자 카테고리·EQUITY 자산군 둘 다 +1,000,000원
    await waitFor(() => expect(screen.getAllByText('+1,000,000원').length).toBe(2))
  })

  it('대출은 지난달보다 늘면(음수 아닌 델타) 손실 색상으로 표시한다', async () => {
    mockSummary(monthSummary('2026-08', { loan: 1_500_000 }), monthSummary('2026-07', { loan: 1_000_000 }))
    renderOverview()

    const loanDelta = await screen.findByText('+500,000원')
    expect(loanDelta).toHaveClass('text-neg')
    expect(loanDelta).not.toHaveClass('text-pos')
  })

  it('지난달과 금액이 같으면(델타 0) 증감을 이익 색상이 아닌 중립 색상으로 표시한다', async () => {
    mockSummary(monthSummary('2026-08', { invest: 1_000_000 }), monthSummary('2026-07', { invest: 1_000_000 }))
    renderOverview()

    // 증감 0은 금액 0과 같은 글자("0원")라 투자 행 안에서 찾는다
    const investRow = await screen.findByRole('button', { name: /투자.*내역 보기/ })
    const zeroDelta = within(investRow).getByText('0원')
    expect(zeroDelta).toHaveClass('text-muted-foreground')
    expect(zeroDelta).not.toHaveClass('text-pos')
    for (const kpiDelta of screen.getAllByText(/^전월대비/)) {
      expect(kpiDelta).toHaveClass('text-muted-foreground')
    }
  })

  it('자산군별 현황에 기록이 없으면(대출만 있는 경우) 안내 문구를 표시한다', async () => {
    mockSummary(monthSummary('2026-08', { loan: 500_000 }))
    renderOverview()

    expect(await screen.findByText('선택한 달의 자산군 기록이 없습니다.')).toBeInTheDocument()
  })

  it('월 선택기 트리거에 현재 선택된 연도·월이 표시된다', async () => {
    mockSummary(monthSummary('2026-08', { invest: 1_000_000 }))
    renderOverview()

    await screen.findByText('투자')
    expect(screen.getByRole('button', { name: /기준 연월/ })).toHaveTextContent('2026년 8월')
  })

  it('선택된 카테고리 행은 aria-pressed로 표시한다', async () => {
    mockSummary(monthSummary('2026-08', { invest: 1_000_000 }))
    renderOverview({ selectedCategoryId: SYSTEM_INVESTMENT_CATEGORY_ID })

    expect(await screen.findByRole('button', { name: /투자.*내역 보기/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /예적금.*내역 보기/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('카테고리별 현황 행을 클릭하면 그 카테고리 id로 onCategorySelect를 호출한다', async () => {
    const onCategorySelect = vi.fn()
    mockSummary(monthSummary('2026-08', { invest: 1_000_000 }))
    renderOverview({ onCategorySelect })

    await userEvent.click(await screen.findByRole('button', { name: /투자.*내역 보기/ }))

    expect(onCategorySelect).toHaveBeenCalledWith(SYSTEM_INVESTMENT_CATEGORY_ID)
  })

  it('고정 L1 뒤에 붙은 사용자 루트는 이름으로 누를 수 있고, 삭제된 루트는 대체 이름으로 합계에만 남는다', async () => {
    const summary = monthSummary('2026-08', { invest: 1_000_000 })
    summary.categoryBreakdown.push({ categoryId: 'user-root', amount: 300_000 }, { categoryId: 'deleted-root', amount: 200_000 })
    mockApi({
      'GET /api/finance/categories': assetCategoriesReply([{ id: 'user-root', type: 'ASSET', name: '가상자산', sortOrder: 10, system: false, children: [] }]),
      'GET /api/finance/asset-snapshots/summary': { month: '2026-08', availableMonths: [], current: summary, previous: null },
    })
    const onCategorySelect = vi.fn()
    renderOverview({ onCategorySelect })

    await userEvent.click(await screen.findByRole('button', { name: /가상자산.*내역 보기/ }))
    expect(onCategorySelect).toHaveBeenCalledWith('user-root')
    expect(screen.getByText('삭제된 카테고리')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /삭제된 카테고리/ })).not.toBeInTheDocument()
  })
})
