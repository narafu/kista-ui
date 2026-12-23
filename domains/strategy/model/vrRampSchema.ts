import { z } from 'zod'
import {
  VR_FLOOR_RATE, VR_G_MAX_BELOW_INITIAL, VR_INITIAL_RATE, VR_INTEGER, VR_NONNEGATIVE, VR_POSITIVE,
} from './vrFieldMessages'
import { poolLimitFloorReason } from './poolLimitRamp'

const nonnegativeInt = () => z.number().int(VR_INTEGER).nonnegative(VR_NONNEGATIVE).nullable().optional()

// VR 램프 8필드 zod shape — 전략 등록·VR 재설정 폼이 공유. `z.object({ ...vrRampShape, ... })`로 쓴다
export const vrRampShape = {
  initialGradient: z.number().int(VR_INTEGER).positive(VR_POSITIVE).nullable().optional(),
  gGraceWeeks: nonnegativeInt(),
  // gStepWeeks=0은 gradient 램프 비활성화(상한/유예 무관)
  gStepWeeks: nonnegativeInt(),
  gMax: nonnegativeInt(),
  initialPoolLimitRate: z.number().positive(VR_INITIAL_RATE).max(1, VR_INITIAL_RATE).nullable().optional(),
  pGraceWeeks: nonnegativeInt(),
  // pStepWeeks=0은 poolLimitRate 램프 비활성화(하한/유예 무관) — 0이 아니면 하한>0 필수 규칙은 각 폼 검증에서 처리
  pStepWeeks: nonnegativeInt(),
  poolLimitFloor: z.number().nonnegative(VR_FLOOR_RATE).max(1, VR_FLOOR_RATE).nullable().optional(),
}

// gMax가 초기 gradient보다 작은 교차 오류 — eff는 "입력값 ?? 기본/현재값"으로 계산한 유효값.
// path는 폼에서 gMax 칸의 경로 — 램프를 묶음 안에 둔 폼(백테스트 vrRamp.gMax)만 넘긴다
export function addGMaxBelowInitialIssue(
  ctx: z.RefinementCtx,
  eff: { initialGradient?: number | null; gStepWeeks?: number | null; gMax?: number | null },
  path: PropertyKey[] = ['gMax'],
): void {
  const { initialGradient, gStepWeeks, gMax } = eff
  if (gStepWeeks !== 0 && gMax != null && initialGradient != null && gMax < initialGradient) {
    ctx.addIssue({ code: 'custom', path, message: VR_G_MAX_BELOW_INITIAL })
  }
}

// Pool 한도 하한 교차 오류(초기값 이하, 단계 주기가 0이 아니면 0 초과) — eff는 addGMaxBelowInitialIssue처럼 유효값.
// path는 폼에서 하한 칸의 경로 — 램프를 묶음 안에 둔 폼(백테스트 vrRamp.poolLimitFloor)만 넘긴다
export function addPoolFloorIssues(
  ctx: z.RefinementCtx,
  eff: { initialPoolLimitRate?: number | null; pStepWeeks?: number | null; poolLimitFloor?: number | null },
  path: PropertyKey[] = ['poolLimitFloor'],
): void {
  const message = poolLimitFloorReason({
    poolLimitFloor: eff.poolLimitFloor, initialPoolLimitRate: eff.initialPoolLimitRate, pStepWeeks: eff.pStepWeeks,
  })
  if (message) ctx.addIssue({ code: 'custom', path, message })
}
