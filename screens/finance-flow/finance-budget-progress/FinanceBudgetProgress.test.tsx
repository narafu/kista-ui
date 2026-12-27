import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { FinanceBudgetProgress } from './FinanceBudgetProgress'
import type { Schema } from '@shared/lib/api-schema'
import type { BudgetProgressNode, FinanceBudget, FinanceCategory } from '@domains/finance/model/types'

function cat(id: string, name: string, children: FinanceCategory[] = []): FinanceCategory {
  return { id, type: 'EXPENSE', name, sortOrder: 0, system: false, children }
}
function budget(id: string, categoryId: string, amount: number): FinanceBudget {
  return { id, categoryId, applyStartDate: '2026-01-01', amount }
}
// 서버 BudgetProgressNode — 자체 예산 노드(isGroup false)와 하위 합 그룹 노드(isGroup true)를 서버가 트리로 준다.
function node(categoryId: string, categoryName: string, allocated: number, actual: number, children: BudgetProgressNode[] = [], depth = 0): BudgetProgressNode {
  return {
    categoryId,
    categoryName,
    depth,
    isGroup: false,
    budgetId: `b-${categoryId}`,
    allocated,
    actual,
    remaining: allocated - actual,
    usageRatio: allocated > 0 ? Math.round((actual / allocated) * 10000) / 10000 : 0,
    children,
  }
}
function group(categoryId: string, categoryName: string, children: BudgetProgressNode[], depth = 0): BudgetProgressNode {
  const allocated = children.reduce((sum, child) => sum + child.allocated, 0)
  const actual = children.reduce((sum, child) => sum + child.actual, 0)
  return { ...node(categoryId, categoryName, allocated, actual, children, depth), isGroup: true, budgetId: null }
}

type BudgetTotal = Schema<'BudgetProgressTotal'>
// 전체 합계를 보지 않는 테스트는 예산 0(합계 숨김)으로 둔다
const NO_TOTAL: BudgetTotal = { allocated: 0, actual: 0, remaining: 0, usageRatio: 0, unbudgeted: 0 }

function mockProgress(nodes: BudgetProgressNode[], unbudgeted: { categoryId: string; categoryName: string; amount: number }[] = [], handlers: ApiHandlers = {}, total = NO_TOTAL) {
  return mockApi({ 'GET /api/finance/transactions/budget-progress': { nodes, unbudgeted, total }, ...handlers })
}

const PERIOD = { month: '2026-08', mode: 'monthly' } as const

function renderWidget(props: {
  isLoading?: boolean
  isError?: boolean
  onCategorySelect?: (categoryId: string) => void
  isKnownCategory?: (categoryId: string) => boolean
}) {
  return renderApp(
    <FinanceBudgetProgress
      type="EXPENSE"
      period={PERIOD}
      isLoading={props.isLoading ?? false}
      isError={props.isError ?? false}
      onCategorySelect={props.onCategorySelect ?? vi.fn()}
      isKnownCategory={props.isKnownCategory ?? (() => true)}
    />,
  )
}

