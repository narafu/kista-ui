'use client'

import { Landmark } from 'lucide-react'

import { NewAccountButton } from '@domains/account/create-account/NewAccountButton'
import { useAccountsQuery } from '@domains/account/hooks/useAccountQueries'
import { CardSkeleton } from '@shared/ui/CardSkeleton'
import { EmptyState } from '@shared/ui/EmptyState'
import { AccountsGrid } from './AccountsGrid'

export function AccountsPageContent() {
  const query = useAccountsQuery()
  const accounts = query.data

  if (!accounts && query.isPending) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <CardSkeleton key={index} className="h-40" />
        ))}
      </div>
    )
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
