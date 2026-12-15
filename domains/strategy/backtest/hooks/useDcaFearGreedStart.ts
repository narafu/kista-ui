'use client'

import { $api } from '@shared/api/client'

// 공포탐욕 조건을 쓴 DCA 백테스트가 시작할 수 있는 가장 이른 날짜(yyyy-MM-dd) — 이력이 없으면 null.
// 서버가 이보다 이른 시작일을 400으로 거부하므로 폼이 미리 막는다. 조건을 쓸 때만 조회한다
export function useDcaFearGreedStart(enabled: boolean) {
  return $api.useQuery('get', '/api/backtest/dca/coverage', {}, { enabled, select: (d) => d.fearGreedFrom ?? null })
}
