import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import type { SplitApplication, StockSplit } from './splitApplication'
import { StockSplitDetail } from './StockSplitDetail'

const split: StockSplit = {
  id: 's1', ticker: 'TQQQ', exDate: '2027-02-10', fromQuantity: 1, toQuantity: 2, source: 'CORPORATE_ACTION', status: 'DETECTED',
  effectiveAt: '2027-02-09T21:00:00Z', pendingCount: 1, appliedCount: 0,
}
const pending: SplitApplication = {
  strategyId: 'st1', accountId: 'a1', accountNickname: '메인', ownerNickname: '홍길동', broker: 'MERITZ', strategyType: 'INFINITE', status: 'PENDING',
  before: { holdings: 117, avgPrice: 100.01, closingPrice: 110 },
  computed: { holdings: 234, avgPrice: 50.01, closingPrice: 55, fraction: 0 },
  applied: null, brokerQuantity: 234, blockedReason: null, reasonRequiredMessage: null, closedTradeDates: [], cashInLieu: null, appliedAt: null,
}
const applied: SplitApplication = {
  ...pending, status: 'APPLIED', computed: null, brokerQuantity: null, applied: { holdings: 234, avgPrice: 50.01, closingPrice: 55 }, appliedAt: '2027-02-10T01:00:00Z',
}

/** current.app을 바꾸면 다음 조회부터 그 값이 온다 */
function setup(app: SplitApplication, handlers: ApiHandlers = {}) {
  const current = { app }
  const { requests } = mockApi({
    'GET /api/admin/stock-splits': { items: [split] },
    'GET /api/admin/stock-splits/{id}/applications': () => ({ items: [current.app] }),
    'POST /api/admin/stock-splits/{id}/applications': () => { current.app = applied; return applied },
    ...handlers,
  })
  const { queryClient } = renderApp(<StockSplitDetail id="s1" />)
  const posts = () => requests.filter((r) => r.method === 'POST')
  return { current, requests, posts, queryClient, user: userEvent.setup() }
}
const applyButton = () => screen.findByRole('button', { name: '반영' })
const confirmButton = async () => within(await screen.findByRole('alertdialog')).getByRole('button', { name: '반영' })

