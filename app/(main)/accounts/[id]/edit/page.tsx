import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requirePageToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { ApiError } from '@shared/lib/api-client'
import type { Account } from '@entities/account'
import { EditAccountForm } from '@features/account/edit-account'
import { PageHeader } from '@widgets/page-header'
import { createQueryClient } from '@shared/lib/query'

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
    .catch((e) => {
      if (e instanceof ApiError && e.status === 404) return null
      throw e
    })) as Account | null

  if (!account) {
    return notFound()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={account.nickname}
        eyebrowHref={`/accounts/${id}`}
        title="계좌 수정"
      />

      <EditAccountForm account={account} />
    </div>
  )
}
