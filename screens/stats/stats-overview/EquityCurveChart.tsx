'use client'

import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { EquityLineChart } from '@shared/ui/chart/EquityLineChart'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { StrategyTypeStats } from '@domains/stats/model/types'
import type { NormalizedRow } from './lib/normalizeEquityCurve'
import type { RangeKey } from './StatsOverview'
import { StrategyTypeFilterToggle } from './StrategyTypeFilterToggle'

interface Props {
  rows: NormalizedRow[]
  // 기간·타입 변경 직후 새 데이터 도착 전까지 이전 차트를 보여주는 중(placeholderData)
  stale: boolean
  range: RangeKey
  onRangeChange: (range: RangeKey) => void
  strategyTypes: StrategyTypeStats[]
  strategyTypeFilter?: string
  onStrategyTypeFilterChange: (type: string | undefined) => void
}

const RANGE_CODES: RangeKey[] = ['LAST_30_DAYS', 'LAST_3_MONTHS', 'LAST_6_MONTHS', 'LAST_1_YEAR', 'ALL']

export function EquityCurveChart({
  rows,
  stale,
  range,
  onRangeChange,
  strategyTypes,
  strategyTypeFilter,
  onStrategyTypeFilterChange,
}: Props) {
  const { labelOf } = useMeta()
  const rangeOptions = RANGE_CODES.map((value) => ({ value, label: labelOf('dateRangePresets', value) }))
  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2"><SectionTitle>누적 자산 추이</SectionTitle><RefreshingStatus active={stale} /></div>
            {/* 위 KPI는 금액($)이라 같은 화면의 지수를 금액으로 읽기 쉽다 */}
            <p className="mt-1 text-xs text-muted-foreground">기간 첫날 자산을 100으로 둔 지수입니다.</p>
          </div>
          <StrategyTypeFilterToggle
            strategyTypes={strategyTypes}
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
      <div aria-busy={stale} className="px-2 pb-4 sm:px-6 sm:pb-6">
        <EquityLineChart rows={rows} title="누적 자산 추이" height="lg" />
        <p className="mt-2 text-xs text-muted-foreground">
          전략에 배정된 예수금 기준 근사치입니다. 수수료는 반영되지 않습니다. 끝난 전략은 자산에서 빠지고, 그 손익은 투입 원금에서 계속 뺍니다.
        </p>
      </div>
    </Surface>
  )
}
