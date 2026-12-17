'use client'

import { useState } from 'react'
import type { AdminAccount, AdminStrategy } from '@domains/admin/model/types'
import type { OrderDirection, OrderStatus } from '@shared/lib/api-schema'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { buttonVariants } from '@/components/ui/button-variants'
import { ConfirmDialog, type ConfirmMutation } from '@shared/ui/ConfirmDialog'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toSelectValue } from '@shared/lib/utils'
import { SectionTitle } from '@shared/ui/SectionTitle'

/** 관리자 전략 상태 변경 요청 변수 — `PATCH /api/admin/accounts/{accountId}/strategies/{strategyId}/status` */
interface StrategyStatusVars {
  params: { path: { accountId: string; strategyId: string } }
  body: { status: 'ACTIVE' | 'PAUSED' }
}

interface UserOption {
  id: string
  label: string
}

interface Props {
  users: UserOption[]
  brokers: string[]
  accounts: AdminAccount[]
  strategies: AdminStrategy[]
  selectedStrategy: AdminStrategy | null
  selectedUserId: string
  selectedBroker: string
  selectedAccountId: string
  selectedStrategyId: string
  selectedDirection: OrderDirection | undefined
  selectedStatus: OrderStatus | undefined
  strategyStatusMutation: ConfirmMutation<StrategyStatusVars>
  onUserChange: (userId: string) => void
  onBrokerChange: (broker: string) => void
  onAccountChange: (accountId: string) => void
  onStrategyChange: (strategyId: string) => void
  onDirectionChange: (direction: OrderDirection | undefined) => void
  onStatusChange: (status: OrderStatus | undefined) => void
}

// 방향·상태 선택의 "전체" 값 — 서버에는 조건을 보내지 않는다
const ALL_FILTER_VALUE = 'ALL'

type HelperInput = Pick<Props, 'brokers' | 'accounts' | 'strategies' | 'selectedUserId' | 'selectedBroker' | 'selectedAccountId'>

// 선택한 단계의 하위 목록이 비어 있을 때만 안내한다 — 각 선택은 독립적으로 거래 내역을 거른다
function getHelperMessage({ brokers, accounts, strategies, selectedUserId, selectedBroker, selectedAccountId }: HelperInput): string | null {
  if (selectedUserId && brokers.length === 0) return '선택한 사용자에 연결된 증권사 계좌가 없습니다.'
  if (selectedBroker && accounts.length === 0) return '선택한 증권사에 연결된 계좌가 없습니다.'
  if (selectedAccountId && strategies.length === 0) return '선택한 계좌에 연결된 전략이 없습니다.'
  return null
}

