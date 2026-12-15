import type { DcaConfigRequest, StrategyRequest } from '@domains/strategy/model/types'
import { toDcaRuleRequest } from '@domains/strategy/model/dcaRuleSchema'
import type { StrategyFormValues } from './strategyFormSchema'

export type DcaPayloadInput = Omit<Extract<StrategyFormValues, { type: 'DCA' }>, 'type'>

// 수정용 — 기존 규칙은 ruleKey 재전송, 신규는 null
export function buildDcaConfig(v: DcaPayloadInput): DcaConfigRequest {
  return { rules: v.rules.map((r) => ({ ruleKey: r.ruleKey ?? null, ...toDcaRuleRequest(r) })) }
}

// 등록용 — 규칙에 ruleKey 키를 만들지 않는다(보내면 400)
export function buildDcaCreatePayload(v: DcaPayloadInput): StrategyRequest {
  return {
    type: 'DCA',
    ticker: v.ticker,
    cycleSeedType: 'NONE', // 필수 필드 충족용 — DCA는 서버가 무시
    ...(v.scheduledStartDate ? { scheduledStartDate: v.scheduledStartDate } : {}),
    // 시작 원장 예수금 — 서버 필드명은 다른 전략과 공유하는 initialDeposit이지만 값은 계좌 통화다. 생략하면 서버가 0으로 둔다
    ...(v.initialDeposit != null && v.initialDeposit > 0 ? { initialDeposit: v.initialDeposit } : {}),
    ...(v.initialHoldings != null && v.initialHoldings > 0
      ? { initialHoldings: v.initialHoldings, initialAvgPrice: v.initialAvgPrice ?? undefined }
      : {}),
    dca: { rules: v.rules.map(toDcaRuleRequest) },
  }
}
