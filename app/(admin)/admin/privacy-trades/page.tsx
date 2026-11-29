import type { Metadata } from 'next'
import { getMetaBundle } from '@entities/meta'
import { AdminPrivacyBaseTable, PrivacyBaseChart } from '@widgets/admin-privacy-trade-list'
import { PageHeader } from '@widgets/page-header'
import { UrlRangeFilterBar } from '@shared/ui/UrlRangeFilterBar'
import { parseRangePreset, parseSize } from '@shared/lib/date-range'
import type { RangePreset } from '@shared/lib/date-range'

// 매매표는 장기 추이를 보는 화면이라 7·30일 대신 올해·90·180일 프리셋을 노출한다
const PRESETS: RangePreset[] = ['ytd', '90d', '180d', 'all', 'custom']

export const metadata: Metadata = {
  title: 'P 매매표',
}

export default async function AdminPrivacyTradesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; size?: string; from?: string; to?: string }>
}) {
  const { range: rawRange, size: rawSize, from, to } = await searchParams
  // 이 화면에 없는 프리셋(예: 예전 링크의 ?range=7d)은 기본값으로 돌린다
  const range = parseRangePreset(rawRange, 'ytd', PRESETS)
  const size = parseSize(rawSize)

  const privacyType = (await getMetaBundle()).strategyTypes.find((type) => type.code === 'PRIVACY')
  const privacyLabel = privacyType?.label ?? privacyType?.description ?? 'PRIVACY'

  return (
    <div>
      <PageHeader title="P 매매표" description={`${privacyLabel} 매매표 및 주문 명세`} />

      <div className="mb-4">
        <UrlRangeFilterBar current={range} from={from} to={to} presets={PRESETS} />
      </div>

      <PrivacyBaseChart range={range} from={from} to={to} />
      <AdminPrivacyBaseTable range={range} from={from} to={to} size={size} />
    </div>
  )
}
