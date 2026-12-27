'use client'

import { $api } from '@shared/api/client'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { fmtDate, fmtDateTime } from '@shared/lib/format'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { Badge } from '@shared/ui/Badge'
import { EmptyState } from '@shared/ui/EmptyState'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'
import { splitRatioText, type StockSplit } from './splitApplication'
import { SplitApplicationCard } from './SplitApplicationCard'
import { StockSplitActions } from './StockSplitActions'

export function StockSplitDetail({ id }: { id: string }) {
  // 단건 조회 API가 없다 — 목록에서 찾는다
  const { data, isError, error } = $api.useQuery('get', '/api/admin/stock-splits')
  return (
    <AsyncSection data={data} isError={isError} error={error} errorMessage="주식분할을 불러오지 못했습니다.">
      {({ items }) => {
        const split = items.find((s) => s.id === id)
        return split ? <SplitBody split={split} /> : <EmptyState message="주식분할을 찾을 수 없습니다." />
      }}
    </AsyncSection>
  )
}

function SplitBody({ split }: { split: StockSplit }) {
  const { labelOf } = useMeta()
  const dismissed = split.status === 'DISMISSED'
  const { data, isError, error, refetch } = $api.useQuery(
    'get', '/api/admin/stock-splits/{id}/applications',
    { params: { path: { id: split.id } } },
    { enabled: !dismissed },
  )
  const refresh = async (strategyId: string) => {
    const { data: latest, isError: failed } = await refetch()
    return failed ? undefined : latest?.items.find((a) => a.strategyId === strategyId)
  }
  const facts = [
    ['분할일', fmtDate(split.exDate)],
    ['출처', labelOf('stockSplitSources', split.source)],
    ['반영 가능 시각', split.effectiveAt ? fmtDateTime(split.effectiveAt) : '미정(시장 캘린더 준비 전)'],
  ]

  return (
    <div className="space-y-6">
      <Surface size="compact" className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <SectionTitle>{split.ticker} {splitRatioText(split)}</SectionTitle>
            {!splitRatioText(split) && <Badge tone="warn">비율 미정</Badge>}
            <Badge tone={dismissed ? 'neutral' : 'info'}>{labelOf('stockSplitStatuses', split.status)}</Badge>
          </div>
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {facts.map(([name, value]) => (
              <div key={name}>
                <dt className="text-xs text-muted-foreground">{name}</dt>{' '}
                <dd className="tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <StockSplitActions split={split} />
      </Surface>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <SectionTitle>전략별 반영</SectionTitle>
          {split.pendingCount > 0 && <Badge tone="warn">대기 {split.pendingCount}</Badge>}
          <span className="text-sm text-muted-foreground">완료 {split.appliedCount}</span>
        </div>
        {dismissed ? <EmptyState message="해제한 분할이라 반영하지 않습니다. 잘못 해제했으면 다시 확정하세요." /> : (
          <AsyncSection data={data} isError={isError} error={error} errorMessage="전략별 반영 상태를 불러오지 못했습니다." isEmpty={(d) => d.items.length === 0} empty={split.pendingCount > 0 ? '아직 반영할 수 없습니다. 분할일 직전 거래일 장 마감 뒤에 전략이 표시됩니다.' : '반영할 전략이 없습니다.'}>
            {({ items }) => (
              <ul className="space-y-4">
                {/* 할 일이 먼저 보이게 대기를 위로 올린다 — 같은 상태 안은 서버 순서 */}
                {[...items].sort((a, b) => Number(a.status === 'APPLIED') - Number(b.status === 'APPLIED')).map((app) => (
                  <li key={app.strategyId}><SplitApplicationCard splitId={split.id} app={app} refresh={() => refresh(app.strategyId)} /></li>
                ))}
              </ul>
            )}
          </AsyncSection>
        )}
      </section>
    </div>
  )
}
