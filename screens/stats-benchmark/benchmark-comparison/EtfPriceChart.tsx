'use client'

import { $api } from '@shared/api/client'
import type { PeriodQuery } from '@shared/lib/date-range'
import { fmtUsd } from '@shared/lib/format/money'
import type { EtfRequestSymbol } from '@domains/stats/model/types'
import { SourcePriceChart } from './SourcePriceChart'

interface Props {
  period: PeriodQuery
  symbol: string
}

export function EtfPriceChart({ period, symbol }: Props) {
  const query = $api.useQuery('get', '/api/stats/housing-benchmark/etf-series', {
    params: { query: { ...period, symbol: symbol as EtfRequestSymbol } },
  })
  return (
    <SourcePriceChart
      query={query}
      subject={`${symbol} 가격`}
      subjectObject={`${symbol} 가격을`}
      heading={`${symbol} 가격 추이`}
      description="일별 종가(날짜는 미국 거래일) · 투자 기록과 비교하지 않는 원본 시세입니다."
      dateKey="tradeDate"
      valueKey="close"
      valueName="종가"
      formatValue={(value) => `$${fmtUsd(value)}`}
      formatAxisValue={(value) => `$${fmtUsd(value, 0)}`}
      source="Alpaca Market Data (일별 종가, 배당 미포함·분할 조정)"
    />
  )
}
