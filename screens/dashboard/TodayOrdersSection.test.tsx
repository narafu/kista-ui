import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '@domains/account/model/types'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import type { Strategy } from '@domains/strategy/model/types'
import { dcaRule, strategy } from '@domains/strategy/model/fixtures'
import { $api } from '@shared/api/client'
import { fmtDate, todayKst } from '@shared/lib/format/date'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { TodayOrdersSection } from './TodayOrdersSection'

const account: Account = { id: 'account-1', nickname: '메인계좌', accountNoMasked: '123-***', currency: 'USD', apiKeyExpiry: { status: 'NONE' }, broker: 'MOCK' }

const preview = (over: Partial<NextOrderPreview> = {}): NextOrderPreview => ({
  tradeDate: '2026-12-05', orders: [], todayOrders: [], otherStrategiesPlannedBuyUsd: 0, warnings: [], marketClosedToday: false,
  ...over,
})
const order = (direction: 'BUY' | 'SELL') => ({ direction, price: 10, quantity: 1 }) as NextOrderPreview['orders'][number]
const placed = { status: 'PLACED', direction: 'BUY' } as NextOrderPreview['todayOrders'][number]

const previewKey = (id: string) => $api.queryOptions('get', '/api/trading-cycles/{id}/preview', { params: { path: { id } } }).queryKey

const sessionKey = $api.queryOptions('get', '/api/market/session').queryKey

type Session = { tradeDateKst: string; tradingDay: boolean }

// DCA 판정일은 서버 거래일(/api/market/session)과 비교한다 — 기본은 달력 날짜와 같은 거래일, null이면 캐시에 심지 않아 클라이언트가 조회한다
function renderSection(strategies: Strategy[], previews: Record<string, NextOrderPreview>, session: Session | null = { tradeDateKst: todayKst(), tradingDay: true }) {
  const queryClient = createQueryClient()
  if (session) queryClient.setQueryData(sessionKey, session)
  queryClient.setQueryData($api.queryOptions('get', '/api/trading-cycles').queryKey, { items: strategies })
  queryClient.setQueryData($api.queryOptions('get', '/api/accounts').queryKey, { items: [account] })
  for (const [id, p] of Object.entries(previews)) queryClient.setQueryData(previewKey(id), p)
  return renderApp(<TodayOrdersSection />, { queryClient })
}

