import type { CycleSeedType } from '@domains/strategy/model/types'
import type { VrRampValues, VrRecurringMode } from '@domains/strategy/model/vrRamp'
import type { StrategyFormValues } from './strategyFormSchema'

// 빌더·가드·제출 변환이 함께 쓰는 잎 모듈 — strategySubmission ↔ buildStrategyPayload 순환 import를 끊는다

// 빌더·가드 입력 모양(옛 평면 폼 이름). avgPrice·quantity는 "중간부터 시작" 공통 필드 — VR 외 전략도 쓴다
export interface VrFields extends VrRampValues {
  avgPrice: number | null
  quantity: number | null
  intervalWeeks: number | null
  bandWidth: number | null
  recurringAmount: number | null
  initialValue: number | null
}

// 폼 값(요청 바디 이름) → 빌더·가드 입력. 유형 가지의 칸만 읽어 다른 유형의 값이 섞이지 않는다
export function toVrFields(values: StrategyFormValues): VrFields {
  const vr = values.type === 'VR' ? values : null
  return {
    avgPrice: values.initialAvgPrice ?? null,
    quantity: values.initialHoldings ?? null,
    intervalWeeks: vr?.intervalWeeks ?? null,
    bandWidth: vr?.bandWidth ?? null,
    recurringAmount: vr?.recurringAmount ?? null,
    initialValue: vr?.initialVrValue ?? null,
    initialGradient: vr?.initialGradient ?? null,
    gGraceWeeks: vr?.gGraceWeeks ?? null,
    gStepWeeks: vr?.gStepWeeks ?? null,
    gMax: vr?.gMax ?? null,
    initialPoolLimitRate: vr?.initialPoolLimitRate ?? null,
    pGraceWeeks: vr?.pGraceWeeks ?? null,
    pStepWeeks: vr?.pStepWeeks ?? null,
    poolLimitFloor: vr?.poolLimitFloor ?? null,
  }
}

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
