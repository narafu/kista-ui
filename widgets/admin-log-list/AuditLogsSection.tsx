'use client'

import { Suspense } from 'react'
import { resolveRange } from '@shared/lib/date-range'
import { UrlRangeFilterBar, type RangePreset } from '@shared/ui/UrlRangeFilterBar'
import { PageSizeSelector } from '@shared/ui/PageSizeSelector'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { EmptyState } from '@shared/ui/EmptyState'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Badge } from '@shared/ui/Badge'
import { SectionError } from '@shared/ui/SectionError'
import { fmtDateTime } from '@shared/lib/format'
import { useAdminAuditLogsQuery } from '@entities/admin'

export function AuditLogsSection({
  size, range, from, to,
}: {
  /** from/to는 URL 원본(입력란 초기값) — 조회 날짜는 range로 여기서 해석한다 */
  size: number
  range: RangePreset
  from?: string
  to?: string
}) {
  const { items: logs, isLoading, isError, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminAuditLogsQuery({ ...resolveRange(range, from, to), size })

  return (
    <Surface as="section" size="compact">
      <div className="mb-4 lg:flex lg:items-center lg:gap-3">
        <SectionTitle className="shrink-0 mb-2 lg:mb-0">
          관리자 로그
          <RefreshingStatus active={isPlaceholderData} className="ml-2 font-normal" />
        </SectionTitle>
        <div className="flex items-center gap-2 lg:flex-1">
          <Suspense fallback={null}>
            <UrlRangeFilterBar current={range} from={from} to={to} paramPrefix="aud" />
          </Suspense>
          <div className="ml-auto">
            <Suspense fallback={null}>
              <PageSizeSelector value={String(size)} sizeParamKey="audSize" />
            </Suspense>
          </div>
        </div>
      </div>
      {isError ? (
        <SectionError message="관리자 로그를 불러오지 못했습니다." />
      ) : isLoading ? (
        <LoadingRow />
      ) : logs.length === 0 ? (
        <EmptyState message={range === '7d' ? '관리자 로그가 없습니다.' : '조건에 맞는 관리자 로그가 없습니다.'} />
      ) : (
        <div aria-busy={isPlaceholderData} className="rounded-xl border border-border divide-y divide-border">
          {logs.map((log) => (
            <div key={log.id} className="px-4 py-3 hover:bg-muted/30 transition-colors">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* action은 kista-api 서비스별 자유 문자열(enum 없음) — 관리자 디버깅용으로 원본 코드를 그대로 표시한다 */}
                    <Badge tone="brand" size="sm">{log.action}</Badge>
                    {log.targetType && (
                      <span className="text-sm text-muted-foreground">
                        {log.targetType}
                        {log.targetId ? ` · ${log.targetId.slice(0, 8)}…` : ''}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground mt-1 font-mono">
                    admin: {log.adminId ? `${log.adminId.slice(0, 8)}…` : '-'}
                  </p>
                  {log.payload && Object.keys(log.payload).length > 0 && (
                    <pre className="mt-1 text-sm text-muted-foreground bg-muted/40 rounded p-1 whitespace-pre-wrap break-all">
                      {JSON.stringify(log.payload, null, 2)}
                    </pre>
                  )}
                </div>
                <time dateTime={log.createdAt} className="text-sm text-muted-foreground shrink-0">
                  {fmtDateTime(log.createdAt)}
                </time>
              </div>
            </div>
          ))}
        </div>
      )}
      {logs.length > 0 && (
        <LoadMoreButton hasMore={hasNextPage} isFetching={isFetchingNextPage} isError={isFetchNextPageError} onLoadMore={fetchNextPage} />
      )}
    </Surface>
  )
}
