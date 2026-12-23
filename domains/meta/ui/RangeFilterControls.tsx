// 기간 프리셋 버튼(7일/30일/전체/직접 입력) + 커스텀 날짜 입력 2개를 렌더링하는
// 프레젠테이셔널 컴포넌트. CycleHistoryTable / StrategyOrderHistory의 완전 동일 마크업을 추출 —
// 콜백은 상위에서 주입.
'use client'

import { Input } from '@/components/ui/input'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { DEFAULT_RANGE_PRESETS, type RangePreset } from '@shared/lib/date-range'
import { useMeta } from '../providers/MetaProvider'
import { rangePresetLabel } from '../model/rangeLabel'

interface Props {
  rangeType: RangePreset
  onRangeChange: (r: RangePreset) => void
  customFrom: string
  customTo: string
  onCustomFromChange: (v: string) => void
  onCustomToChange: (v: string) => void
  /** lg 이상에서 기간 프리셋 버튼 옆에 표시할 추가 필터 (예: 방향/유형/상태 Select) */
  extraFilters?: React.ReactNode
}

export function RangeFilterControls({
  rangeType,
  onRangeChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
  extraFilters,
}: Props) {
  const { labelOf } = useMeta()
  const presetOptions = DEFAULT_RANGE_PRESETS.map((r) => ({
    value: r,
    label: rangePresetLabel(r, labelOf),
  }))
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedToggle aria-label="기간" options={presetOptions} value={rangeType} onChange={onRangeChange} />
          {extraFilters && <div className="hidden lg:block">{extraFilters}</div>}
        </div>
      </div>
      {rangeType === 'custom' && (
        <div className="flex items-center gap-2 flex-wrap">
          <Input
            size="compact"
            type="date"
            aria-label="시작 날짜"
            value={customFrom}
            onChange={(e) => onCustomFromChange(e.target.value)}
            className="w-auto min-w-36"
          />
          <span className="text-sm text-muted-foreground">~</span>
          <Input
            size="compact"
            type="date"
            aria-label="종료 날짜"
            value={customTo}
            min={customFrom || undefined}
            onChange={(e) => onCustomToChange(e.target.value)}
            className="w-auto min-w-36"
          />
        </div>
      )}
    </>
  )
}
