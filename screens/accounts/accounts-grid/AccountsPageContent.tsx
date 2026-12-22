'use client'

import { Landmark } from 'lucide-react'

import { NewAccountButton } from '@domains/account/create-account/NewAccountButton'
import { useAccountsQuery } from '@domains/account/hooks/useAccountQueries'
import { EmptyState } from '@shared/ui/EmptyState'
import { AccountsGrid } from './AccountsGrid'
import { AccountsGridSkeleton } from './AccountsGridSkeleton'

export function AccountsPageContent() {
  const query = useAccountsQuery()
  const accounts = query.data

  if (!accounts && query.isPending) {
    return <AccountsGridSkeleton />
  }

  if (!accounts && query.isError) {
    throw query.error
  }

  if (!accounts || accounts.length === 0) {
    return (
      <EmptyState
        icon={<Landmark className="size-7 text-muted-foreground" />}
        title="등록된 계좌가 없습니다"
        message="증권사 계좌를 연결해 자동 분할매매를 시작하세요."
        action={<NewAccountButton>계좌 등록하기</NewAccountButton>}
      />
    )
  }

  return <AccountsGrid accounts={accounts} />
}
