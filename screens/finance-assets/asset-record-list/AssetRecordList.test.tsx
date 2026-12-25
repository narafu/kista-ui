import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { EMPTY_ASSET_FILTERS, type AssetFilters } from '@domains/finance/ui/AssetFilterProvider'
import { AssetRecordList } from './AssetRecordList'
import type { AssetSnapshot } from '@domains/finance/model/types'

const SYSTEM_INVESTMENT_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000403'

function snapshot(overrides: Partial<AssetSnapshot>): AssetSnapshot {
  return {
    id: 'a1',
    categoryId: SYSTEM_INVESTMENT_CATEGORY_ID,
    rootCategoryId: SYSTEM_INVESTMENT_CATEGORY_ID,
    categoryName: '투자',
    accountName: '미래에셋증권',
    entryDate: '2026-08-01',
    assetClass: 'EQUITY',
    market: 'GLOBAL',
    amount: 1_000_000,
    ...overrides,
  }
}

interface SetupOptions {
  snapshots?: AssetSnapshot[]
  categories?: { id: string; name: string; children: never[] }[]
  closings?: { month: string; completed: boolean }[]
  handlers?: ApiHandlers
}

// 삭제 성공 뒤 전역 무효화가 활성 GET(목록·카테고리·마감·그룹)을 다시 받으므로 전부 등록한다
function setup({ snapshots = [], categories = [], closings = [], handlers = {} }: SetupOptions = {}) {
  return mockApi({
    'GET /api/finance/asset-snapshots': { items: snapshots } as never,
    'GET /api/finance/categories': { items: categories } as never,
    'GET /api/finance/monthly-closings': { items: closings } as never,
    'GET /api/finance/groups': { items: [] } as never,
    ...handlers,
  })
}

// 필터 상태는 가계부 레이아웃의 Provider가 갖는다 — 여기서는 같은 모양의 로컬 상태로 준다
function ListWithFilters({ month, initial }: { month: string; initial: Partial<AssetFilters> }) {
  const [filters, setFilters] = useState<AssetFilters>({ ...EMPTY_ASSET_FILTERS, ...initial })
  return <AssetRecordList month={month} filters={filters} onFiltersChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))} />
}
const renderList = (initial: Partial<AssetFilters> = {}) => renderApp(<ListWithFilters month="2026-08" initial={initial} />)

