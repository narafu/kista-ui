import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { type MetaBundle } from '@domains/meta/model/types'
import { strategyTypeMeta, testMeta } from '@domains/meta/__fixtures__/testMeta'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategyForm } from './StrategyForm'

// 실제 검증 훅(디바운스)을 거친다 — StrategyForm.dca.test.tsx는 훅을 mock해 보내는 시점을 못 본다
const meta = {
  ...testMeta,
  tickers: [{ code: 'UPRO' }] as MetaBundle['tickers'],
  strategyTypes: [strategyTypeMeta({ code: 'DCA', availableTickers: ['UPRO'], orderTypes: ['MOO', 'MOC'], fields: { ticker: { customizable: true, allowedValues: ['UPRO'], defaultValue: 'UPRO' } } })],
}

describe('StrategyForm(DCA) 서버 검증', () => {
  it('첫 규칙을 추가한 직후에도 규칙이 빈 바디는 보내지 않는다', async () => {
    vi.spyOn(window.history, 'back').mockImplementation(() => window.dispatchEvent(new PopStateEvent('popstate', { state: null })))
    const { requests } = mockApi({
      'POST /api/accounts/{accountId}/trading-cycle-validations': { fieldErrors: [], warnings: [], derived: {} },
      'GET /api/accounts/{accountId}/strategy-seed-preview': { ticker: 'UPRO', availableCash: null },
      'GET /api/accounts/{accountId}/prices': {} as never, // 종목 카드 현재가(StrategyForm이 조회한다)
    })
    renderApp(
      <MetaProvider meta={meta}>
        <StrategyForm accountId="a1" />
      </MetaProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))

    const sentRules = () => requests.filter((r) => r.method === 'POST').map((r) => (r.body as { dca: { rules: unknown[] } }).dca.rules.length)
    await waitFor(() => expect(sentRules()).toContain(1), { timeout: 3000 })
    expect(sentRules()).not.toContain(0)
  })
})
