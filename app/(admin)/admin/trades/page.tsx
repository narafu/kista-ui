import type { Metadata } from 'next'
import { UrlRangeFilterBar } from '@shared/ui/UrlRangeFilterBar'
import { PageHeader } from '@widgets/page-header'
import { AdminTradesWorkbench } from '@widgets/admin-trade-list'
import { parseRangePreset, parseSize, resolveRange } from '@shared/lib/date-range'

export const metadata: Metadata = {
  title: '거래 내역',
}

export default async function AdminTradesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; size?: string; from?: string; to?: string }>
}) {
  const { range: rawRange, size: rawSize, from, to } = await searchParams
  const range = parseRangePreset(rawRange, '7d')
  const size = parseSize(rawSize)
  const { from: resolvedFrom, to: resolvedTo } = resolveRange(range, from, to)

  return (
    <div className="reveal-stagger">
      <PageHeader title="거래 내역" description="전체 사용자 거래 내역" />

      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <UrlRangeFilterBar current={range} from={from} to={to} />
      </div>

      <AdminTradesWorkbench from={resolvedFrom} to={resolvedTo} size={size} />
    </div>
  )
}
