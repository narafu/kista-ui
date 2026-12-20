import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderApp } from '@testing/renderApp'
import { testLabelOf } from '@domains/meta/__fixtures__/testMeta'
import type { BenchmarkComparisonResult } from '@domains/stats/model/types'
import { BenchmarkResult } from './BenchmarkResult'

const EMPTY: BenchmarkComparisonResult = {
  scope: 'PORTFOLIO',
  strategy: null,
  benchmark: {
    assetType: 'ETF',
    regionCode: null,
    regionName: null,
    symbol: 'SPY',
    label: 'SPY',
    sourceUpdatedDate: null,
  },
  summary: null,
  points: [],
  quality: { investmentCurrency: 'USD', benchmarkCurrency: 'USD', notice: '안내' },
  emptyReason: null,
}

function renderEmpty(emptyReason: BenchmarkComparisonResult['emptyReason']) {
  renderApp(
    <BenchmarkResult query={{ isLoading: false, isError: false, data: { ...EMPTY, emptyReason } }} investmentLabel="전체 포트폴리오" />,
  )
}

// 사유 문장은 메타(testMeta) 라벨, 뒤의 다음 행동 안내만 UI 문구다
describe('BenchmarkResult 빈 결과 안내', () => {
  it('겹침 부족은 메타 라벨 뒤에 기간을 넓히라는 안내를 붙인다', () => {
    renderEmpty('INSUFFICIENT_OVERLAP')

    expect(screen.getByText(`${testLabelOf('benchmarkEmptyReasons', 'INSUFFICIENT_OVERLAP')}. 비교 기간을 넓혀 보세요.`)).toBeInTheDocument()
  })

  it("투자 기록 없음은 메타 라벨 뒤에 '없음' 선택 안내를 붙인다", () => {
    renderEmpty('NO_INVESTMENT_DATA')

    expect(screen.getByText(`${testLabelOf('benchmarkEmptyReasons', 'NO_INVESTMENT_DATA')}. 기간을 넓히거나 전략을 '없음'으로 바꾸면 벤치마크 시세만 볼 수 있습니다.`)).toBeInTheDocument()
  })

  it('사유가 없으면 기본 문구를 보인다', () => {
    renderEmpty(null)

    expect(screen.getByText('비교할 수 있는 데이터가 충분하지 않습니다.')).toBeInTheDocument()
  })
})
