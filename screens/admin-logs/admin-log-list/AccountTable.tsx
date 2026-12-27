'use client'

import type { AdminAnomalyAccount } from '@domains/admin/model/types'
import { DataList, useDataListSort, type DataListColumn } from '@shared/ui/data-list/DataList'
import { MobileSortControl } from '@shared/ui/MobileSortControl'

// 빈 값은 null로 넘겨 정렬 방향과 무관하게 맨 아래에 둔다
const COLUMNS: DataListColumn<AdminAnomalyAccount>[] = [
  { key: 'ownerNickname', header: '소유자', mobile: 'title', className: 'font-medium', cell: (a) => a.ownerNickname ?? '-', sortBy: (a) => a.ownerNickname || null },
  { key: 'nickname', header: '계좌명', cell: (a) => a.nickname || '-', sortBy: (a) => a.nickname || null },
  // 계좌 현황 표와 같은 기준 — 관리자 화면은 마스킹된 번호만 보인다
  { key: 'accountNoMasked', header: '계좌번호', className: 'font-mono text-muted-foreground', cell: (a) => a.accountNoMasked || '-', sortBy: (a) => a.accountNoMasked || null },
]

export function AccountTable({ accounts, label, empty }: { accounts: AdminAnomalyAccount[]; label: string; empty: string }) {
  const { rows, control } = useDataListSort(accounts, COLUMNS)
  return (
    <div className="space-y-2">
      {rows.length > 1 && <MobileSortControl {...control} />}
      <div className="overflow-hidden rounded-xl border border-border">
        <DataList label={label} rows={rows} columns={COLUMNS} rowKey={(a) => a.id} sort={control} empty={empty} />
      </div>
    </div>
  )
}
