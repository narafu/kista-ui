'use client'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { strategyTypeShort } from '@domains/strategy/model/badges'
import type { AdminUserOption } from '@domains/admin/hooks/useAdminUserOptions'

const ALL = 'ALL'

type FilterKey = 'owner' | 'broker' | 'strategyType'

interface Props {
  owners: AdminUserOption[]
  owner?: string
  broker?: string
  strategyType?: string
  // null이면 그 조건을 푼다(전체)
  onChange: (key: FilterKey, value: string | null) => void
}

export function AdminAccountsFilterBar({ owners, owner: ownerParam, broker: brokerParam, strategyType: strategyTypeParam, onChange }: Props) {
  const { meta, labelOf } = useMeta()
  // 목록 배지는 줄임말(P-SOXL)이라 필터 선택지에 줄임말을 함께 보여 같은 전략임을 잇는다
  const strategyTypeOption = (code: string) => `${labelOf('strategyTypes', code)} (${strategyTypeShort(code)})`

  const owner = ownerParam ?? ALL
  const broker = brokerParam ?? ALL
  const strategyType = strategyTypeParam ?? ALL

  function setParam(key: FilterKey, value: string) {
    onChange(key, value === ALL ? null : value)
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Select
        items={[{ value: ALL, label: '전체 소유자' }, ...owners.map((o) => ({ value: o.id, label: o.label }))]}
        value={owner}
        onValueChange={(v) => { if (v) setParam('owner', v) }}
      >
        <SelectTrigger size="compact" aria-label="소유자 필터" className="min-w-28 max-w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>전체 소유자</SelectItem>
          {owners.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>

      <Select
        items={[{ value: ALL, label: '전체 증권사' }, ...meta.brokers.map((b) => ({ value: b.code, label: labelOf('brokers', b.code) }))]}
        value={broker}
        onValueChange={(v) => { if (v) setParam('broker', v) }}
      >
        <SelectTrigger size="compact" aria-label="증권사 필터" className="min-w-28">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>전체 증권사</SelectItem>
          {meta.brokers.map((b) => <SelectItem key={b.code} value={b.code}>{labelOf('brokers', b.code)}</SelectItem>)}
        </SelectContent>
      </Select>

      <Select
        items={[{ value: ALL, label: '전체 전략' }, ...meta.strategyTypes.map((t) => ({ value: t.code, label: strategyTypeOption(t.code) }))]}
        value={strategyType}
        onValueChange={(v) => { if (v) setParam('strategyType', v) }}
      >
        <SelectTrigger size="compact" aria-label="전략 유형 필터" className="min-w-24">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>전체 전략</SelectItem>
          {meta.strategyTypes.map((t) => <SelectItem key={t.code} value={t.code}>{strategyTypeOption(t.code)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

