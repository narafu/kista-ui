'use client'

import type { ReactNode } from 'react'
import type { AdminAccount, AdminStrategy } from '@domains/admin/model/types'
import type { AdminUserOption } from '@domains/admin/hooks/useAdminUserOptions'
import type { OrderDirection, OrderStatus } from '@shared/lib/api-schema'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toSelectValue } from '@shared/lib/utils'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'

export interface AdminTradeFilters {
  userId: string
  accountId: string
  strategyId: string
  direction: OrderDirection | undefined
  status: OrderStatus | undefined
}

interface Props {
  users: AdminUserOption[]
  accounts: AdminAccount[]
  // 계좌 목록을 받았는지 — 받기 전·실패에는 빈 목록을 "없음"으로 안내하지 않는다
  accountsLoaded: boolean
  strategies: AdminStrategy[]
  filters: AdminTradeFilters
  // 바뀐 값 하나만 넘긴다 — 하위 단계 초기화는 호출부가 한다
  onChange: (patch: Partial<AdminTradeFilters>) => void
  // 필터 아래에 붙일 내용(고른 전략의 상태 제어)
  children?: ReactNode
}

// 방향·상태 선택의 "전체" 값 — 서버에는 조건을 보내지 않는다
const ALL_FILTER_VALUE = 'ALL'

// 증권사 · 계좌명(별칭) · 마스킹 번호. 계좌번호가 없는 계좌(메리츠)는 번호를 뺀다
export function adminAccountLabel(account: AdminAccount, brokerLabel: (code: string) => string): string {
  return [account.broker && brokerLabel(account.broker), account.nickname, account.accountNoMasked].filter(Boolean).join(' · ')
}

// 선택한 단계의 하위 목록이 비어 있을 때만 안내한다 — 사용자·계좌·전략은 각각 거래 내역을 거른다
function getHelperMessage({ accounts, strategies, filters }: Pick<Props, 'accounts' | 'strategies' | 'filters'>): string | null {
  if (filters.userId && accounts.length === 0) return '선택한 사용자에 연결된 계좌가 없습니다.'
  if (filters.accountId && strategies.length === 0) return '선택한 계좌에 연결된 전략이 없습니다.'
  return null
}

export function AdminTradeFilterPanel({ users, accounts, accountsLoaded, strategies, filters, onChange, children }: Props) {
  const { meta, labelOf } = useMeta()
  const userItems = users.map((user) => ({ value: user.id, label: user.label }))
  const accountItems = accounts.map((account) => ({ value: account.id, label: adminAccountLabel(account, (code) => labelOf('brokers', code)) }))
  const strategyItems = strategies.map((strategy) => ({ value: strategy.id, label: `${labelOf('strategyTypes', strategy.type)} · ${strategy.ticker}` }))
  // 방향·상태 목록은 메타 orderDirections·orderStatuses가 SSOT — 맨 앞 "전체"로 조건을 푼다
  const withAll = (category: 'orderDirections' | 'orderStatuses') =>
    [{ value: ALL_FILTER_VALUE, label: '전체' }, ...(meta[category] ?? []).map((i) => ({ value: i.code, label: labelOf(category, i.code) }))]
  const helperMessage = accountsLoaded && getHelperMessage({ accounts, strategies, filters })

  return (
    <Surface as="section" size="compact" aria-label="거래 내역 필터">
      <SectionTitle>거래 내역 필터</SectionTitle>

      <div className="mt-4 grid gap-3 md:grid-cols-3 xl:grid-cols-5">
        <FilterSelect id="user" label="사용자" items={userItems} value={toSelectValue(userItems, filters.userId)} onValueChange={(userId) => onChange({ userId })} />
        <FilterSelect id="account" label="계좌" items={accountItems} value={toSelectValue(accountItems, filters.accountId)}
          onValueChange={(accountId) => onChange({ accountId })} disabled={!filters.userId} />
        <FilterSelect id="strategy" label="전략" items={strategyItems} value={toSelectValue(strategyItems, filters.strategyId)}
          onValueChange={(strategyId) => onChange({ strategyId })} disabled={!filters.accountId} />
        <FilterSelect id="direction" label="방향" items={withAll('orderDirections')} value={filters.direction ?? ALL_FILTER_VALUE}
          onValueChange={(value) => onChange({ direction: value === ALL_FILTER_VALUE ? undefined : value as OrderDirection })} />
        <FilterSelect id="status" label="상태" items={withAll('orderStatuses')} value={filters.status ?? ALL_FILTER_VALUE}
          onValueChange={(value) => onChange({ status: value === ALL_FILTER_VALUE ? undefined : value as OrderStatus })} />
      </div>

      {helperMessage ? (
        <p className="mt-4 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
          {helperMessage}
        </p>
      ) : null}

      {children}
    </Surface>
  )
}

interface FilterSelectProps {
  id: string
  label: string
  items: { value: string; label: string }[]
  value: string | null
  onValueChange: (value: string) => void
  disabled?: boolean
}

// 필터 한 칸 — 라벨·트리거 이름은 "<라벨> 선택"
function FilterSelect({ id, label, items, value, onValueChange, disabled }: FilterSelectProps) {
  const triggerId = `trade-filter-${id}-select`
  return (
    <div className="grid min-w-0 gap-2 text-sm">
      <Label htmlFor={triggerId} className="font-medium">{label}</Label>
      <Select items={items} value={value} onValueChange={(v) => { if (v) onValueChange(v) }} disabled={disabled}>
        <SelectTrigger size="compact" id={triggerId} aria-label={`${label} 선택`} className="w-full min-w-0">
          <SelectValue placeholder={`${label} 선택`} />
        </SelectTrigger>
        <SelectContent>
          {items.map((o) => (
            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
