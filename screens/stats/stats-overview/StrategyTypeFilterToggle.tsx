'use client'

import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { useMeta } from '@domains/meta/providers/MetaProvider'

interface Props {
  types: string[]
  strategyTypeFilter?: string
  onStrategyTypeFilterChange: (type: string | undefined) => void
}

// '전체'(필터 없음 = undefined)를 SegmentedToggle 값으로 표현하기 위한 센티널.
const ALL = ''

/** 사이클 성과·자산 추이 공통 전략 타입 필터 토글. 자산 추이를 불러오지 못해도 사이클 성과를 거를 수 있게 차트 헤더와 따로 쓴다 */
export function StrategyTypeFilterToggle({ types, strategyTypeFilter, onStrategyTypeFilterChange }: Props) {
  const { labelOf } = useMeta()
  return (
    <SegmentedToggle
      aria-label="전략 타입"
      options={[{ value: ALL, label: '전체' }, ...types.map((type) => ({ value: type, label: labelOf('strategyTypes', type) }))]}
      value={strategyTypeFilter ?? ALL}
      onChange={(type) => onStrategyTypeFilterChange(type === ALL ? undefined : type)}
      className="-mx-1 flex max-w-full items-center gap-0.5 overflow-x-auto"
    />
  )
}