export function AdminTradeFilterPanel({
  users,
  brokers,
  accounts,
  strategies,
  selectedStrategy,
  selectedUserId,
  selectedBroker,
  selectedAccountId,
  selectedStrategyId,
  selectedDirection,
  selectedStatus,
  strategyStatusMutation,
  onUserChange,
  onBrokerChange,
  onAccountChange,
  onStrategyChange,
  onDirectionChange,
  onStatusChange,
}: Props) {
  const { meta, labelOf } = useMeta()
  const [confirmOpen, setConfirmOpen] = useState(false)
  // 다이얼로그 문구는 연 순간의 상태로 고정한다 — 성공하면 전략 목록이 먼저 갱신돼 닫히는 동안 일시중지↔재개가 뒤집히지 않게
  const [pausing, setPausing] = useState(false)
  const nextStrategyActionLabel = selectedStrategy?.status === 'ACTIVE' ? '전략 일시중지' : '전략 재개'
  const dialogActionLabel = pausing ? '전략 일시중지' : '전략 재개'
  function handleConfirmOpenChange(next: boolean) {
    if (next) setPausing(selectedStrategy?.status === 'ACTIVE')
    setConfirmOpen(next)
  }
  const userItems = users.map((user) => ({ value: user.id, label: user.label }))
  const brokerItems = brokers.map((broker) => ({ value: broker, label: labelOf('brokers', broker) }))
  // 계좌명(별칭) + 마스킹 번호. 계좌번호가 없는 계좌(메리츠)는 계좌명만으로 구분한다
  const accountItems = accounts.map((account) => ({ value: account.id, label: account.accountNoMasked ? `${account.nickname} · ${account.accountNoMasked}` : account.nickname }))
  const strategyItems = strategies.map((strategy) => ({ value: strategy.id, label: `${labelOf('strategyTypes', strategy.type)} · ${strategy.ticker}` }))
  // 방향·상태 목록은 메타 orderDirections·orderStatuses가 SSOT — 맨 앞 "전체"로 조건을 푼다
  const withAll = (category: 'orderDirections' | 'orderStatuses') =>
    [{ value: ALL_FILTER_VALUE, label: '전체' }, ...(meta[category] ?? []).map((i) => ({ value: i.code, label: labelOf(category, i.code) }))]
  const directionItems = withAll('orderDirections')
  const statusItems = withAll('orderStatuses')
  const strategyStatusPending = strategyStatusMutation.isPending
  // 확인 문구에 대상을 밝힌다 — 필터 조작과 섞여 다른 사용자의 전략을 멈추기 쉽다
  const targetUser = users.find((user) => user.id === selectedUserId)?.label ?? selectedUserId
  const targetAccount = accountItems.find((item) => item.value === selectedAccountId)?.label ?? selectedAccountId
  const helperMessage = getHelperMessage({ brokers, accounts, strategies, selectedUserId, selectedBroker, selectedAccountId })

  return (
    <section className="rounded-xl border border-border bg-background p-4" aria-label="거래 내역 필터">
      <SectionTitle>거래 내역 필터</SectionTitle>

      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <FilterSelect id="user" label="사용자" items={userItems} value={toSelectValue(userItems, selectedUserId)} onValueChange={onUserChange} />
        <FilterSelect id="broker" label="증권사" items={brokerItems} value={toSelectValue(brokerItems, selectedBroker)} onValueChange={onBrokerChange} disabled={!selectedUserId} />
        <FilterSelect id="account" label="계좌" items={accountItems} value={toSelectValue(accountItems, selectedAccountId)} onValueChange={onAccountChange} disabled={!selectedBroker} />
        <FilterSelect id="strategy" label="전략" items={strategyItems} value={toSelectValue(strategyItems, selectedStrategyId)} onValueChange={onStrategyChange} disabled={!selectedAccountId} />
        <FilterSelect id="direction" label="방향" items={directionItems} value={selectedDirection ?? ALL_FILTER_VALUE}
          onValueChange={(value) => onDirectionChange(value === ALL_FILTER_VALUE ? undefined : value as OrderDirection)} />
        <FilterSelect id="status" label="상태" items={statusItems} value={selectedStatus ?? ALL_FILTER_VALUE}
          onValueChange={(value) => onStatusChange(value === ALL_FILTER_VALUE ? undefined : value as OrderStatus)} />
      </div>

      {helperMessage ? (
        <p className="mt-4 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
          {helperMessage}
        </p>
      ) : null}

      {selectedStrategy ? (
        <div className="mt-4 rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium">현재 전략 상태: {labelOf('strategyStatuses', selectedStrategy.status)}</p>
            {/* 종료는 되돌릴 수 없는 상태라 재개 버튼을 두지 않는다 */}
            {selectedStrategy.status !== 'ARCHIVED' && (
              // 사용자의 실제 자동매매를 멈추거나 다시 돌리는 조작이라 확인을 거친다(필터 조작과 섞여 오조작하기 쉽다)
              <ConfirmDialog
                trigger={
                  <button type="button" aria-disabled={strategyStatusPending} onClick={blockTriggerWhile(strategyStatusPending)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                    {strategyStatusPending ? '처리 중…' : nextStrategyActionLabel}
                  </button>
                }
                open={confirmOpen}
                onOpenChange={handleConfirmOpenChange}
                destructive={pausing}
                title={`${dialogActionLabel}하시겠습니까?`}
                description={
                  pausing
                    ? `${targetUser} 사용자의 ${targetAccount} 계좌에서 ${labelOf('strategyTypes', selectedStrategy.type)} · ${selectedStrategy.ticker} 전략의 자동 매매를 멈추고, 오늘 접수된 미체결 주문을 취소합니다. 취소에 실패한 주문은 남을 수 있습니다. 재개할 때까지 새 주문이 나가지 않습니다.`
                    : `${targetUser} 사용자의 ${targetAccount} 계좌에서 ${labelOf('strategyTypes', selectedStrategy.type)} · ${selectedStrategy.ticker} 전략의 자동 매매를 다시 시작합니다.`
                }
                confirmLabel={pausing ? '일시중지' : '재개'}
                mutation={strategyStatusMutation}
                variables={{
                  params: { path: { accountId: selectedAccountId, strategyId: selectedStrategy.id } },
                  body: { status: pausing ? 'PAUSED' : 'ACTIVE' },
                }}
              />
            )}
          </div>
        </div>
      ) : null}
    </section>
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
        <SelectTrigger id={triggerId} aria-label={`${label} 선택`} className="h-10 w-full min-w-0">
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
