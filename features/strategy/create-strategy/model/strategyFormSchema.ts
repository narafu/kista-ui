import { z } from 'zod'
import { todayKst } from '@shared/lib/format'
import type { StrategyTypeMeta } from '@entities/meta'
import { buildDcaFormDefaults, dcaFormShape, refineDcaForm } from './dcaRuleSchema'
import {
  addGMaxBelowInitialIssue, vrRampShape,
  VR_INTEGER as INTEGER, VR_NONNEGATIVE as NONNEGATIVE, VR_POSITIVE as POSITIVE,
  type Strategy, type VrRampDefaults, type VrRecurringMode,
} from '@entities/strategy'

export const divisionCountSchema = z.number().int().positive()
export type DivisionCount = z.infer<typeof divisionCountSchema>

const nonnegativeInt = () => z.number().int(INTEGER).nonnegative(NONNEGATIVE).nullable().optional()

// rampDefaults: 메타 vrRampDefaults — gMax 교차검증의 초기 gradient 대체값. 없으면 입력값만으로 판정
export function createLegacyStrategyFormSchema(rampDefaults: Partial<Record<VrRecurringMode, Pick<VrRampDefaults, 'initialGradient'>>> | undefined) {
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

// 옛 평면 폼 값 — useStrategyForm·strategyFormHelpers가 Task 4까지 쓴다
export type LegacyStrategyFormValues = z.infer<ReturnType<typeof createLegacyStrategyFormSchema>>

// ── 판별 유니언(type) — 폼 값 이름은 요청 바디 이름과 같다 ──

const commonShape = {
  ticker: z.string().min(1, '종목을 선택하세요'),
  scheduledStartDate: z.string().nullable().optional(),
  initialDeposit: z.number().nullable().optional(),
  initialHoldings: z.number().int(INTEGER).min(0, NONNEGATIVE).nullable().optional(),
  initialAvgPrice: z.number().min(0, NONNEGATIVE).nullable().optional(),
}

const infiniteBranch = <T extends 'INFINITE' | 'PRIVACY'>(type: T) => z.object({
  type: z.literal(type),
  ...commonShape,
  autoStart: z.boolean(),
  seedMode: z.enum(['KEEP', 'MAX']),
  divisionCount: divisionCountSchema,
})

// rampDefaults: 메타 vrRampDefaults — gMax 교차검증의 초기 gradient 대체값. 없으면 입력값만으로 판정
export function createStrategyFormSchema(rampDefaults: Partial<Record<VrRecurringMode, Pick<VrRampDefaults, 'initialGradient'>>> | undefined) {
  const vr = z.object({
    type: z.literal('VR'),
    ...commonShape,
    recurringMode: z.enum(['DEPOSIT', 'HOLD', 'WITHDRAW']),
    recurringAmount: nonnegativeInt(),
    intervalWeeks: z.number().int(INTEGER).min(1, POSITIVE).nullable().optional(),
    bandWidth: z.number().positive(POSITIVE).nullable().optional(),
    initialVrValue: z.number().nonnegative(NONNEGATIVE).nullable().optional(),
    // 램프 4필드는 비워도 toStrategySubmission이 메타 표로 채운다(표가 없으면 생략). 유예·단계주기 4필드는 생략 시 서버 기본값
    ...vrRampShape,
  }).superRefine((values, ctx) => {
    addGMaxBelowInitialIssue(ctx, {
      initialGradient: values.initialGradient ?? rampDefaults?.[values.recurringMode]?.initialGradient,
      gStepWeeks: values.gStepWeeks,
      gMax: values.gMax,
    })
  })
  const dca = z.object({ type: z.literal('DCA'), ...dcaFormShape }).superRefine(refineDcaForm)
  return z.discriminatedUnion('type', [infiniteBranch('INFINITE'), infiniteBranch('PRIVACY'), vr, dca], { error: '전략 타입을 선택하세요' })
}

export type StrategyFormValues = z.input<ReturnType<typeof createStrategyFormSchema>>

// 등록·수정 폼 첫 값 — 시드는 등록이 0, 수정은 저장값을 못 되돌리니 null. 시작예정일·보유도 등록 전용이라 수정은 null
// DCA는 옛 buildDcaFormDefaults 그대로(수정은 규칙 ruleToFormValue). 유형별 가지에 있는 칸만 만든다
export function strategyFormDefaults(
  initial: Strategy | undefined,
  type: string,
  settings: Pick<StrategyTypeMeta, 'enabled' | 'fields'> | undefined,
  defaultTicker: string,
): StrategyFormValues {
  const t = initial?.type ?? type
  if (t === 'DCA') return { type: 'DCA', ...buildDcaFormDefaults(initial, defaultTicker) }
  const fields = initial ? undefined : settings?.fields // 유형별 등록 기본값(관리자 운영 설정)은 등록만
  const common = {
    ticker: initial?.ticker ?? defaultTicker,
    scheduledStartDate: initial ? null : todayKst(),
    initialDeposit: initial ? null : 0,
    initialHoldings: null,
    initialAvgPrice: null,
  }
  if (t === 'VR') {
    return {
      type: 'VR', ...common,
      recurringMode: (fields?.recurringMode?.defaultValue ?? 'HOLD') as VrRecurringMode,
      recurringAmount: 0,
      intervalWeeks: fields?.intervalWeeks?.defaultValue ?? 2,
      bandWidth: fields?.bandWidth?.defaultValue ?? 15,
      initialVrValue: null,
      initialGradient: null, gGraceWeeks: null, gStepWeeks: null, gMax: null,
      initialPoolLimitRate: null, pGraceWeeks: null, pStepWeeks: null, poolLimitFloor: null,
    }
  }
  return {
    type: t as 'INFINITE' | 'PRIVACY', ...common,
    autoStart: initial ? initial.cycleSeedType !== 'NONE' : true,
    seedMode: initial?.cycleSeedType === 'MAINTAIN' ? 'KEEP' : 'MAX',
    divisionCount: (fields?.divisionCount?.defaultValue ?? initial?.divisionCount ?? 1) as DivisionCount,
  }
}
