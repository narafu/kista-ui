import type { Metadata } from 'next'
import { AdminAccountsContent } from '@widgets/admin-account-list'
import { PageSizeSelector } from '@shared/ui/PageSizeSelector'
import { UrlRangeFilterBar } from '@shared/ui/UrlRangeFilterBar'
import { PageHeader } from '@widgets/page-header'
import { parseRangePreset, parseSize, resolveRange } from '@shared/lib/date-range'

export const metadata: Metadata = {
  title: '계좌 현황',
}

export default async function AdminAccountsPage({
  searchParams,
}: {
  searchParams: Promise<{
    range?: string; size?: string; from?: string; to?: string
    owner?: string; broker?: string; strategyType?: string
  }>
}) {
  const { range: rawRange, size: rawSize, from, to, owner, broker, strategyType } = await searchParams
  const range = parseRangePreset(rawRange, 'all')
  const size = parseSize(rawSize)
  const { from: resolvedFrom, to: resolvedTo } = resolveRange(range, from, to)

  return (
    <div>
      <PageHeader title="계좌 현황" description="전체 사용자 계좌 목록" />

      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <UrlRangeFilterBar current={range} from={from} to={to} />
        <PageSizeSelector value={String(size)} />
      </div>

      <AdminAccountsContent from={resolvedFrom} to={resolvedTo} owner={owner} broker={broker} strategyType={strategyType} size={size} />
    </div>
  )
}
