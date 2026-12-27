import type { Metadata } from 'next'
import { StockSplitList } from '@screens/admin-stock-splits/StockSplitList'
import { requireAdminToken } from '@shared/lib/auth/token'
import { PageHeader } from '@shared/ui/page-header/PageHeader'

export const metadata: Metadata = {
  title: '주식분할',
}

export default async function AdminStockSplitsPage() {
  await requireAdminToken()
  return (
    <div>
      <PageHeader title="주식분할" description="분할된 종목의 전략 원장을 반영해야 주문이 다시 나갑니다." />
      <StockSplitList />
    </div>
  )
}
