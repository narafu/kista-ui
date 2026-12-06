import { z } from 'zod'
import { POOL_LIMIT_FLOOR_ZERO_MESSAGE } from '@domains/strategy/model/poolLimitRamp'
import { addGMaxBelowInitialIssue, vrRampShape } from '@domains/strategy/model/vrRampSchema'
import { VR_INTEGER as INTEGER, VR_POSITIVE as POSITIVE } from '@domains/strategy/model/vrFieldMessages'

// 서버는 빈 필드를 현재 값으로 이어받으므로 교차검증은 "입력값 ?? 현재값"(유효값)으로 계산한다
type CurrentVrRamp = {
  initialGradient: number
  gStepWeeks: number
  gMax: number
  initialPoolLimitRate: number
  pStepWeeks: number
  poolLimitFloor: number
}

const positiveInt = () => z.number().int(INTEGER).positive(POSITIVE).nullable().optional()

export function createReconfigureVrFormSchema(current?: CurrentVrRamp) {
  return z
  .object({
    bandWidth: z.number().positive(POSITIVE).nullable().optional(),
    intervalWeeks: positiveInt(),
    recurringAmount: z.number().int(INTEGER).nullable().optional(),
    // 요청 바디에는 없는 화면 상태 — 부호만으로는 "적립을 골랐는데 금액 0"을 거치와 구분할 수 없어 함께 검증한다
    recurringMode: z.enum(['DEPOSIT', 'HOLD', 'WITHDRAW']).optional(),
    ...vrRampShape,
  })
  .superRefine((data, ctx) => {
    const initialGradient = data.initialGradient ?? current?.initialGradient
    const gStepWeeks = data.gStepWeeks ?? current?.gStepWeeks
    const gMax = data.gMax ?? current?.gMax
    const initialPoolLimitRate = data.initialPoolLimitRate ?? current?.initialPoolLimitRate
    const pStepWeeks = data.pStepWeeks ?? current?.pStepWeeks
    const poolLimitFloor = data.poolLimitFloor ?? current?.poolLimitFloor
    addGMaxBelowInitialIssue(ctx, { initialGradient, gStepWeeks, gMax })
    if (poolLimitFloor != null && initialPoolLimitRate != null && poolLimitFloor > initialPoolLimitRate) {
      ctx.addIssue({ code: 'custom', path: ['poolLimitFloor'], message: 'poolLimitRate 하한은 초기값 이하여야 합니다.' })
    }
    if (poolLimitFloor === 0 && pStepWeeks !== 0) {
      ctx.addIssue({ code: 'custom', path: ['poolLimitFloor'], message: POOL_LIMIT_FLOOR_ZERO_MESSAGE })
    }
    if (data.recurringMode && data.recurringMode !== 'HOLD' && !data.recurringAmount) {
      ctx.addIssue({
        code: 'custom',
        path: ['recurringAmount'],
        message: data.recurringMode === 'DEPOSIT' ? '적립금을 0보다 크게 입력하세요.' : '인출금을 0보다 크게 입력하세요.',
      })
    }
  })
}

export type ReconfigureVrFormValues = z.infer<ReturnType<typeof createReconfigureVrFormSchema>>
