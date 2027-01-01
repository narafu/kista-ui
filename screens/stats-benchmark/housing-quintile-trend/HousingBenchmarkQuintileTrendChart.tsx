'use client'

import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { Line } from 'recharts'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { PeriodQuery } from '@shared/lib/date-range'
import { fmtKrwEok } from '@shared/lib/format/money'
import { fmtDate } from '@shared/lib/format/date'
import { fmtKrwAxisTick } from '@shared/lib/format/axis'
import { pnlRatioTextClass } from '@shared/lib/format/pnl'
import { cn } from '@shared/lib/utils'
import { useQuintileSeriesQuery } from './useQuintileSeriesQuery'
import { formatBenchmarkAxisMonth, formatBenchmarkMonth, GROWTH_BADGE_NOTE, growthBadge } from '@domains/stats/lib/benchmarkChartFormatters'

export interface QuintileRegion {
  code: string
  name: string
}

interface Props {
  period: PeriodQuery
  regions: QuintileRegion[]
  region: QuintileRegion
  onRegionChange: (regionCode: string) => void
}

// 5분위는 가격 순위상 항상 5>4>3>2>1 순서로 그려져 세로 위치만으로도 순서가 구분되므로,
// 색상은 순서 표현보다 인접한 5개 선을 서로 뚜렷이 구분하는 역할에 집중한다.
// 웜톤 그러데이션(--quintile-1~5, globals.css)이되 인접 색상 CVD 대비(ΔE)를 검증해 선정했다
const QUINTILE_SERIES = [
  { dataKey: 'firstQuintilePrice', cagrKey: 'firstQuintile', color: 'var(--quintile-1)', label: '1분위' },
  { dataKey: 'secondQuintilePrice', cagrKey: 'secondQuintile', color: 'var(--quintile-2)', label: '2분위' },
  { dataKey: 'thirdQuintilePrice', cagrKey: 'thirdQuintile', color: 'var(--quintile-3)', label: '3분위' },
  { dataKey: 'fourthQuintilePrice', cagrKey: 'fourthQuintile', color: 'var(--quintile-4)', label: '4분위' },
  { dataKey: 'fifthQuintilePrice', cagrKey: 'fifthQuintile', color: 'var(--quintile-5)', label: '5분위' },
] as const

export function HousingBenchmarkQuintileTrendChart({ period, regions, region, onRegionChange }: Props) {
  const regionItems = regions.map(({ code, name }) => ({ value: code, label: name }))

  // 상단 "비교 기간" 토글과 동일한 기간으로 조회 — 추이 차트만 별도 기간을 쓰지 않는다
  const query = useQuintileSeriesQuery(period, region.code)
  const data = query.data
  const points = data?.points ?? []

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <div className="flex flex-col gap-3">
          <div>
            <SectionTitle className="flex flex-wrap items-center gap-1.5">
              <Select
                items={regionItems}
                value={region.code}
                onValueChange={(code) => { if (code) onRegionChange(code) }}
              >
                <SelectTrigger size="compact" aria-label="5분위 지역" className="px-2 text-base font-semibold text-foreground lg:text-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {regionItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              아파트 5분위 가격 추이
            </SectionTitle>
            <p className="mt-1 text-xs text-muted-foreground">월별 매매평균가격 (억원) · 상단 벤치마크 지역과 별도로 선택 · {GROWTH_BADGE_NOTE}</p>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {[...QUINTILE_SERIES].reverse().map((series) => {
              // 현재 조회 기간(상단 "비교 기간" 토글) 첫·마지막 시점 기준 상승률(서버 계산) — 범례 배지용
              const cagr = data?.quintileCagr[series.cagrKey]
              const periodReturn = data?.quintilePeriodReturn[series.cagrKey]
              const badge = growthBadge(cagr, periodReturn)
              return (
                <span key={series.dataKey} className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-0.5 w-3.5 rounded-full"
                    style={{ backgroundColor: series.color }}
                  />
                  {series.label}
                  {data ? <span className={cn('text-xs', pnlRatioTextClass(badge.value))}>{badge.text}</span> : null}
                </span>
              )
            })}
          </div>
        </div>
      </div>
      <div className="px-4">
        <AsyncSection
          data={data}
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
          errorMessage={`${region.name} 아파트 5분위 시세를 불러오지 못했습니다.`}
          isEmpty={() => points.length === 0}
          empty={`표시할 ${region.name} 아파트 시세 데이터가 없습니다.`}
          skeleton="chart"
          fallbackClassName="h-[240px] sm:h-[320px]"
        >
          {() => (
            <>
              <ChartFrame
                data={points}
                x="baseMonth"
                title={`${region.name} 아파트 5분위 월별 매매평균가격 선 차트`}
                height="lg"
                xFormat={formatBenchmarkAxisMonth}
                yFormat={(value) => fmtKrwAxisTick(value * 10_000)}
                tooltip={{
                  labelFormatter: (label) => formatBenchmarkMonth(String(label)),
                  formatter: (value) => fmtKrwEok(Number(value)),
                  itemSorter: (item) => -Number(item.value),
                }}
              >
                {QUINTILE_SERIES.map((series) => (
                  <Line
                    key={series.dataKey}
                    type="monotone"
                    dataKey={series.dataKey}
                    name={series.label}
                    stroke={series.color}
                    strokeWidth={2}
                    dot={false}
                  />
                ))}
              </ChartFrame>
              <p className="mt-2 text-xs text-muted-foreground">
                데이터 출처: KB Land {region.name} 아파트 5분위 매매평균가격
                {data?.sourceUpdatedDate ? ` · 업데이트 ${fmtDate(data.sourceUpdatedDate)}` : ''}
              </p>
            </>
          )}
        </AsyncSection>
      </div>
    </Surface>
  )
}
