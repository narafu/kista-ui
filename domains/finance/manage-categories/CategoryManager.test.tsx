import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { CategoryManager } from './CategoryManager'
import type { FinanceCategory } from '@domains/finance/model/types'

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
  // 필터를 주소에 두므로 테스트마다 비운다
  afterEach(() => window.history.replaceState(null, '', '/'))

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

  it('하위 카테고리는 depth에 비례해 들여쓴다(3단 아래도 계층이 보인다)', async () => {
    mockApi({
      'GET /api/finance/categories': {
        items: [{
          id: 'd0', type: 'ASSET', name: '깊이0', sortOrder: 0, system: false,
          children: [{
            id: 'd1', parentId: 'd0', type: 'ASSET', name: '깊이1', sortOrder: 0, system: false,
            children: [{ id: 'd2', parentId: 'd1', type: 'ASSET', name: '깊이2', sortOrder: 0, system: false, children: [] }],
          }],
        }],
      },
      'GET /api/finance/groups': { items: [] },
    })
    renderApp(<CategoryManager />)

    const row = (name: string) => screen.getByText(name).closest('li')
    await userEvent.setup().click(await screen.findByRole('button', { name: /하위 2개/ }))
    expect(row('깊이0')).toHaveClass('pl-4')
    expect(row('깊이1')).toHaveClass('pl-10')
    expect(row('깊이2')).toHaveClass('pl-16')
  })

  it('대분류는 접힌 채 하위 개수를 보이고, 누르면 하위를 펼치고 접는다', async () => {
    const user = userEvent.setup()
    await renderManager()

    const toggle = screen.getByRole('button', { name: /하위 2개/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('세부A')).not.toBeInTheDocument()

    await user.click(toggle)
    expect(screen.getByText('세부A')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await user.click(toggle)
    expect(screen.queryByText('세부A')).not.toBeInTheDocument()
  })

  it('대분류의 하위 추가는 그 대분류를 상위로 골라 두고, 만들면 그 대분류를 펼친다', async () => {
    const user = userEvent.setup()
    const { requests } = await renderManager(false, { 'POST /api/finance/categories': assetCategories[2].children[0] })

    await user.click(screen.getByRole('button', { name: '기타자산 하위 추가' }))
    await user.type(await screen.findByRole('textbox', { name: /이름/ }), '세부C')
    await user.click(screen.getByRole('button', { name: '추가' }))

    await waitFor(() => expect(requests.find((r) => r.method === 'POST')?.body).toMatchObject({ parentId: 'l1-custom', name: '세부C', type: 'ASSET' }))
    expect(await screen.findByText('세부A')).toBeInTheDocument()
  })

  it('시스템 카테고리는 수정·삭제 버튼 없이 하위 추가만 둔다', async () => {
    await renderManager()

    const systemRow = screen.getByText('투자').closest('li')
    expect(systemRow).not.toBeNull()
    expect(within(systemRow as HTMLElement).queryByRole('button', { name: '투자 수정' })).not.toBeInTheDocument()
    expect(within(systemRow as HTMLElement).queryByRole('button', { name: '투자 삭제' })).not.toBeInTheDocument()
    expect(within(systemRow as HTMLElement).getByRole('button', { name: '투자 하위 추가' })).toBeEnabled()

    const normalRow = screen.getByText('기타자산').closest('li')
    expect(normalRow).not.toBeNull()
    expect(within(normalRow as HTMLElement).getByRole('button', { name: '기타자산 수정' })).not.toBeDisabled()
    expect(within(normalRow as HTMLElement).getByRole('button', { name: '기타자산 삭제' })).not.toBeDisabled()
  })

  it('그룹 소속이면 개인 카테고리엔 공유, 그룹 카테고리엔 귀속 버튼이 뜨고 시스템 카테고리엔 뜨지 않는다', async () => {
    const user = userEvent.setup()
    const { requests } = await renderManager(true, { 'PATCH /api/finance/categories/{id}/share': assetCategories[2] })

    const personalRow = screen.getByText('기타자산').closest('li') as HTMLElement
    const shareButton = await within(personalRow).findByRole('button', { name: '기타자산 공유' })

    const systemRow = screen.getByText('투자').closest('li') as HTMLElement
    expect(within(systemRow).queryByRole('button', { name: '투자 공유' })).not.toBeInTheDocument()
    expect(within(systemRow).queryByRole('button', { name: '투자 귀속' })).not.toBeInTheDocument()

    await user.click(shareButton)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('그룹에 공유했습니다'))
    expect(requests.filter((r) => r.method === 'PATCH').map((r) => r.path)).toEqual(['/api/finance/categories/l1-custom/share'])
  })

  it('그룹 카테고리에만 공유 배지를 붙인다', async () => {
    await renderManager()

    expect(within(screen.getByText('공유대분류').closest('li') as HTMLElement).getByText('공유')).toBeInTheDocument()
    expect(within(screen.getByText('기타자산').closest('li') as HTMLElement).queryByText('공유')).not.toBeInTheDocument()
  })

  it('삭제 버튼을 누르면 확인 없이 바로 DELETE를 보내고, 하위 개수를 토스트에 담아 실행 취소가 restore를 부른다', async () => {
    const user = userEvent.setup()
    const { requests } = await renderManager(false, { 'DELETE /api/finance/categories/{id}': undefined, 'POST /api/finance/categories/{id}/restore': undefined })

    await user.click(within(screen.getByText('기타자산').closest('li') as HTMLElement).getByRole('button', { name: '기타자산 삭제' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('카테고리와 하위 2개를 삭제했습니다', expect.objectContaining({ action: expect.objectContaining({ label: '실행 취소' }) })))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(requests.filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual(['/api/finance/categories/l1-custom'])
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0)

    const action = vi.mocked(toast.success).mock.calls[0][1]?.action as unknown as { onClick: () => void }
    action.onClick()

    await waitFor(() => expect(requests.filter((r) => r.method === 'POST').map((r) => r.path)).toEqual(['/api/finance/categories/l1-custom/restore']))
  })

  it('하위가 없는 카테고리는 하위 개수 없는 문구로 토스트한다', async () => {
    const user = userEvent.setup()
    await renderManager(false, { 'DELETE /api/finance/categories/{id}': undefined })

    await user.click(within(screen.getByText('공유대분류').closest('li') as HTMLElement).getByRole('button', { name: '공유대분류 삭제' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('카테고리를 삭제했습니다', expect.anything()))
  })

  it('공유 전환·해제·삭제의 409(이름 충돌·하위 트리 충돌)는 서버 detail을 그대로 토스트한다', async () => {
    const user = userEvent.setup()
    await renderManager(true, {
      'PATCH /api/finance/categories/{id}/share': apiError(409, { detail: '그룹에 같은 이름의 카테고리가 있습니다: 기타자산' }),
      'PATCH /api/finance/categories/{id}/unshare': apiError(409, { detail: '다른 사람이 만든 하위 카테고리가 있어 공유를 해제할 수 없습니다' }),
      'DELETE /api/finance/categories/{id}': apiError(409, { detail: '다른 장부의 하위 카테고리가 있어 삭제할 수 없습니다' }),
    })

    await user.click(await within(screen.getByText('기타자산').closest('li') as HTMLElement).findByRole('button', { name: '기타자산 공유' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('그룹에 같은 이름의 카테고리가 있습니다: 기타자산'))

    await user.click(within(screen.getByText('공유대분류').closest('li') as HTMLElement).getByRole('button', { name: '공유대분류 귀속' }))
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(/하위 카테고리도 함께 돌아가고, 이 카테고리를 쓴 그룹 기록은 다른 그룹원에게 "삭제된 카테고리"로 보입니다\.$/)
    await user.click(screen.getByRole('button', { name: '되돌리기' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('다른 사람이 만든 하위 카테고리가 있어 공유를 해제할 수 없습니다'))

    await user.click(within(screen.getByText('공유대분류').closest('li') as HTMLElement).getByRole('button', { name: '공유대분류 삭제' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('다른 장부의 하위 카테고리가 있어 삭제할 수 없습니다'))
    expect(toast.success).not.toHaveBeenCalled()
  })

  it.each([['INCOME', 'INCOME'], ['x', 'ASSET']])('유형을 주소에서 읽는다(%s → %s)', async (raw, expected) => {
    window.history.replaceState(null, '', `/finance/settings?catType=${raw}`)
    const { requests } = mockApi({ 'GET /api/finance/categories': { items: [] }, 'GET /api/finance/groups': { items: [] } })
    renderApp(<CategoryManager />)

    await screen.findByText('등록된 카테고리가 없습니다.')
    expect(requests.filter((r) => r.path === '/api/finance/categories').map((r) => r.query.get('type'))).toEqual([expected])
  })
})
