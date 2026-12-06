import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '@domains/account/model/types'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import type { Strategy } from '@domains/strategy/model/types'
import { dcaRule, strategy } from '@domains/strategy/model/fixtures'
import { $api } from '@shared/api/client'
import { fmtDate } from '@shared/lib/format'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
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

function renderSection(strategies: Strategy[], previews: Record<string, NextOrderPreview>) {
  const queryClient = createQueryClient()
  queryClient.setQueryData($api.queryOptions('get', '/api/trading-cycles').queryKey, { items: strategies })
  queryClient.setQueryData($api.queryOptions('get', '/api/accounts').queryKey, { items: [account] })
  for (const [id, p] of Object.entries(previews)) queryClient.setQueryData(previewKey(id), p)
  return renderApp(<TodayOrdersSection />, { queryClient })
}

const rowOf = (ticker: string) => screen.getByText(ticker).closest('li')!

afterEach(() => vi.unstubAllGlobals())

describe('TodayOrdersSection', () => {
  it('예정·접수 상태를 한 줄로 보이고 행이 전략 상세로 이어진다', () => {
    renderSection(
      [strategy({ id: 's-1', accountId: 'account-1', ticker: 'TQQQ' }), strategy({ id: 's-2', accountId: 'account-1', ticker: 'SOXL' })],
      { 's-1': preview({ orders: [order('BUY'), order('BUY'), order('SELL')] }), 's-2': preview({ todayOrders: [placed] }) },
    )
    expect(within(rowOf('TQQQ')).getByText('매수 2 · 매도 1 예정')).toBeInTheDocument()
    expect(within(rowOf('SOXL')).getByText('1건 접수됨')).toBeInTheDocument()
    expect(within(rowOf('TQQQ')).getByRole('link')).toHaveAttribute('href', '/accounts/account-1/strategies/s-1')
    expect(within(rowOf('TQQQ')).getByText('INFINITE · 메인계좌')).toBeInTheDocument()
    // 금액 없음 — detail에도 금액이 없는 픽스처라 $가 어디에도 없어야 한다
    expect(within(rowOf('TQQQ')).queryByText(/\$/)).not.toBeInTheDocument()
    expect(within(rowOf('SOXL')).queryByText(/\$/)).not.toBeInTheDocument()
  })

  it('막힌 전략은 경고 배지와 서버 문장을 보이고 맨 위로 온다', () => {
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

  it('상태별 개수를 제목 옆에 요약하고 주문 없는 전략은 접어 둔다', () => {
    renderSection(
      [
        strategy({ id: 's-1', ticker: 'TQQQ' }),
        strategy({ id: 's-2', ticker: 'SOXL' }),
        strategy({ id: 's-3', ticker: 'UPRO' }),
        // DCA 다음 판정은 오늘이 아닐 수 있어 요약 '예정'에 세지 않는다
        strategy({ id: 's-4', ticker: 'QQQ', type: 'DCA', dca: { rules: [dcaRule()] } as Strategy['dca'] }),
      ],
      { 's-1': preview({ orders: [order('BUY')] }), 's-2': preview({ todayOrders: [placed] }), 's-3': preview() },
    )
    expect(screen.getByText('접수 1')).toBeInTheDocument()
    expect(screen.getByText('예정 1')).toBeInTheDocument()
    expect(screen.queryByText(/^확인 필요/)).not.toBeInTheDocument()
    const idle = screen.getByText('주문 없는 전략 1개').closest('details')!
    expect(idle).not.toHaveAttribute('open')
    expect(within(idle).getByText('UPRO')).toBeInTheDocument()
    expect(rowOf('TQQQ').closest('details')).toBeNull()
  })

  it('휴장이면 예정 문구 앞에 주문일을 붙인다', () => {
    renderSection([strategy({ id: 's-1', ticker: 'TQQQ' })], { 's-1': preview({ orders: [order('BUY')], marketClosedToday: true, tradeDate: '2026-12-08' }) })
    expect(within(rowOf('TQQQ')).getByText(`${fmtDate('2026-12-08')} 매수 1 예정`)).toBeInTheDocument()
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
    expect(await within(rowOf('SOXL')).findByText('주문 정보를 불러오지 못했습니다.')).toBeInTheDocument()
    // 상태를 모르는 행은 위로 올린다
    expect(within(screen.getAllByRole('listitem')[0]).getByText('SOXL')).toBeInTheDocument()
    expect(within(rowOf('TQQQ')).getByText('매도 1 예정')).toBeInTheDocument()
  })

  it('운영 중 전략이 없으면 빈 상태와 계좌 링크를 보인다', () => {
    renderSection([strategy({ id: 's-1', ticker: 'TQQQ', status: 'PAUSED' })], {})
    expect(screen.getByText('운영 중인 전략이 없습니다.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '계좌로 이동' })).toHaveAttribute('href', '/accounts')
    expect(screen.queryByText('TQQQ')).not.toBeInTheDocument()
  })
})
