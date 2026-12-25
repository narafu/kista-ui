'use client'

import { Suspense } from 'react'

import { useAdminErrorLogsQuery } from '@domains/admin/hooks/useAdminErrorLogs'
import { ErrorLogsSectionClient } from '@domains/admin/error-log/ErrorLogsSectionClient'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { SectionError } from '@shared/ui/SectionError'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { PAGE_SIZE, resolveRange, type RangePreset } from '@shared/lib/date-range'
import { UrlRangeFilterBar } from '@domains/meta/ui/UrlRangeFilterBar'

interface Props {
  /** from/to는 URL 원본(입력란 초기값) — 조회 날짜는 range로 여기서 해석한다 */
  range: RangePreset
  from?: string
  to?: string
}

export function ErrorLogsSectionContent({ range, from, to }: Props) {
  const { items: logs, isLoading, isError, error, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminErrorLogsQuery({ ...resolveRange(range, from, to), size: PAGE_SIZE })

  return (
    <Surface as="section" size="compact">
      <div className="mb-4 lg:flex lg:items-center lg:gap-3">
        <SectionTitle className="shrink-0 mb-2 lg:mb-0">
          오류 로그
          <RefreshingStatus active={isPlaceholderData} className="ml-2 font-normal" />
        </SectionTitle>
        <div className="flex items-center gap-2 lg:flex-1">
          <Suspense fallback={null}>
            <UrlRangeFilterBar current={range} from={from} to={to} paramPrefix="err" />
          </Suspense>
        </div>
      </div>
      {/* 조회 실패를 "기록된 오류가 없습니다."로 오인하지 않도록 상태를 먼저 구분한다 */}
      {isError ? (
        <SectionError frame="inset" message="오류 로그를 불러오지 못했습니다." error={error} />
      ) : isLoading ? (
        <LoadingRow />
      ) : logs.length === 0 ? (
        <EmptyState message={range === 'all' ? '기록된 오류가 없습니다.' : '해당 기간에 기록된 오류가 없습니다.'} />
      ) : (
        <div aria-busy={isPlaceholderData}>
          <ErrorLogsSectionClient logs={logs} />
        </div>
      )}
      {logs.length > 0 && (
        <LoadMoreButton hasMore={hasNextPage} isFetching={isFetchingNextPage} isError={isFetchNextPageError} onLoadMore={fetchNextPage} />
      )}
    </Surface>
  )
}
