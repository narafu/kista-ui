import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { AdminPrivacyBase } from '@domains/admin/privacy/model/types'
import { PrivacyBaseChart } from './PrivacyBaseChart'

// 차트 그리기(recharts)는 보지 않는다 — 종목 선택과 조회만 본다
vi.mock('./PrivacyBaseChartInner', () => ({ default: () => null }))

const base = (id: string, ticker: string) => ({
  id, ticker, releaseDate: '2026-07-02', currentCycleStart: 1000, currentCycleRealizedPnl: 0, avgPrice: 10, holdings: 50, orders: [],
}) as AdminPrivacyBase

describe('PrivacyBaseChart', () => {
  beforeEach(() => window.history.replaceState(null, '', '/admin/privacy-trades?range=all'))

  it('종목을 고르면 다른 파라미터를 남기고 URL ?ticker=에 쓰고 그 종목의 종가를 받는다', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({
      'GET /api/admin/privacy-trade-bases/series': { items: [base('1', 'SOXL'), base('2', 'TQQQ')] },
      'GET /api/market/candles': { items: [] },
    })
    renderApp(<PrivacyBaseChart range="all" />)

    await user.click(await screen.findByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: 'TQQQ' }))

    expect(window.location.search).toBe('?range=all&ticker=TQQQ')
    await waitFor(() => expect(requests.filter((r) => r.path === '/api/market/candles').at(-1)?.query.get('ticker')).toBe('TQQQ'))
  })
})
