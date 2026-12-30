// type/status/ticker는 string — 백엔드 메타 API가 SSOT (리터럴 직접 사용 금지)
import type { Schema, StrategyAction } from '@shared/lib/api-schema'
import type { PeriodQuery } from '@shared/lib/date-range'

export type { StrategyAction }

export type StrategyVrSummary = Schema<'VrSummary'>

// DCA(정기 적립식) — 라벨은 메타(labelOf)가 SSOT
export type DcaRule = Schema<'DcaRuleResponse'>
export type DcaCondition = Schema<'DcaConditionResponse'>
export type DcaRuleRequest = Schema<'DcaRuleRequest'>
export type DcaConfigRequest = Schema<'DcaConfigRequest'>
export type DcaDirection = DcaRule['direction']
export type DcaWeekday = NonNullable<DcaRule['dayOfWeek']>
export type DcaIndicator = DcaCondition['indicator']
export type DcaOperator = DcaCondition['operator']
// 스펙 orderType은 공용 OrderType 5값 — DCA 폼이 고르는 값은 장 시작·마감 시장가 둘뿐이라 부분집합으로 둔다
export type DcaOrderType = Extract<DcaRuleRequest['orderType'], 'MOO' | 'MOC'>
export type DcaExecution = Schema<'DcaExecutionResponse'>
/** 실행 이력 서버 필터 — 모두 선택, 비어 있으면 쿼리에 싣지 않는다(기간은 range 또는 from·to — from·to는 yyyy-MM-dd 거래일) */
export interface DcaExecutionFilters extends PeriodQuery { direction?: string; ruleKey?: string }

export type Strategy = Schema<'TradingCycleResponse'>

// type·ticker는 메타 API가 SSOT라 string으로 받는다(스펙은 서버 enum)
export type StrategyRequest = Omit<Schema<'TradingCycleRequest'>, 'type' | 'ticker'> & { type: string; ticker?: string | null }

// 보내는 경계에서만 스펙 enum으로 넘긴다 — 허용값은 서버가 판정한다(스펙 enum이 메타보다 늦게 바뀔 수 있다)
export function toSpecStrategyRequest(body: StrategyRequest): Schema<'TradingCycleRequest'> {
  return body as Schema<'TradingCycleRequest'>
}

// 등록·수정·VR 재설정 검증 대상 — 검증 바디는 각 제출 바디와 같다
export type StrategyValidationTarget =
  | { kind: 'create'; accountId: string }
  | { kind: 'update'; strategyId: string }
  | { kind: 'vr-config'; strategyId: string }

// 검증 응답 — 서버가 첫 거절에서 멈춰 fieldErrors는 0~1개. field가 null이면 여러 필드에 걸친 거절.
// derived는 400(Bean Validation 위반) 폴백에서 null
type StrategyValidationResponse = Schema<'StrategyValidationResponse'>
export type StrategyValidation = Omit<StrategyValidationResponse, 'derived'> & { derived: StrategyValidationResponse['derived'] | null }

export type ReconfigureVrRequest = Schema<'VrConfigRequest'>
