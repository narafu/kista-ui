'use client'

import { useMemo } from 'react'
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { Line } from 'recharts'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { $api } from '@shared/api/client'
import type { PeriodQuery } from '@shared/lib/date-range'
import { dateAxisTickFormatter, fmtUsd, monthStartTicks, pnlTextClass } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
import { type EtfRequestSymbol } from '@domains/stats/model/types'
import { formatGrowth, formatHousingBenchmarkDate, GROWTH_BADGE_NOTE, growthValue } from '@domains/stats/lib/housingBenchmarkChartFormatters'

interface Props {
  enabled: boolean
  period: PeriodQuery
  symbol: string
}

// 전략(투자 기록) 비교 없이 선택 ETF의 일별 종가 원본만 보여준다 — "없음" 선택 전용
export function EtfPriceChart({ enabled, period, symbol }: Props) {
  const label = symbol // ETF는 어디서나 티커만 보인다
  const query = $api.useQuery(
    'get',
    '/api/stats/housing-benchmark/etf-series',
    { params: { query: { ...period, symbol: symbol as EtfRequestSymbol } } },
    { enabled, placeholderData: (prev) => prev },
  )
  const data = query.data
  const points = useMemo(() => data?.points ?? [], [data])
  // 조회 기간 첫·마지막 종가 기준 상승률(서버 계산) — 배지용
  const growth = growthValue(data?.cagr, data?.periodReturn)

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <SectionTitle className="flex flex-wrap items-center gap-1.5">
          {label} 가격 추이
          <span className={cn('text-xs', growth == null ? 'text-muted-foreground' : pnlTextClass(growth))}>
            {formatGrowth(data?.cagr, data?.periodReturn)}
          </span>
        </SectionTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          일별 종가(날짜는 미국 거래일) · 투자 기록과 비교하지 않는 원본 시세입니다. {GROWTH_BADGE_NOTE}
        </p>
      </div>
      <div className="px-2 pb-4 sm:px-6 sm:pb-6">
        <AsyncSection
          data={data}
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
          errorMessage={`${label} 가격을 불러오지 못했습니다.`}
          isEmpty={() => points.length === 0}
          empty={`표시할 ${label} 가격 데이터가 없습니다.`}
          skeleton="chart"
          fallbackClassName="h-[240px] sm:h-[320px]"
        >
          {() => (
            <>
              <ChartFrame
                data={points}
                x="tradeDate"
                title={`${label} 일별 종가`}
                height="lg"
                xFormat={dateAxisTickFormatter(points.map((p) => p.tradeDate))}
                xAxis={{ ticks: monthStartTicks(points.map((p) => p.tradeDate)) }}
                yFormat={(value) => `$${fmtUsd(value, 0)}`}
                tooltip={{
                  labelFormatter: (tickLabel) => formatHousingBenchmarkDate(String(tickLabel)),
                  formatter: (value) => `$${fmtUsd(Number(value))}`,
                }}
              >
                <Line type="monotone" dataKey="close" name="종가" stroke="var(--chart-2)" strokeWidth={2.5} dot={false} />
              </ChartFrame>
              <p className="mt-2 text-xs text-muted-foreground">
                데이터 출처: Alpaca Market Data (일별 종가, 배당 미포함·분할 조정)
              </p>
            </>
          )}
        </AsyncSection>
      </div>
    </Surface>
  )
}
