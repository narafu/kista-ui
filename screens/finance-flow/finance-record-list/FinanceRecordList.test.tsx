import { useState } from 'react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { FinanceRecordList } from './FinanceRecordList'
import type { CategoryIndex } from '@domains/finance/lib/categoryIndex'
import type { FinanceCategory, FinanceTransaction } from '@domains/finance/model/types'

const categoryTree: FinanceCategory[] = [
  { id: 'cat-1', type: 'EXPENSE', name: '식비', sortOrder: 0, system: false, children: [] },
]

const index: CategoryIndex = new Map([
  ['cat-1', { type: 'EXPENSE' as const, rootId: 'cat-1', name: '식비', path: [{ id: 'cat-1', name: '식비', sortOrder: 0 }], sortOrder: 0 }],
])

function tx(date: string, amount: number): FinanceTransaction {
  return { id: date, categoryId: 'cat-1', transactionDate: date, amount, memo: undefined }
}

interface SetupOptions {
  pages?: { items: FinanceTransaction[]; hasMore?: boolean; nextCursor?: string }[]
  groups?: { id: string }[]
  handlers?: Parameters<typeof mockApi>[0]
}

// 거래 목록은 cursor 쿼리로 페이지를 고른다 — 첫 요청은 pages[0], cursor가 있으면 다음 페이지
function setup({ pages = [{ items: [] }], groups = [], handlers = {} }: SetupOptions = {}) {
  return mockApi({
    'GET /api/finance/transactions': (req) => {
      const page = pages[req.query.get('cursor') ? 1 : 0] ?? { items: [] }
      return { items: page.items, hasMore: page.hasMore ?? false, nextCursor: page.nextCursor } as never
    },
    'GET /api/finance/monthly-closings': { items: [] } as never,
    'GET /api/finance/groups': { items: groups } as never,
    ...handlers,
  })
}

const listRequests = (api: ReturnType<typeof mockApi>) => api.requests.filter((r) => r.method === 'GET' && r.path === '/api/finance/transactions')
const lastQuery = (api: ReturnType<typeof mockApi>) => Object.fromEntries(listRequests(api).at(-1)!.query)

type ListProps = React.ComponentProps<typeof FinanceRecordList>

// 메모 검색어는 FlowPageView가 소유한다 — 여기서는 그 부모를 대신한다
function ListWithMemo(props: Omit<ListProps, 'memoQuery' | 'onMemoQueryChange'>) {
  const [memoQuery, setMemoQuery] = useState('')
  return <FinanceRecordList {...props} memoQuery={memoQuery} onMemoQueryChange={setMemoQuery} />
}

function renderList(props: Partial<ListProps> = {}) {
  return renderApp(
    <ListWithMemo
      type="EXPENSE"
      categoryTree={categoryTree}
      index={index}
      period={{ month: '2026-08', mode: 'monthly' }}
      isLoading={false}
      isError={false}
      today="2026-08-23"
      categoryPath={[]}
      onCategoryPathChange={vi.fn()}
      {...props}
    />,
  )
}

