'use client'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useMeta } from '@domains/meta/providers/MetaProvider'

export type OrderHistoryFilterValue = 'ALL' | string

export const ALL_FILTER_VALUE = 'ALL'
// 주문 상태 코드가 아니라 "체결 수량이 있는 주문" 조건(서버 hasFill) — 상태로 거르면 부분 체결과 일부 체결 뒤 취소가 빠진다
export const HAS_FILL_FILTER_VALUE = 'HAS_FILL'

interface Props {
  direction: OrderHistoryFilterValue
  orderType: OrderHistoryFilterValue
  status: OrderHistoryFilterValue
  onDirectionChange: (value: OrderHistoryFilterValue) => void
  onOrderTypeChange: (value: OrderHistoryFilterValue) => void
  onStatusChange: (value: OrderHistoryFilterValue) => void
}

export function OrderHistoryFilters({
  direction,
  orderType,
  status,
  onDirectionChange,
  onOrderTypeChange,
  onStatusChange,
}: Props) {
  const { meta, labelOf } = useMeta()
  // 방향·유형·상태 목록은 메타 orderDirections·orderTypes·orderStatuses가 SSOT — 값이 추가되면 서버 메타만 고친다
  const withAll = (category: 'orderDirections' | 'orderTypes' | 'orderStatuses', allLabel: string): Array<readonly [string, string]> =>
    [[ALL_FILTER_VALUE, allLabel], ...(meta[category] ?? []).map((i): readonly [string, string] => [i.code, labelOf(category, i.code)])]
  const directionOptions = withAll('orderDirections', '전체 방향')
  const orderTypeOptions = withAll('orderTypes', '전체 유형')
  const statusOptions = [[HAS_FILL_FILTER_VALUE, '체결(부분 포함)'] as const, ...withAll('orderStatuses', '전체 상태')]
  return (
    // 모바일은 방향·유형 한 줄, 상태는 아래 전체 폭 — 3열이면 기본값 "체결(부분 포함)"이 잘린다
    <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center">
      <Select items={directionOptions.map(([value, label]) => ({ value, label }))} value={direction} onValueChange={(value) => { if (value) onDirectionChange(value) }}>
        <SelectTrigger size="compact" aria-label="방향" className="w-full lg:w-28"><SelectValue /></SelectTrigger>
        <SelectContent>
          {directionOptions.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select items={orderTypeOptions.map(([value, label]) => ({ value, label }))} value={orderType} onValueChange={(value) => { if (value) onOrderTypeChange(value) }}>
        <SelectTrigger size="compact" aria-label="유형" className="w-full lg:w-28"><SelectValue /></SelectTrigger>
        <SelectContent>
          {orderTypeOptions.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select items={statusOptions.map(([value, label]) => ({ value, label }))} value={status} onValueChange={(value) => { if (value) onStatusChange(value) }}>
        <SelectTrigger size="compact" aria-label="상태" className="col-span-2 w-full lg:w-36"><SelectValue /></SelectTrigger>
        <SelectContent>
          {statusOptions.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}
