import { useState } from 'react'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from '@testing/renderApp'
import { BenchmarkFilterBar } from './BenchmarkFilterBar'
import type { BenchmarkFilters, CustomRange } from './model/useBenchmarkFilters'

// 아파트 탭·직접 입력 기간의 필터 — 기간 입력 외의 필드는 이 테스트가 보지 않는다
function makeFilters(custom: CustomRange, setCustom: (range: CustomRange) => void): BenchmarkFilters {
  return {
    asset: 'HOUSING',
    setAsset: vi.fn(),
    strategy: { kind: 'ALL' },
    setStrategy: vi.fn(),
    period: 'CUSTOM',
    setPeriod: vi.fn(),
    custom,
    setCustom,
    periodOptions: [
      { value: 'LAST_3_MONTHS', label: '3개월' },
      { value: 'LAST_1_YEAR', label: '1년' },
      { value: 'LAST_5_YEARS', label: '5년' },
      { value: 'ALL', label: '전체' },
      { value: 'CUSTOM', label: '직접' },
    ],
    regionCode: '11',
    setRegionCode: vi.fn(),
    etfSymbol: 'SPY',
    setEtfSymbol: vi.fn(),
    selection: { type: 'HOUSING', regionCode: '11' },
    periodQuery: {},
    comparisonQuery: { scope: 'PORTFOLIO', benchmarkType: 'HOUSING', regionCode: '11' },
  }
}

function renderBar(initial: CustomRange, onCustom = vi.fn()) {
  function Harness() {
    const [custom, setCustom] = useState(initial)
    return (
      <BenchmarkFilterBar
        filters={makeFilters(custom, (range) => { onCustom(range); setCustom(range) })}
        strategyChoices={{ strategies: [], accountsById: new Map(), status: { isLoading: false, isError: false }, knownIds: [] }}
        etfOptions={[]}
        regionChoices={{ regions: [{ code: '11', name: '서울' }], status: { isLoading: false, isError: false } }}
        currencyChoice={null}
        defaultTo="2026-08-23"
        showRefetchingStatus={false}
      />
    )
  }
  renderApp(<Harness />)
  return onCustom
}

describe('BenchmarkFilterBar 커스텀 기간(아파트)', () => {
  it('네이티브 month input 대신 YearMonthSelect 팝오버 트리거를 렌더한다', () => {
    renderBar({ from: '2025-06', to: '2026-03' })

    expect(document.querySelector('input[type="month"]')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /시작월/ })).toHaveTextContent('2025년 6월')
    expect(screen.getByRole('button', { name: /종료월/ })).toHaveTextContent('2026년 3월')
  })

  it('시작월을 종료월보다 뒤로 고르면 종료월로 clamp한다', async () => {
    const user = userEvent.setup()
    const onCustom = renderBar({ from: '2025-06', to: '2026-03' })

    await user.click(screen.getByRole('button', { name: /시작월/ }))
    await user.click(screen.getByRole('button', { name: '다음 연도' })) // 2025 → 2026
    await user.click(screen.getByRole('button', { name: '2026년 8월' }))

    expect(onCustom).toHaveBeenCalledWith({ from: '2026-03', to: '2026-03' })
  })

  it('종료월을 시작월보다 앞으로 고르면 시작월로 clamp한다', async () => {
    const user = userEvent.setup()
    const onCustom = renderBar({ from: '2025-06', to: '2026-03' })

    await user.click(screen.getByRole('button', { name: /종료월/ }))
    await user.click(screen.getByRole('button', { name: '이전 연도' })) // 2026 → 2025
    await user.click(screen.getByRole('button', { name: '2025년 1월' }))

    expect(onCustom).toHaveBeenCalledWith({ from: '2025-06', to: '2025-06' })
  })

  it('종료월을 defaultTo 이후로 고르면 defaultTo 월로 clamp한다', async () => {
    const user = userEvent.setup()
    const onCustom = renderBar({ from: '2025-06', to: '2026-08' })

    await user.click(screen.getByRole('button', { name: /종료월/ }))
    await user.click(screen.getByRole('button', { name: '2026년 12월' }))

    expect(onCustom).toHaveBeenCalledWith({ from: '2025-06', to: '2026-08' })
  })
})