describe('FinanceRecordList 서버 파라미터', () => {
  it('월간 모드는 그 달 범위·type·기본 정렬(날짜 내림차순)을 넘긴다', async () => {
    const api = setup({ pages: [{ items: [tx('2026-08-10', 20000)] }] })
    renderList()
    await screen.findByRole('table', { name: '거래내역' })
    expect(lastQuery(api)).toEqual({ from: '2026-08-01', to: '2026-08-31', type: 'EXPENSE', sort: 'transactionDate,desc' })
  })

  it('연간 모드는 올해면 1월 1일~오늘 범위를 넘긴다', async () => {
    const api = setup({ pages: [{ items: [tx('2026-08-10', 20000)] }] })
    renderList({ period: { month: '2026-08', mode: 'yearly' } })
    await screen.findByRole('table', { name: '거래내역' })
    expect(lastQuery(api)).toMatchObject({ from: '2026-01-01', to: '2026-08-23' })
  })

  it('카테고리 경로의 마지막 id를 categoryId로 넘긴다(하위 트리는 서버가 포함)', async () => {
    const api = setup({ pages: [{ items: [tx('2026-08-10', 20000)] }] })
    renderList({ categoryPath: ['cat-0', 'cat-1'] })
    await screen.findByRole('table', { name: '거래내역' })
    expect(lastQuery(api)).toMatchObject({ categoryId: 'cat-1' })
  })

  it('헤더 정렬은 서버 sort 문자열(key,dir)로 바뀐다', async () => {
    const api = setup({ pages: [{ items: [tx('2026-08-10', 20000)] }] })
    renderList()
    await screen.findByRole('table', { name: '거래내역' })
    fireEvent.click(screen.getByRole('button', { name: /금액/ }))
    await waitFor(() => expect(lastQuery(api)).toMatchObject({ sort: 'amount,desc' }))
    fireEvent.click(screen.getByRole('button', { name: /금액/ }))
    await waitFor(() => expect(lastQuery(api)).toMatchObject({ sort: 'amount,asc' }))
  })

  it('디바운스 뒤에 trim한 메모를 memo로 넘긴다', async () => {
    const api = setup({ pages: [{ items: [tx('2026-08-10', 20000)] }] })
    renderList()
    await screen.findByRole('table', { name: '거래내역' })
    fireEvent.change(screen.getByRole('searchbox', { name: '메모 검색' }), { target: { value: ' apt ' } })
    expect(lastQuery(api).memo).toBeUndefined()
    await waitFor(() => expect(lastQuery(api).memo).toBe('apt'))
  })

  it('메모를 비우자마자 새로 입력해도 비우기 전 메모로 다시 조회하지 않는다', async () => {
    const api = setup({ pages: [{ items: [tx('2026-08-10', 20000)] }] })
    renderList()
    await screen.findByRole('table', { name: '거래내역' })
    const type = (value: string) => fireEvent.change(screen.getByRole('searchbox', { name: '메모 검색' }), { target: { value } })
    type('점심')
    await waitFor(() => expect(lastQuery(api).memo).toBe('점심'))
    const csvHref = () => screen.getByRole('link', { name: /CSV/ }).getAttribute('href')

    type('')
    type('커')
    expect(csvHref()).not.toContain('memo=')
    await waitFor(() => expect(lastQuery(api).memo).toBe('커'))
  })
})

describe('FinanceRecordList 표시', () => {
  it('받은 내역을 표에 그린다', async () => {
    setup({ pages: [{ items: [tx('2026-03-05', 10000), tx('2026-08-10', 20000)] }] })
    renderList()
    const table = await screen.findByRole('table', { name: '거래내역' })
    expect(within(table).getAllByRole('row')).toHaveLength(3)
  })

  it('그룹 소유 거래에만 데스크톱·모바일 모두 공유 배지를 붙인다', async () => {
    setup({ pages: [{ items: [{ ...tx('2026-08-10', 20000), groupId: 'g1' }, tx('2026-08-11', 30000)] }] })
    renderList()
    await screen.findByRole('table', { name: '거래내역' })
    expect(screen.getAllByText('공유')).toHaveLength(2)
  })

  it('카테고리 목록에 없는(삭제된) 카테고리의 거래는 행에 삭제된 카테고리로 보인다', async () => {
    setup({ pages: [{ items: [{ ...tx('2026-08-10', 20000), categoryId: 'gone' }] }] })
    renderList()
    const table = await screen.findByRole('table', { name: '거래내역' })
    expect(within(table).getByText('삭제된 카테고리')).toBeInTheDocument()
    expect(within(table).getByRole('button', { name: /^삭제된 카테고리 삭제/ })).toBeInTheDocument()
  })

  it('필터가 없고 결과가 비면 기간 빈 상태를 보인다', async () => {
    setup()
    renderList()
    expect(await screen.findByText(/이 기간에 등록된 거래내역이 없습니다/)).toBeInTheDocument()
    expect(screen.queryByRole('searchbox', { name: '메모 검색' })).not.toBeInTheDocument()
  })

  it('필터가 걸린 빈 결과는 입력창을 유지한 채 조건 빈 상태를 보인다', async () => {
    setup()
    renderList({ categoryPath: ['cat-1'] })
    expect(await screen.findByText('조건에 맞는 거래내역이 없습니다.')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: '메모 검색' })).toBeInTheDocument()
  })

  it('첫 로드만 로딩 문구를 보인다', () => {
    setup({ handlers: { 'GET /api/finance/transactions': () => new Promise<never>(() => {}) } })
    renderList()
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
  })

  it('다음 페이지가 있으면 더 보기 버튼 하나를 보이고 누르면 다음 페이지를 받는다', async () => {
    const api = setup({ pages: [{ items: [tx('2026-08-10', 20000)], hasMore: true, nextCursor: 'c1' }, { items: [tx('2026-08-09', 10000)] }] })
    renderList()
    fireEvent.click(await screen.findByRole('button', { name: '더 보기' }))
    await waitFor(() => expect(within(screen.getByRole('table', { name: '거래내역' })).getAllByRole('row')).toHaveLength(3))
    expect(listRequests(api).at(-1)!.query.get('cursor')).toBe('c1')
  })
})

