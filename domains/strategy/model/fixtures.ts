import type { DcaExecution, DcaRule, Strategy, StrategyVrSummary } from './types'
import type { VrRampDefaults, VrRecurringMode } from './vrRamp'

// 테스트 전용 — 서버 VrRampInput.withDefaults 표와 같은 값. 운영 코드의 기본값은 메타 vrRampDefaults만 쓴다
export const VR_RAMP_DEFAULTS_FIXTURE: Record<VrRecurringMode, VrRampDefaults> = {
  DEPOSIT: { initialGradient: 10, gMax: 20, initialPoolLimitRate: 1.0, poolLimitFloor: 0.5 },
  HOLD: { initialGradient: 10, gMax: 20, initialPoolLimitRate: 0.75, poolLimitFloor: 0.5 },
  WITHDRAW: { initialGradient: 40, gMax: 50, initialPoolLimitRate: 0.1, poolLimitFloor: 0.1 },
}

export const vrSummary = (over: Partial<StrategyVrSummary> = {}): StrategyVrSummary => ({
  value: 4200, bandWidth: 15, intervalWeeks: 2, recurringAmount: 0, poolLimit: 1000, poolLimitRate: 0.5, gradient: 10,
  initialGradient: 10, gGraceWeeks: 0, gStepWeeks: 4, gMax: 20, initialPoolLimitRate: 0.5, pGraceWeeks: 0, pStepWeeks: 4, poolLimitFloor: 0.25,
  ...over,
})

export const dcaRule = (over: Partial<DcaRule> = {}): DcaRule => ({
  ruleKey: 'a', direction: 'BUY', frequency: 'MONTHLY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOC',
  sizing: { type: 'AMOUNT', amount: 300, percent: null }, shortfall: 'PARTIAL', conditions: [],
  nextExecution: { usSessionDate: '2026-10-30', kstTradeDate: '2026-10-31' }, lastExecution: null,
  ...over,
})

export const strategy = (over: Partial<Strategy> = {}): Strategy => ({
  id: 's1', accountId: 'a1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TQQQ', cycleAutoStart: false, cycleReinvestPercent: 100, isReverseMode: false, cycleInProgress: false,
  allowedActions: [], blockedActions: [],
  ...over,
})

export const dcaExecution = (over: Partial<DcaExecution> = {}): DcaExecution => ({
  ruleKey: 'a', direction: 'BUY', kstTradeDate: '2026-09-30', usSessionDate: '2026-09-29', status: 'ORDERED', skipReason: null, detail: null, quantity: 3, order: null,
  ...over,
})
