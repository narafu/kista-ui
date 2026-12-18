import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { dehydrate } from '@tanstack/react-query'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { BudgetManager } from '@domains/finance/manage-budgets/BudgetManager'
import { flowTypeFromSlug } from '@domains/finance/lib/budgetRoutes'
import { getMetaBundle } from '@domains/meta/api'
import { createServerApi } from '@shared/api/client'
import { requirePageToken } from '@shared/lib/auth/token'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'

interface Props {
  params: Promise<{ type: string }>
}

async function flowTypeLabel(type: string) {
  return (await getMetaBundle()).financeCategoryTypes.find((t) => t.code === type)?.label ?? type
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const type = flowTypeFromSlug((await params).type)
  return {
    title: type ? `${await flowTypeLabel(type)} 예산 관리` : '예산 관리',
    description: '카테고리별 월 예산을 관리합니다',
  }
}

export default async function BudgetListPage({ params }: Props) {
  const { params: { type: slug }, token } = await requirePageToken(params)
  const type = flowTypeFromSlug(slug)
  if (!type) return notFound()

  const label = await flowTypeLabel(type)
  const queryClient = createQueryClient()
  const serverApi = createServerApi(token)
  await Promise.all([
    queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/finance/categories', { params: { query: { type } } })).catch(() => undefined),
    queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/finance/budgets')).catch(() => undefined),
  ])

  return (
    <div className="mx-auto max-w-3xl">
      <HydrationBoundary state={dehydrate(queryClient)}>
        <PageHeader eyebrow={label} eyebrowHref={`/finance/${slug}`} title={`${label} 예산 관리`} description="카테고리별 월 예산 추가·수정·삭제" />
        <BudgetManager type={type} />
      </HydrationBoundary>
    </div>
  )
}
