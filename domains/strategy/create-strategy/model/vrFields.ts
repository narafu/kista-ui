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

// 사이클 재시작 정책 바디 — VR은 롤오버가 자체 사이클 교체를 맡아 보내지 않는다(서버가 등록은 자동 시작 끔, 수정은 현재 값 유지).
// 자동 시작을 끈 경우에도 비율은 함께 보내 다시 켤 때 고른 값이 남게 한다
export interface CycleRestartFields {
  cycleAutoStart?: boolean
  cycleReinvestRate?: number
}

export function toCycleRestart(isVr: boolean, autoStart: boolean, reinvestRate: number): CycleRestartFields {
  if (isVr) return {}
  return { cycleAutoStart: autoStart, cycleReinvestRate: reinvestRate }
}
