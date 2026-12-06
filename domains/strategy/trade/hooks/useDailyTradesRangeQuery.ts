'use client'

import { $api } from '@shared/api/client'
import type { DailyTransactionResult } from '../model/types'

function pad(n: number) { return String(n).padStart(2, '0') }

function toDateStr(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 유저 스코프 배치 조회 — 지정 기간 전체를 1회 요청으로 가져와 날짜별 Map으로 반환. accountIds는 계좌가 있을 때만 부르는 조건이다(키에 넣지 않는다)
export function useDailyTradesRangeQuery(accountIds: string[], from: Date, to: Date) {
  return $api.useQuery('get', '/api/daily-trades', { params: { query: { from: toDateStr(from), to: toDateStr(to) } } }, {
    select: (data) => new Map((data as DailyTransactionResult).byDate.map((d) => [d.date, d])),
    enabled: accountIds.length > 0,
  })
}
