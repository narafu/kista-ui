import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { fmtDate } from '@shared/lib/format'
import { ETF_BENCHMARK_CURRENCY_NOTICE_FALLBACK } from './housingBenchmarkContent'
import { HousingBenchmarkInfo } from './HousingBenchmarkInfo'

describe('HousingBenchmarkInfo', () => {
  it('ETF 벤치마크는 위험 구분·설명과 Alpaca 출처를 표시하고 정식 명칭은 보이지 않는다', () => {
    render(<HousingBenchmarkInfo symbol="QLD" notice="test notice" sourceUpdatedDate="2026-07-01" />)

    expect(screen.getByText('QLD 안내')).toBeInTheDocument()
    expect(screen.queryByText(/ProShares/)).not.toBeInTheDocument()
    expect(screen.getByText('2배 레버리지')).toBeInTheDocument()
    expect(screen.getByText('나스닥100 일일 수익률의 2배를 추종하는 레버리지 ETF입니다.')).toBeInTheDocument()
    expect(screen.getByText(/Alpaca Market Data/)).toBeInTheDocument()
    expect(screen.getByText('test notice')).toBeInTheDocument()
    expect(screen.getByText(/복리효과\(decay\)/)).toBeInTheDocument()
    expect(screen.getByText(fmtDate('2026-07-01'))).toBeInTheDocument()
  })

  it('지수추종 ETF는 유의 사항을 표시하지 않는다', () => {
    render(<HousingBenchmarkInfo symbol="SPY" />)

    expect(screen.queryByText('유의 사항')).not.toBeInTheDocument()
  })

  it('notice가 없으면 클라이언트 기본 문구를 표시한다', () => {
    render(<HousingBenchmarkInfo symbol="QLD" />)

    expect(screen.getByText(ETF_BENCHMARK_CURRENCY_NOTICE_FALLBACK)).toBeInTheDocument()
  })
})
