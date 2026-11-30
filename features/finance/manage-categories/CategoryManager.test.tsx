import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { CategoryManager } from './CategoryManager'
import type { FinanceCategory } from '@entities/finance'

const assetCategories: FinanceCategory[] = [
  { id: 'l1-invest', type: 'ASSET', name: '투자', sortOrder: 10, system: true, children: [] },
  { id: 'l1-shared', type: 'ASSET', name: '공유대분류', groupId: 'g1', sortOrder: 15, system: false, children: [] },
  {
    id: 'l1-custom',
    type: 'ASSET',
    name: '기타자산',
    sortOrder: 20,
    system: false,
    children: [
      { id: 'l2-a', parentId: 'l1-custom', type: 'ASSET', name: '세부A', sortOrder: 10, system: false, children: [] },
      { id: 'l2-b', parentId: 'l1-custom', type: 'ASSET', name: '세부B', sortOrder: 20, system: false, children: [] },
    ],
  },
]

const incomeCategories: FinanceCategory[] = [
  { id: 'l1-salary', type: 'INCOME', name: '급여', sortOrder: 10, system: false, children: [] },
]

function setup(canShare = false, handlers: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    'GET /api/finance/categories': (req) => ({ items: req.query.get('type') === 'ASSET' ? assetCategories : req.query.get('type') === 'INCOME' ? incomeCategories : [] }),
    'GET /api/finance/groups': { items: canShare ? [{ id: 'g1', name: '우리집' }] : [] },
    ...handlers,
  })
}

async function renderManager(canShare = false, handlers: Parameters<typeof mockApi>[0] = {}) {
  const api = setup(canShare, handlers)
  renderApp(<CategoryManager />)
  await screen.findByText('기타자산')
  return api
}

describe('CategoryManager', () => {
  it('기본은 자산 타입 카테고리를 보여주고, 타입 세그먼트를 전환하면 해당 타입 카테고리로 바뀐다', async () => {
    const user = userEvent.setup()
    await renderManager()

    expect(screen.getByText('투자')).toBeInTheDocument()
    expect(screen.getByText('기타자산')).toBeInTheDocument()
    expect(screen.queryByText('급여')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '수입' }))

    expect(await screen.findByText('급여')).toBeInTheDocument()
    expect(screen.queryByText('투자')).not.toBeInTheDocument()
  })

  it('시스템 카테고리는 수정·삭제 버튼이 비활성화된다', async () => {
    await renderManager()

    const systemRow = screen.getByText('투자').closest('li')
    expect(systemRow).not.toBeNull()
    expect(within(systemRow as HTMLElement).getByRole('button', { name: '수정' })).toBeDisabled()
    expect(within(systemRow as HTMLElement).getByRole('button', { name: '삭제' })).toBeDisabled()

    const normalRow = screen.getByText('기타자산').closest('li')
    expect(normalRow).not.toBeNull()
    expect(within(normalRow as HTMLElement).getByRole('button', { name: '수정' })).not.toBeDisabled()
    expect(within(normalRow as HTMLElement).getByRole('button', { name: '삭제' })).not.toBeDisabled()
  })

  it('하위 카테고리가 있는 항목을 삭제하면 확인 문구에 하위 개수와 과거 기록 유지 안내가 표시된다', async () => {
    const user = userEvent.setup()
    await renderManager()

    const normalRow = screen.getByText('기타자산').closest('li')
    await user.click(within(normalRow as HTMLElement).getByRole('button', { name: '삭제' }))

    expect(screen.getByText('기타자산 카테고리를 삭제하시겠습니까?')).toBeInTheDocument()
    expect(screen.getByText(/하위 2개 카테고리가 함께 삭제됩니다/)).toBeInTheDocument()
    expect(screen.getByText(/이 카테고리를 사용한 과거 기록은 유지됩니다/)).toBeInTheDocument()
  })

  it('그룹 소속이면 개인 카테고리엔 공유, 그룹 카테고리엔 귀속 버튼이 뜨고 시스템 카테고리엔 뜨지 않는다', async () => {
    const user = userEvent.setup()
    const { requests } = await renderManager(true, { 'PATCH /api/finance/categories/{id}/share': assetCategories[2] })

    const personalRow = screen.getByText('기타자산').closest('li') as HTMLElement
    const shareButton = await within(personalRow).findByRole('button', { name: '공유' })

    const systemRow = screen.getByText('투자').closest('li') as HTMLElement
    expect(within(systemRow).queryByRole('button', { name: '공유' })).not.toBeInTheDocument()
    expect(within(systemRow).queryByRole('button', { name: '귀속' })).not.toBeInTheDocument()

    await user.click(shareButton)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('그룹에 공유했습니다'))
    expect(requests.filter((r) => r.method === 'PATCH').map((r) => r.path)).toEqual(['/api/finance/categories/l1-custom/share'])
  })

  it('그룹 카테고리에만 공유 배지를 붙인다', async () => {
    await renderManager()

    expect(within(screen.getByText('공유대분류').closest('li') as HTMLElement).getByText('공유')).toBeInTheDocument()
    expect(within(screen.getByText('기타자산').closest('li') as HTMLElement).queryByText('공유')).not.toBeInTheDocument()
  })

  it('삭제 확인하면 해당 id로 DELETE 요청을 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = await renderManager(false, { 'DELETE /api/finance/categories/{id}': undefined })

    await user.click(within(screen.getByText('기타자산').closest('li') as HTMLElement).getByRole('button', { name: '삭제' }))
    await user.click(await screen.findByRole('button', { name: '삭제' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('카테고리를 삭제했습니다'))
    expect(requests.filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual(['/api/finance/categories/l1-custom'])
  })
})