const rowOf = (ticker: string) => screen.getByText(ticker).closest('li')!

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('TodayOrdersSection', () => {
  it('예정·접수 상태를 한 줄로 보이고 행이 전략 상세로 이어진다', () => {
    renderSection(
      [strategy({ id: 's-1', accountId: 'account-1', ticker: 'TQQQ' }), strategy({ id: 's-2', accountId: 'account-1', ticker: 'SOXL' })],
      { 's-1': preview({ orders: [order('BUY'), order('BUY'), order('SELL')] }), 's-2': preview({ todayOrders: [placed] }) },
    )
    expect(within(rowOf('TQQQ')).getByText('매수 2')).toBeInTheDocument()
    expect(within(rowOf('TQQQ')).getByText('매도 1')).toBeInTheDocument()
    expect(within(rowOf('SOXL')).getByText('1건 접수됨')).toBeInTheDocument()
    expect(within(rowOf('TQQQ')).getByRole('link')).toHaveAttribute('href', '/accounts/account-1/strategies/s-1')
    expect(within(rowOf('TQQQ')).getByText('INFINITE · 메인계좌')).toBeInTheDocument()
    // 금액 없음 — detail에도 금액이 없는 픽스처라 $가 어디에도 없어야 한다
    expect(within(rowOf('TQQQ')).queryByText(/\$/)).not.toBeInTheDocument()
    expect(within(rowOf('SOXL')).queryByText(/\$/)).not.toBeInTheDocument()
  })

  it('막힌 전략은 경고 라벨과 서버 문장을 보이고 맨 위로 온다', () => {
    renderSection(
      [strategy({ id: 's-1', ticker: 'TQQQ' }), strategy({ id: 's-2', ticker: 'SOXL' })],
      {
        's-1': preview({ orders: [order('BUY')] }),
        's-2': preview({ orders: [order('BUY')], warnings: [{ code: 'ACCOUNT_CASH_SHORTFALL', detail: '계좌 예수금이 부족합니다' }] }),
      },
    )
    const first = screen.getAllByRole('listitem')[0]
    expect(within(first).getByText('SOXL')).toBeInTheDocument()
    expect(within(first).getByText('계좌 예수금 부족')).toBeInTheDocument()
    expect(within(first).getByText('계좌 예수금이 부족합니다')).toBeInTheDocument()
    expect(within(first).queryByText(/\$/)).not.toBeInTheDocument()
  })

  it('상태별 소제목에 개수를 보이고, 오늘 주문 없는 전략은 접어 둔다', () => {
    const todayRule = dcaRule({ nextExecution: { usSessionDate: todayKst(), kstTradeDate: todayKst() } })
    const laterRule = dcaRule({ nextExecution: { usSessionDate: '2099-01-01', kstTradeDate: '2099-01-01' } })
    renderSection(
      [
        strategy({ id: 's-1', ticker: 'TQQQ' }),
        strategy({ id: 's-2', ticker: 'SOXL' }),
        strategy({ id: 's-3', ticker: 'UPRO' }),
        strategy({ id: 's-4', ticker: 'VOO', type: 'DCA', dca: { rules: [todayRule] } as Strategy['dca'] }),
        // 다음 판정일이 오늘이 아닌 DCA는 오늘 주문이 없다
        strategy({ id: 's-5', ticker: 'QQQ', type: 'DCA', dca: { rules: [laterRule] } as Strategy['dca'] }),
      ],
      { 's-1': preview({ orders: [order('BUY')] }), 's-2': preview({ todayOrders: [placed] }), 's-3': preview() },
    )
    expect(screen.getByRole('heading', { name: '접수 1' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '예정 2' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /^확인 필요/ })).not.toBeInTheDocument()
    expect(within(rowOf('VOO')).getByText('오늘 판정')).toBeInTheDocument()
    const idle = screen.getByText('오늘 주문 없는 전략 2개').closest('details')!
    expect(idle).not.toHaveAttribute('open')
    expect(within(idle).getByText('UPRO')).toBeInTheDocument()
    expect(within(rowOf('QQQ')).getByText(`다음 판정 ${fmtDate('2099-01-01')}`)).toBeInTheDocument()
    expect(rowOf('QQQ').closest('details')).toBe(idle)
    expect(rowOf('TQQQ').closest('details')).toBeNull()
  })

  it('미국 장 마감 뒤 아침에도 오늘 밤 판정할 DCA는 서버 거래일 기준으로 예정에 보인다', () => {
    // 12-16 07:15 KST: 서버 거래일은 12-17로 넘어갔고 DCA 다음 판정도 12-17(오늘 밤 미국 12-16 장)
    vi.useFakeTimers({ now: new Date('2026-12-15T22:15:00Z'), toFake: ['Date'] })
    const tonight = dcaRule({ nextExecution: { usSessionDate: '2026-12-16', kstTradeDate: '2026-12-17' } })
    renderSection(
      [strategy({ id: 's-1', ticker: 'QLD', type: 'DCA', dca: { rules: [tonight] } as Strategy['dca'] })],
      {},
      { tradeDateKst: '2026-12-17', tradingDay: true },
    )
    expect(screen.getByRole('heading', { name: '예정 1' })).toBeInTheDocument()
    expect(within(rowOf('QLD')).getByText('오늘 판정')).toBeInTheDocument()
    expect(screen.queryByText(/^오늘 주문 없는 전략/)).not.toBeInTheDocument()
  })

  it('서버 거래일을 받는 중인 DCA는 확인 중으로 펼쳐 둔다', () => {
    mockApi({ 'GET /api/market/session': () => new Promise(() => {}) })
    const laterRule = dcaRule({ nextExecution: { usSessionDate: '2099-01-01', kstTradeDate: '2099-01-01' } })
    renderSection([strategy({ id: 's-1', ticker: 'QQQ', type: 'DCA', dca: { rules: [laterRule] } as Strategy['dca'] })], {}, null)
    expect(within(rowOf('QQQ')).getByText('확인 중…')).toBeInTheDocument()
    expect(rowOf('QQQ').closest('details')).toBeNull()
  })

  it('서버 거래일 조회가 실패하면 달력 날짜로 폴백해 DCA 오늘 판정을 보인다', async () => {
    mockApi({ 'GET /api/market/session': apiError(500) })
    const todayRule = dcaRule({ nextExecution: { usSessionDate: todayKst(), kstTradeDate: todayKst() } })
    renderSection([strategy({ id: 's-1', ticker: 'VOO', type: 'DCA', dca: { rules: [todayRule] } as Strategy['dca'] })], {}, null)
    expect(await screen.findByRole('heading', { name: '예정 1' })).toBeInTheDocument()
    expect(within(rowOf('VOO')).getByText('오늘 판정')).toBeInTheDocument()
  })

  it('휴장이면 주문 거래일을 제목 줄에 한 번만 적는다', () => {
    const closed = { marketClosedToday: true, tradeDate: '2026-12-08' }
    renderSection(
      [strategy({ id: 's-1', ticker: 'TQQQ' }), strategy({ id: 's-2', ticker: 'SOXL' })],
      { 's-1': preview({ orders: [order('BUY')], ...closed }), 's-2': preview({ orders: [order('SELL')], ...closed }) },
    )
    expect(screen.getByText(`미국 휴장 · ${fmtDate('2026-12-08')} 주문`)).toBeInTheDocument()
    expect(within(rowOf('TQQQ')).queryByText(fmtDate('2026-12-08'))).not.toBeInTheDocument()
  })

  it('휴장이어도 예정 주문이 없으면 제목 줄에 거래일을 적지 않는다', () => {
    renderSection([strategy({ id: 's-1', ticker: 'TQQQ' })], { 's-1': preview({ marketClosedToday: true, tradeDate: '2026-12-08' }) })
    expect(screen.queryByText(/^미국 휴장/)).not.toBeInTheDocument()
  })

  it('휴장 거래일이 전략마다 다르면 행마다 거래일을 붙인다', () => {
    renderSection(
      [strategy({ id: 's-1', ticker: 'TQQQ' }), strategy({ id: 's-2', ticker: 'SOXL' })],
      {
        's-1': preview({ orders: [order('BUY')], marketClosedToday: true, tradeDate: '2026-12-08' }),
        's-2': preview({ orders: [order('SELL')], marketClosedToday: true, tradeDate: '2026-12-09' }),
      },
    )
    expect(screen.queryByText(/^미국 휴장/)).not.toBeInTheDocument()
    expect(within(rowOf('TQQQ')).getByText(fmtDate('2026-12-08'))).toBeInTheDocument()
    expect(within(rowOf('SOXL')).getByText(fmtDate('2026-12-09'))).toBeInTheDocument()
  })

  it('휴장 중 P 매매표 점검 사유는 해당 거래일 문구로 보인다', () => {
    renderSection([strategy({ id: 's-1', ticker: 'TQQQ' })], { 's-1': preview({ marketClosedToday: true, skipReason: 'PRIVACY_BASE_BLOCKED' }) })
    const row = rowOf('TQQQ')
    expect(within(row).getByText(/해당 거래일/)).toBeInTheDocument()
    expect(within(row).queryByText(/오늘은/)).not.toBeInTheDocument()
  })

  it('미리보기 실패는 그 행만 안내한다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))
    renderSection([strategy({ id: 's-1', ticker: 'TQQQ' }), strategy({ id: 's-2', ticker: 'SOXL' })], { 's-1': preview({ orders: [order('SELL')] }) })
    // 실패가 오면 행이 '확인 필요' 묶음으로 옮겨 다시 그려지므로 행을 기다린 뒤에 찾는다
    await screen.findByText('주문 정보를 불러오지 못했습니다.')
    expect(within(rowOf('SOXL')).getByText('주문 정보를 불러오지 못했습니다.')).toBeInTheDocument()
    // 상태를 모르는 행은 위로 올린다
    expect(within(screen.getAllByRole('listitem')[0]).getByText('SOXL')).toBeInTheDocument()
    expect(within(rowOf('TQQQ')).getByText('매도 1')).toBeInTheDocument()
  })

  it('운영 중 전략이 없으면 빈 상태와 계좌 링크를 보인다', () => {
    renderSection([strategy({ id: 's-1', ticker: 'TQQQ', status: 'PAUSED' })], {})
    expect(screen.getByText('운영 중인 전략이 없습니다.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '계좌로 이동' })).toHaveAttribute('href', '/accounts')
    expect(screen.queryByText('TQQQ')).not.toBeInTheDocument()
  })
})
