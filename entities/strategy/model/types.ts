// type/status/ticker는 string — 백엔드 메타 API가 SSOT (리터럴 직접 사용 금지)
// CycleSeedType은 요청 DTO에서 enum으로 선언 → api-schema에서 파생
export type { CycleSeedType } from '@shared/lib/api-schema'
import type { CycleSeedType, Schema, StrategyAction } from '@shared/lib/api-schema'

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
/** 실행 이력 서버 필터 — 모두 선택, 비어 있으면 쿼리에 싣지 않는다(from·to는 yyyy-MM-dd 거래일) */
export interface DcaExecutionFilters { from?: string; to?: string; direction?: string; ruleKey?: string }

// 스펙이 cycleSeedType을 string으로 내보낸다 — 서버 enum 표기 전까지 CycleSeedType으로 좁힌다
export type Strategy = Omit<Schema<'TradingCycleResponse'>, 'cycleSeedType'> & { cycleSeedType: CycleSeedType }

// type·ticker는 메타 API가 SSOT라 string으로 받는다(스펙은 서버 enum)
export type StrategyRequest = Omit<Schema<'TradingCycleRequest'>, 'type' | 'ticker'> & { type: string; ticker?: string | null }

// 등록·수정·VR 재설정 검증 대상 — 검증 바디는 각 제출 바디와 같다
export type StrategyValidationTarget =
  | { kind: 'create'; accountId: string }
  | { kind: 'update'; strategyId: string }
  | { kind: 'vr-config'; strategyId: string }

// 검증 응답 — 서버가 첫 거절에서 멈춰 fieldErrors는 0~1개. field가 null이면 여러 필드에 걸친 거절.
// derived는 400(Bean Validation 위반) 폴백에서 null
type StrategyValidationResponse = Schema<'StrategyValidationResponse'>
export type StrategyValidation = Omit<StrategyValidationResponse, 'derived'> & { derived: StrategyValidationResponse['derived'] | null }

export type CapitalInjectionRequest = Schema<'CapitalInjectionRequest'>
export type CapitalWithdrawalRequest = Schema<'CapitalWithdrawalRequest'>
export type ReconfigureVrRequest = Schema<'VrConfigRequest'>
