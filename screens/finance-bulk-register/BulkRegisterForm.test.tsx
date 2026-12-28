import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { ReactNode } from 'react'
import { describe, it, expect } from 'vitest'
import { useRouter } from 'next/navigation'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { testLabelOf } from '@domains/meta/__fixtures__/testMeta'
import { BULK_REGISTER_MAX_ITEMS } from '@domains/finance/model/inputLimits'
import { bulkRegisterPreviewQuery } from '@domains/finance/model/aggregateQueries'
import { AssetFilterProvider, useAssetFilters } from '@domains/finance/ui/AssetFilterProvider'
import { BulkRegisterForm } from './BulkRegisterForm'

// 서버 미리보기 트리 — 대분류(월급, 하위 카테고리 있음) > 소분류(기본급, 리프) 2단. 대분류는 전체 토글을
// 갖고 소분류(리프)는 갖지 않는다는 규칙을 함께 검증하기 위해 일부러 중첩 구조로 둔다.
const incomePath = [{ id: 'cat-income-root', name: '월급', sortOrder: 0 }, { id: 'cat-income', name: '기본급', sortOrder: 0 }]
const incomeItem = (id: string, memo: string, amount: number) => ({
  id, categoryId: 'cat-income', categoryName: '기본급', categoryPath: incomePath, memo, amount,
})
const incomeNodes = [{
  id: 'cat-income-root', name: '월급', sortOrder: 0, items: [],
  children: [{ id: 'cat-income', name: '기본급', sortOrder: 0, items: [incomeItem('t1', '8월급', 3650000), incomeItem('t2', '용돈', 100000)], children: [] }],
}]


const EMPTY_MONTH = { asset: [], income: [], expense: [], saving: [] }
// 소스월(2026-07)에만 기록이 있고 대상월은 비어 있다 — 대상월에 기록이 있으면 확정 전에 확인을 거친다
const sourceOnly = (preview: unknown) => (req: ApiRequest) => (req.query.get('sourceMonth') === '2026-07' ? preview : EMPTY_MONTH) as never

interface SetupOptions {
  assetNodes?: unknown[]
  closings?: { month: string; completed: boolean }[]
  groups?: { id: string }[]
  handlers?: Parameters<typeof mockApi>[0]
}

function setup({ assetNodes = [], closings = [], groups = [], handlers = {} }: SetupOptions = {}) {
  return mockApi({
    'GET /api/finance/bulk-register/preview': sourceOnly({ asset: assetNodes, income: incomeNodes, expense: [], saving: [] }),
    'GET /api/finance/monthly-closings': { items: closings } as never,
    'GET /api/finance/groups': { items: groups } as never,
    'POST /api/finance/bulk-register': { assetSuccessCount: 0, transactionSuccessCount: 1, failures: [], failedItems: [] },
    ...handlers,
  })
}

// 등록하면 자산 목록 필터를 비운다 — 가계부 레이아웃의 Provider 안에서 그린다
function MemoFilter() {
  const { filters, setFilters } = useAssetFilters()
  return <button type="button" onClick={() => setFilters({ memoQuery: '연금' })}>{`필터:${filters.memoQuery}`}</button>
}
const renderInLedger = (form: ReactNode) => renderApp(<AssetFilterProvider><MemoFilter />{form}</AssetFilterProvider>)
const renderForm = () => renderInLedger(<BulkRegisterForm defaultSourceMonth="2026-07" defaultTargetMonth="2026-08" />)
const submitRequest = (api: ReturnType<typeof mockApi>) => api.requests.find((r) => r.method === 'POST' && r.path === '/api/finance/bulk-register')
const submitRequests = (api: ReturnType<typeof mockApi>) => api.requests.filter((r) => r.method === 'POST' && r.path === '/api/finance/bulk-register')
const memosOf = (request: ApiRequest) => (request.body as { transactions: { memo: string }[] }).transactions.map((t) => t.memo)
const isGroupRequest = (request: ApiRequest) => request.query.get('shareToGroup') === 'true'
const submitButtons = () => screen.getAllByRole('button', { name: '일괄 등록하기' })

const NOT_FOUND_MESSAGE = '카테고리나 계좌를 찾을 수 없습니다.'
const notFound = (kind: 'ASSET' | 'TRANSACTION', index: number) => ({ kind, index, code: 'NOT_FOUND' as const, message: NOT_FOUND_MESSAGE })
const failureReason = `${testLabelOf('financeBulkFailureCodes', 'NOT_FOUND')} · ${NOT_FOUND_MESSAGE}`

