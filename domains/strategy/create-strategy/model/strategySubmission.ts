import type { DcaConfigRequest, Strategy, StrategyRequest } from '@domains/strategy/model/types'
import type { VrRampDefaults } from '@domains/strategy/model/vrRamp'
import type { StrategyFieldSettings, StrategyTypeMeta } from '@domains/meta/model/types'
import { buildDcaConfig, buildDcaCreatePayload } from './buildDcaPayload'
import { buildStrategyPayload } from './buildStrategyPayload'
import type { StrategyFormValues } from './strategyFormSchema'
import { toCycleSeedType, toVrFields } from './vrFields'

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

// 폼 값 → 제출 종류와 바디. 검증 요청과 제출이 같은 함수를 쓴다. 유형 가지의 칸만 읽어 다른 유형의 남은 값이 바디에 새지 않는다
export function toStrategySubmission(values: StrategyFormValues, ctx: SubmissionContext): StrategySubmission {
  if (values.type === 'DCA') {
    if (ctx.initial) return { kind: 'dca-config', body: buildDcaConfig(values) }
    return { kind: 'create', body: buildDcaCreatePayload(ctx.tickerCustomizable ? values : { ...values, ticker: ctx.defaultTicker }) }
  }
  const isVr = values.type === 'VR'
  const autoStart = !isVr && values.autoStart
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
    vrFields: toVrFields(values),
    recurringMode: isVr ? values.recurringMode : 'HOLD',
    rampDefaults: ctx.rampDefaults,
    scheduledStartDate: values.scheduledStartDate ?? null,
  })
  return { kind: ctx.initial ? 'update' : 'create', body }
}
