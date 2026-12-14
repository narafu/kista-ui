'use client'

import { Fragment, useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { $api } from '@shared/api/client'
import { ShareableRowActions } from '@domains/finance/ui/ShareableRowActions'
import { GroupSharedBadge } from '@domains/finance/ui/GroupSharedBadge'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { SectionError } from '@shared/ui/SectionError'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { deleteWithUndo } from '@shared/ui/undoableDelete'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import type { FinanceAccount, FinanceAccountType } from '@domains/finance/model/types'
import { AccountFormDialog } from './AccountFormDialog'

// 조회 전·실패 시 useMemo 의존성 참조를 고정한다
const EMPTY_ACCOUNTS: FinanceAccount[] = []

// 기관 · 계좌번호 · 소유자 · 메모 순으로 값이 있는 것만 가운뎃점으로 잇는다.
function AccountDetails({ account }: { account: FinanceAccount }) {
  const parts = [
    account.institution,
    account.accountNo && maskAccountNo(account.accountNo),
    account.owner,
    account.memo,
  ].filter((part): part is string => !!part)
  if (parts.length === 0) return null
  return (
    <p className="truncate text-xs text-muted-foreground tabular-nums">
      {parts.map((part, index) => (
        // 값이 중복될 수 있는 정적 표시 목록(재정렬 없음)
        <Fragment key={index}>
          {index > 0 && ' · '}
          <span>{part}</span>
        </Fragment>
      ))}
    </p>
  )
}

// accountNo는 kista-api가 복호화한 평문으로 내려온다 — 목록 화면에는 뒷자리만 남기고 마스킹한다.
function maskAccountNo(accountNo: string) {
  const last4 = accountNo.slice(-4)
  return accountNo.length <= 4 ? '•'.repeat(accountNo.length) : `••••${last4}`
}

type SortKey = 'createdAt' | 'name'

const SORT_ITEMS: { value: SortKey; label: string }[] = [
  { value: 'createdAt', label: '등록순' },
  { value: 'name', label: '이름순' },
]

export function AccountManager() {
  const { data, isError } = $api.useQuery('get', '/api/finance/accounts')
  const accounts = data?.items ?? EMPTY_ACCOUNTS
  const { meta } = useMeta()
  const [formTarget, setFormTarget] = useState<FinanceAccount | 'new' | null>(null)
  const [typeFilter, setTypeFilter] = useState<FinanceAccountType | 'ALL'>('ALL')
  const [sortKey, setSortKey] = useState<SortKey>('createdAt')

  const canShare = useCanShareToGroup()
  const shareMutation = $api.useMutation('patch', '/api/finance/accounts/{id}/share')
  const unshareMutation = $api.useMutation('patch', '/api/finance/accounts/{id}/unshare')
  const deleteMutation = $api.useMutation('delete', '/api/finance/accounts/{id}')
  const restoreMutation = $api.useMutation('post', '/api/finance/accounts/{id}/restore')

  // 필터 후 유형별로 묶는다 — 자산 등록 폼(AssetForm)의 계좌 Select와 동일하게 accountType별로
  // 그룹핑하고(순서는 meta.financeAccountTypes 기준) 그룹 내에서는 sortKey로 정렬한다. 계좌 수가
  // 적어 서버 API 없이 클라이언트에서 처리한다. '등록순'은 서버가 반환한 원본 순서(생성 순서)를
  // 그대로 유지하는 것이라 별도 정렬을 하지 않는다.
  const groupedAccounts = useMemo(() => {
    const filtered = typeFilter === 'ALL' ? accounts : accounts.filter((a) => a.accountType === typeFilter)
    const groups: { type: string; label: string; accounts: FinanceAccount[] }[] = []
    for (const typeMeta of meta.financeAccountTypes) {
      const inType = filtered.filter((a) => a.accountType === typeMeta.code)
      if (sortKey === 'name') inType.sort((a, b) => a.name.localeCompare(b.name, 'ko'))
      if (inType.length > 0) groups.push({ type: typeMeta.code, label: typeMeta.label, accounts: inType })
    }
    return groups
  }, [accounts, typeFilter, sortKey, meta.financeAccountTypes])
  const visibleAccounts = useMemo(() => groupedAccounts.flatMap((g) => g.accounts), [groupedAccounts])

  return (
    <Surface className="space-y-4">
      <div className="flex items-center justify-between">
        {/* 증권 계좌 메뉴("계좌")와 헷갈리지 않게 가계부 계좌임을 제목에 밝힌다 */}
        <SectionTitle>가계부 계좌</SectionTitle>
        <Button type="button" variant="brand-soft" size="sm" className="gap-1.5" onClick={() => setFormTarget('new')}>
          <Plus className="size-3.5" />
          계좌 추가
        </Button>
      </div>

      {accounts.length > 0 && (
        <div className="flex items-center gap-2">
          <Select
            items={[{ value: 'ALL', label: '전체' }, ...meta.financeAccountTypes.map((t) => ({ value: t.code, label: t.label }))]}
            value={typeFilter}
            onValueChange={(value) => { if (value) setTypeFilter(value as FinanceAccountType | 'ALL') }}
          >
            <SelectTrigger aria-label="계좌 유형 필터" className="h-9 text-sm w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">전체</SelectItem>
              {meta.financeAccountTypes.map((t) => <SelectItem key={t.code} value={t.code}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select
            items={SORT_ITEMS}
            value={sortKey}
            onValueChange={(value) => { if (value) setSortKey(value as SortKey) }}
          >
            <SelectTrigger aria-label="정렬 기준" className="h-9 text-sm w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_ITEMS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {!data && isError ? (
        <SectionError message="계좌 목록을 불러오지 못했습니다." />
      ) : !data ? (
        <LoadingRow />
      ) : accounts.length === 0 ? (
        <EmptyState variant="text" message="등록된 계좌가 없습니다." />
      ) : visibleAccounts.length === 0 ? (
        <EmptyState variant="text" message="조건에 맞는 계좌가 없습니다." />
      ) : (
        <div className="space-y-4">
          {groupedAccounts.map((group) => (
            <div key={group.type} className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">{group.label}</p>
              <ul className="divide-y divide-border">
                {group.accounts.map((account) => (
                  <li key={account.id} className="flex items-center justify-between gap-3 py-3">
                    {/* 모바일에서 행 작업 버튼과 한 줄에 다 담기지 않아 이름 / 부가정보 2줄로 나누고 각 줄을 말줄임한다. */}
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="flex items-center gap-1.5">
                        <p className="min-w-0 truncate font-medium">{account.name}</p>
                        <GroupSharedBadge groupId={account.groupId} />
                      </div>
                      <AccountDetails account={account} />
                    </div>
                    <ShareableRowActions
                      canShare={canShare}
                      hasGroupId={!!account.groupId}
                      onShare={() => shareMutation.mutate({ params: { path: { id: account.id } } }, { onSuccess: () => toast.success('그룹에 공유했습니다') })}
                      onUnshare={() => unshareMutation.mutate({ params: { path: { id: account.id } } }, { onSuccess: () => toast.success('개인 소유로 되돌렸습니다') })}
                      sharePending={shareMutation.isPending}
                      unsharePending={unshareMutation.isPending}
                      onEdit={() => setFormTarget(account)}
                      onDelete={() => deleteWithUndo(deleteMutation, restoreMutation, { params: { path: { id: account.id } } }, '계좌를 삭제했습니다')}
                      deletePending={deleteMutation.isPending}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {formTarget && (
        <AccountFormDialog
          open
          onClose={() => setFormTarget(null)}
          account={formTarget === 'new' ? undefined : formTarget}
        />
      )}
    </Surface>
  )
}
