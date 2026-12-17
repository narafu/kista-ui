'use client'

import { useState } from 'react'
import { $api } from '@shared/api/client'
import type { FearGreedSourceView } from '@domains/market/model/types'
import { toKstDateString } from '@shared/lib/format'
import { FearGreedCard } from './FearGreedCard'
import { FEAR_GREED_ALL_DAYS, FEAR_GREED_RANGES, type FearGreedDays } from './fearGreedRanges'

const DAILY_DAYS = 365
const DAY_MS = 24 * 60 * 60 * 1000

const SOURCES = [
  { key: 'cnn', title: 'CNN 공포탐욕지수' },
  { key: 'crypto', title: '크립토 공포탐욕지수' },
] as const
type Source = (typeof SOURCES)[number]['key']

// kista-api와 같은 기준(KST 오늘 - days일 이후)으로 자른다 — 1년치를 한 번만 받아 토글마다 재조회·로딩이 생기지 않게
function sliceDays(view: FearGreedSourceView | undefined, days: number): FearGreedSourceView | undefined {
  if (!view) return view
  const since = toKstDateString(new Date(Date.now() - days * DAY_MS))
  return { ...view, history: view.history.filter((p) => toKstDateString(p.date) >= since) }
}

export function FearGreedSection() {
  const [days, setDays] = useState<Record<Source, FearGreedDays>>({ cnn: 30, crypto: 30 })

  const daily = $api.useQuery('get', '/api/market/fear-greed', { params: { query: { days: DAILY_DAYS } } })
  // 전체 기간은 ALL을 고른 카드가 있을 때만 받는다 — 첫 화면 조회를 1년치 하나로 유지
  const all = $api.useQuery('get', '/api/market/fear-greed', { params: { query: { days: FEAR_GREED_ALL_DAYS } } }, { enabled: days.cnn === FEAR_GREED_ALL_DAYS || days.crypto === FEAR_GREED_ALL_DAYS })

  return (
    <>
      {SOURCES.map(({ key, title }) => {
        const isAll = days[key] === FEAR_GREED_ALL_DAYS
        const query = isAll ? all : daily
        return (
          <FearGreedCard
            key={key}
            title={title}
            data={isAll ? query.data?.[key] : sliceDays(query.data?.[key], days[key])}
            // 전체 기간은 주별이라 증감을 일별 이력으로만 계산한다 — 일별을 아직 못 받았으면 빈 배열로 증감을 숨긴다
            deltaHistory={isAll ? (daily.data?.[key]?.history ?? []) : undefined}
            error={query.error}
            loading={query.isPending}
            days={days[key]}
            onDaysChange={(d) => setDays((prev) => ({ ...prev, [key]: d as FearGreedDays }))}
            daysOptions={FEAR_GREED_RANGES}
          />
        )
      })}
    </>
  )
}