describe('FinanceRecordList 행 작업', () => {
  it('공유는 PATCH .../share 요청을 보내고 성공 토스트를 띄운다', async () => {
    const user = userEvent.setup()
    const api = setup({
      pages: [{ items: [tx('2026-08-10', 20000)] }],
      groups: [{ id: 'g1' }],
      handlers: { 'PATCH /api/finance/transactions/{id}/share': { ...tx('2026-08-10', 20000), groupId: 'g1' } as never },
    })
    renderList()
    await user.click((await screen.findAllByRole('button', { name: '식비 공유' }))[0])
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('그룹에 공유했습니다'))
    expect(api.requests.find((r) => r.method === 'PATCH')).toMatchObject({ path: '/api/finance/transactions/2026-08-10/share' })
  })

  it('삭제는 확인창 없이 DELETE를 한 번 보내고, 토스트의 실행 취소가 restore를 한 번 보낸다', async () => {
    const user = userEvent.setup()
    const api = setup({
      pages: [{ items: [tx('2026-08-10', 20000)] }],
      handlers: { 'DELETE /api/finance/transactions/{id}': undefined as never, 'POST /api/finance/transactions/{id}/restore': undefined as never },
    })
    renderList()
    await user.click((await screen.findAllByRole('button', { name: '식비 삭제' }))[0])
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('거래내역을 삭제했습니다', expect.anything()))
    expect(api.requests.filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual(['/api/finance/transactions/2026-08-10'])

    const options = vi.mocked(toast.success).mock.calls[0][1] as { action: { label: string; onClick: () => void } }
    expect(options.action.label).toBe('실행 취소')
    options.action.onClick()
    await waitFor(() => expect(api.requests.filter((r) => r.method === 'POST').map((r) => r.path)).toEqual(['/api/finance/transactions/2026-08-10/restore']))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('삭제를 되돌렸습니다'))
  })

  it('삭제를 서버가 거절하면 전역 토스트가 detail을 띄운다', async () => {
    const user = userEvent.setup()
    const api = setup({
      pages: [{ items: [tx('2026-08-10', 20000)] }],
      handlers: { 'DELETE /api/finance/transactions/{id}': apiError(409, { detail: '마감된 달입니다.' }) },
    })
    renderList()
    await user.click((await screen.findAllByRole('button', { name: '식비 삭제' }))[0])
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('마감된 달입니다.'))
    expect(api.requests.find((r) => r.method === 'DELETE')).toMatchObject({ path: '/api/finance/transactions/2026-08-10' })
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe('FinanceRecordList CSV 내보내기', () => {
  it('내보내기 링크의 쿼리는 목록 요청의 쿼리와 같다', async () => {
    const api = setup({ pages: [{ items: [tx('2026-08-10', 20000)] }] })
    renderList({ categoryPath: ['cat-1'] })
    await screen.findByRole('table', { name: '거래내역' })
    const href = screen.getByRole('link', { name: /CSV 내보내기/ }).getAttribute('href')!
    const url = new URL(href, 'http://x')
    expect(url.pathname).toBe('/api/finance/transactions/export')
    expect(Object.fromEntries(new URLSearchParams(url.search))).toEqual(lastQuery(api))
  })

  it('기록 점검이 완료된 달의 거래는 수정·삭제를 잠그고 복제는 열어 둔다', async () => {
    setup({
      pages: [{ items: [tx('2026-08-10', 20000)] }],
      handlers: { 'GET /api/finance/monthly-closings': { items: [{ month: '2026-08', completed: true }] } as never },
    })
    renderList()

    const table = await screen.findByRole('table', { name: '거래내역' })
    const mobile = screen.getByRole('list', { name: '거래내역' })
    for (const view of [table, mobile]) {
      await waitFor(() => expect(within(view).getByRole('button', { name: '식비 수정' })).toBeDisabled())
      expect(within(view).getByRole('button', { name: '식비 삭제' })).toBeDisabled()
      expect(within(view).getByRole('button', { name: '식비 삭제' })).toHaveAttribute('title', expect.stringContaining('기록 점검이 완료된 달'))
      expect(within(view).getByRole('button', { name: '식비 복제' })).toBeEnabled()
    }
  })
})
