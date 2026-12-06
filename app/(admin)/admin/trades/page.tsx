import type { Metadata } from 'next'
import { UrlRangeFilterBar } from '@domains/meta/ui/UrlRangeFilterBar'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { AdminTradesWorkbench } from '@screens/admin-trades/admin-trade-list/AdminTradesWorkbench'
import { parseRangePreset, resolveRange } from '@shared/lib/date-range'

export const metadata: Metadata = {
  title: '거래 내역',
}

export default async function AdminTradesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>
}) {
  const { range: rawRange, from, to } = await searchParams
  const range = parseRangePreset(rawRange, '7d')
  const period = resolveRange(range, from, to)

  return (
    <div className="reveal-stagger">
      <PageHeader title="거래 내역" description="전체 사용자 거래 내역" />

      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <UrlRangeFilterBar current={range} from={from} to={to} />
      </div>

      <AdminTradesWorkbench period={period} />
    </div>
  )
}
