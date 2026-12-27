import type { Metadata } from 'next'
import { StockSplitDetail } from '@screens/admin-stock-splits/StockSplitDetail'
import { requireAdminToken } from '@shared/lib/auth/token'
import { PageHeader } from '@shared/ui/page-header/PageHeader'

export const metadata: Metadata = {
  title: '주식분할 반영',
}

export default async function AdminStockSplitPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminToken()
  const { id } = await params
  return (
    <div>
      <PageHeader eyebrow="주식분할" eyebrowHref="/admin/stock-splits" title="주식분할 반영" description="전략별 원장을 분할 비율에 맞춰 한 번만 고칩니다." />
      <StockSplitDetail id={id} />
    </div>
  )
}
