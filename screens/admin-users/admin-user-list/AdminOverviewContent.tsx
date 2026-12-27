'use client'

import { CheckCircle, Clock, Users, XCircle } from 'lucide-react'
import Link from 'next/link'
import { cn } from '@shared/lib/utils'
import { FOCUS_RING } from '@shared/ui/focusRing'

import { $api } from '@shared/api/client'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { Badge } from '@shared/ui/Badge'
import { SectionError } from '@shared/ui/SectionError'
import { AdminPendingList } from './AdminPendingList'
import { SectionTitle } from '@shared/ui/SectionTitle'

export function AdminOverviewContent() {
  const { labelOf } = useMeta()
  const { data: stats, isError, error } = $api.useQuery('get', '/api/admin/dashboard/stats')

  return (
    <>
      {!stats && isError ? (
        <div className="mb-10">
          <SectionError message="사용자 현황을 불러오지 못했습니다." error={error} />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          <StatCard icon={<Users className="size-5 text-brand-fg-soft" />} href="/admin/users" label="전체" value={stats?.totalUsers ?? '-'} />
          <StatCard icon={<Clock className="size-5 text-warn" />} href="/admin/users?status=PENDING" label={labelOf('userStatuses', 'PENDING')} value={stats?.pendingCount ?? '-'} />
          <StatCard icon={<CheckCircle className="size-5 text-status-ok" />} href="/admin/users?status=ACTIVE" label={labelOf('userStatuses', 'ACTIVE')} value={stats?.activeCount ?? '-'} />
          <StatCard icon={<XCircle className="size-5 text-status-error" />} href="/admin/users?status=REJECTED" label={labelOf('userStatuses', 'REJECTED')} value={stats?.rejectedCount ?? '-'} />
        </div>
      )}
      <section>
        <div className="flex items-center justify-between mb-4">
          <SectionTitle>
            승인 대기
            {stats?.pendingCount ? <Badge tone="warn" size="sm" className="ml-2">{stats.pendingCount}명</Badge> : null}
          </SectionTitle>
          <Link href="/admin/users?status=PENDING" className={cn('inline-flex min-h-10 items-center rounded-md text-sm font-semibold text-brand-fg-soft underline-offset-4 hover:underline lg:min-h-0', FOCUS_RING)}>전체 보기</Link>
        </div>
        <AdminPendingList max={5} />
      </section>
    </>
  )
}

// 누르면 그 상태로 거른 사용자 목록을 연다
function StatCard({ icon, label, value, href }: { icon: React.ReactNode; label: string; value: number | string; href: string }) {
  return (
    <Link href={href} className={cn('block rounded-xl border border-border bg-muted/40 p-4 transition-colors hover:bg-muted', FOCUS_RING)}>
      <span className="mb-3 flex items-center gap-2">
        {icon}
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
      </span>
      <span className="block text-3xl font-extrabold">{value}</span>
    </Link>
  )
}
