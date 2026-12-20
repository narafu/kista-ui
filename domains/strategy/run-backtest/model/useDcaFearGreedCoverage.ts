'use client'

import { $api } from '@shared/api/client'
import type { DcaRuleFormValues } from '@domains/strategy/model/dcaRuleSchema'

// 공포탐욕 조건은 저장된 지수 이력 시작일 이후로만 판정할 수 있다(decisions.md "DCA 백테스트" D9).
// 시작일 입력의 min과 이력이 없을 때의 안내에만 쓴다 — 이른 시작일 거부는 서버 400이 판정한다
export function useDcaFearGreedCoverage(isDca: boolean, rules: DcaRuleFormValues[]) {
  const usesFearGreed = isDca && rules.some((r) => r.conditions.some((c) => c.indicator === 'FEAR_GREED'))
  const coverage = $api.useQuery('get', '/api/backtest/dca/coverage', {}, {
    enabled: usesFearGreed,
    select: (d) => d.fearGreedFrom ?? null,
  })
  return {
    /** 공포탐욕 조건이 있을 때 고를 수 있는 가장 이른 시작일 — 없으면 제한 없음 */
    minFrom: usesFearGreed ? (coverage.data ?? null) : null,
    /** 조회는 성공했는데 이력이 없음 — 실패·조회 중과 구분해 안내한다 */
    unavailable: usesFearGreed && coverage.isSuccess && coverage.data == null,
  }
}
