import type { CycleSeedType, DcaConfigRequest, Strategy, StrategyRequest, VrRampDefaults, VrRecurringMode } from '@entities/strategy'
import type { StrategyFieldSettings, StrategyTypeMeta } from '@entities/meta'
import { buildDcaConfig, buildDcaCreatePayload } from './buildDcaPayload'
import { buildStrategyPayload } from './buildStrategyPayload'
import type { StrategyFormValues } from './strategyFormSchema'
import type { VrFields } from './useStrategyForm'

// 적립 금액은 절댓값으로 입력받고 부호는 적립 방향이 정한다 — 거치는 0
export function signedRecurringAmount(mode: VrRecurringMode, amount: number | null): number {
  const magnitude = Math.abs(amount ?? 0)
  return mode === 'HOLD' ? 0 : mode === 'WITHDRAW' ? -magnitude : magnitude
}

// VR은 cycleSeedType 항상 NONE — 롤오버가 자체 사이클 교체 담당
export function toCycleSeedType(isVr: boolean, autoStart: boolean, seedMode: 'KEEP' | 'MAX'): CycleSeedType {
  if (isVr || !autoStart) return 'NONE'
  return seedMode === 'KEEP' ? 'MAINTAIN' : 'MAX'
}

export type StrategySubmission =
  | { kind: 'create', body: StrategyRequest }
  | { kind: 'update', body: StrategyRequest }
  | { kind: 'dca-config', body: DcaConfigRequest }

export interface SubmissionContext {
  initial?: Strategy
  canEditSeed: boolean
  usesDivisionCount: boolean
  divisionCountSettings?: StrategyFieldSettings<number>
  runtimeStrategy?: Pick<StrategyTypeMeta, 'enabled' | 'fields'>
  rampDefaults: VrRampDefaults | null // 램프 4필드 "자동"의 실제값 — 호출부가 적립 방향 표에서 골라 넘긴다
  tickerCustomizable: boolean
  defaultTicker: string
}

const EMPTY_VR_FIELDS: VrFields = {
  avgPrice: null, quantity: null, intervalWeeks: null, bandWidth: null, recurringAmount: null, initialValue: null,
  initialGradient: null, gGraceWeeks: null, gStepWeeks: null, gMax: null,
  initialPoolLimitRate: null, pGraceWeeks: null, pStepWeeks: null, poolLimitFloor: null,
}

// 폼 값 → 제출 종류와 바디. 검증 요청과 제출이 같은 함수를 쓴다. 유형 가지의 칸만 읽어 다른 유형의 남은 값이 바디에 새지 않는다
export function toStrategySubmission(values: StrategyFormValues, ctx: SubmissionContext): StrategySubmission {
  if (values.type === 'DCA') {
    if (ctx.initial) return { kind: 'dca-config', body: buildDcaConfig(values) }
    return { kind: 'create', body: buildDcaCreatePayload(ctx.tickerCustomizable ? values : { ...values, ticker: ctx.defaultTicker }) }
  }
  const isVr = values.type === 'VR'
  const autoStart = !isVr && values.autoStart
  const vrFields: VrFields = {
    ...EMPTY_VR_FIELDS,
    avgPrice: values.initialAvgPrice ?? null,
    quantity: values.initialHoldings ?? null,
    ...(isVr ? {
      intervalWeeks: values.intervalWeeks ?? null,
      bandWidth: values.bandWidth ?? null,
      recurringAmount: values.recurringAmount ?? null,
      initialValue: values.initialVrValue ?? null,
      initialGradient: values.initialGradient ?? null,
      gGraceWeeks: values.gGraceWeeks ?? null,
      gStepWeeks: values.gStepWeeks ?? null,
      gMax: values.gMax ?? null,
      initialPoolLimitRate: values.initialPoolLimitRate ?? null,
      pGraceWeeks: values.pGraceWeeks ?? null,
      pStepWeeks: values.pStepWeeks ?? null,
      poolLimitFloor: values.poolLimitFloor ?? null,
    } : {}),
  }
  const body = buildStrategyPayload({
    initial: ctx.initial,
    type: values.type,
    ticker: values.ticker,
    cycleSeedType: toCycleSeedType(isVr, autoStart, isVr ? 'MAX' : values.seedMode),
    seedUsd: values.initialDeposit ?? null,
    canEditSeed: ctx.canEditSeed,
    isVr,
    usesDivisionCount: ctx.usesDivisionCount,
    divisionCount: isVr ? 1 : values.divisionCount,
    divisionCountSettings: ctx.divisionCountSettings,
    runtimeStrategy: ctx.runtimeStrategy,
    vrFields,
    recurringMode: isVr ? values.recurringMode : 'HOLD',
    rampDefaults: ctx.rampDefaults,
    scheduledStartDate: values.scheduledStartDate ?? null,
  })
  return { kind: ctx.initial ? 'update' : 'create', body }
}
