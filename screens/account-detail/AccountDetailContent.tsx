'use client'

import Link from 'next/link'

import { $api } from '@shared/api/client'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@shared/lib/utils'
import { AccountDetailTabs } from './AccountDetailTabs'

interface Props {
  accountId: string
}

export function AccountDetailContent({ accountId }: Props) {
  const { data: account } = $api.useSuspenseQuery('get', '/api/accounts/{id}', { params: { path: { id: accountId } } })

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="계좌 목록"
        eyebrowHref="/accounts"
        title={account.nickname}
        actions={
          <Link
            href={`/accounts/${accountId}/edit`}
            className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
          >
            수정
          </Link>
        }
      />

      <AccountDetailTabs account={account} />
    </div>
  )
}
