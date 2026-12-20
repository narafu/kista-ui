'use client'

import { useMemo } from 'react'
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { Line } from 'recharts'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { $api } from '@shared/api/client'
import type { PeriodQuery } from '@shared/lib/date-range'
import { fmtDate, pnlTextClass } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
import { formatGrowth, formatHousingBenchmarkAxisWeek, formatHousingBenchmarkDate, formatHousingIndexValue, GROWTH_BADGE_NOTE, growthValue } from '@domains/stats/lib/housingBenchmarkChartFormatters'

interface Props {
  enabled: boolean
  period: PeriodQuery
  regionCode: string
  regionLabel: string
}

// 전략(투자 기록) 비교 없이 선택 지역의 KB Land 주간 매매가격지수 원본만 보여준다 — "없음" 선택 전용
export function HousingPriceIndexChart({ enabled, period, regionCode, regionLabel }: Props) {
  const query = $api.useQuery(
    'get',
    '/api/stats/housing-benchmark/index-series',
    { params: { query: { ...period, regionCode } } },
    { enabled, placeholderData: (prev) => prev },
  )
  const data = query.data
  const points = useMemo(() => data?.points ?? [], [data])
  // 조회 기간 첫·마지막 지수 기준 상승률(서버 계산) — 배지용
  const growth = growthValue(data?.cagr, data?.periodReturn)

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <SectionTitle className="flex flex-wrap items-center gap-1.5">
          {regionLabel} 아파트 매매가격지수
          <span className={cn('text-xs', growth == null ? 'text-muted-foreground' : pnlTextClass(growth))}>
            {formatGrowth(data?.cagr, data?.periodReturn)}
          </span>
        </SectionTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          KB Land 주간 조사일 기준 · 투자 기록과 비교하지 않는 원본 지수입니다. {GROWTH_BADGE_NOTE}
        </p>
      </div>
      <div className="px-2 pb-4 sm:px-6 sm:pb-6">
        <AsyncSection
          data={data}
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
          errorMessage={`${regionLabel} 아파트 매매가격지수를 불러오지 못했습니다.`}
          isEmpty={() => points.length === 0}
          empty={`표시할 ${regionLabel} 아파트 매매가격지수 데이터가 없습니다.`}
          skeleton="chart"
          fallbackClassName="h-[240px] sm:h-[320px]"
        >
          {() => (
            <>
              <ChartFrame
                data={points}
                x="baseDate"
                title={`${regionLabel} 아파트 매매가격지수 선 차트`}
                height="lg"
                xFormat={formatHousingBenchmarkAxisWeek}
                yWidth={40}
                tooltip={{
                  labelFormatter: (label) => formatHousingBenchmarkDate(String(label)),
                  formatter: (value) => formatHousingIndexValue(value),
                }}
              >
                <Line type="monotone" dataKey="indexValue" name="매매가격지수" stroke="var(--chart-2)" strokeWidth={2.5} dot={false} />
              </ChartFrame>
              <p className="mt-2 text-xs text-muted-foreground">
                데이터 출처: KB Land {regionLabel} 아파트 주간 매매가격지수
                {data?.sourceUpdatedDate ? ` · 업데이트 ${fmtDate(data.sourceUpdatedDate)}` : ''}
              </p>
            </>
          )}
        </AsyncSection>
      </div>
    </Surface>
  )
}
