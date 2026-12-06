import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { HousingBenchmark } from '@domains/stats/model/types'
import { fmtDate } from '@shared/lib/format'
import { HousingBenchmarkInfo } from './HousingBenchmarkInfo'

const ETF_BENCHMARK: HousingBenchmark = {
  assetType: 'ETF',
  regionCode: null,
  regionName: null,
  symbol: 'QLD',
  label: 'QLD (ProShares Ultra QQQ (2x 레버리지))',
  sourceUpdatedDate: '2026-07-01',
}

describe('HousingBenchmarkInfo', () => {
  it('ETF 벤치마크는 정식 명칭·위험 구분·설명과 Alpaca 출처를 표시한다', () => {
    render(<HousingBenchmarkInfo benchmark={ETF_BENCHMARK} notice="test notice" />)

    expect(screen.getByText('QLD 안내')).toBeInTheDocument()
    expect(screen.getAllByText('ProShares Ultra QQQ').length).toBeGreaterThan(0)
    expect(screen.getByText('2배 레버리지')).toBeInTheDocument()
    expect(screen.getByText('나스닥100 일일 수익률의 2배를 추종하는 레버리지 ETF입니다.')).toBeInTheDocument()
    expect(screen.getByText(/Alpaca Market Data/)).toBeInTheDocument()
    expect(screen.getByText('test notice')).toBeInTheDocument()
    expect(screen.getByText(/복리효과\(decay\)/)).toBeInTheDocument()
    expect(screen.getByText(fmtDate('2026-07-01'))).toBeInTheDocument()
  })

  it('지수추종 ETF는 유의 사항을 표시하지 않는다', () => {
    render(<HousingBenchmarkInfo benchmark={{ ...ETF_BENCHMARK, symbol: 'SPY' }} />)

    expect(screen.queryByText('유의 사항')).not.toBeInTheDocument()
  })

  it('notice가 없으면 클라이언트 폴백 문구를 표시한다', () => {
    render(<HousingBenchmarkInfo benchmark={ETF_BENCHMARK} />)

    expect(screen.getByText('전략 운용 기록 기반 근사치입니다. 투자 성과는 전략 계좌 통화, ETF 벤치마크는 USD 기준이며 현재 환율은 성과 계산에 반영하지 않습니다.')).toBeInTheDocument()
  })
})
