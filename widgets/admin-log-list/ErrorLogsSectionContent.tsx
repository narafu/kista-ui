'use client'

import { Suspense } from 'react'

import { useAdminErrorLogsQuery } from '@entities/admin'
import { ErrorLogsSectionClient } from '@features/admin/error-logs'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { PageSizeSelector } from '@shared/ui/PageSizeSelector'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { SectionError } from '@shared/ui/SectionError'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { resolveRange } from '@shared/lib/date-range'
import { UrlRangeFilterBar, type RangePreset } from '@shared/ui/UrlRangeFilterBar'

interface Props {
  /** from/to는 URL 원본(입력란 초기값) — 조회 날짜는 range로 여기서 해석한다 */
  size: number
  range: RangePreset
  from?: string
  to?: string
}

export function ErrorLogsSectionContent({ size, range, from, to }: Props) {
  const { items: logs, isLoading, isError, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminErrorLogsQuery({ ...resolveRange(range, from, to), size })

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
          <div className="ml-auto">
            <Suspense fallback={null}>
              <PageSizeSelector value={String(size)} sizeParamKey="errSize" />
            </Suspense>
          </div>
        </div>
      </div>
      {/* 조회 실패를 "기록된 오류가 없습니다."로 오인하지 않도록 상태를 먼저 구분한다 */}
      {isError ? (
        <SectionError message="오류 로그를 불러오지 못했습니다." />
      ) : isLoading ? (
        <LoadingRow />
      ) : logs.length === 0 ? (
        <EmptyState message={range === '7d' ? '기록된 오류가 없습니다.' : '조건에 맞는 오류가 없습니다.'} />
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
