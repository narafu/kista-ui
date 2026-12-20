'use client'

import { useMemo, useState } from 'react'
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { Line } from 'recharts'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { $api } from '@shared/api/client'
import { DEFAULT_HOUSING_REGION_CODE, DEFAULT_HOUSING_REGION_NAME } from '@domains/stats/lib/housingRegionDefaults'
import type { HousingBenchmarkRegion } from '@domains/stats/model/types'
import type { PeriodQuery } from '@shared/lib/date-range'
import { fmtDate, fmtKrwEok, pnlTextClass } from '@shared/lib/format'
import { cn, toSelectValue } from '@shared/lib/utils'
import { formatGrowth, formatHousingBenchmarkAxisMonth, formatHousingBenchmarkMonth, GROWTH_BADGE_NOTE, growthValue } from '@domains/stats/lib/housingBenchmarkChartFormatters'

interface Props {
  enabled: boolean
  period?: PeriodQuery
  onRegionChange?: (region: HousingBenchmarkRegion) => void
}

// KB Land 지역 목록 조회가 실패했을 때만 사용하는 최소 fallback — 하드코딩 목록 아님
const SEOUL_FALLBACK_REGION = { code: DEFAULT_HOUSING_REGION_CODE, name: DEFAULT_HOUSING_REGION_NAME }

// "가격 추이" 비교지역은 서울/수도권/전국 3개로만 제한 — KB Land가 내려주는 전체 지역 목록 중 일부만 노출
const ALLOWED_REGION_NAMES = ['서울', '수도권', '전국'] as const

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

export function HousingBenchmarkQuintileTrendChart({ enabled, period, onRegionChange }: Props) {
  const [regionCode, setRegionCode] = useState(DEFAULT_HOUSING_REGION_CODE)
  const regionsQuery = $api.useQuery('get', '/api/stats/housing-benchmark/regions', undefined, { enabled })
  const regions = useMemo(() => {
    const fetchedRegions = regionsQuery.data?.regions ?? []
    const allowed = ALLOWED_REGION_NAMES
      .map((name) => fetchedRegions.find((region) => region.name === name))
      .filter((region): region is HousingBenchmarkRegion => region != null)
    return allowed.length > 0 ? allowed : [SEOUL_FALLBACK_REGION]
  }, [regionsQuery.data])
  // code는 생성 타입상 optional — 코드 없는 지역은 선택지에서 뺀다
  const regionItems = regions.flatMap((region) => (region.code ? [{ value: region.code, label: region.name ?? region.code }] : []))
  const selectedRegion = regions.find((region) => region.code === regionCode) ?? regions[0]
  const regionLabel = selectedRegion.name

  // 상단 "비교 기간" 토글과 동일한 기간(range 또는 from/to)으로 조회 — 추이 차트만 별도 기간을 쓰지 않는다
  const query = $api.useQuery(
    'get',
    '/api/stats/housing-benchmark/series',
    { params: { query: { ...period, regionCode } } },
    { enabled, placeholderData: (prev) => prev },
  )
  const data = query.data
  const points = useMemo(() => data?.points ?? [], [data])

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <div className="flex flex-col gap-3">
          <div>
            <SectionTitle className="flex flex-wrap items-center gap-1.5">
              <Select
                items={regionItems}
                value={toSelectValue(regionItems, regionCode)}
                onValueChange={(code) => {
                  if (!code) return
                  setRegionCode(code)
                  // 상위 기본값(서울)과 초기 선택이 같아 마운트 시 알릴 필요 없이 사용자 변경 시점에만 알린다
                  const region = regions.find((item) => item.code === code)
                  if (region) onRegionChange?.(region)
                }}
              >
                <SelectTrigger aria-label="5분위 지역" className="h-8 px-2 text-base font-semibold text-foreground lg:text-lg">
                  <SelectValue placeholder="지역 선택" />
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
              const growth = growthValue(cagr, periodReturn)
              return (
                <span key={series.dataKey} className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-0.5 w-3.5 rounded-full"
                    style={{ backgroundColor: series.color }}
                  />
                  {series.label}
                  <span className={cn('text-xs', growth == null ? 'text-muted-foreground' : pnlTextClass(growth))}>
                    {formatGrowth(cagr, periodReturn)}
                  </span>
                </span>
              )
            })}
          </div>
        </div>
      </div>
      <div className="px-2 pb-4 sm:px-6 sm:pb-6">
        <AsyncSection
          data={data}
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
          errorMessage={`${regionLabel} 아파트 5분위 시세를 불러오지 못했습니다.`}
          isEmpty={() => points.length === 0}
          empty={`표시할 ${regionLabel} 아파트 시세 데이터가 없습니다.`}
          skeleton="chart"
          fallbackClassName="h-[240px] sm:h-[320px]"
        >
          {() => (
            <>
              <ChartFrame
                data={points}
                x="baseMonth"
                title={`${regionLabel} 아파트 5분위 월별 매매평균가격 선 차트`}
                height="lg"
                xFormat={formatHousingBenchmarkAxisMonth}
                yFormat={(value) => fmtKrwEok(value, 0)}
                tooltip={{
                  labelFormatter: (label) => formatHousingBenchmarkMonth(String(label)),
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
                데이터 출처: KB Land {regionLabel} 아파트 5분위 매매평균가격
                {data?.sourceUpdatedDate ? ` · 업데이트 ${fmtDate(data.sourceUpdatedDate)}` : ''}
              </p>
            </>
          )}
        </AsyncSection>
      </div>
    </Surface>
  )
}
