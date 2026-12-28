import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requirePageToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { nullIfMissing } from '@shared/api/errors'
import type { Account } from '@domains/account/model/types'
import { EditAccountForm } from '@domains/account/edit-account/EditAccountForm'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { dehydrate } from '@tanstack/react-query'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'

export const metadata: Metadata = {
  title: '계좌 수정',
  description: '연결된 계좌 설정을 수정합니다',
}

interface Props {
  params: Promise<{ id: string }>
}

export default async function AccountEditPage({ params }: Props) {
  const { params: { id }, token } = await requirePageToken(params)

  const queryClient = createQueryClient()
  const account = (await queryClient
    .fetchQuery(createServerApi(token).queryOptions('get', '/api/accounts/{id}', { params: { path: { id } } }))
    .catch(nullIfMissing)) as Account | null

  if (!account) {
    return notFound()
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="max-w-lg mx-auto">
        <PageHeader
          eyebrow={account.nickname}
          eyebrowHref={`/accounts/${id}`}
          title="계좌 수정"
        />
        <EditAccountForm accountId={id} nickname={account.nickname} />
      </div>
    </HydrationBoundary>
  )
}
