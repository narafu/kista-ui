import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { SystemCategoryManager } from './SystemCategoryManager'
import type { FinanceCategory } from '@domains/finance/model/types'

const assetCategories: FinanceCategory[] = [
  { id: 'l1-invest', type: 'ASSET', name: '투자', sortOrder: 10, system: true, children: [] },
  {
    id: 'l1-custom',
    type: 'ASSET',
    name: '기타자산',
    sortOrder: 20,
    system: false,
    children: [
      { id: 'l2-a', parentId: 'l1-custom', type: 'ASSET', name: '세부A', sortOrder: 10, system: false, children: [] },
    ],
  },
]

async function renderManager(handlers: Parameters<typeof mockApi>[0] = {}) {
  const api = mockApi({ 'GET /api/admin/finance/categories': { items: assetCategories }, ...handlers })
  renderApp(<SystemCategoryManager />)
  await screen.findByText('투자')
  return api
}

describe('SystemCategoryManager', () => {
  // 필터를 주소에 두므로 테스트마다 비운다
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('시스템 카테고리 목록을 렌더한다', async () => {
    await renderManager()

    expect(screen.getByText('투자')).toBeInTheDocument()
    expect(screen.getByText('기타자산')).toBeInTheDocument()
  })

  it('목록은 관리자 경로에 선택한 유형으로 요청한다', async () => {
    const { requests } = await renderManager()

    expect(requests.map((r) => `${r.method} ${r.path}?${r.query.get('type')}`)).toEqual(['GET /api/admin/finance/categories?ASSET'])
  })

  // 회귀 포인트: 그룹 스코프 CategoryManager는 system:true 항목의 수정·삭제를 잠그지만
  // 관리자 화면은 정확히 시스템 카테고리를 관리하는 화면이라 잠금이 걸리면 안 된다.
  // disabled 속성뿐 아니라 pointer-events-none(클릭 무력화) 클래스도 없어야 실제로 클릭 가능하다.
  it('시스템 카테고리라도 수정·삭제 버튼이 비활성화되지 않는다', async () => {
    await renderManager()

    const systemRow = screen.getByText('투자').closest('li')
    expect(systemRow).not.toBeNull()

    const editBtn = within(systemRow as HTMLElement).getByRole('button', { name: '투자 수정' })
    const deleteBtn = within(systemRow as HTMLElement).getByRole('button', { name: '투자 삭제' })

    expect(editBtn).not.toBeDisabled()
    expect(deleteBtn).not.toBeDisabled()
    expect(editBtn).not.toHaveClass('pointer-events-none')
    expect(deleteBtn).not.toHaveClass('pointer-events-none')
  })

  it('삭제를 확인하면 관리자 경로로 해당 id의 DELETE 요청을 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = await renderManager({ 'DELETE /api/admin/finance/categories/{id}': undefined })

    const systemRow = screen.getByText('투자').closest('li')
    await user.click(within(systemRow as HTMLElement).getByRole('button', { name: '투자 삭제' }))

    const dialog = screen.getByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: '삭제' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('카테고리를 삭제했습니다'))
    expect(requests.filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual(['/api/admin/finance/categories/l1-invest'])
  })

  it.each([['INCOME', 'INCOME'], ['x', 'ASSET']])('유형을 주소에서 읽는다(%s → %s)', async (raw, expected) => {
    window.history.replaceState(null, '', `/admin/settings?catType=${raw}`)
    const { requests } = mockApi({ 'GET /api/admin/finance/categories': { items: [] } })
    renderApp(<SystemCategoryManager />)

    await screen.findByText('등록된 카테고리가 없습니다.')
    expect(requests.filter((r) => r.path === '/api/admin/finance/categories').map((r) => r.query.get('type'))).toEqual([expected])
  })
})
