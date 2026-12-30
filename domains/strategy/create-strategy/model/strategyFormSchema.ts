import { z } from 'zod'
import { todayKst } from '@shared/lib/format'
import type { StrategyTypeMeta } from '@domains/meta/model/types'
import { dcaRuleSchema, MAX_DCA_RULES, ruleToFormValue } from '@domains/strategy/model/dcaRuleSchema'
import { addGMaxBelowInitialIssue, vrRampShape } from '@domains/strategy/model/vrRampSchema'
import { VR_INTEGER as INTEGER, VR_NONNEGATIVE as NONNEGATIVE, VR_POSITIVE as POSITIVE } from '@domains/strategy/model/vrFieldMessages'
import { type Strategy } from '@domains/strategy/model/types'
import { type VrRampDefaults, type VrRecurringMode } from '@domains/strategy/model/vrRamp'

// 재투자 비율 범위 — 서버 CycleRestartPolicy와 같은 0~100(VR 하한 비율 문구와 뜻이 달라 따로 둔다)
const REINVEST_PERCENT_RANGE = '수익 재투자 비율은 0~100 사이로 입력하세요.'

export const divisionCountSchema = z.number().int().positive()
export type DivisionCount = z.infer<typeof divisionCountSchema>

const nonnegativeInt = () => z.number().int(INTEGER).nonnegative(NONNEGATIVE).nullable().optional()

// DCA 가지의 칸 모양·교차검증 — 아래 판별 유니언의 DCA 가지. 규칙 하나의 스키마는 domains/strategy/model/dcaRuleSchema
export const dcaFormShape = {
  ticker: z.string().min(1, '종목을 선택하세요'),
  scheduledStartDate: z.string().nullable(),
  initialDeposit: z.number().nullable(), // 등록 시 시작 원장 예수금(계좌 통화) — 0에서 시작, 비워도 0. 수정 모드는 항상 null
  initialHoldings: z.number().nullable(), // 등록 시 보유 시작값 — 수정 모드는 항상 null(payload에 안 쓴다)
  initialAvgPrice: z.number().nullable(),
  rules: z.array(dcaRuleSchema)
    .min(1, '규칙을 추가하세요.')
    .max(MAX_DCA_RULES, `규칙은 최대 ${MAX_DCA_RULES}개입니다.`),
}

export function refineDcaForm(
  v: { scheduledStartDate: string | null, initialHoldings: number | null, initialAvgPrice: number | null },
  ctx: z.RefinementCtx,
) {
  // 등록 화면을 자정(KST) 넘겨 열어두면 기본값(오늘)이 어제가 된다 — 서버는 과거 날짜를 거부. 수정 모드는 null
  if (v.scheduledStartDate && v.scheduledStartDate < todayKst()) {
    ctx.addIssue({ code: 'custom', path: ['scheduledStartDate'], message: '시작예정일은 오늘 이후여야 합니다.' })
  }
  const { initialHoldings: q, initialAvgPrice: p } = v
  if (p != null && p < 0) {
    ctx.addIssue({ code: 'custom', path: ['initialAvgPrice'], message: '평단가는 0 이상이어야 합니다.' })
  }
  if (q != null && q < 0) {
    ctx.addIssue({ code: 'custom', path: ['initialHoldings'], message: '수량은 0 이상이어야 합니다.' })
  } else if (q != null && !Number.isInteger(q)) {
    ctx.addIssue({ code: 'custom', path: ['initialHoldings'], message: '수량은 정수여야 합니다.' })
  }
  if (q != null && q > 0 && (p == null || p <= 0)) {
    ctx.addIssue({ code: 'custom', path: ['initialAvgPrice'], message: '보유 수량을 입력하면 평단가는 0보다 커야 합니다.' })
  } else if (p != null && p > 0 && (q == null || q <= 0)) {
    ctx.addIssue({ code: 'custom', path: ['initialHoldings'], message: '평단가를 입력하면 수량은 0보다 커야 합니다.' })
  }
}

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
  cycleAutoStart: z.boolean(),
  // 다음 사이클에 넣을 직전 사이클 수익 비율(%) — 100=수익 전액 재투자, 0=시작 금액 유지. 손실이면 비율과 무관하게 남은 금액으로 시작(서버 규칙)
  cycleReinvestPercent: z.number().int(INTEGER).min(0, REINVEST_PERCENT_RANGE).max(100, REINVEST_PERCENT_RANGE).nullable()
    .refine((v) => v !== null, REINVEST_PERCENT_RANGE),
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

// 수정 폼 예수금 칸의 첫 값 — 지금 장부 예수금이다. initialDeposit은 사이클 시작 금액이라 투자금 추가·체결 뒤에는 지금 예수금과 다르다
export const savedSeedOf = (initial: Strategy) => initial.ledgerDeposit ?? initial.initialDeposit ?? null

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
    initialDeposit: initial ? (t === 'DCA' ? null : savedSeedOf(initial)) : 0,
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
    cycleAutoStart: initial ? initial.cycleAutoStart : true,
    cycleReinvestPercent: initial?.cycleReinvestPercent ?? 100,
    divisionCount: (fields?.divisionCount?.defaultValue ?? initial?.divisionCount ?? 1) as DivisionCount,
  }
  if (t === 'INFINITE' || t === 'PRIVACY') return { type: t, ...infinite }
  // 등록 가능한 유형이 없거나(빈 type) 모르는 유형 — 어느 가지에도 맞지 않아 zod가 거절하고, 등록은 잠금(runtimeConfigUnavailable)이 막는다.
  // 칸 모양만 무한매수 가지로 둔다(섹션이 읽는 값이 undefined가 되지 않게). type은 실제 값(빈 문자열·모르는 유형) 그대로 둔다
  return { ...infinite, type: t as 'INFINITE' }
}
