'use client'

import { useState } from 'react'
import { $api } from '@shared/api/client'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { CardTitle } from '@shared/ui/CardTitle'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { Surface } from '@shared/ui/Surface'
import { FearGreedRow } from './FearGreedRow'
import { sliceDays } from './fearGreedHistory'
import { FEAR_GREED_ALL_DAYS, FEAR_GREED_RANGES, type FearGreedDays } from './fearGreedRanges'

const DAILY_DAYS = 365

const SOURCES = [
  { key: 'cnn', name: 'CNN' },
  { key: 'crypto', name: '크립토' },
] as const

/** CNN·크립토 공포탐욕지수 — 기간은 두 지수를 함께 바꾼다(시장 차트와 같은 방식). */
export function FearGreedCard() {
  const [days, setDays] = useState<FearGreedDays>(30)
  const isAll = days === FEAR_GREED_ALL_DAYS

  // 1년치를 한 번만 받아 화면에서 자른다 — 기간을 바꿀 때마다 재조회·로딩이 생기지 않게
  const daily = $api.useQuery('get', '/api/market/fear-greed', { params: { query: { days: DAILY_DAYS } } })
  // 전체 기간은 고를 때만 받는다 — 첫 화면 조회를 1년치 하나로 유지
  const all = $api.useQuery('get', '/api/market/fear-greed', { params: { query: { days: FEAR_GREED_ALL_DAYS } } }, { enabled: isAll })
  // 현재값은 어느 응답이든 같다 — 전체 기간을 받는 동안·실패했을 때도 이미 받은 값을 남긴다
  const latest = daily.data ?? (isAll ? all.data : undefined)
  const trend = isAll ? all : daily

  const fallback = asyncFallback({
    isLoading: !latest && (daily.isPending || trend.isPending),
    isError: !latest,
    error: trend.error ?? daily.error,
    errorMessage: '공포탐욕지수를 불러오지 못했습니다.',
    skeleton: 'chart',
    fallbackClassName: 'h-[250px]',
  })
  const trendFallback = asyncFallback({
    isLoading: trend.isPending,
    isError: !trend.data,
    error: trend.error,
    errorMessage: '추이를 불러오지 못했습니다.',
    skeleton: 'chart',
    fallbackClassName: 'h-[100px]',
  })

  return (
    <Surface size="compact" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-baseline gap-1.5">
          <CardTitle>공포탐욕지수</CardTitle>
          <span className="text-xs text-muted-foreground">{isAll ? '주봉' : '일봉'}</span>
        </div>
        <SegmentedToggle
          aria-label="공포탐욕지수 조회 기간"
          options={[...FEAR_GREED_RANGES]}
          value={days}
          onChange={setDays}
          size="sm"
          className="flex w-full sm:w-76"
          itemClassName="flex-1"
        />
      </div>
      {fallback ?? (
        <div className="divide-y divide-border border-t border-border">
          {SOURCES.map(({ key, name }) => {
            const history = trend.data?.[key]?.history ?? []
            return (
              <FearGreedRow
                key={key}
                name={name}
                current={latest?.[key]?.current}
                history={isAll ? history : sliceDays(history, days)}
                dailyHistory={daily.data?.[key]?.history ?? []}
                withYear={isAll}
                trendFallback={trendFallback}
              />
            )
          })}
        </div>
      )}
    </Surface>
  )
}
