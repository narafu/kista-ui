import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { todayKst } from '@shared/lib/format/date'
import { BudgetForm } from './BudgetForm'
import type { FinanceBudget, FinanceCategory } from '@domains/finance/model/types'

// 식비는 그룹 카테고리(그룹 예산에도 쓸 수 있다), 교통은 개인 카테고리(그룹 예산에는 못 쓴다 — 서버 400)
const categoryTree: FinanceCategory[] = [
  { id: 'cat-food', type: 'EXPENSE', name: '식비', groupId: 'g1', sortOrder: 0, system: false, children: [] },
  { id: 'cat-transit', type: 'EXPENSE', name: '교통', sortOrder: 1, system: false, children: [] },
]

const source: FinanceBudget = { id: 'b1', categoryId: 'cat-food', applyStartDate: '2026-01-01', amount: 100_000 }

function setup(handlers: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    'GET /api/finance/categories': { items: categoryTree },
    'GET /api/finance/groups': { items: [] },
    ...handlers,
  })
}

// 카테고리 트리는 비동기로 도착한다 — 선택 영역에 이름이 뜰 때까지 기다린다
async function categoryLabel(name: string) {
  await waitFor(() => expect(screen.getByLabelText('카테고리')).toHaveTextContent(name))
}

describe('BudgetForm', () => {
  it('복제 원본의 카테고리·금액·시작 월이 그대로 채워진다', async () => {
    setup()
    renderApp(<BudgetForm type="EXPENSE" duplicateFrom={source} onDone={vi.fn()} />)

    await categoryLabel('식비')
    expect(screen.getByLabelText('월 예산')).toHaveValue('100,000')
    expect(screen.getByRole('button', { name: '적용 시작 월 2026년 1월' })).toBeInTheDocument()
    expect(screen.getByText('2026년 1월 1일부터 무기한 적용')).toBeInTheDocument()
  })

  it('복제 제출(시작 월 변경)은 POST로 그 달 1일부터인 새 예산을 만들고 성공하면 onDone을 부른다', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    const { requests } = setup({ 'POST /api/finance/budgets': { ...source, id: 'b2', applyStartDate: '2026-09-01' } })
    renderApp(<BudgetForm type="EXPENSE" duplicateFrom={source} onDone={onDone} />)
    await categoryLabel('식비')

    await user.click(screen.getByRole('button', { name: '적용 시작 월 2026년 1월' }))
    await user.click(await screen.findByRole('button', { name: '2026년 9월' }))
    await user.click(screen.getByRole('button', { name: '추가' }))

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    const posts = requests.filter((r) => r.method === 'POST')
    expect(posts).toHaveLength(1)
    expect(posts[0].body).toEqual({ categoryId: 'cat-food', amount: 100_000, applyStartDate: '2026-09-01' })
    expect(requests.some((r) => r.method === 'PUT')).toBe(false)
    expect(toast.success).toHaveBeenCalledWith('예산을 추가했습니다')
  })

  it('그룹 소속이면 생성 제출에 shareToGroup=true 쿼리가 붙는다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'GET /api/finance/groups': { items: [{ id: 'g1', name: '우리집' }] }, 'POST /api/finance/budgets': source })
    renderApp(<BudgetForm type="EXPENSE" duplicateFrom={source} onDone={vi.fn()} />)
    await categoryLabel('식비')
    await screen.findByRole('switch', { name: '그룹으로 저장' })
    await user.click(screen.getByRole('button', { name: '추가' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(requests.find((r) => r.method === 'POST')!.query.get('shareToGroup')).toBe('true')
  })

  it('그룹으로 저장이 켜져 있으면 개인 카테고리는 선택지에서 빠지고, 고른 개인 카테고리는 이유와 함께 비운다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'GET /api/finance/groups': { items: [{ id: 'g1', name: '우리집' }] }, 'POST /api/finance/budgets': source })
    renderApp(<BudgetForm type="EXPENSE" duplicateFrom={{ ...source, categoryId: 'cat-transit' }} onDone={vi.fn()} />)
    await screen.findByRole('switch', { name: '그룹으로 저장' })

    expect(await screen.findByText('그룹 기록에는 공통·그룹 카테고리만 쓸 수 있습니다. 카테고리를 다시 선택하세요.')).toBeInTheDocument()
    await user.click(screen.getByLabelText('카테고리'))
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['식비'])
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: '추가' }))
    expect(await screen.findByText('카테고리를 선택하세요.')).toBeInTheDocument()
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0)

    // 스위치를 끄면(개인 예산) 고른 개인 카테고리가 돌아온다
    await user.click(screen.getByRole('switch', { name: '그룹으로 저장' }))
    await categoryLabel('교통')
    await user.click(screen.getByRole('button', { name: '추가' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    const post = requests.find((r) => r.method === 'POST')!
    expect(post.query.has('shareToGroup')).toBe(false)
    expect(post.body).toMatchObject({ categoryId: 'cat-transit' })
  })

  it('그룹 예산 수정은 이미 가리키는 카테고리(목록에 없는 것 포함)를 선택지에 남겨 그대로 저장한다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'GET /api/finance/groups': { items: [{ id: 'g1', name: '우리집' }] }, 'PUT /api/finance/budgets/{id}': source })
    renderApp(<BudgetForm type="EXPENSE" initial={{ ...source, groupId: 'g1', categoryId: 'cat-gone' }} onDone={vi.fn()} />)

    await categoryLabel('삭제된 카테고리')
    await user.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'PUT')).toBe(true))
    expect(requests.find((r) => r.method === 'PUT')!.body).toMatchObject({ categoryId: 'cat-gone' })
  })

  it('적용 종료 월이 있으면 그 달 말일로 보내고, 무기한이면 키를 생략한다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'POST /api/finance/budgets': source })
    renderApp(<BudgetForm type="EXPENSE" duplicateFrom={{ ...source, applyEndDate: '2026-12-31' }} onDone={vi.fn()} />)
    await categoryLabel('식비')
    await user.click(screen.getByRole('button', { name: '추가' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(requests.find((r) => r.method === 'POST')!.body).toEqual({ categoryId: 'cat-food', amount: 100_000, applyStartDate: '2026-01-01', applyEndDate: '2026-12-31' })
  })

  it('수정 제출은 PUT으로 그 예산을 고치고 성공하면 onDone을 부른다', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    const { requests } = setup({ 'PUT /api/finance/budgets/{id}': source })
    renderApp(<BudgetForm type="EXPENSE" initial={source} onDone={onDone} />)
    await categoryLabel('식비')

    await user.clear(screen.getByLabelText('월 예산'))
    await user.type(screen.getByLabelText('월 예산'), '120000')
    await user.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    const puts = requests.filter((r) => r.method === 'PUT')
    expect(puts).toHaveLength(1)
    expect(puts[0].path).toBe('/api/finance/budgets/b1')
    expect(puts[0].body).toEqual({ categoryId: 'cat-food', amount: 120_000, applyStartDate: '2026-01-01' })
    expect(requests.some((r) => r.method === 'POST')).toBe(false)
    expect(toast.success).toHaveBeenCalledWith('예산을 수정했습니다')
  })

  it('서버가 거절하면(겹침 409) onDone을 부르지 않는다', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    const { requests } = setup({ 'POST /api/finance/budgets': apiError(409, { detail: '기간이 겹칩니다' }) })
    renderApp(<BudgetForm type="EXPENSE" duplicateFrom={source} onDone={onDone} />)
    await categoryLabel('식비')

    await user.click(screen.getByRole('button', { name: '추가' }))

    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    await waitFor(() => expect(screen.getByRole('button', { name: '추가' })).toBeEnabled())
    expect(onDone).not.toHaveBeenCalled()
  })

  it('defaultCategoryId로 카테고리만 프리필된다', async () => {
    setup()
    renderApp(<BudgetForm type="EXPENSE" defaultCategoryId="cat-transit" onDone={vi.fn()} />)

    await categoryLabel('교통')
    expect(screen.getByLabelText('월 예산')).toHaveValue('')
  })

  it('월 예산이 0원이면 제출 시 필드 오류가 보이고 요청이 나가지 않는다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'POST /api/finance/budgets': source })
    renderApp(<BudgetForm type="EXPENSE" duplicateFrom={source} onDone={vi.fn()} />)
    await categoryLabel('식비')

    await user.clear(screen.getByLabelText('월 예산'))
    await user.type(screen.getByLabelText('월 예산'), '0')
    await user.click(screen.getByRole('button', { name: '추가' }))

    expect(await screen.findByText('0보다 큰 금액을 입력하세요.')).toBeInTheDocument()
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0)
  })

  it('빈 값으로 제출하면 카테고리·금액 필드 오류가 보이고 요청이 나가지 않는다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'POST /api/finance/budgets': source })
    renderApp(<BudgetForm type="EXPENSE" onDone={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: '추가' }))

    expect(await screen.findByText('카테고리를 선택하세요.')).toBeInTheDocument()
    expect(screen.getByText('금액을 입력하세요.')).toBeInTheDocument()
    // 첫 오류 필드(카테고리)로 aria 연결·포커스가 닿는다
    const trigger = screen.getByLabelText('카테고리')
    expect(trigger).toHaveAttribute('aria-invalid', 'true')
    expect(trigger).toHaveAttribute('aria-describedby', expect.stringContaining('budgetCategory-error'))
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0)
  })

  it('추가 폼은 이번 달을 시작 월 기본값으로 채우고 무기한으로 둔다', () => {
    setup()
    renderApp(<BudgetForm type="EXPENSE" onDone={vi.fn()} />)

    const [year, month] = todayKst().split('-')
    expect(screen.getByRole('button', { name: `적용 시작 월 ${year}년 ${Number(month)}월` })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: '종료 없이 계속 적용' })).toBeChecked()
  })

  it('종료 월을 지정하면 시작 월보다 앞선 달을 골라도 시작 월로 맞추고, 그 달 말일로 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'POST /api/finance/budgets': source })
    renderApp(<BudgetForm type="EXPENSE" duplicateFrom={{ ...source, applyStartDate: '2026-05-01' }} onDone={vi.fn()} />)
    await categoryLabel('식비')

    await user.click(screen.getByRole('switch', { name: '종료 없이 계속 적용' }))
    await user.click(screen.getByRole('button', { name: '적용 종료 월 2026년 5월' }))
    await user.click(await screen.findByRole('button', { name: '2026년 4월' }))
    expect(screen.getByRole('button', { name: '적용 종료 월 2026년 5월' })).toBeInTheDocument()
    expect(screen.getByText('2026년 5월 1일부터 2026년 5월 말일까지 적용')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '추가' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(requests.find((r) => r.method === 'POST')!.body).toEqual({ categoryId: 'cat-food', amount: 100_000, applyStartDate: '2026-05-01', applyEndDate: '2026-05-31' })
  })

  it('예전에 월 중간 날짜로 저장된 예산을 고치면 그 달 1일·말일로 맞춰 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'PUT /api/finance/budgets/{id}': source })
    renderApp(<BudgetForm type="EXPENSE" initial={{ ...source, applyStartDate: '2026-06-15', applyEndDate: '2026-08-14' }} onDone={vi.fn()} />)
    await categoryLabel('식비')

    await user.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'PUT')).toBe(true))
    expect(requests.find((r) => r.method === 'PUT')!.body).toEqual({ categoryId: 'cat-food', amount: 100_000, applyStartDate: '2026-06-01', applyEndDate: '2026-08-31' })
  })

  it('취소를 누르면 onDone을 부른다', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    setup()
    renderApp(<BudgetForm type="EXPENSE" onDone={onDone} />)

    await user.click(screen.getByRole('button', { name: '취소' }))

    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
