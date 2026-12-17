import type { Strategy, StrategyRequest } from '@domains/strategy/model/types'
import type { VrRecurringMode } from '@domains/strategy/model/vrRamp'
import type { StrategyFieldSettings, StrategyTypeMeta } from '@domains/meta/model/types'
import type { DivisionCount } from './strategyFormSchema'
import type { VrRampDefaults } from '@domains/strategy/model/vrRamp'
import { signedRecurringAmount, type VrFields } from './vrFields'

type RuntimeStrategySettings = Pick<StrategyTypeMeta, 'enabled' | 'fields'>

export interface BuildStrategyPayloadInput {
  initial?: Strategy
  type: string
  ticker: string
  // 사이클 재시작 정책 — VR은 롤오버가 사이클 교체를 맡아 빈 객체(서버가 등록은 자동 시작 끔, 수정은 현재 값 유지)
  cycleRestart: Pick<StrategyRequest, 'cycleAutoStart' | 'cycleReinvestPercent'>
  seedUsd: number | null
  canEditSeed: boolean
  isVr: boolean
  usesDivisionCount: boolean
  divisionCount: DivisionCount
  divisionCountSettings?: StrategyFieldSettings<number>
  runtimeStrategy?: RuntimeStrategySettings
  vrFields: VrFields
  recurringMode: VrRecurringMode
  // 램프 4필드 "자동"의 실제값 — 메타 vrRampDefaults[적립 방향]
  // 메타에 램프표가 없으면 null — 빈 4필드는 바디에서 생략(서버 기본값)
  rampDefaults: VrRampDefaults | null
  scheduledStartDate: string | null
}

// StrategyRequest 조립 — useStrategyForm 509-556 라인의 순수 추출. 부수효과 없음.
export function buildStrategyPayload(input: BuildStrategyPayloadInput): StrategyRequest {
  const {
    initial, type, ticker, cycleRestart, seedUsd, canEditSeed, isVr, usesDivisionCount,
    divisionCount, divisionCountSettings, runtimeStrategy, vrFields, recurringMode, rampDefaults, scheduledStartDate,
  } = input
  const {
    avgPrice, quantity, intervalWeeks, bandWidth, initialValue, initialGradient,
    gGraceWeeks, gStepWeeks, gMax, initialPoolLimitRate, pGraceWeeks, pStepWeeks, poolLimitFloor, recurringAmount,
  } = vrFields
  const normalizedInitialSeed = seedUsd ?? 0
  const autoGradient = initialGradient ?? rampDefaults?.initialGradient
  const autoGMax = gMax ?? rampDefaults?.gMax
  const autoPoolRate = initialPoolLimitRate ?? rampDefaults?.initialPoolLimitRate
  const autoFloor = poolLimitFloor ?? rampDefaults?.poolLimitFloor

  return initial
    ? {
        type: initial.type,
        ticker: initial.ticker,
        ...cycleRestart,
        ...(canEditSeed ? { initialDeposit: seedUsd ?? undefined } : {}),
      }
    : {
        type,
        ticker: runtimeStrategy?.fields.ticker.customizable === false
          ? runtimeStrategy.fields.ticker.defaultValue
          : ticker,
        ...cycleRestart,
        initialDeposit: isVr ? normalizedInitialSeed : seedUsd ?? undefined,
        ...(usesDivisionCount ? {
          divisionCount: divisionCountSettings?.customizable === false
            ? divisionCountSettings.defaultValue
            : divisionCount,
        } : {}),
        // 중간부터 시작 — 세 전략 공통, 보유 수량>0일 때만 전송 (미입력/0이면 빈 포지션에서 시작)
        ...(quantity !== null && quantity > 0 ? {
          initialHoldings: quantity,
          initialAvgPrice: avgPrice ?? undefined,
        } : {}),
        // 시작예정일 — 세 전략 공통, 등록 전용(기본값 오늘), 수정 모드는 null이라 생략
        ...(scheduledStartDate ? { scheduledStartDate } : {}),
        // VR 전용 필드 — null이면 0으로 기본값 처리
        ...(isVr ? {
          intervalWeeks: runtimeStrategy?.fields.intervalWeeks?.customizable === false
            ? runtimeStrategy.fields.intervalWeeks.defaultValue
            : intervalWeeks ?? undefined,
          bandWidth: runtimeStrategy?.fields.bandWidth?.customizable === false
            ? runtimeStrategy.fields.bandWidth.defaultValue
            : bandWidth ?? undefined,
          recurringAmount: signedRecurringAmount(recurringMode, recurringAmount),
          // 초기 V 직접 입력 — 있으면 전송, 없으면 생략(서버가 평가금 기준으로 계산)
          ...(initialValue !== null && initialValue > 0 ? { initialVrValue: initialValue } : {}),
          // "자동" 4필드 — 미입력 시 UI가 표시한 placeholder(메타 vrRampDefaults)를 그대로 전송, 표가 없으면 생략
          ...(autoGradient != null ? { initialGradient: autoGradient } : {}),
          ...(autoGMax != null ? { gMax: autoGMax } : {}),
          ...(autoPoolRate != null ? { initialPoolLimitRate: autoPoolRate } : {}),
          ...(autoFloor != null ? { poolLimitFloor: autoFloor } : {}),
          // 유예·단계주기 — 값이 있을 때만 포함(생략 시 서버 기본값 적용)
          ...(gGraceWeeks !== null ? { gGraceWeeks } : {}),
          ...(gStepWeeks !== null ? { gStepWeeks } : {}),
          ...(pGraceWeeks !== null ? { pGraceWeeks } : {}),
          ...(pStepWeeks !== null ? { pStepWeeks } : {}),
        } : {}),
      }
}
