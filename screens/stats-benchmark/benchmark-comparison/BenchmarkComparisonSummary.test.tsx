import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { BenchmarkSummary as BenchmarkSummaryData } from '@domains/stats/model/types'
import { BenchmarkComparisonSummary } from './BenchmarkComparisonSummary'

const BASE_SUMMARY: BenchmarkSummaryData = {
  investmentCumulativeReturn: 0.05,
  benchmarkCumulativeReturn: 0.03,
  excessReturn: 0.02,
  investmentAnnualizedReturn: 0.2,
  benchmarkAnnualizedReturn: 0.15,
  investmentMaxDrawdown: -0.01,
  benchmarkMaxDrawdown: -0.02,
}

function renderSummary(patch: Partial<BenchmarkSummaryData> = {}) {
  render(
    <BenchmarkComparisonSummary
      summary={{ ...BASE_SUMMARY, ...patch }}
      investmentLabel="INFINITE · SOXL"
      investmentCurrency="KRW"
      benchmarkLabel="서울 아파트 매매가격지수"
      benchmarkCurrency="USD"
    />,
  )
}
const rowNames = () => screen.getAllByRole('rowheader').map((cell) => cell.textContent)

describe('BenchmarkComparisonSummary', () => {
  it('표에는 위 카드에 없는 연평균 수익률과 최대 낙폭만 보인다', () => {
    renderSummary()

    expect(rowNames()).toEqual(['연평균 수익률', '최대 낙폭'])
    expect(screen.queryByText(/1년\(365일\)을 넘지 않아/)).not.toBeInTheDocument()
  })

  it('연평균 수익률이 없으면 행을 숨기고 이유를 안내한다', () => {
    renderSummary({ investmentAnnualizedReturn: null, benchmarkAnnualizedReturn: null })

    expect(rowNames()).toEqual(['최대 낙폭'])
    expect(screen.getByText(/1년\(365일\)을 넘지 않아/)).toBeInTheDocument()
  })

  it('한쪽만 연평균 수익률이 있으면 행을 남기고 없는 쪽은 -로 보인다', () => {
    renderSummary({ investmentAnnualizedReturn: null })

    expect(screen.getByRole('row', { name: '연평균 수익률 - +15.00%' })).toBeInTheDocument()
  })

  it('투자·벤치마크 이름 옆에 서버가 준 통화를 붙인다', () => {
    renderSummary()

    expect(screen.getByText('INFINITE · SOXL · KRW')).toBeInTheDocument()
    expect(screen.getByText('서울 아파트 매매가격지수 · USD')).toBeInTheDocument()
  })
})
