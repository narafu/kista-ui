import type { FearGreedPoint } from '@domains/market/model/types'
import { toKstDateString } from '@shared/lib/format/date'

const DAY_MS = 24 * 60 * 60 * 1000

/** 최근 days일만 남긴다 — kista-api와 같은 기준(KST 오늘 - days일 이후) */
export function sliceDays(history: FearGreedPoint[], days: number): FearGreedPoint[] {
  const since = toKstDateString(new Date(Date.now() - days * DAY_MS))
  return history.filter((p) => toKstDateString(p.date) >= since)
}

/**
 * 전일·전주 대비 증감. history는 오름차순이고 마지막이 현재값인 일별 이력이다.
 * 전일은 직전 기록, 전주는 7일 전 이하 중 가장 최근 기록과 비교한다. 비교할 기록이 없으면 null.
 */
export function deltas(history: FearGreedPoint[]): { day: number | null; week: number | null } {
  const current = history.at(-1)
  if (!current) return { day: null, week: null }
  // date는 수집 시각(ISO Instant)이라 시각 차이를 무시하려고 KST 날짜끼리 비교한다
  const weekAgo = toKstDateString(new Date(Date.parse(current.date) - 7 * DAY_MS))
  const prevDay = history.at(-2)
  const prevWeek = history.findLast((p) => toKstDateString(p.date) <= weekAgo)
  return {
    day: prevDay ? current.value - prevDay.value : null,
    week: prevWeek ? current.value - prevWeek.value : null,
  }
}
