import type { Metadata } from 'next'
import { AdminPrivacyBaseTable } from '@screens/admin-privacy-trades/admin-privacy-trade-list/AdminPrivacyBaseTable'
import { PrivacyBaseChart } from '@screens/admin-privacy-trades/admin-privacy-trade-list/PrivacyBaseChart'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { getMetaBundle } from '@domains/meta/api'
import { UrlRangeFilterBar } from '@domains/meta/ui/UrlRangeFilterBar'
import { parseRangePreset } from '@shared/lib/date-range'
import type { RangePreset } from '@shared/lib/date-range'

// 매매표는 장기 추이를 보는 화면이라 7·30일 대신 올해·90·180일 프리셋을 노출한다
const PRESETS: RangePreset[] = ['ytd', '90d', '180d', 'all', 'custom']

export const metadata: Metadata = {
  title: 'P 매매표',
}

export default async function AdminPrivacyTradesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>
}) {
  const { range: rawRange, from, to } = await searchParams
  // 이 화면에 없는 프리셋(예: 예전 링크의 ?range=7d)은 기본값으로 돌린다
  const range = parseRangePreset(rawRange, 'ytd', PRESETS)

  const privacyType = (await getMetaBundle()).strategyTypes.find((type) => type.code === 'PRIVACY')
  const privacyLabel = privacyType?.label ?? privacyType?.description ?? 'PRIVACY'

  return (
    <div>
      <PageHeader title="P 매매표" description={`${privacyLabel} 매매표 및 주문 명세`} />

      <div className="mb-4">
        <UrlRangeFilterBar current={range} from={from} to={to} presets={PRESETS} />
      </div>

      <PrivacyBaseChart range={range} from={from} to={to} />
      <AdminPrivacyBaseTable range={range} from={from} to={to} />
    </div>
  )
}
