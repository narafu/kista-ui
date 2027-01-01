'use client'

import { $api } from '@shared/api/client'
import type { PeriodQuery } from '@shared/lib/date-range'
import { fmtDate } from '@shared/lib/format/date'
import { formatIndexValue } from '@domains/stats/lib/benchmarkChartFormatters'
import { SourcePriceChart } from './SourcePriceChart'

interface Props {
  period: PeriodQuery
  regionCode: string
  /** 아직 모르면(지역 목록 응답 전) 생략 */
  regionLabel?: string
}

export function HousingPriceIndexChart({ period, regionCode, regionLabel }: Props) {
  const query = $api.useQuery('get', '/api/stats/housing-benchmark/index-series', {
    params: { query: { ...period, regionCode } },
  })
  const apartments = regionLabel ? `${regionLabel} 아파트` : '아파트'
  const updatedDate = query.data?.sourceUpdatedDate
  return (
    <SourcePriceChart
      query={query}
      subject={`${apartments} 매매가격지수`}
      subjectObject={`${apartments} 매매가격지수를`}
      heading={`${apartments} 매매가격지수`}
      description="KB Land 주간 조사일 기준 · 투자 기록과 비교하지 않는 원본 지수입니다."
      dateKey="baseDate"
      valueKey="indexValue"
      valueName="매매가격지수"
      formatValue={formatIndexValue}
      source={`KB Land ${apartments} 주간 매매가격지수${updatedDate ? ` · 업데이트 ${fmtDate(updatedDate)}` : ''}`}
    />
  )
}
