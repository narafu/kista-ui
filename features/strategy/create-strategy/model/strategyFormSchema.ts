import { z } from 'zod'
import {
  addGMaxBelowInitialIssue, vrRampShape,
  VR_INTEGER as INTEGER, VR_NONNEGATIVE as NONNEGATIVE, VR_POSITIVE as POSITIVE,
  type VrRampDefaults, type VrRecurringMode,
} from '@entities/strategy'

export const divisionCountSchema = z.number().int().positive()
export type DivisionCount = z.infer<typeof divisionCountSchema>

const nonnegativeInt = () => z.number().int(INTEGER).nonnegative(NONNEGATIVE).nullable().optional()

// rampDefaults: 메타 vrRampDefaults — gMax 교차검증의 초기 gradient 대체값. 없으면 입력값만으로 판정
export function createStrategyFormSchema(rampDefaults: Partial<Record<VrRecurringMode, Pick<VrRampDefaults, 'initialGradient'>>> | undefined) {
  return z.object({
  type: z.string().min(1, '전략 타입을 선택하세요'),
  ticker: z.string().min(1, '종목을 선택하세요'),
  autoStart: z.boolean(),
  seedMode: z.enum(['KEEP', 'MAX']),
  divisionCount: divisionCountSchema,
  avgPrice: z.number().min(0, NONNEGATIVE).nullable().optional(),
  quantity: z.number().int(INTEGER).min(0, NONNEGATIVE).nullable().optional(),
  intervalWeeks: z.number().int(INTEGER).min(1, POSITIVE).nullable().optional(),
  bandWidth: z.number().positive(POSITIVE).nullable().optional(),
  recurringAmount: nonnegativeInt(),
  recurringMode: z.enum(['DEPOSIT', 'HOLD', 'WITHDRAW']),
  initialValue: z.number().nonnegative(NONNEGATIVE).nullable().optional(),
  scheduledStartDate: z.string().nullable().optional(),
  // VR 램프 8필드 — 전부 optional. 4필드(initialGradient/gMax/initialPoolLimitRate/poolLimitFloor)는 비워도 buildStrategyPayload가
  // 메타 vrRampDefaults(recurringMode별 표)로 채워 보낸다(표가 없으면 생략). 유예·단계주기 4필드는 생략 시 서버 기본값
  ...vrRampShape,
}).superRefine((values, ctx) => {
    addGMaxBelowInitialIssue(ctx, {
      initialGradient: values.initialGradient ?? rampDefaults?.[values.recurringMode]?.initialGradient,
      gStepWeeks: values.gStepWeeks,
      gMax: values.gMax,
    })
  })
}

export type StrategyFormValues = z.infer<ReturnType<typeof createStrategyFormSchema>>