describe('AssetRecordList', () => {
  it('categoryPath가 주어지면 그 카테고리(하위 포함) 기록만 표시한다', async () => {
    setup({
      categories: [
        { id: 'root-a', name: 'A', children: [] },
        { id: 'root-b', name: 'B', children: [] },
      ],
      snapshots: [
        snapshot({ id: 'a1', categoryId: 'root-a', accountName: '계좌A' }),
        snapshot({ id: 'b1', categoryId: 'root-b', accountName: '계좌B' }),
      ],
    })
    renderList({ categoryPath: ['root-a'] })

    expect((await screen.findAllByText('계좌A')).length).toBeGreaterThan(0)
    expect(screen.queryByText('계좌B')).not.toBeInTheDocument()
  })

  it('걸어 둔 카테고리가 지워졌으면 남은 상위까지만 거른다', async () => {
    setup({ categories: [{ id: 'root-a', name: 'A', children: [] }], snapshots: [snapshot({ id: 'a1', categoryId: 'root-a', accountName: '계좌A' })] })
    renderList({ categoryPath: ['deleted'] })
    expect((await screen.findAllByText('계좌A')).length).toBeGreaterThan(0)
  })

  it('선택한 달(month)을 쿼리로 넘긴다 — 월 필터는 서버가 한다', async () => {
    const { requests } = setup({ snapshots: [snapshot({})] })
    renderList()
    await screen.findByRole('table', { name: '자산 기록' })
    expect(requests.find((r) => r.path === '/api/finance/asset-snapshots')?.query.get('month')).toBe('2026-08')
  })

  it('메모 검색은 대소문자를 무시한 부분 일치로 거르고, 일치하는 행이 없으면 입력창을 유지한 채 조건 빈 상태를 보인다', async () => {
    const user = userEvent.setup()
    setup({ snapshots: [snapshot({ id: 'a1', memo: 'Global ETF', accountName: '계좌A' }), snapshot({ id: 'a2', memo: '예금', accountName: '계좌B' })] })
    renderList()

    const input = await screen.findByRole('searchbox', { name: '메모 검색' })
    await user.type(input, 'etf')
    expect(screen.getAllByText('계좌A').length).toBeGreaterThan(0)
    expect(screen.queryByText('계좌B')).not.toBeInTheDocument()

    await user.clear(input)
    await user.type(input, '없는메모')
    expect(screen.getByText('조건에 맞는 자산 기록이 없습니다.')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: '메모 검색' })).toBeInTheDocument()
  })

  it('데스크탑 표 스크롤 컨테이너는 키보드로 스크롤할 수 있는 region이다', async () => {
    setup({ snapshots: [snapshot({})] })
    renderList()
    expect(await screen.findByRole('region', { name: '자산 기록 표' })).toHaveAttribute('tabindex', '0')
  })

  it('기록 점검이 완료된 달이면 수정·삭제·선택 체크박스를 비활성화한다', async () => {
    setup({ snapshots: [snapshot({})], closings: [{ month: '2026-08', completed: true }] })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    await waitFor(() => expect(within(desktopTable).getAllByLabelText('투자 미래에셋증권 삭제')[0]).toBeDisabled())
    expect(within(desktopTable).getAllByLabelText('투자 미래에셋증권 수정')[0]).toHaveAttribute('title', expect.stringContaining('기록 점검이 완료된 달'))
    expect(within(desktopTable).getAllByRole('checkbox').find((el) => el.getAttribute('aria-label')?.includes('선택'))).toHaveAttribute('aria-disabled', 'true')
  })

  it('로딩 중에는 로딩 문구를 표시한다', () => {
    setup({ handlers: { 'GET /api/finance/asset-snapshots': (() => new Promise(() => {})) as never } })
    renderList()
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
  })

  it('조회 실패 시 에러 섹션을 표시한다', async () => {
    setup({ handlers: { 'GET /api/finance/asset-snapshots': apiError(500) } })
    renderList()
    expect(await screen.findByText('자산 기록을 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('기록이 없으면 빈 상태를 표시한다', async () => {
    setup()
    renderList()
    expect(await screen.findByText(/선택한 달에 자산 기록이 없습니다/)).toBeInTheDocument()
  })

  it('금액과 카테고리를 포맷팅해 표시하고 수정·복제 링크를 연결한다', async () => {
    setup({ snapshots: [snapshot({})] })
    renderList()

    expect((await screen.findAllByText('1,000,000원')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('투자').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /수정$/ })[0]).toHaveAttribute('href', '/finance/a1/edit?month=2026-08')
    expect(screen.getAllByRole('link', { name: /복제$/ })[0]).toHaveAttribute('href', '/finance/new?duplicateFrom=a1&month=2026-08')
  })

  it('그룹 소유 기록에만 데스크톱·모바일 모두 공유 배지를 붙인다', async () => {
    setup({ snapshots: [snapshot({ id: 'a1', groupId: 'g1' }), snapshot({ id: 'a2' })] })
    renderList()

    expect(await screen.findAllByText('공유')).toHaveLength(2)
  })

  it('컬럼 순서(기준일·카테고리·소유자·기관·계좌명·운용전략·시장·자산군·금액·메모)대로 값을 표시한다', async () => {
    setup({
      snapshots: [snapshot({
        categoryName: '일반계좌', accountOwner: '나', assetClass: 'EQUITY', market: 'GLOBAL', strategy: 'VR', memo: '해외ETF 적립', accountName: '미래에셋증권', accountInstitution: '미래에셋', amount: 1_000_000,
      })],
    })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const dataRow = within(desktopTable).getAllByRole('row')[1]
    const cellTexts = within(dataRow).getAllByRole('cell').map((cell) => cell.textContent)

    // [체크박스, 기준일, 카테고리, 소유자, 기관, 계좌명, 운용전략, 시장, 자산군, 금액, 메모, 작업]
    // 카테고리·계좌명 칸에는 2xl 미만에서만 보이는 보조 줄(시장·자산군, 소유자·기관·운용전략)이 함께 들어 있다
    expect(cellTexts[2]).toBe('일반계좌해외 · 주식')
    expect(cellTexts[3]).toBe('나')
    expect(cellTexts[4]).toBe('미래에셋')
    expect(cellTexts[5]).toBe('미래에셋증권나 · 미래에셋 · VR')
    expect(cellTexts[6]).toBe('VR')
    expect(cellTexts[7]).toBe('해외')
    expect(cellTexts[8]).toBe('주식')
    expect(cellTexts[9]).toContain('1,000,000')
    expect(cellTexts[10]).toBe('해외ETF 적립')
  })

  it('소유자·기관·계좌명·운용전략·메모가 없으면 해당 컬럼에 -로 표시한다', async () => {
    setup({ snapshots: [snapshot({ accountOwner: null, strategy: undefined, memo: undefined, accountName: undefined, accountInstitution: null })] })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const dataRow = within(desktopTable).getAllByRole('row')[1]
    const cellTexts = within(dataRow).getAllByRole('cell').map((cell) => cell.textContent)

    expect(cellTexts[3]).toBe('-')
    expect(cellTexts[4]).toBe('-')
    expect(cellTexts[5]).toBe('-')
    expect(cellTexts[6]).toBe('-')
    expect(cellTexts[10]).toBe('-')
  })

  it('모바일 카드는 메모가 있을 때만 별도 줄로 표시한다', async () => {
    setup({
      snapshots: [
        snapshot({ id: 'a-with-memo', memo: '해외ETF 적립' }),
        snapshot({ id: 'b-no-memo', categoryName: '정기예금', memo: undefined }),
      ],
    })
    renderList()

    const mobileList = await screen.findByRole('list', { name: '자산 기록' })
    const items = within(mobileList).getAllByRole('listitem')
    expect(within(items[0]).getByText('해외ETF 적립')).toBeInTheDocument()
    expect(within(items[1]).queryByText('해외ETF 적립')).not.toBeInTheDocument()
  })

  it('모바일 카드는 소유자·기관·계좌명·전략을 작업 버튼과 분리된 별도 줄로 표시하고, 모두 없으면 그 줄을 생략한다', async () => {
    setup({
      snapshots: [
        snapshot({ id: 'a-acct', accountOwner: '나', strategy: 'VR', accountName: '미래에셋증권 종합위탁', accountInstitution: '미래에셋증권' }),
        snapshot({ id: 'a-none', categoryName: '정기예금', accountName: undefined, accountInstitution: null }),
      ],
    })
    renderList()

    const items = within(await screen.findByRole('list', { name: '자산 기록' })).getAllByRole('listitem')
    expect(within(items[0]).getByText('나 · 미래에셋증권 · 미래에셋증권 종합위탁 · VR')).toBeInTheDocument()
    expect(within(items[1]).queryByText(/·.*증권/)).not.toBeInTheDocument()
  })

  it('작업 버튼(아이콘)은 복제·수정·삭제 순서로 배치된다', async () => {
    setup({ snapshots: [snapshot({})] })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const dataRow = within(desktopTable).getAllByRole('row')[1]
    const actionCell = within(dataRow).getAllByRole('cell').at(-1) as HTMLElement
    // 아이콘 전용 버튼이라 textContent가 비어있다 — DOM 순서 그대로 aria-label을 읽는다.
    const labels = Array.from(actionCell.querySelectorAll('[aria-label]')).map((el) => el.getAttribute('aria-label'))

    expect(labels).toEqual(['투자 미래에셋증권 복제', '투자 미래에셋증권 수정', '투자 미래에셋증권 삭제'])
  })

  it('행을 선택하면 선택 삭제 바가 나타나고, 누르면 확인창 없이 선택 id로 DELETE를 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({
      snapshots: [snapshot({ id: 'a1' }), snapshot({ id: 'a2', categoryName: '정기예금' })],
      handlers: { 'DELETE /api/finance/asset-snapshots/{id}': undefined as never },
    })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const rowCheckboxes = within(desktopTable).getAllByRole('checkbox').filter((el) => el.getAttribute('aria-label')?.includes('선택'))
    // 첫 번째는 헤더(전체 선택) 체크박스이므로 두 번째부터가 실제 행
    await user.click(rowCheckboxes[1])

    expect(screen.getByText('1건 선택됨')).toBeInTheDocument()
    // 일부만 선택하면 헤더는 indeterminate(mixed)
    expect(rowCheckboxes[0]).toHaveAttribute('aria-checked', 'mixed')

    await user.click(screen.getByRole('button', { name: '선택 삭제' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    await waitFor(() => expect(requests.filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual(['/api/finance/asset-snapshots/a1']))
  })

  it('선택 삭제가 진행되는 동안에도 목록이 그대로 보이고 행 삭제가 잠긴다', async () => {
    const user = userEvent.setup()
    let finish = () => {}
    const gate = new Promise<void>((resolve) => { finish = resolve })
    setup({ snapshots: [snapshot({ id: 'a1' })], handlers: { 'DELETE /api/finance/asset-snapshots/{id}': () => gate as never } })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    await user.click(within(desktopTable).getAllByRole('checkbox')[1])
    await user.click(screen.getByRole('button', { name: '선택 삭제' }))

    await waitFor(() => expect(within(screen.getByRole('table', { name: '자산 기록' })).getByRole('button', { name: '투자 미래에셋증권 삭제' })).toBeDisabled())
    finish()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('자산 기록을 삭제했습니다', expect.anything()))
  })

  it('행 단위 삭제 버튼은 확인창 없이 해당 id 하나만 DELETE한다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ snapshots: [snapshot({ id: 'a1' })], handlers: { 'DELETE /api/finance/asset-snapshots/{id}': undefined as never } })
    renderList()

    await user.click((await screen.findAllByRole('button', { name: '투자 미래에셋증권 삭제' }))[0])

    await waitFor(() => expect(requests.filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual(['/api/finance/asset-snapshots/a1']))
  })

  it('기준일 헤더를 클릭하면 정렬 방향이 토글된다', async () => {
    const user = userEvent.setup()
    setup({
      snapshots: [
        snapshot({ id: 'a1-old', entryDate: '2026-08-01', categoryName: '오래된기록' }),
        snapshot({ id: 'a2-new', entryDate: '2026-08-15', categoryName: '최신기록' }),
      ],
    })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const rows = () => within(desktopTable).getAllByRole('row').slice(1)

    // 기본 정렬: 공용 체인(카테고리·금액이 같으면 id 순)
    expect(within(rows()[0]).getByText('오래된기록')).toBeInTheDocument()

    // 처음 클릭은 내림차순(최신 먼저), 다시 클릭하면 오름차순
    await user.click(screen.getByRole('button', { name: /기준일/ }))
    expect(within(rows()[0]).getByText('최신기록')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /기준일/ }))
    expect(within(rows()[0]).getByText('오래된기록')).toBeInTheDocument()
  })

  it('소유자 헤더 정렬은 값이 없는 행을 방향과 무관하게 맨 아래에 둔다', async () => {
    const user = userEvent.setup()
    setup({
      snapshots: [
        snapshot({ id: 'a1', accountOwner: undefined, categoryName: '무소유' }),
        snapshot({ id: 'a2', accountOwner: '가나', categoryName: '가나소유' }),
        snapshot({ id: 'a3', accountOwner: '다라', categoryName: '다라소유' }),
      ],
    })
    renderList()
    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const rows = () => within(desktopTable).getAllByRole('row').slice(1)

    await user.click(screen.getByRole('button', { name: /소유자/ })) // desc
    expect(within(rows()[0]).getByText('다라소유')).toBeInTheDocument()
    expect(within(rows()[2]).getByText('무소유')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /소유자/ })) // asc
    expect(within(rows()[0]).getByText('가나소유')).toBeInTheDocument()
    expect(within(rows()[2]).getByText('무소유')).toBeInTheDocument()
  })

  it('전체 성공 시 성공 toast를 띄우고 선택을 비운다', async () => {
    const user = userEvent.setup()
    setup({ snapshots: [snapshot({ id: 'a1' })], handlers: { 'DELETE /api/finance/asset-snapshots/{id}': undefined as never } })
    renderList()

    await user.click((await screen.findAllByRole('button', { name: '투자 미래에셋증권 삭제' }))[0])

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('자산 기록을 삭제했습니다', expect.anything()))
    expect(screen.queryByText(/선택됨/)).not.toBeInTheDocument()
  })

  it('실행 취소는 삭제에 성공한 id마다 restore를 보내고, 전부 되돌리면 안내한다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({
      snapshots: [snapshot({ id: 'a1' }), snapshot({ id: 'a2', categoryName: '정기예금' })],
      handlers: { 'DELETE /api/finance/asset-snapshots/{id}': undefined as never, 'POST /api/finance/asset-snapshots/{id}/restore': undefined as never },
    })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const rowCheckboxes = within(desktopTable).getAllByRole('checkbox').filter((el) => el.getAttribute('aria-label')?.includes('선택'))
    await user.click(rowCheckboxes[1])
    await user.click(rowCheckboxes[2])
    await user.click(screen.getByRole('button', { name: '선택 삭제' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('자산 기록 2건을 삭제했습니다', expect.anything()))

    const options = vi.mocked(toast.success).mock.calls[0][1] as { action: { label: string; onClick: () => void } }
    expect(options.action.label).toBe('실행 취소')
    options.action.onClick()
    await waitFor(() =>
      expect(requests.filter((r) => r.method === 'POST').map((r) => r.path).sort()).toEqual([
        '/api/finance/asset-snapshots/a1/restore',
        '/api/finance/asset-snapshots/a2/restore',
      ]),
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('삭제를 되돌렸습니다'))
    // 되돌리기는 한 mutation이라 목록 재조회도 건수만큼이 아니라 한 번이다
    const listGets = requests.filter((r) => r.method === 'GET' && r.path === '/api/finance/asset-snapshots')
    // 첫 조회 + 삭제 뒤 무효화 1번 + 되돌리기 뒤 무효화 1번
    expect(listGets).toHaveLength(3)
  })

  it('내보내기 링크의 쿼리는 월·카테고리·메모 필터를 담는다', async () => {
    const user = userEvent.setup()
    setup({ categories: [{ id: 'root-a', name: 'A', children: [] }], snapshots: [snapshot({ categoryId: 'root-a' })] })
    renderList({ categoryPath: ['root-a'] })
    await screen.findByRole('table', { name: '자산 기록' })
    const exportQuery = () => {
      const url = new URL(screen.getByRole('link', { name: /CSV 내보내기/ }).getAttribute('href')!, 'http://x')
      expect(url.pathname).toBe('/api/finance/asset-snapshots/export')
      return Object.fromEntries(new URLSearchParams(url.search))
    }
    expect(exportQuery()).toEqual({ month: '2026-08', categoryId: 'root-a' })

    await user.type(screen.getByPlaceholderText('메모 검색'), ' 비상 ')
    expect(exportQuery()).toEqual({ month: '2026-08', categoryId: 'root-a', memo: '비상' })
  })

  it('부분 실패 시 성공·실패 건수를 안내하고, 실행 취소는 지운 건만 되돌린다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({
      snapshots: [snapshot({ id: 'a1' }), snapshot({ id: 'a2', categoryName: '정기예금' })],
      handlers: {
        'DELETE /api/finance/asset-snapshots/{id}': (req) => (req.params.id === 'a1' ? (undefined as never) : apiError(500)),
        'POST /api/finance/asset-snapshots/{id}/restore': undefined as never,
      },
    })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const rowCheckboxes = within(desktopTable).getAllByRole('checkbox').filter((el) => el.getAttribute('aria-label')?.includes('선택'))
    await user.click(rowCheckboxes[1])
    await user.click(rowCheckboxes[2])
    await user.click(screen.getByRole('button', { name: '선택 삭제' }))

    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('1건 삭제, 1건 실패', expect.anything()))

    const options = vi.mocked(toast.warning).mock.calls[0][1] as { action: { label: string; onClick: () => void } }
    expect(options.action.label).toBe('실행 취소')
    options.action.onClick()
    await waitFor(() => expect(requests.filter((r) => r.method === 'POST').map((r) => r.path)).toEqual(['/api/finance/asset-snapshots/a1/restore']))
  })

  it('한 건 삭제가 거절되면 서버 사유를 그대로 보인다', async () => {
    const user = userEvent.setup()
    setup({
      snapshots: [snapshot({ id: 'a1' })],
      handlers: { 'DELETE /api/finance/asset-snapshots/{id}': apiError(403, { detail: '다른 사용자의 기록은 삭제할 수 없습니다.' }) },
    })
    renderList()

    await user.click((await screen.findAllByRole('button', { name: '투자 미래에셋증권 삭제' }))[0])

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('다른 사용자의 기록은 삭제할 수 없습니다.'))
  })

  it('선택 삭제가 전부 거절되면 첫 실패의 서버 사유를 붙여 안내한다', async () => {
    const user = userEvent.setup()
    setup({
      snapshots: [snapshot({ id: 'a1' }), snapshot({ id: 'a2', categoryName: '정기예금' })],
      handlers: { 'DELETE /api/finance/asset-snapshots/{id}': apiError(409, { detail: '기록 점검이 완료된 달입니다.', code: 'MONTH_CLOSED' }) },
    })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const rowCheckboxes = within(desktopTable).getAllByRole('checkbox').filter((el) => el.getAttribute('aria-label')?.includes('선택'))
    await user.click(rowCheckboxes[0])
    await user.click(screen.getByRole('button', { name: '선택 삭제' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('자산 기록 2건을 삭제하지 못했습니다. 기록 점검이 완료된 달입니다.'))
  })

  it('선택한 채로 그 달이 마감되면 선택을 비운다', async () => {
    const user = userEvent.setup()
    let closed = false
    setup({
      snapshots: [snapshot({ id: 'a1' })],
      handlers: { 'GET /api/finance/monthly-closings': () => ({ items: closed ? [{ month: '2026-08', completed: true }] : [] }) as never },
    })
    const { queryClient } = renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const rowCheckboxes = within(desktopTable).getAllByRole('checkbox').filter((el) => el.getAttribute('aria-label')?.includes('선택'))
    await user.click(rowCheckboxes[1])
    expect(screen.getByText('1건 선택됨')).toBeInTheDocument()

    closed = true
    await act(() => invalidateApiPaths(queryClient, ['/api/finance/monthly-closings']))

    await waitFor(() => expect(screen.queryByText(/선택됨/)).not.toBeInTheDocument())
  })

  it('전체 선택은 보이는 행을 모두 고르고 다시 누르면 비우며, 필터를 바꾸면 선택이 풀린다', async () => {
    const user = userEvent.setup()
    setup({ snapshots: [snapshot({ id: 'a1', memo: '비상금' }), snapshot({ id: 'a2', memo: '적립' })] })
    renderList()

    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })
    const selectAll = within(desktopTable).getByRole('checkbox', { name: '전체 선택' })
    await user.click(selectAll)
    expect(screen.getByText('2건 선택됨')).toBeInTheDocument()
    expect(selectAll).toBeChecked()

    await user.click(within(desktopTable).getAllByRole('checkbox')[1])
    expect(screen.getByText('1건 선택됨')).toBeInTheDocument()
    expect(selectAll).toBePartiallyChecked()

    await user.click(selectAll)
    await user.click(selectAll)
    expect(screen.queryByText(/선택됨/)).not.toBeInTheDocument()

    await user.click(selectAll)
    await user.type(screen.getByRole('searchbox', { name: '메모 검색' }), '비상금')
    expect(screen.queryByText(/선택됨/)).not.toBeInTheDocument()
  })

  it('금액 헤더 정렬은 문자열이 아니라 숫자 크기로 비교한다', async () => {
    const user = userEvent.setup()
    setup({ snapshots: [snapshot({ id: 'a1', amount: 9_000, memo: '작은' }), snapshot({ id: 'a2', amount: 10_000, memo: '큰' })] })
    renderList()
    const desktopTable = await screen.findByRole('table', { name: '자산 기록' })

    await user.click(within(desktopTable).getByRole('button', { name: /금액/ }))
    expect(within(within(desktopTable).getAllByRole('row')[1]).getByText('큰')).toBeInTheDocument()
  })
})
