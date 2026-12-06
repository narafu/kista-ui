import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StatsSummary } from '@domains/stats/model/types'

// 금액 감추기 훅이 모듈 상태에 localStorage를 캐시하므로 테스트마다 모듈을 새로 불러온다
async function loadRow() {
  vi.resetModules()
  return (await import('./StatsKpiRow')).StatsKpiRow
}

const SUMMARY = { totalRealizedPnl: 150.5, totalUnrealizedPnl: -20, activePrincipal: 3000 } as StatsSummary

describe('StatsKpiRow', () => {
  beforeEach(() => window.localStorage.clear())

  it('금액 감추기가 꺼져 있으면 손익·원금을 그대로 보인다', async () => {
    const StatsKpiRow = await loadRow()
    render(<StatsKpiRow summary={SUMMARY} currency="USD" />)

    expect(screen.getByText('$3,000.00')).toBeInTheDocument()
  })

  it('금액 감추기가 켜져 있으면 손익·원금을 가린다', async () => {
    window.localStorage.setItem('kista-amount-hidden', '1')
    const StatsKpiRow = await loadRow()
    render(<StatsKpiRow summary={SUMMARY} currency="USD" />)

    expect(screen.queryByText(/3,000/)).not.toBeInTheDocument()
    expect(screen.getByText('$●,●●●.●●')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: '금액 보기' })).toHaveLength(3)
  })
})