describe('FinanceBudgetProgress 조회·상태', () => {
  it('유형·기간으로 서버 예산 대비를 조회하고, 부모 준비 전엔 조회를 미루고 로딩을 그린다', async () => {
    const { requests } = mockProgress([])
    const { unmount } = renderWidget({ isLoading: true })
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
    // 부모가 준비하기 전엔 요청 자체가 나가지 않는다
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(requests).toHaveLength(0)
    unmount()

    renderWidget({})
    await screen.findByText('설정한 예산이 없습니다. 예산 관리에서 예산을 등록하세요.')
    expect(requests).toHaveLength(1)
    expect(requests[0].path).toBe('/api/finance/transactions/budget-progress')
    expect(Object.fromEntries(requests[0].query)).toEqual({ type: 'EXPENSE', mode: 'MONTHLY', month: '2026-08' })
  })

  it('조회 실패 시 에러 섹션을 표시한다', async () => {
    mockApi({ 'GET /api/finance/transactions/budget-progress': apiError(500) })
    renderWidget({})
    expect(await screen.findByText('예산 대비 실적을 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('예산 노드가 없으면 빈 상태 안내를 표시한다', async () => {
    mockProgress([])
    renderWidget({})
    expect(await screen.findByText('설정한 예산이 없습니다. 예산 관리에서 예산을 등록하세요.')).toBeInTheDocument()
  })
})

describe('FinanceBudgetProgress 전체 합계', () => {
  it('서버 총계를 제목 옆에 그대로 보여주고, 예산 미설정 금액이 포함됐음을 밝힌다', async () => {
    // 행의 합(50/100)과 다른 총계를 줘 화면이 직접 더하지 않는지 본다
    mockProgress([node('food', '식비', 100, 50)], [], {}, { allocated: 1000, actual: 800, remaining: 200, usageRatio: 0.8, unbudgeted: 300 })
    renderWidget({})
    const total = await screen.findByRole('group', { name: '전체 합계' })
    expect(total).toHaveTextContent('800원 / 1,000원')
    expect(total).toHaveTextContent('80% ·잔여 200원')
    expect(total).toHaveTextContent('예산 미설정 300원 포함')
  })

  it('예산이 없으면 비교할 대상이 없어 합계를 두지 않는다', async () => {
    mockProgress([], [{ categoryId: 'food', categoryName: '식비', amount: 30 }], {}, { ...NO_TOTAL, actual: 30, remaining: -30, unbudgeted: 30 })
    renderWidget({})
    await screen.findByText('예산 미설정')
    expect(screen.queryByRole('group', { name: '전체 합계' })).not.toBeInTheDocument()
  })

  it('예산 미설정 금액이 없으면 포함 문구를 뺀다', async () => {
    mockProgress([node('food', '식비', 100, 50)], [], {}, { allocated: 100, actual: 50, remaining: 50, usageRatio: 0.5, unbudgeted: 0 })
    renderWidget({})
    expect(await screen.findByRole('group', { name: '전체 합계' })).not.toHaveTextContent('포함')
  })
})

describe('FinanceBudgetProgress 중간 카테고리 소계', () => {
  it('자체 예산 없는 중간 카테고리를 Σ 소계 그룹 행으로 보여주고 하위를 중첩한다', async () => {
    mockProgress([
      group('food', '식비', [
        group('dining', '외식', [node('lunch', '점심', 200, 180, [], 2), node('dinner', '저녁', 150, 90, [], 2)], 1),
        node('grocery', '장보기', 200, 200, [], 1),
      ]),
    ])
    renderWidget({})

    // 식비: 하위 예산 합 (200+150+200) / 실적 (180+90+200)
    expect(await screen.findByText('470원 / 550원')).toBeInTheDocument()
    // 외식: 점심+저녁 합
    expect(screen.getByText('270원 / 350원')).toBeInTheDocument()
    // 그룹 행(식비·외식) 2개에만 Σ 표시 — 시각용 Σ는 aria-hidden, 스크린리더엔 "하위 합계"
    expect(screen.getAllByText('Σ')).toHaveLength(2)
    for (const sigma of screen.getAllByText('Σ')) expect(sigma).toHaveAttribute('aria-hidden')
    expect(screen.getAllByText('하위 합계')).toHaveLength(2)
    // 하위 leaf 예산 행은 Σ 없이
    expect(screen.getByText('180원 / 200원')).toBeInTheDocument()
    expect(screen.getByText('식비')).toBeInTheDocument()
    expect(screen.getByText('외식')).toBeInTheDocument()
  })

  it('중간 카테고리에 자체 예산이 있으면 Σ 없이 그 예산 숫자로 보여준다', async () => {
    mockProgress([node('food', '식비', 600, 190, [node('lunch', '점심', 200, 180, [], 1)])])
    renderWidget({})

    // 식비 자체 예산: 서브트리 실적 190 / 예산 600, Σ 접두 없음
    expect(await screen.findByText('190원 / 600원')).toBeInTheDocument()
    expect(screen.queryByText('Σ')).not.toBeInTheDocument()
    expect(screen.getByText('180원 / 200원')).toBeInTheDocument()
  })
})

describe('FinanceBudgetProgress 예산 초과 표현', () => {
  it('소비는 예산을 넘으면 경고색 "초과"로 표시한다', async () => {
    mockProgress([node('food', '식비', 100, 150)])
    renderWidget({})
    expect(await screen.findByText('초과 50원')).toHaveClass('text-destructive')
  })

  it('저축·수입은 목표를 넘기면 좋은 신호라 "초과 달성"으로 경고색 없이 표시한다', async () => {
    mockProgress([node('fund', '펀드', 100, 150)])
    renderApp(
      <FinanceBudgetProgress
        type="SAVING"
        period={PERIOD}
        isLoading={false}
        isError={false}
        onCategorySelect={vi.fn()}
        isKnownCategory={() => true}
      />,
    )
    const over = await screen.findByText('초과 달성 50원')
    expect(over).not.toHaveClass('text-destructive')
  })
})

describe('FinanceBudgetProgress 막대 색·0원 항목', () => {
  it('0원 항목은 접어 두고 "0원 항목 N개 더 보기"로 펼친다', async () => {
    const user = userEvent.setup()
    mockProgress([node('food', '식비', 100, 50), node('rent', '월세', 100, 0), node('gift', '선물', 50, 0)])
    renderWidget({})

    expect(await screen.findByText('식비')).toBeInTheDocument()
    expect(screen.queryByText('월세')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '0원 항목 2개 더 보기' }))
    expect(screen.getByText('월세')).toBeInTheDocument()
    expect(screen.getByText('선물')).toBeInTheDocument()
  })
})

