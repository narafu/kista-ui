'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { $api } from '@shared/api/client'
import { fmtDate } from '@shared/lib/format'
import { Badge } from '@shared/ui/Badge'
import { Surface } from '@shared/ui/Surface'
import { DataList, type DataListColumn } from '@shared/ui/data-list/DataList'
import { splitRatioText, type StockSplit } from './splitApplication'
import { StockSplitActions } from './StockSplitActions'
import { StockSplitFormDialog } from './StockSplitFormDialog'

export function StockSplitList() {
  const { labelOf } = useMeta()
  const [creating, setCreating] = useState(false)
  const { data, isLoading, isError, error } = $api.useQuery('get', '/api/admin/stock-splits')

  const columns: DataListColumn<StockSplit>[] = [
    {
      key: 'ticker', header: '종목', mobile: 'title', className: 'font-semibold',
      cell: (s) => <Link href={`/admin/stock-splits/${s.id}`} aria-label={`${s.ticker} ${fmtDate(s.exDate)} 분할 반영`} className="text-brand-fg hover:underline">{s.ticker}</Link>,
    },
    { key: 'exDate', header: '분할일', numeric: true, cell: (s) => fmtDate(s.exDate) },
    { key: 'ratio', header: '비율', numeric: true, cell: (s) => splitRatioText(s) ?? <Badge tone="warn">미정</Badge> },
    { key: 'source', header: '출처', cell: (s) => labelOf('stockSplitSources', s.source) },
    { key: 'status', header: '상태', mobile: 'badge', cell: (s) => <Badge tone={s.status === 'DISMISSED' ? 'neutral' : 'info'}>{labelOf('stockSplitStatuses', s.status)}</Badge> },
    {
      key: 'applications', header: '전략 반영', numeric: true,
      cell: (s) => (
        <span className="inline-flex items-center gap-1.5">
          {s.pendingCount > 0 ? <Badge tone="warn">대기 {s.pendingCount}</Badge> : '대기 0'}
          <span>완료 {s.appliedCount}</span>
        </span>
      ),
    },
    { key: 'actions', header: '관리', cell: (s) => <StockSplitActions split={s} /> },
  ]

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button type="button" variant="brand-soft" size="sm" className="gap-1.5" onClick={() => setCreating(true)}>
          <Plus className="size-3.5" />
          주식분할 등록
        </Button>
      </div>
      <StockSplitFormDialog open={creating} onClose={() => setCreating(false)} />
      <Surface size="flush" className="overflow-hidden">
        <DataList
          label="주식분할 목록"
          rows={data?.items ?? []}
          columns={columns}
          rowKey={(s) => s.id}
          isLoading={isLoading}
          isError={isError && !data}
          error={error}
          errorMessage="주식분할 목록을 불러오지 못했습니다."
          empty="등록된 주식분할이 없습니다."
        />
      </Surface>
    </>
  )
}
