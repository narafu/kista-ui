import type { Metadata } from 'next'
import { AdminAccountsContent } from '@screens/admin-accounts/admin-account-list/AdminAccountsContent'
import { UrlRangeFilterBar } from '@domains/meta/ui/UrlRangeFilterBar'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { parseRangePreset, resolveRange } from '@shared/lib/date-range'

export const metadata: Metadata = {
  title: '계좌 현황',
}

export default async function AdminAccountsPage({
  searchParams,
}: {
  searchParams: Promise<{
    range?: string; from?: string; to?: string
    owner?: string; broker?: string; strategyType?: string
  }>
}) {
  const { range: rawRange, from, to, owner, broker, strategyType } = await searchParams
  const range = parseRangePreset(rawRange, 'all')
  const period = resolveRange(range, from, to)

  return (
    <div>
      <PageHeader title="계좌 현황" description="전체 사용자 계좌 목록" />

      <div className="mb-4">
        <UrlRangeFilterBar current={range} from={from} to={to} />
      </div>

      <AdminAccountsContent period={period} owner={owner} broker={broker} strategyType={strategyType} />
    </div>
  )
}