describe('StockSplitDetail', () => {
  it('계산값 그대로 반영하면 확인 뒤 한 번 보내고 완료 카드로 바뀐다', async () => {
    const { user, posts } = setup(pending)
    await user.click(await applyButton())
    expect(posts()).toHaveLength(0)
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('수량 117주 → 234주')
    expect(dialog).toHaveTextContent('홍길동 · 메인, INFINITE')
    await user.dblClick(await confirmButton())

    expect(await screen.findByText('반영 완료')).toBeInTheDocument()
    expect(posts()).toHaveLength(1)
    expect(posts()[0].body).toEqual({ strategyId: 'st1', expectedBefore: pending.before, expectedClosedTradeDates: [], holdings: 234, avgPrice: 50.01, closingPrice: 55, cashInLieu: null, reason: null })
    expect(toast.success).toHaveBeenCalledWith('주식분할을 반영했습니다')
    expect(screen.queryByRole('button', { name: '반영' })).not.toBeInTheDocument()
  })

  it('계산값과 다르면 증권사 수량 차이를 알리고 사유 없이는 확인창을 열지 않는다', async () => {
    const { user, posts } = setup(pending)
    const holdings = await screen.findByLabelText('반영할 수량')
    await user.clear(holdings)
    await user.type(holdings, '230')
    expect(screen.getByText(/증권사 수량\(234주\)과 반영할 수량\(230주\)이 다릅니다/)).toBeInTheDocument()
    await user.click(await applyButton())
    expect(await screen.findByText('사유를 입력하세요.')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('사유'), '증권사 값 기준')
    await user.click(await applyButton())
    await user.click(await confirmButton())
    await waitFor(() => expect(posts()[0]?.body).toMatchObject({ holdings: 230, reason: '증권사 값 기준' }))
  })

  it('서버가 사유를 요구하면 계산값 그대로여도 필수다', async () => {
    const { user } = setup({ ...pending, reasonRequiredMessage: '분할 전 체결 보정을 확인하세요.' })
    expect(await screen.findByText('분할 전 체결 보정을 확인하세요.')).toBeInTheDocument()
    await user.click(await applyButton())
    expect(await screen.findByText('사유를 입력하세요.')).toBeInTheDocument()
  })

  it('마감 리포트 없이 닫을 거래일을 카드·확인창에 보이고 요청에 싣는다', async () => {
    const closedTradeDates = ['2027-02-08', '2027-02-09']
    const { user, posts } = setup({ ...pending, closedTradeDates, reasonRequiredMessage: '그날 체결을 입력값에 포함하세요.' })
    expect(await screen.findByText('마감 리포트 없이 닫을 거래일: 2027. 2. 8., 2027. 2. 9.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('사유'), '체결 포함 확인')
    await user.click(await applyButton())
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('2027. 2. 8., 2027. 2. 9. 거래일은 마감 리포트 없이 닫습니다.')
    await user.click(await confirmButton())
    expect(await screen.findByText('반영 완료')).toBeInTheDocument()
    expect(posts()[0].body).toMatchObject({ expectedClosedTradeDates: closedTradeDates })
  })

  it('확인창을 열기 전에 닫을 거래일이 새로 생겼으면 확인창 대신 새 값을 보인다', async () => {
    const { user, current, posts } = setup(pending)
    await applyButton()
    current.app = { ...pending, closedTradeDates: ['2027-02-09'] }
    await user.click(await applyButton())

    expect(await screen.findByText('마감 리포트 없이 닫을 거래일: 2027. 2. 9.')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(posts()).toHaveLength(0)
  })

  it('막힌 전략은 서버 이유만 보이고 반영할 수 없다', async () => {
    setup({ ...pending, computed: null, blockedReason: '미종결 주문이 있습니다.' })
    expect(await screen.findByText('미종결 주문이 있습니다.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '반영' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('반영할 수량')).not.toBeInTheDocument()
  })

  it('응답이 실패해도 다시 조회해, 이미 반영됐으면 완료 카드로 바뀐다', async () => {
    const { user, posts, current } = setup(pending, {
      'POST /api/admin/stock-splits/{id}/applications': () => { current.app = applied; return apiError(504) },
    })
    await user.click(await applyButton())
    await user.click(await confirmButton())
    expect(await screen.findByText('반영 완료')).toBeInTheDocument()
    expect(posts()).toHaveLength(1)
  })

  it('거절되면 확인창을 닫고 입력을 유지한다', async () => {
    const { user } = setup(pending, { 'POST /api/admin/stock-splits/{id}/applications': apiError(400, { detail: '마감 리포트 중입니다.' }) })
    await user.type(await screen.findByLabelText('사유'), '메모')
    await user.click(await applyButton())
    await user.click(await confirmButton())
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.getByLabelText('사유')).toHaveValue('메모')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('마감 리포트 중입니다.'))
  })

  it('입력하는 사이 원장이 바뀌면 옛 입력과 확인창을 버리고 새 계산값으로 시작한다', async () => {
    const { user, current, queryClient } = setup(pending)
    await user.click(await applyButton())
    await screen.findByRole('alertdialog')
    current.app = { ...pending, before: { ...pending.before, holdings: 100 }, computed: { ...pending.computed!, holdings: 200 } }
    await act(() => invalidateApiPaths(queryClient, ['/api/admin/stock-splits']))

    await waitFor(() => expect(screen.getByLabelText('반영할 수량')).toHaveValue('200'))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('화면을 연 뒤 원장이 바뀌었으면 반영을 눌러도 확인창 대신 새 값을 보인다', async () => {
    const { user, current, posts } = setup(pending)
    await applyButton()
    current.app = { ...pending, before: { ...pending.before, holdings: 100 }, computed: { ...pending.computed!, holdings: 200 } }
    await user.click(await applyButton())

    await waitFor(() => expect(screen.getByLabelText('반영할 수량')).toHaveValue('200'))
    expect(toast.info).toHaveBeenCalledOnce()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(posts()).toHaveLength(0)
  })

  it('반영은 됐지만 다시 조회하지 못하면 폼을 되살리지 않고 다시 불러오게 한다', async () => {
    let down = false
    const { user, posts } = setup(pending, {
      'GET /api/admin/stock-splits/{id}/applications': () => (down ? apiError(502) : { items: [posts().length ? applied : pending] }),
      'POST /api/admin/stock-splits/{id}/applications': () => { down = true; return applied },
    })
    await user.click(await applyButton())
    await user.click(await confirmButton())

    expect(await screen.findByText('주식분할을 반영했지만 최신 상태를 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '반영' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    down = false
    await user.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('반영 완료')).toBeInTheDocument()
    expect(posts()).toHaveLength(1)
  })

  it('보유가 0이면 평단가 없이 반영한다', async () => {
    const { user, posts } = setup({ ...pending, before: { holdings: 0, closingPrice: 110 }, computed: { holdings: 0, closingPrice: 55, fraction: 0 }, brokerQuantity: 0 })
    await user.click(await applyButton())
    await user.click(await confirmButton())
    await waitFor(() => expect(posts()[0]?.body).toMatchObject({ holdings: 0, avgPrice: null, closingPrice: 55 }))
  })

  it('수량을 0으로 바꾸면 평단가를 비우게 한다', async () => {
    const { user } = setup(pending)
    const holdings = await screen.findByLabelText('반영할 수량')
    await user.clear(holdings)
    await user.type(holdings, '0')
    await user.click(await applyButton())
    expect(await screen.findByText('수량이 0이면 평단가를 비우세요.')).toBeInTheDocument()
  })

  it.each([['MOCK', '비교 대상 없음'], ['MERITZ', '조회 실패']])('%s의 증권사 수량이 없으면 "%s"로 적는다', async (broker, text) => {
    setup({ ...pending, broker, brokerQuantity: null })
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it('완료 카드에서 끝수 대금을 한 번 기록한다', async () => {
    const record = vi.fn()
    const { user, current } = setup(applied, {
      'PATCH /api/admin/stock-splits/{id}/applications/{strategyId}/cash-in-lieu': (req) => { record(req.path, req.body); current.app = { ...applied, cashInLieu: 12.34 }; return current.app },
    })
    await user.type(await screen.findByLabelText('끝수 대금'), '12.34')
    await user.click(screen.getByRole('button', { name: '기록' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '기록' }))
    expect(await screen.findByText(/끝수 대금 \$12\.34을 더했습니다/)).toBeInTheDocument()
    expect(record).toHaveBeenCalledExactlyOnceWith('/api/admin/stock-splits/s1/applications/st1/cash-in-lieu', { amount: 12.34 })
    expect(screen.queryByLabelText('끝수 대금')).not.toBeInTheDocument()
  })

  it('발효 전이라 전략 목록이 비면 기다릴 때를 알리고, 발효 시각을 모르면 미정으로 적는다', async () => {
    setup(pending, {
      'GET /api/admin/stock-splits': { items: [{ ...split, effectiveAt: null, pendingCount: 2 }] },
      'GET /api/admin/stock-splits/{id}/applications': { items: [] },
    })
    expect(await screen.findByText('아직 반영할 수 없습니다. 분할일 직전 거래일 장 마감 뒤에 전략이 표시됩니다.')).toBeInTheDocument()
    expect(screen.getByText('미정(시장 캘린더 준비 전)')).toBeInTheDocument()
  })

  it('목록에 없는 분할은 찾을 수 없다고 알린다', async () => {
    mockApi({ 'GET /api/admin/stock-splits': { items: [] } })
    renderApp(<StockSplitDetail id="none" />)
    expect(await screen.findByText('주식분할을 찾을 수 없습니다.')).toBeInTheDocument()
  })
})
