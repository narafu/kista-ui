import { VR_G_MAX_BELOW_INITIAL } from './vrFieldMessages'

interface PoolLimitRampSetters {
  setPStepWeeks: (value: number | null) => void
  setPoolLimitFloor: (value: number | null) => void
  setPGraceWeeks: (value: number | null) => void
}

interface GradientRampSetters {
  setGStepWeeks: (value: number | null) => void
  setGMax: (value: number | null) => void
  setGGraceWeeks: (value: number | null) => void
}

/**
 * G값 단계 주기(gStepWeeks)=0은 램프 비활성화를 의미한다.
 * 0으로 바뀌면 상한/유예를 0으로 강제하고, 0에서 벗어나면 값을 비워 재입력을 받는다.
 */
export function applyGStepWeeksChange(value: number | null, wasZero: boolean, setters: GradientRampSetters) {
  setters.setGStepWeeks(value)
  if (value === 0) {
    setters.setGMax(0)
    setters.setGGraceWeeks(0)
  } else if (wasZero) {
    setters.setGMax(null)
    setters.setGGraceWeeks(null)
  }
}

/**
 * Pool 한도 단계 주기(pStepWeeks)=0은 램프 비활성화를 의미한다.
 * 0으로 바뀌면 하한/유예를 0으로 강제하고, 0에서 벗어나면 값을 비워 재입력을 받는다.
 */
export function applyPStepWeeksChange(value: number | null, wasZero: boolean, setters: PoolLimitRampSetters) {
  setters.setPStepWeeks(value)
  if (value === 0) {
    setters.setPoolLimitFloor(0)
    setters.setPGraceWeeks(0)
  } else if (wasZero) {
    setters.setPoolLimitFloor(null)
    setters.setPGraceWeeks(null)
  }
}

// Pool 한도 하한 규칙의 문구 — 등록 사유·재설정·백테스트 칸 오류가 같은 문장을 쓴다
export const POOL_LIMIT_FLOOR_ABOVE_INITIAL_MESSAGE = 'Pool 한도 하한은 초기값 이하여야 합니다.'
// 단계주기가 0이 아니면 하한은 0보다 커야 함 — 단계주기=0일 때만 하한 0이 허용(자동 강제)
export const POOL_LIMIT_FLOOR_ZERO_MESSAGE =
  'Pool 한도 하한은 0보다 커야 합니다. (단계 주기를 0으로 설정하면 하한도 자동으로 0이 됩니다.)'

// Pool 한도 하한 규칙 하나(서버 validateVrCommand와 같은 규칙) — 어긴 문구, 맞으면 null.
// initialPoolLimitRate는 유효값(입력 ?? 기본·현재값)이고, 모르면 하한·초기값 교차 규칙은 건너뛴다.
// 초기값은 0보다 크므로 두 규칙이 함께 어긋나는 일은 없다
export function poolLimitFloorReason(input: {
  poolLimitFloor: number | null | undefined
  initialPoolLimitRate: number | null | undefined
  pStepWeeks: number | null | undefined
}): string | null {
  const { poolLimitFloor, initialPoolLimitRate, pStepWeeks } = input
  if (poolLimitFloor != null && initialPoolLimitRate != null && poolLimitFloor > initialPoolLimitRate) return POOL_LIMIT_FLOOR_ABOVE_INITIAL_MESSAGE
  if (poolLimitFloor === 0 && pStepWeeks !== 0) return POOL_LIMIT_FLOOR_ZERO_MESSAGE
  return null
}

// 램프 상·하한 검증 — 전략 등록 사유(문장 하나)가 쓴다. 칸 오류로 붙이는 재설정·백테스트 폼은 vrRampSchema의 add*Issue를 쓴다(같은 규칙).
// initial*은 미입력 시 기본값을 적용한 실효값
export function vrRampInvalidReason(input: {
  gStepWeeks: number | null
  gMax: number | null
  pStepWeeks: number | null
  poolLimitFloor: number | null
  // 유효값(입력 ?? 메타 기본값) — 기본값을 모르면 null/undefined이고 그 교차 규칙은 건너뛴다
  initialGradient: number | null | undefined
  initialPoolLimitRate: number | null | undefined
}): string | null {
  const { gStepWeeks, gMax, pStepWeeks, poolLimitFloor, initialGradient, initialPoolLimitRate } = input
  if (gStepWeeks !== 0 && gMax !== null && initialGradient != null && gMax < initialGradient) return VR_G_MAX_BELOW_INITIAL
  return poolLimitFloorReason({ poolLimitFloor, initialPoolLimitRate, pStepWeeks })
}