describe('BulkRegisterForm', () => {
  it('대상월이 기록 점검 완료된 달이면 확정 버튼을 비활성화하고 안내를 표시한다', async () => {
    setup({ closings: [{ month: '2026-08', completed: true }] })
    renderForm()

    expect(await screen.findByText('2026년 8월은 기록 점검이 완료되어 잠겨 있습니다.')).toBeInTheDocument()
    for (const button of submitButtons()) {
      expect(button).toBeDisabled()
    }
  })

  it('소스월 전환 중(이전 소스월 미리보기 placeholder)엔 확정 버튼을 막는다', async () => {
    const user = userEvent.setup()
    setup({
      handlers: {
        'GET /api/finance/bulk-register/preview': (req) =>
          req.query.get('sourceMonth') === '2026-07'
            ? ({ asset: [], income: incomeNodes, expense: [], saving: [] } as never)
            : new Promise<never>(() => {}),
      },
    })
    renderForm()
    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })

    await user.click(screen.getByRole('button', { name: '소스 2026년 7월' }))
    await user.click(screen.getByRole('button', { name: '2026년 6월' }))

    await waitFor(() => submitButtons().forEach((button) => expect(button).toBeDisabled()))
  })

  it('빈 달에 등록한 뒤 방금 저장한 기록을 이미 있던 기록으로 안내하지 않는다', async () => {
    const user = userEvent.setup()
    const source = { asset: [], income: incomeNodes, expense: [], saving: [] }
    let saved = false
    let refetchedTarget = 0
    setup({ handlers: {
      'GET /api/finance/bulk-register/preview': (req: ApiRequest) => {
        if (req.query.get('sourceMonth') === '2026-07') return source as never
        if (saved) refetchedTarget += 1
        return (saved ? source : EMPTY_MONTH) as never
      },
      'POST /api/finance/bulk-register': () => {
        saved = true
        return { assetSuccessCount: 0, transactionSuccessCount: 1, failures: [], failedItems: [] } as never
      },
    } })
    const seen: string[] = []
    const observer = new MutationObserver(() => { if (screen.queryByText(/이미 기록/)) seen.push('안내') })
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    renderForm()
    await waitFor(() => expect(submitButtons()[0]).toBeEnabled())
    await user.click(submitButtons()[0])
    await waitFor(() => expect(refetchedTarget).toBeGreaterThan(0))
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    observer.disconnect()
    expect(seen).toEqual([])
  })

  describe('대상월에 이미 기록이 있을 때', () => {
    const source = { asset: [], income: incomeNodes, expense: [], saving: [] }
    const target = { asset: [], income: [{ ...incomeNodes[0].children[0], items: [incomeItem('old', '이미 있던 기록', 1000)] }], expense: [], saving: [] }
    const DIALOG_TITLE = '이미 기록이 있는 달에 등록하시겠습니까?'
    const previews = (targetReply: unknown) => ({
      'GET /api/finance/bulk-register/preview': (req: ApiRequest) => (req.query.get('sourceMonth') === '2026-07' ? source : targetReply) as never,
    })

    it('건수를 알리고, 확인해야 등록한다', async () => {
      const user = userEvent.setup()
      const api = setup({ handlers: previews(target) })
      renderForm()
      expect(await screen.findByText(/2026년 8월에 이미 기록 1건이 있습니다\./)).toBeInTheDocument()

      await user.click(submitButtons()[0])
      const dialog = await screen.findByRole('alertdialog', { name: DIALOG_TITLE })
      expect(submitRequest(api)).toBeUndefined()
      await user.click(within(dialog).getByRole('button', { name: '등록' }))

      await waitFor(() => expect(submitRequest(api)).toBeDefined())
      await waitFor(() => expect(useRouter().push).toHaveBeenCalledWith('/finance'))
    })

    it('취소하면 보내지 않는다', async () => {
      const user = userEvent.setup()
      const api = setup({ handlers: previews(target) })
      renderForm()
      await screen.findByText(/이미 기록 1건이 있습니다/)
      await user.click(submitButtons()[0])
      await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '취소' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(submitRequest(api)).toBeUndefined()
    })

    it('대상월 조회에 실패하면 막지 않고 확인하지 못했다고 알린 뒤 등록한다', async () => {
      const user = userEvent.setup()
      const api = setup({ handlers: previews(apiError(500)) })
      renderForm()
      await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
      await waitFor(() => expect(submitButtons()[0]).toBeEnabled())
      await user.click(submitButtons()[0])
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog).toHaveAccessibleDescription(/2026년 8월에 이미 기록이 있는지 확인하지 못했습니다\./)
      await user.click(within(dialog).getByRole('button', { name: '등록' }))
      await waitFor(() => expect(submitRequest(api)).toBeDefined())
    })

    it.each([
      ['다시 받는 중이면', () => new Promise(() => {})],
      ['다시 받지 못했으면', () => apiError(500)],
    ])('저장 응답을 받지 못한 뒤 비어 있던 대상월을 %s 확인을 거친다', async (_, refetchReply) => {
      const user = userEvent.setup()
      let posted = 0
      const api = setup({
        handlers: {
          'GET /api/finance/bulk-register/preview': (req: ApiRequest) => (req.query.get('sourceMonth') === '2026-07' ? source : posted > 0 ? refetchReply() : EMPTY_MONTH) as never,
          'POST /api/finance/bulk-register': () => { posted += 1; return apiError(502) as never },
        },
      })
      renderForm()
      const row = await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
      await waitFor(() => expect(submitButtons()[0]).toBeEnabled())
      await user.click(submitButtons()[0])
      await waitFor(() => expect(row).not.toBeChecked())

      await user.click(row)
      await waitFor(() => expect(submitButtons()[0]).toBeEnabled())
      await user.click(submitButtons()[0])
      expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(/이미 기록이 있는지 확인하지 못했습니다\./)
      expect(submitRequests(api)).toHaveLength(1)
    })

    it('연결이 끊겨 대상월을 다시 받지 못하는 동안에도 확인을 거친다', async () => {
      const user = userEvent.setup()
      let posted = 0
      const api = setup({ handlers: { 'POST /api/finance/bulk-register': () => {
        posted += 1
        if (posted === 1) onlineManager.setOnline(false)
        return apiError(502) as never
      } } })
      renderForm()
      const row = await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
      await waitFor(() => expect(submitButtons()[0]).toBeEnabled())
      try {
        await user.click(submitButtons()[0])
        await waitFor(() => expect(row).not.toBeChecked())
        await user.click(row)
        await waitFor(() => expect(submitButtons()[0]).toBeEnabled())
        await user.click(submitButtons()[0])
        expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(/이미 기록이 있는지 확인하지 못했습니다\./)
        expect(submitRequests(api)).toHaveLength(1)
      } finally {
        act(() => onlineManager.setOnline(true))
      }
    })

    it('다시 받는 동안 연 확인창은, 비어 있다고 확인되면 안내를 바꾼다', async () => {
      const user = userEvent.setup()
      let finishRefetch = () => {}
      setup({ handlers: previews(new Promise((resolve) => { finishRefetch = () => resolve(EMPTY_MONTH) })) })
      // 예전에 받아 둔 빈 달 — 화면을 열면 다시 받는다
      const queryClient = createQueryClient()
      queryClient.setQueryData(bulkRegisterPreviewQuery($api, '2026-08').queryKey, EMPTY_MONTH, { updatedAt: 1 })
      renderApp(<AssetFilterProvider><BulkRegisterForm defaultSourceMonth="2026-07" defaultTargetMonth="2026-08" /></AssetFilterProvider>, { queryClient })
      await waitFor(() => expect(submitButtons()[0]).toBeEnabled())
      await user.click(submitButtons()[0])
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog).toHaveAccessibleDescription(/확인하지 못했습니다\./)
      act(() => finishRefetch())
      await waitFor(() => expect(dialog).toHaveAccessibleDescription(/2026년 8월에는 아직 기록이 없습니다\./))
      expect(dialog).toHaveAccessibleName('2026년 8월에 등록하시겠습니까?')
    })

    it('일부 실패 뒤 다시 확정할 때는 방금 저장한 줄을 세지 않는다', async () => {
      const user = userEvent.setup()
      let posted = 0
      const api = setup({
        handlers: {
          // 첫 등록이 한 건을 저장한 뒤로는 대상월 조회에 그 한 건이 나온다
          'GET /api/finance/bulk-register/preview': (req: ApiRequest) => (req.query.get('sourceMonth') === '2026-07' ? source : posted > 0 ? target : EMPTY_MONTH) as never,
          'POST /api/finance/bulk-register': () => {
            posted += 1
            return (posted === 1
              ? { assetSuccessCount: 0, transactionSuccessCount: 1, failures: [], failedItems: [notFound('TRANSACTION', 1)] }
              : { assetSuccessCount: 0, transactionSuccessCount: 1, failures: [], failedItems: [] }) as never
          },
        },
      })
      renderForm()
      await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
      await waitFor(() => expect(submitButtons()[0]).toBeEnabled())
      await user.click(submitButtons()[0])
      await waitFor(() => expect(toast.warning).toHaveBeenCalled())
      expect(screen.queryByText(/이미 기록/)).not.toBeInTheDocument()

      await waitFor(() => expect(submitButtons()[0]).toBeEnabled())
      await user.click(submitButtons()[0])
      await waitFor(() => expect(submitRequests(api)).toHaveLength(2))
    })
  })

  it('자산 행은 1줄 계좌명·기관·소유자, 2줄 시장·자산군·운용전략으로 표시한다', async () => {
    setup({
      assetNodes: [{
        id: 'f1000000-0000-4000-8000-000000000403', name: '투자', sortOrder: 0, children: [],
        items: [{
          id: 'a1', categoryId: 'f1000000-0000-4000-8000-000000000403', categoryName: '투자',
          categoryPath: [{ id: 'f1000000-0000-4000-8000-000000000403', name: '투자', sortOrder: 0 }],
          assetClass: 'EQUITY', market: 'GLOBAL', amount: 2350000, strategy: 'VR', memo: '적립',
          accountName: '미래에셋 종합위탁', accountInstitution: '미래에셋증권', accountOwner: '홍길동',
        }],
      }],
    })
    renderForm()

    const accountLine = (await screen.findByText('미래에셋 종합위탁')).closest('p') as HTMLElement
    expect(accountLine).toHaveTextContent('미래에셋 종합위탁 · 미래에셋증권 · 홍길동')
    expect(screen.getByText('해외 · 주식 · VR')).toBeInTheDocument()
  })

  it('자산 행은 메모를 보여 같은 "계좌 미지정" 항목끼리 구분하게 한다', async () => {
    setup({
      assetNodes: [{
        id: 'cat-savings', name: '예적금', sortOrder: 0, children: [],
        items: [{
          id: 'a1', categoryId: 'cat-savings', categoryName: '예적금', categoryPath: [{ id: 'cat-savings', name: '예적금', sortOrder: 0 }],
          assetClass: 'CASH', market: 'DOMESTIC', amount: 13_000_000, memo: '비상금',
        }],
      }],
    })
    renderForm()

    expect(await screen.findByText('계좌 미지정')).toBeInTheDocument()
    expect(screen.getByText('비상금')).toBeInTheDocument()
  })

  it('행의 포함 토글을 끄면 확정 시 해당 항목이 요청에서 빠진다', async () => {
    const user = userEvent.setup()
    const api = setup()
    renderForm()

    await user.click(await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' }))
    await user.click(submitButtons()[0])

    await waitFor(() => expect(submitRequest(api)).toBeDefined())
    expect(submitRequest(api)!.body).toMatchObject({
      transactions: [expect.objectContaining({ categoryId: 'cat-income', memo: '용돈', amount: 100000 })],
    })
  })

  it('포함된 항목은 대상월 마지막 일자로 요청에 담긴다', async () => {
    const user = userEvent.setup()
    const api = setup()
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    await user.click(submitButtons()[0])

    await waitFor(() => expect(submitRequest(api)).toBeDefined())
    expect(submitRequest(api)!.body).toMatchObject({
      transactions: expect.arrayContaining([
        expect.objectContaining({ categoryId: 'cat-income', transactionDate: '2026-08-31', amount: 3650000 }),
      ]),
    })
  })

  it('섹션 전체 토글을 끄면 하위 행이 모두 제외된다', async () => {
    const user = userEvent.setup()
    setup()
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    await user.click(screen.getByRole('switch', { name: '수입 전체 포함' }))
    // 끄면 접히므로 다시 펼쳐 줄을 본다
    await user.click(screen.getByRole('button', { name: '수입' }))

    expect(screen.getByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })).not.toBeChecked()
    expect(screen.getByRole('switch', { name: '기본급 용돈 100,000원 포함' })).not.toBeChecked()
    for (const btn of submitButtons()) {
      expect(btn).toBeDisabled()
    }
  })

  it('대분류 전체 토글을 끄면 하위 행과 섹션 전체 토글도 함께 꺼진다', async () => {
    const user = userEvent.setup()
    setup()
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    await user.click(screen.getByRole('switch', { name: '월급 전체 포함' }))
    // 끄면 접히므로 다시 펼쳐 줄을 본다
    await user.click(screen.getByRole('button', { name: '월급' }))

    expect(screen.getByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })).not.toBeChecked()
    expect(screen.getByRole('switch', { name: '수입 전체 포함' })).not.toBeChecked()
  })

  it('접기 버튼은 줄만 숨기고 등록 여부는 바꾸지 않는다', async () => {
    const user = userEvent.setup()
    const api = setup()
    renderForm()
    const collapse = await screen.findByRole('button', { name: '수입' })
    expect(collapse).toHaveAccessibleDescription('2건 중 2건 등록')

    await user.click(collapse)
    expect(collapse).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('switch', { name: '기본급 용돈 100,000원 포함' })).not.toBeInTheDocument()

    await user.click(submitButtons()[0])
    await waitFor(() => expect(submitRequest(api)).toBeDefined())
    expect(memosOf(submitRequest(api)!)).toEqual(['8월급', '용돈'])
  })

  it('전체 포함을 끄면 접고 켜면 접어 둔 대분류까지 펼친다', async () => {
    const user = userEvent.setup()
    setup()
    renderForm()
    await user.click(await screen.findByRole('switch', { name: '월급 전체 포함' }))
    expect(screen.getByRole('button', { name: '월급' })).toHaveAttribute('aria-expanded', 'false')

    // 하위가 모두 꺼졌으니 구역 스위치는 꺼진 상태다 — 켜면 다시 등록될 줄이 모두 보인다
    await user.click(screen.getByRole('switch', { name: '수입 전체 포함' }))
    expect(screen.getByRole('switch', { name: '기본급 용돈 100,000원 포함' })).toBeChecked()

    await user.click(screen.getByRole('switch', { name: '수입 전체 포함' }))
    expect(screen.getByRole('button', { name: '수입' })).toHaveAccessibleDescription('2건 중 0건 등록')
    expect(screen.queryByRole('button', { name: '월급' })).not.toBeInTheDocument()
  })

  it('접힌 구역의 줄이 실패하면 그 구역과 대분류를 펼쳐 사유를 보인다', async () => {
    const user = userEvent.setup()
    setup({ handlers: { 'POST /api/finance/bulk-register': { assetSuccessCount: 0, transactionSuccessCount: 1, failures: [], failedItems: [notFound('TRANSACTION', 1)] } } })
    renderForm()
    await user.click(await screen.findByRole('button', { name: '월급' }))
    await user.click(screen.getByRole('button', { name: '수입' }))
    await user.click(submitButtons()[0])

    expect(await screen.findByText(`등록 실패 · ${failureReason}`)).toBeInTheDocument()
  })

  it('소스월을 바꾸는 중에 꺼서 접어도, 새 달의 줄이 오면 펼쳐 보인다', async () => {
    const user = userEvent.setup()
    let sendJune = () => {}
    const juneNodes = [{ ...incomeNodes[0], children: [{ ...incomeNodes[0].children[0], items: [incomeItem('t6', '6월급', 3000000)] }] }]
    setup({
      handlers: {
        'GET /api/finance/bulk-register/preview': (req) =>
          req.query.get('sourceMonth') === '2026-07'
            ? ({ asset: [], income: incomeNodes, expense: [], saving: [] } as never)
            : new Promise<never>((resolve) => { sendJune = () => resolve({ asset: [], income: juneNodes, expense: [], saving: [] } as never) }),
      },
    })
    renderForm()
    await screen.findByRole('button', { name: '수입' })
    await user.click(screen.getByRole('button', { name: '소스 2026년 7월' }))
    await user.click(screen.getByRole('button', { name: '2026년 6월' }))
    // 아직 7월 줄이 보인다
    await user.click(screen.getByRole('switch', { name: '수입 전체 포함' }))
    expect(screen.getByRole('button', { name: '수입' })).toHaveAttribute('aria-expanded', 'false')

    sendJune()
    expect(await screen.findByRole('switch', { name: '기본급 6월급 3,000,000원 포함' })).toBeChecked()
  })

  it('대상월을 바꿔 저장된 줄이 다시 등록 대상이 되면 접힌 구역을 펼친다', async () => {
    const user = userEvent.setup()
    setup({ handlers: { 'POST /api/finance/bulk-register': { assetSuccessCount: 0, transactionSuccessCount: 1, failures: [], failedItems: [notFound('TRANSACTION', 1)] } } })
    renderForm()
    await screen.findByRole('button', { name: '수입' })
    await user.click(submitButtons()[0])
    await screen.findByText(`등록 실패 · ${failureReason}`)
    await user.click(screen.getByRole('switch', { name: '수입 전체 포함' }))
    expect(screen.getByRole('button', { name: '수입' })).toHaveAttribute('aria-expanded', 'false')

    await user.click(screen.getByRole('button', { name: '대상 2026년 8월' }))
    await user.click(screen.getByRole('button', { name: '2026년 9월' }))
    expect(screen.getByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })).toBeChecked()
  })

  it('접힌 구역의 줄이 응답을 받지 못하면 펼쳐 포함이 꺼진 것을 보인다', async () => {
    const user = userEvent.setup()
    setup({ handlers: { 'POST /api/finance/bulk-register': apiError(502) } })
    renderForm()
    await user.click(await screen.findByRole('button', { name: '수입' }))
    await user.click(submitButtons()[0])

    expect(await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })).not.toBeChecked()
  })

  it('소분류(하위 카테고리 없는 최하단 노드)는 전체 토글을 두지 않는다', async () => {
    setup()
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })

    expect(screen.queryByRole('switch', { name: '기본급 전체 포함' })).not.toBeInTheDocument()
  })

  it('일부 항목이 실패하면 이동하지 않고 실패 사유 목록을 보여주며, 다시 확정하면 실패한 줄만 보낸다', async () => {
    const user = userEvent.setup()
    const api = setup({
      handlers: {
        'POST /api/finance/bulk-register': { assetSuccessCount: 0, transactionSuccessCount: 1, failures: [`거래 2번째: ${NOT_FOUND_MESSAGE}`], failedItems: [notFound('TRANSACTION', 1)] },
      },
    })
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    await user.click(submitButtons()[0])

    expect(await screen.findByRole('heading', { name: '1건 등록, 1건 실패' })).toHaveFocus()
    expect(screen.getByRole('list', { name: '실패한 항목' })).toHaveTextContent(`기본급 용돈 100,000원: ${failureReason}`)
    expect(toast.warning).toHaveBeenCalledWith('1건 등록, 1건 실패')
    expect(toast.success).not.toHaveBeenCalled()
    expect(useRouter().push).not.toHaveBeenCalled()

    // 저장된 줄은 잠기고 "전체 포함"으로도 다시 켜지지 않는다
    const saved = screen.getByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    expect(saved).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('등록됨')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: '수입 전체 포함' }))
    await user.click(screen.getByRole('switch', { name: '수입 전체 포함' }))
    // 접었다 펼치며 줄이 새로 그려져 다시 찾는다
    expect(screen.getByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })).not.toBeChecked()

    await user.click(submitButtons()[0])
    await waitFor(() => expect(submitRequests(api)).toHaveLength(2))
    expect(memosOf(submitRequests(api)[1])).toEqual(['용돈'])
  })

  it('일부 실패한 월 조합은 다른 조합에서 또 실패한 뒤 돌아와도 사유와 저장된 줄이 다시 보인다', async () => {
    const user = userEvent.setup()
    setup({
      handlers: {
        'POST /api/finance/bulk-register': { assetSuccessCount: 0, transactionSuccessCount: 1, failures: [], failedItems: [notFound('TRANSACTION', 1)] },
      },
    })
    renderForm()
    const pickTarget = async (from: string, to: string) => {
      await user.click(screen.getByRole('button', { name: `대상 ${from}` }))
      await user.click(await screen.findByRole('button', { name: to }))
    }

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    await user.click(submitButtons()[0])
    await screen.findByRole('heading', { name: '1건 등록, 1건 실패' })

    await pickTarget('2026년 8월', '2026년 9월')
    expect(screen.queryByRole('heading', { name: '1건 등록, 1건 실패' })).not.toBeInTheDocument()
    await user.click(submitButtons()[0])
    await screen.findByRole('heading', { name: '1건 등록, 1건 실패' })

    await pickTarget('2026년 9월', '2026년 8월')
    // 예전 결과가 다시 보이는 것뿐이라 월을 고르던 포커스를 빼앗지 않는다
    expect(screen.getByRole('heading', { name: '1건 등록, 1건 실패' })).not.toHaveFocus()
    expect(screen.getByText('등록됨')).toBeInTheDocument()
  })

  it('등록 중에는 소스월·대상월을 바꾸지 못하게 잠근다', async () => {
    const user = userEvent.setup()
    setup({ handlers: { 'POST /api/finance/bulk-register': () => new Promise<never>(() => {}) } })
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    await user.click(submitButtons()[0])

    await waitFor(() => expect(screen.getByRole('button', { name: '대상 2026년 8월' })).toBeDisabled())
    expect(screen.getByRole('button', { name: '소스 2026년 7월' })).toBeDisabled()
  })

  it('자산이나 거래가 한 번 등록 상한(500건)을 넘으면 확정을 막고 이유를 보인다', async () => {
    const items = Array.from({ length: BULK_REGISTER_MAX_ITEMS + 1 }, (_, i) => incomeItem(`t${i}`, `메모${i}`, 1000))
    setup({
      handlers: {
        'GET /api/finance/bulk-register/preview': { asset: [], income: [{ ...incomeNodes[0].children[0], items }], expense: [], saving: [] } as never,
      },
    })
    renderForm()

    expect(await screen.findByText(/자산과 거래는 각각 500건까지/)).toBeInTheDocument()
    expect(screen.getByText('일괄 등록하기').closest('button')).toBeDisabled()
  })

  it('전부 실패하면(저장된 것 없음) 실패 사유를 보여주고 다시 확정할 수 있다', async () => {
    const user = userEvent.setup()
    setup({
      handlers: {
        'POST /api/finance/bulk-register': {
          assetSuccessCount: 0, transactionSuccessCount: 0,
          failures: [`거래 1번째: ${NOT_FOUND_MESSAGE}`, `거래 2번째: ${NOT_FOUND_MESSAGE}`],
          failedItems: [notFound('TRANSACTION', 0), notFound('TRANSACTION', 1)],
        },
      },
    })
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    await user.click(submitButtons()[0])

    expect(await screen.findByRole('heading', { name: '0건 등록, 2건 실패' })).toBeInTheDocument()
    expect(screen.getByText('저장된 항목은 없습니다. 원인을 고친 뒤 다시 등록할 수 있습니다.')).toBeInTheDocument()
    expect(submitButtons()[0]).toBeEnabled()
  })

  it('실패 항목은 요청 순번으로 화면 행을 찾아 그 줄에 사유를 붙인다(포함을 끈 줄은 요청 순번에서 빠진다)', async () => {
    const user = userEvent.setup()
    const api = setup({
      assetNodes: [{
        id: 'f1000000-0000-4000-8000-000000000403', name: '투자', sortOrder: 0, children: [],
        items: [{
          id: 'a1', categoryId: 'f1000000-0000-4000-8000-000000000403', categoryName: '투자',
          categoryPath: [{ id: 'f1000000-0000-4000-8000-000000000403', name: '투자', sortOrder: 0 }],
          assetClass: 'EQUITY', market: 'GLOBAL', amount: 2350000, memo: '적립',
        }],
      }],
      handlers: {
        'POST /api/finance/bulk-register': {
          assetSuccessCount: 0, transactionSuccessCount: 0,
          failures: [`자산 1번째: ${NOT_FOUND_MESSAGE}`, `거래 1번째: ${NOT_FOUND_MESSAGE}`],
          failedItems: [notFound('ASSET', 0), notFound('TRANSACTION', 0)],
        },
      },
    })
    renderForm()

    // 첫 거래 줄(8월급)을 빼면 용돈이 요청 transactions의 0번째가 된다
    await user.click(await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' }))
    await user.click(submitButtons()[0])
    await screen.findByRole('heading', { name: '0건 등록, 2건 실패' })
    expect((submitRequest(api)!.body as { transactions: { memo: string }[] }).transactions.map((t) => t.memo)).toEqual(['용돈'])

    expect(screen.getByRole('textbox', { name: '기본급 용돈 100,000원 금액' })).toHaveAccessibleDescription(new RegExp(`등록 실패 · ${failureReason}`))
    expect(screen.getByRole('textbox', { name: '투자 적립 2,350,000원 금액' })).toHaveAccessibleDescription(new RegExp(`등록 실패 · ${failureReason}`))
    expect(screen.getByRole('textbox', { name: '기본급 8월급 3,650,000원 금액' })).not.toHaveAccessibleDescription(/등록 실패/)
    // 목록은 화면 행 순서(자산 → 수입)로 행 이름을 붙인다
    const listItems = within(screen.getByRole('list', { name: '실패한 항목' })).getAllByRole('listitem').map((li) => li.textContent)
    expect(listItems).toEqual([`투자 적립 2,350,000원: ${failureReason}`, `기본급 용돈 100,000원: ${failureReason}`])
  })

  it('요청 순번으로 행을 찾지 못한 실패는 종류·순번 문구로 목록에만 보인다', async () => {
    const user = userEvent.setup()
    setup({
      handlers: {
        'POST /api/finance/bulk-register': { assetSuccessCount: 0, transactionSuccessCount: 2, failures: [`거래 3번째: ${NOT_FOUND_MESSAGE}`], failedItems: [notFound('TRANSACTION', 2)] },
      },
    })
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    await user.click(submitButtons()[0])

    expect(await screen.findByRole('list', { name: '실패한 항목' })).toHaveTextContent(`${testLabelOf('financeBulkItemKinds', 'TRANSACTION')} 3번째: ${failureReason}`)
    expect(screen.queryByText(/^등록 실패 ·/)).not.toBeInTheDocument()
  })

  it('failedItems가 없는 응답(이전 서버)이면 failures 문구를 그대로 보인다', async () => {
    const user = userEvent.setup()
    setup({
      handlers: {
        'POST /api/finance/bulk-register': { assetSuccessCount: 0, transactionSuccessCount: 1, failures: ['거래(용돈): 카테고리 없음'] } as never,
      },
    })
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    await user.click(submitButtons()[0])

    expect(await screen.findByRole('heading', { name: '1건 등록, 1건 실패' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: '실패한 항목' })).toHaveTextContent('거래(용돈): 카테고리 없음')
  })

  it('소스월과 대상월이 같으면 확정을 막고 안내한다', async () => {
    setup({ handlers: { 'GET /api/finance/bulk-register/preview': { asset: [], income: incomeNodes, expense: [], saving: [] } as never } })
    renderInLedger(<BulkRegisterForm defaultSourceMonth="2026-08" defaultTargetMonth="2026-08" />)

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    expect(screen.getByText(/소스월과 대상월이 같습니다/)).toBeInTheDocument()
    expect(submitButtons()[0]).toBeDisabled()
  })

  it('포함한 줄의 금액 칸을 비우면 0원으로 보내지 않고 확정을 막는다', async () => {
    const user = userEvent.setup()
    const api = setup()
    renderForm()

    const amount = await screen.findByRole('textbox', { name: '기본급 8월급 3,650,000원 금액' })
    await user.clear(amount)

    expect(amount).toHaveValue('')
    expect(amount).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText(/금액이 빈 줄 1건/)).toBeInTheDocument()
    expect(submitButtons()[0]).toBeDisabled()

    // 그 줄을 빼면 확정할 수 있고, 빈 줄은 요청에 없다
    await user.click(screen.getByRole('switch', { name: '기본급 8월급 3,650,000원 포함' }))
    await user.click(submitButtons()[0])
    await waitFor(() => expect(submitRequest(api)).toBeDefined())
    expect((submitRequest(api)!.body as { transactions: { amount: number }[] }).transactions).toEqual([expect.objectContaining({ amount: 100000 })])
  })

  it('전부 성공하면 성공 토스트를 띄우고 /finance로 이동한다', async () => {
    const user = userEvent.setup()
    setup()
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    await user.click(submitButtons()[0])

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('1건 일괄 등록했습니다'))
    expect(useRouter().push).toHaveBeenCalledWith('/finance')
  })

  it('그룹이 없는 사용자에게는 소유 선택을 보이지 않고 개인 요청 하나만 보낸다', async () => {
    const user = userEvent.setup()
    const api = setup()
    renderForm()

    await screen.findByRole('switch', { name: '기본급 8월급 3,650,000원 포함' })
    expect(screen.queryByRole('switch', { name: /그룹으로 등록/ })).not.toBeInTheDocument()

    await user.click(submitButtons()[0])
    await waitFor(() => expect(useRouter().push).toHaveBeenCalledWith('/finance'))
    expect(submitRequests(api)).toHaveLength(1)
    expect(submitRequests(api)[0].query.has('shareToGroup')).toBe(false)
  })

  describe('개인·그룹 기록이 섞인 미리보기', () => {
    // 화면 순서: 개인1 · 그룹1 · 개인2 · 그룹2 — 요청 순번과 화면 순서가 다르다
    const items = [
      incomeItem('p1', '개인1', 1000), { ...incomeItem('g1', '그룹1', 2000), groupId: 'grp' },
      { ...incomeItem('p2', '개인2', 3000), groupId: null }, { ...incomeItem('g2', '그룹2', 4000), groupId: 'grp' },
    ]
    const setupMixed = (post: (request: ApiRequest) => unknown) => setup({
      groups: [{ id: 'grp' }],
      handlers: {
        'GET /api/finance/bulk-register/preview': sourceOnly({ asset: [], income: [{ ...incomeNodes[0].children[0], items }], expense: [], saving: [] }),
        'POST /api/finance/bulk-register': post as never,
      },
    })
    const reply = (transactionSuccessCount: number, failedItems: unknown[] = []) => ({ assetSuccessCount: 0, transactionSuccessCount, failures: [], failedItems })
    const ownerOf = (label: string, owner: '개인' | '그룹') => screen.findByRole('switch', { name: `${label} 그룹으로 등록`, checked: owner === '그룹' })

    it('원본의 소유를 기본값으로 보이고 그룹·개인을 두 요청으로 나눠 보낸다', async () => {
      const user = userEvent.setup()
      const api = setupMixed(() => reply(2))
      renderForm()

      expect(await ownerOf('기본급 개인1 1,000원', '개인')).toBeInTheDocument()
      expect(await ownerOf('기본급 그룹1 2,000원 그룹 기록', '그룹')).toBeInTheDocument()
      await user.click(submitButtons()[0])

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('4건 일괄 등록했습니다'))
      const requests = submitRequests(api)
      expect(requests).toHaveLength(2)
      expect(memosOf(requests.find(isGroupRequest)!)).toEqual(['그룹1', '그룹2'])
      expect(memosOf(requests.find((r) => !isGroupRequest(r))!)).toEqual(['개인1', '개인2'])
    })

    it('줄에서 소유를 바꾸면 바꾼 쪽 요청에 담긴다', async () => {
      const user = userEvent.setup()
      const api = setupMixed(() => reply(2))
      renderForm()

      expect(screen.queryByText(/등록할 곳 바꾼 줄/)).not.toBeInTheDocument()
      await user.click(await ownerOf('기본급 개인1 1,000원', '개인'))
      expect(await ownerOf('기본급 개인1 1,000원', '그룹')).toBeInTheDocument()
      expect(screen.getByText(/등록할 곳 바꾼 줄 1건/)).toBeInTheDocument()
      await user.click(submitButtons()[0])

      await waitFor(() => expect(submitRequests(api)).toHaveLength(2))
      expect(memosOf(submitRequests(api).find(isGroupRequest)!)).toEqual(['개인1', '그룹1', '그룹2'])
    })

    it('요청별 실패 순번을 각자의 화면 행에 붙인다', async () => {
      const user = userEvent.setup()
      setupMixed((request) => reply(1, [notFound('TRANSACTION', isGroupRequest(request) ? 1 : 0)]))
      renderForm()

      await ownerOf('기본급 개인1 1,000원', '개인')
      await user.click(submitButtons()[0])

      expect(await screen.findByRole('heading', { name: '2건 등록, 2건 실패' })).toBeInTheDocument()
      expect(within(screen.getByRole('list', { name: '실패한 항목' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
        `기본급 개인1 1,000원: ${failureReason}`, `기본급 그룹2 4,000원 그룹 기록: ${failureReason}`,
      ])
    })

    it('개인 요청만 거절되면 사유를 보이고, 다시 누르면 저장된 그룹 줄은 빼고 개인 줄만 보낸다', async () => {
      const user = userEvent.setup()
      let rejected = false
      const api = setupMixed((request) => {
        if (isGroupRequest(request) || rejected) return reply(2)
        rejected = true
        return apiError(400, { detail: '입력값을 확인해 주세요.' })
      })
      renderForm()

      await ownerOf('기본급 개인1 1,000원', '개인')
      await user.click(submitButtons()[0])

      expect(await screen.findByRole('heading', { name: '2건 등록, 2건 실패' })).toBeInTheDocument()
      expect(screen.getByRole('list', { name: '실패한 항목' })).toHaveTextContent('개인으로 등록할 2건: 입력값을 확인해 주세요.')
      expect(screen.getAllByText('등록됨')).toHaveLength(2)

      await user.click(submitButtons()[0])
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('4건 일괄 등록했습니다'))
      expect(submitRequests(api)).toHaveLength(3)
      expect(isGroupRequest(submitRequests(api)[2])).toBe(false)
      expect(memosOf(submitRequests(api)[2])).toEqual(['개인1', '개인2'])
    })

    it('응답을 받지 못한 요청의 줄은 포함을 끄고, 확인해 다시 켠 줄만 보낸다', async () => {
      const user = userEvent.setup()
      const api = setupMixed((request) => (isGroupRequest(request) ? apiError(502) : reply(2)))
      renderForm()

      await ownerOf('기본급 개인1 1,000원', '개인')
      await user.click(submitButtons()[0])

      expect(await screen.findByText(/이미 저장됐을 수 있어 포함을 껐습니다/)).toBeInTheDocument()
      expect(submitButtons()[0]).toBeDisabled()
      // 사용자가 뺀 줄과 구분되고, 전체 포함 스위치가 함께 켜지 않는다
      expect(screen.getAllByText('저장 확인 필요')).toHaveLength(2)
      expect(screen.queryByRole('switch', { name: '수입 전체 포함' })).not.toBeInTheDocument()

      await user.click(screen.getByRole('switch', { name: '기본급 그룹2 4,000원 그룹 기록 포함' }))
      await user.click(submitButtons()[0])
      // 대상월이 비어 있다고 나와도 저장이 늦게 끝났을 수 있어 확인을 거친다
      await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '등록' }))
      await waitFor(() => expect(submitRequests(api)).toHaveLength(3))
      expect(memosOf(submitRequests(api)[2])).toEqual(['그룹2'])
    })

    it('전체 포함을 끄면 다시 켠 저장 확인 필요 줄도 함께 꺼진다', async () => {
      const user = userEvent.setup()
      setupMixed((request) => (isGroupRequest(request) ? apiError(400, { detail: '거절' }) : apiError(502)))
      renderForm()
      await ownerOf('기본급 개인1 1,000원', '개인')
      await user.click(submitButtons()[0])
      await screen.findAllByText('저장 확인 필요')

      const unconfirmed = () => screen.getByRole('switch', { name: '기본급 개인1 1,000원 포함' })
      await user.click(unconfirmed())
      expect(unconfirmed()).toBeChecked()
      await user.click(screen.getByRole('switch', { name: '수입 전체 포함' }))
      expect(submitButtons()[0]).toBeDisabled()
      // 끄면 구역이 접히므로 다시 펼쳐 본다
      await user.click(screen.getByRole('button', { name: '수입' }))
      expect(unconfirmed()).not.toBeChecked()
    })

    it('등록하면 자산 목록 필터를 비워 새 기록이 가려지지 않게 한다', async () => {
      const user = userEvent.setup()
      setupMixed(() => reply(2))
      renderForm()
      await ownerOf('기본급 개인1 1,000원', '개인')
      await user.click(screen.getByRole('button', { name: '필터:' }))
      expect(screen.getByRole('button', { name: '필터:연금' })).toBeInTheDocument()
      await user.click(submitButtons()[0])
      expect(await screen.findByRole('button', { name: '필터:' })).toBeInTheDocument()
    })

    it('저장된 줄은 다른 월에서 소유를 바꿔도 등록한 값으로 보인다', async () => {
      const user = userEvent.setup()
      setupMixed((request) => (isGroupRequest(request) ? reply(2) : apiError(400, { detail: '거절' })))
      renderForm()
      const pickTarget = async (from: string, to: string) => {
        await user.click(screen.getByRole('button', { name: `대상 ${from}` }))
        await user.click(await screen.findByRole('button', { name: to }))
      }

      await ownerOf('기본급 개인1 1,000원', '개인')
      await user.click(submitButtons()[0])
      await screen.findByRole('heading', { name: '2건 등록, 2건 실패' })
      await pickTarget('2026년 8월', '2026년 9월')
      await user.click(await ownerOf('기본급 그룹1 2,000원 그룹 기록', '그룹'))
      await pickTarget('2026년 9월', '2026년 8월')

      for (const badge of screen.getAllByText('등록됨')) expect(badge.parentElement).toHaveTextContent('등록됨그룹')
    })

    it('등록 중에 화면을 떠나면 끝난 뒤 가계부로 이동하지 않는다', async () => {
      const user = userEvent.setup()
      let release = () => {}
      setupMixed((request) => (isGroupRequest(request) ? reply(2) : new Promise((resolve) => { release = () => resolve(reply(2)) })))
      const { unmount } = renderForm()

      await ownerOf('기본급 개인1 1,000원', '개인')
      await user.click(submitButtons()[0])
      await waitFor(() => expect(release.toString()).toContain('resolve'))
      unmount()
      release()

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('4건 일괄 등록했습니다'))
      expect(useRouter().push).not.toHaveBeenCalled()
    })
  })
})