describe('FinanceBudgetProgress 예산 미설정 빠른 등록', () => {
  beforeEach(() => {
    // jsdom의 history.back은 popstate를 보내지 않는다 — 브라우저처럼 다음 태스크에 보낸다(FormDialog가 popstate에서 닫힌다)
    vi.spyOn(window.history, 'back').mockImplementation(() => {
      setTimeout(() => window.dispatchEvent(new PopStateEvent('popstate', { state: null })))
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('예산 없이 실적만 있는 카테고리의 "예산 추가"는 그 카테고리가 채워진 대화상자를 열고, 제출하면 POST 후 닫힌다', async () => {
    const user = userEvent.setup()
    const food: FinanceCategory = cat('food', '식비')
    const { requests } = mockProgress([], [{ categoryId: 'food', categoryName: '식비', amount: 30_000 }], {
      'GET /api/finance/categories': { items: [food, cat('transit', '교통')] },
      'GET /api/finance/groups': { items: [] },
      'POST /api/finance/budgets': budget('b-new', 'food', 80_000),
    })
    renderWidget({})

    await user.click(await screen.findByRole('button', { name: '식비 예산 추가' }))
    const dialog = await screen.findByRole('dialog', { name: '예산 추가' })
    await waitFor(() => expect(within(dialog).getByLabelText('카테고리')).toHaveTextContent('식비'))
    expect(within(dialog).getByLabelText('월 예산')).toHaveValue('')

    await user.type(within(dialog).getByLabelText('월 예산'), '80000')
    await user.click(within(dialog).getByRole('button', { name: '추가' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const posts = requests.filter((r) => r.method === 'POST')
    expect(posts).toHaveLength(1)
    expect(posts[0].body).toMatchObject({ categoryId: 'food', amount: 80_000 })
    expect(toast.success).toHaveBeenCalledWith('예산을 추가했습니다')
  })
})

describe('FinanceBudgetProgress 행 클릭', () => {
  it('예산 행·예산 미설정 행을 누르면 그 카테고리 id로 onCategorySelect를 호출한다', async () => {
    const onCategorySelect = vi.fn()
    mockProgress(
      [group('house', '주거비', [node('fee', '관리비', 100, 50, [], 1), node('rent', '월세', 100, 0, [], 1)])],
      [{ categoryId: 'food', categoryName: '식비', amount: 30 }],
    )
    renderWidget({ onCategorySelect })

    fireEvent.click(await screen.findByRole('button', { name: /^주거비.*내역 보기$/ }))
    fireEvent.click(screen.getByRole('button', { name: /^관리비.*내역 보기$/ }))
    fireEvent.click(screen.getByRole('button', { name: '식비 내역 보기' }))

    expect(onCategorySelect.mock.calls).toEqual([['house'], ['fee'], ['food']])
  })
})

describe('FinanceBudgetProgress 삭제된 카테고리', () => {
  it('목록에 없는 카테고리의 예산·실적은 이름에 (삭제됨)을 붙여 합계에 남기고, 내역 보기·예산 추가는 두지 않는다', async () => {
    const onCategorySelect = vi.fn()
    mockProgress(
      [node('gone-budget', '외식', 100, 40)],
      [{ categoryId: 'food', categoryName: '식비', amount: 30 }, { categoryId: 'gone', categoryName: '간식', amount: 20 }],
      { 'GET /api/finance/budgets': { items: [] } },
    )
    renderWidget({ onCategorySelect, isKnownCategory: (id) => id === 'food' })

    expect(await screen.findByText('외식 (삭제됨)')).toBeInTheDocument()
    expect(screen.getByText('간식 (삭제됨)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /외식.*내역 보기/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /간식/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '식비 예산 추가' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '식비 내역 보기' })).toBeInTheDocument()
  })

  it('삭제 확인창은 행의 합계가 아니라 실제로 지울 예산의 기간·금액을 보인다', async () => {
    mockProgress([node('gone', '외식', 300, 40)], [], {
      'GET /api/finance/budgets': { items: [budget('b-old', 'gone', 100), { ...budget('b-gone', 'gone', 200), applyStartDate: '2026-07-01' }] },
    })
    renderWidget({ isKnownCategory: () => false })

    await userEvent.click(await screen.findByRole('button', { name: '외식 예산 삭제' }))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('외식 예산(2026년 7월부터, 200원)을 삭제합니다. 삭제한 예산은 복구할 수 없습니다.')
  })

  it('그룹 예산에는 삭제 버튼을 두지 않는다 — 다른 구성원이 쓰고 있는 카테고리일 수 있다', async () => {
    mockProgress([node('mine', '외식', 100, 40), node('shared', '간식', 100, 40)], [], {
      'GET /api/finance/budgets': { items: [budget('b-mine', 'mine', 100), { ...budget('b-shared', 'shared', 100), groupId: 'g1' }] },
    })
    renderWidget({ isKnownCategory: () => false })

    expect(await screen.findByRole('button', { name: '외식 예산 삭제' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '간식 예산 삭제' })).not.toBeInTheDocument()
  })

  it('개인 예산과 그룹 예산이 함께 남았으면 조회 기간에 걸치는 개인 예산을 지운다', async () => {
    mockProgress([node('gone', '외식', 300, 40)], [], {
      'GET /api/finance/budgets': { items: [
        budget('b-old', 'gone', 100),
        { ...budget('b-ended', 'gone', 500), applyStartDate: '2026-02-01', applyEndDate: '2026-06-30' },
        { ...budget('b-gone', 'gone', 200), applyStartDate: '2026-07-01', groupId: 'g1' },
        { ...budget('b-next', 'gone', 900), applyStartDate: '2026-09-01' },
      ] },
    })
    renderWidget({ isKnownCategory: () => false })
    await userEvent.click(await screen.findByRole('button', { name: '외식 예산 삭제' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('외식 예산(2026년 1월부터, 100원)을 삭제합니다.')
  })

  it('기간을 바꿔 다시 받는 동안에는 이전 기간의 행에서 예산을 지우지 못한다', async () => {
    const reply = { nodes: [node('gone', '외식', 300, 40)], unbudgeted: [], total: NO_TOTAL }
    mockApi({
      'GET /api/finance/transactions/budget-progress': (req) => (req.query.get('month') === '2026-08' ? reply : new Promise(() => {})) as never,
      'GET /api/finance/budgets': { items: [budget('b-gone', 'gone', 100)] },
    })
    const widget = (month: string) => <FinanceBudgetProgress type="EXPENSE" period={{ month, mode: 'monthly' }} isLoading={false} isError={false} onCategorySelect={vi.fn()} isKnownCategory={() => false} />
    const { rerender } = renderApp(widget('2026-08'))
    const button = await screen.findByRole('button', { name: '외식 예산 삭제' })
    expect(button).not.toHaveAttribute('aria-disabled', 'true')

    rerender(widget('2026-06'))
    await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'))
    await userEvent.click(button)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('삭제된 카테고리에 남은 예산은 확인을 거쳐 여기서 지운다(예산 관리 목록에는 나오지 않는다)', async () => {
    const { requests } = mockProgress(
      [group('gone-parent', '식비', [node('gone', '외식', 100, 40, [], 1)]), node('live', '교통', 50, 10)],
      [],
      { 'DELETE /api/finance/budgets/{id}': undefined as never, 'GET /api/finance/budgets': { items: [budget('b-gone', 'gone', 100)] } },
    )
    renderWidget({ isKnownCategory: (id) => id === 'live' })
    const user = userEvent.setup()

    // 자체 예산이 없는 그룹 행과 살아 있는 카테고리에는 두지 않는다
    expect((await screen.findAllByRole('button', { name: /예산 삭제$/ })).map((b) => b.getAttribute('aria-label'))).toEqual(['외식 예산 삭제'])
    await user.click(screen.getByRole('button', { name: '외식 예산 삭제' }))
    const dialog = await screen.findByRole('alertdialog', { name: '예산을 삭제하시겠습니까?' })
    expect(requests.filter((r) => r.method === 'DELETE')).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: '삭제' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('예산을 삭제했습니다'))
    expect(requests.find((r) => r.method === 'DELETE')?.path).toBe('/api/finance/budgets/b-gone')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })
})
