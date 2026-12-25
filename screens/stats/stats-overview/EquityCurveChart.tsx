'use client'

import dynamic from 'next/dynamic'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { SectionError } from '@shared/ui/SectionError'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { loadEquityLineChart } from '@shared/ui/chart/loadEquityLineChart'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { paths } from '@shared/lib/api-types'
import type { NormalizedRow } from './lib/normalizeEquityCurve'
import { StrategyTypeFilterToggle } from './StrategyTypeFilterToggle'

// 차트 코드(recharts)는 화면이 뜬 뒤 받는다 — 첫 코드에 실으면 요약·목록의 금액까지 늦게 보인다
const EquityLineChart = dynamic(loadEquityLineChart, {
  ssr: false,
  // 범례(28px) + 차트 높이 — 바뀔 때 아래 내용이 밀리지 않게
  loading: () => asyncFallback({ isLoading: true, skeleton: 'chart', fallbackClassName: 'h-[268px] sm:h-[348px]' }),
})

// 기간 토글 — 서버 range 프리셋 코드 그대로 쓴다(날짜 계산은 서버). 생성 스펙의 range enum 안에서만 고른다
type EquityCurveRange = NonNullable<NonNullable<paths['/api/stats/equity-curve']['get']['parameters']['query']>['range']>
const EQUITY_CURVE_RANGES = ['LAST_30_DAYS', 'LAST_3_MONTHS', 'LAST_6_MONTHS', 'LAST_1_YEAR', 'ALL'] as const satisfies readonly EquityCurveRange[]
export type RangeKey = (typeof EQUITY_CURVE_RANGES)[number]
export const DEFAULT_EQUITY_CURVE_RANGE: RangeKey = 'LAST_3_MONTHS'
export const parseEquityCurveRange = (raw: string | null): RangeKey => EQUITY_CURVE_RANGES.find((value) => value === raw) ?? DEFAULT_EQUITY_CURVE_RANGE

interface Props {
  // 곡선 조회 실패 — 제목·토글은 남겨 사이클 성과 타입 필터를 계속 쓸 수 있게 하고 본문만 오류로 바꾼다
  failed: boolean
  error?: unknown
  rows: NormalizedRow[]
  // 기간·타입 변경 직후 새 데이터 도착 전까지 이전 차트를 보여주는 중(placeholderData)
  stale: boolean
  range: RangeKey
  onRangeChange: (range: RangeKey) => void
  strategyTypes: string[]
  strategyTypeFilter?: string
  onStrategyTypeFilterChange: (type: string | undefined) => void
}

export function EquityCurveChart({
  failed,
  error,
  rows,
  stale,
  range,
  onRangeChange,
  strategyTypes,
  strategyTypeFilter,
  onStrategyTypeFilterChange,
}: Props) {
  const { labelOf } = useMeta()
  const rangeOptions = EQUITY_CURVE_RANGES.map((value) => ({ value, label: labelOf('dateRangePresets', value) }))
  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="flex flex-col items-start gap-4 px-4 pb-3">
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2"><SectionTitle>누적 자산 추이</SectionTitle><RefreshingStatus active={stale} /></div>
            {/* 위 KPI는 금액($)이라 같은 화면의 지수를 금액이나 수익률로 읽기 쉽다 — 무엇을 100으로 뒀고 무엇이 움직이는지 적는다 */}
            <p className="mt-1 text-xs text-muted-foreground">기간 중 자산이 처음 생긴 날을 100으로 둔 운용 자산 지수입니다. 추가·인출과 전략 시작·종료로도 움직여 수익률과는 다릅니다.</p>
          </div>
          <StrategyTypeFilterToggle
            types={strategyTypes}
            strategyTypeFilter={strategyTypeFilter}
            onStrategyTypeFilterChange={onStrategyTypeFilterChange}
          />
        </div>
        <SegmentedToggle
          aria-label="기간"
          options={rangeOptions}
          value={range}
          onChange={onRangeChange}
          className="grid w-full grid-cols-5 sm:w-auto sm:max-w-sm"
        />
      </div>
      {failed ? (
        <div className="px-4 pb-4"><SectionError frame="inset" error={error} /></div>
      ) : (
        <div aria-busy={stale} className="px-2 pb-4 sm:px-6 sm:pb-6">
          <EquityLineChart rows={rows} title="누적 자산 추이" height="lg" />
          <p className="mt-2 text-xs text-muted-foreground">
            전략에 배정된 예수금 기준 근사치입니다. 수수료는 반영되지 않습니다. 끝난 전략은 자산에서 빠지고, 그 손익은 투입 원금에서 계속 뺍니다.
          </p>
        </div>
      )}
    </Surface>
  )
}
