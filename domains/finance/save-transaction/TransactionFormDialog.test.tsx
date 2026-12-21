import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { monthEndDate } from '@domains/finance/lib/period'
import { todayKst } from '@shared/lib/format'
import { TransactionFormDialog } from './TransactionFormDialog'
import type { FinanceCategory, FinanceTransaction } from '@domains/finance/model/types'

const categoryTree: FinanceCategory[] = [
  { id: 'cat-food', type: 'EXPENSE', name: '식비', sortOrder: 0, system: false, children: [] },
]
const source: FinanceTransaction = { id: 't1', categoryId: 'cat-food', transactionDate: '2026-03-05', amount: 12_000, memo: '점심' }

function setup(handlers: Parameters<typeof mockApi>[0] = {}, { groups = false }: { groups?: boolean } = {}) {
  return mockApi({
    'GET /api/finance/categories': { items: categoryTree },
    'GET /api/finance/groups': { items: groups ? [{ id: 'g1', name: '우리집' }] : [] },
    'GET /api/finance/monthly-closings': { items: [] },
    ...handlers,
  })
}

async function categoryLabel(name: string) {
  await waitFor(() => expect(screen.getByLabelText('카테고리')).toHaveTextContent(name))
}

describe('TransactionFormDialog 제출 요청', () => {
  it('복제(생성) 제출은 POST로 보내고 그룹 소속이면 shareToGroup=true 쿼리를 붙인다', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const { requests } = setup({ 'POST /api/finance/transactions': source as never }, { groups: true })
    renderApp(<TransactionFormDialog open onClose={onClose} type="EXPENSE" duplicateFrom={source} />)
    await categoryLabel('식비')
    await screen.findByRole('switch', { name: '그룹으로 저장' })

    await user.clear(screen.getByLabelText('금액'))
    await user.type(screen.getByLabelText('금액'), '15000')
    await user.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('거래내역을 등록했습니다'))
    const posts = requests.filter((r) => r.method === 'POST')
    expect(posts).toHaveLength(1)
    expect(posts[0].path).toBe('/api/finance/transactions')
    expect(posts[0].query.get('shareToGroup')).toBe('true')
    expect(posts[0].body).toEqual({ categoryId: 'cat-food', transactionDate: '2026-03-05', amount: 15_000, memo: '점심' })
  })

  it('등록하고 하나 더는 저장 후 닫지 않고 금액·메모만 비운다(날짜·카테고리는 유지)', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const { requests } = setup({ 'POST /api/finance/transactions': source as never })
    renderApp(<TransactionFormDialog open onClose={onClose} type="EXPENSE" duplicateFrom={source} />)
    await categoryLabel('식비')

    await user.click(screen.getByRole('button', { name: '등록하고 하나 더' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('거래내역을 등록했습니다'))
    await waitFor(() => expect(screen.getByLabelText('금액')).toHaveValue(''))
    expect(screen.getByLabelText('메모')).toHaveValue('')
    expect(screen.getByLabelText('카테고리')).toHaveTextContent('식비')
    expect(onClose).not.toHaveBeenCalled()
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(1)
  })

  it('그룹으로 저장 스위치를 끄면 shareToGroup 쿼리가 없다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'POST /api/finance/transactions': source as never }, { groups: true })
    renderApp(<TransactionFormDialog open onClose={() => {}} type="EXPENSE" duplicateFrom={source} />)
    await categoryLabel('식비')
    await user.click(await screen.findByRole('switch', { name: '그룹으로 저장' }))
    await user.click(screen.getByRole('button', { name: '등록' }))

    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(requests.find((r) => r.method === 'POST')!.query.has('shareToGroup')).toBe(false)
  })

  it('수정 제출은 PUT으로 그 내역을 고친다(공유 스위치 없음)', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'PUT /api/finance/transactions/{id}': source as never }, { groups: true })
    renderApp(<TransactionFormDialog open onClose={() => {}} type="EXPENSE" initial={source} />)
    await categoryLabel('식비')

    expect(screen.queryByRole('switch', { name: '그룹으로 저장' })).not.toBeInTheDocument()
    await user.clear(screen.getByLabelText('메모', { exact: false }))
    await user.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('거래내역을 수정했습니다'))
    const puts = requests.filter((r) => r.method === 'PUT')
    expect(puts).toHaveLength(1)
    expect(puts[0].path).toBe('/api/finance/transactions/t1')
    expect(puts[0].query.has('shareToGroup')).toBe(false)
    expect(puts[0].body).toEqual({ categoryId: 'cat-food', transactionDate: '2026-03-05', amount: 12_000 })
    expect(requests.some((r) => r.method === 'POST')).toBe(false)
  })

  it('빈 값으로 제출하면 카테고리·금액 필드 오류가 보이고 요청이 나가지 않는다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'POST /api/finance/transactions': source as never })
    renderApp(<TransactionFormDialog open onClose={() => {}} type="EXPENSE" />)

    await user.click(await screen.findByRole('button', { name: '등록' }))

    expect(await screen.findByText('카테고리를 선택하세요.')).toBeInTheDocument()
    expect(screen.getByText('금액을 입력하세요.')).toBeInTheDocument()
    expect(screen.getByLabelText('카테고리')).toHaveAttribute('aria-invalid', 'true')
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0)
  })

  it('등록·복제는 이번 달 말일까지만 날짜를 받고(그 뒤는 안내·잠금), 수정은 날짜 제약이 없다', async () => {
    const user = userEvent.setup()
    const maxDate = monthEndDate(todayKst().slice(0, 7))
    const future = `${Number(maxDate.slice(0, 4)) + 1}${maxDate.slice(4)}`
    setup()
    const { unmount } = renderApp(<TransactionFormDialog open onClose={vi.fn()} type="EXPENSE" duplicateFrom={{ ...source, transactionDate: future }} />)
    await categoryLabel('식비')

    // 복제 원본 날짜가 상한 뒤면 상한으로 자른다
    expect(screen.getByLabelText('날짜')).toHaveValue(maxDate)
    await user.clear(screen.getByLabelText('날짜'))
    await user.type(screen.getByLabelText('날짜'), future)
    expect(screen.getByText(`${maxDate}까지만 등록할 수 있습니다.`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '등록' })).toBeDisabled()
    unmount()

    renderApp(<TransactionFormDialog open onClose={vi.fn()} type="EXPENSE" initial={{ ...source, transactionDate: future }} />)
    await categoryLabel('식비')
    expect(screen.getByLabelText('날짜')).toHaveValue(future)
    expect(screen.queryByText(/까지만 등록할 수 있습니다/)).not.toBeInTheDocument()
  })

  it('마감된 달이면 안내를 보이고 저장 버튼이 잠긴다', async () => {
    setup({ 'GET /api/finance/monthly-closings': { items: [{ month: '2026-03', completed: true, groupId: undefined }] } })
    renderApp(<TransactionFormDialog open onClose={() => {}} type="EXPENSE" initial={source} />)

    expect(await screen.findByText(/기록 점검이 완료되어 잠겨 있습니다/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '저장' })).toBeDisabled()
  })
})
