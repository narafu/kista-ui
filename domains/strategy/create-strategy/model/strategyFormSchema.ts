import { z } from 'zod'
import { todayKst } from '@shared/lib/format'
import type { StrategyTypeMeta } from '@domains/meta/model/types'
import { dcaFormShape, refineDcaForm, ruleToFormValue } from './dcaRuleSchema'
import { addGMaxBelowInitialIssue, vrRampShape } from '@domains/strategy/model/vrRampSchema'
import { VR_INTEGER as INTEGER, VR_NONNEGATIVE as NONNEGATIVE, VR_POSITIVE as POSITIVE } from '@domains/strategy/model/vrFieldMessages'
import { type Strategy } from '@domains/strategy/model/types'
import { type VrRampDefaults, type VrRecurringMode } from '@domains/strategy/model/vrRamp'

export const divisionCountSchema = z.number().int().positive()
export type DivisionCount = z.infer<typeof divisionCountSchema>

const nonnegativeInt = () => z.number().int(INTEGER).nonnegative(NONNEGATIVE).nullable().optional()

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

// 등록·수정 폼 첫 값 — 시드는 등록이 0, 수정은 저장값(시드 수정 가능 여부·판정 기준). 시작예정일·보유는 등록 전용이라 수정은 null.
// DCA 수정은 예수금을 고치지 않아(읽기전용 장부 예수금) null, 규칙은 저장값. 유형별 가지에 있는 칸만 만든다
export function strategyFormDefaults(
  initial: Strategy | undefined,
  type: string,
  settings: Pick<StrategyTypeMeta, 'enabled' | 'fields'> | undefined,
  defaultTicker: string,
): StrategyFormValues {
  const t = initial?.type ?? type
  const fields = initial ? undefined : settings?.fields // 유형별 등록 기본값(관리자 운영 설정)은 등록만
  const common = {
    ticker: initial?.ticker ?? defaultTicker,
    scheduledStartDate: initial ? null : todayKst(),
    initialDeposit: initial ? (t === 'DCA' ? null : initial.initialDeposit ?? null) : 0,
    initialHoldings: null,
    initialAvgPrice: null,
  }
  if (t === 'DCA') {
    // 저장 규칙이 없는 응답(dca 누락)은 등록 기본값으로 연다(옛 DCA 폼 그대로)
    return initial?.dca
      ? { type: 'DCA', ...common, rules: initial.dca.rules.map(ruleToFormValue) }
      : { type: 'DCA', ticker: defaultTicker, scheduledStartDate: todayKst(), initialDeposit: 0, initialHoldings: null, initialAvgPrice: null, rules: [] }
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
  const infinite = {
    ...common,
    autoStart: initial ? initial.cycleSeedType !== 'NONE' : true,
    seedMode: initial?.cycleSeedType === 'MAINTAIN' ? 'KEEP' as const : 'MAX' as const,
    divisionCount: (fields?.divisionCount?.defaultValue ?? initial?.divisionCount ?? 1) as DivisionCount,
  }
  if (t === 'INFINITE' || t === 'PRIVACY') return { type: t, ...infinite }
  // 등록 가능한 유형이 없거나(빈 type) 모르는 유형 — 어느 가지에도 맞지 않아 zod가 거절하고, 등록은 잠금(runtimeConfigUnavailable)이 막는다.
  // 칸 모양만 무한매수 가지로 둔다(섹션이 읽는 값이 undefined가 되지 않게)
  return { type: t, ...infinite } as unknown as StrategyFormValues
}
