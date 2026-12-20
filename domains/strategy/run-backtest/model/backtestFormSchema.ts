import { z } from 'zod'
import { dcaRuleSchema } from '@domains/strategy/model/dcaRuleSchema'
import { addGMaxBelowInitialIssue, vrRampShape } from '@domains/strategy/model/vrRampSchema'
import { VR_INTEGER, VR_NONNEGATIVE } from '@domains/strategy/model/vrFieldMessages'
import { POOL_LIMIT_FLOOR_ZERO_MESSAGE } from '@domains/strategy/model/poolLimitRamp'
import { EMPTY_VR_RAMP, type VrRampDefaults, type VrRecurringMode } from '@domains/strategy/model/vrRamp'
import { usLastSettledDate } from '@shared/lib/date-range'

const DEFAULT_RANGE_DAYS = 365

const nonnegative = () => z.number().nonnegative(VR_NONNEGATIVE).nullable()
const nonnegativeInt = () => z.number().int(VR_INTEGER).nonnegative(VR_NONNEGATIVE).nullable()

// 적립 모드(null = meta 기본 모드)별 램프 "자동" 값 — meta vrRampDefaults에서 고른다. 표가 없으면 null
export type RampDefaultsFor = (mode: VrRecurringMode | null) => VrRampDefaults | null

// 백테스트 입력 — 형식과 전략별 필수 칸, VR 램프 교차 규칙(전략 등록·VR 재설정 폼과 같은 클라이언트 검증)을 본다(ui.md 폼).
// 예수금·보유 요건, 평단가·수량 짝, 기간 순서, DCA 시작 자금은 서버 400이 정본이다.
// 고르지 않은 선택값(종목·분할 수·밴드 폭·주기·적립 모드·현금 흐름)은 null로 두고 제출 시 meta 기본값으로 채운다(resolveBacktestOptions)
export function createBacktestFormSchema(rampDefaultsFor: RampDefaultsFor) {
  return z.object({
    type: z.enum(['INFINITE', 'PRIVACY', 'VR', 'DCA']),
    ticker: z.string().nullable(),
    from: z.string().min(1, '시작일을 선택하세요.'),
    to: z.string().min(1, '종료일을 선택하세요.'),
    seed: nonnegative(),
    // 이름은 요청 파라미터와 같게 둔다 — 서버 칸 오류가 이 칸에 붙는다
    initialAvgPrice: nonnegative(),
    initialHoldings: nonnegativeInt(),
    divisionCount: z.number().int().nullable(),
    // INFINITE·PRIVACY 사이클 재시작 — 운영 전략 등록과 같은 기본값(자동 시작, 수익 재투자 100%). 비운 비율은 서버 기본값 100
    cycleAutoStart: z.boolean(),
    cycleReinvestPercent: z.number().nullable(),
    vrBandWidth: z.number().nullable(),
    vrIntervalWeeks: z.number().int().nullable(),
    vrRecurringMode: z.enum(['DEPOSIT', 'HOLD', 'WITHDRAW']).nullable(),
    // 부호 없는 크기 — 부호는 적립 모드가 정한다. 거치를 고르면 0이 된다
    vrRecurringAmountAbs: nonnegativeInt(),
    vrInitialValue: nonnegative(),
    // 램프 칸은 늘 있다(비움 = null) — 입력 컨트롤(VrRampFields)이 받는 모양 그대로
    vrRamp: z.object(vrRampShape).required(),
    // 규칙 편집 화면(DcaRuleEditor)이 zod로 검증한 값만 들어온다. 전략 전환에도 남겨 두고 초기화에서만 비운다
    dcaRules: z.array(dcaRuleSchema),
    dcaCashFlowMode: z.enum(['SEED_ONLY', 'DEPOSIT_PER_ROUND']).nullable(),
  }).superRefine((v, ctx) => {
    // 비율은 이어가기일 때만 보낸다 — 보낼 때만 형식(0~100 정수)을 본다
    const reinvest = v.cycleReinvestPercent
    const sendsReinvest = (v.type === 'INFINITE' || v.type === 'PRIVACY') && v.cycleAutoStart && reinvest != null
    if (sendsReinvest && (!Number.isInteger(reinvest) || reinvest < 0 || reinvest > 100)) {
      ctx.addIssue({ code: 'custom', path: ['cycleReinvestPercent'], message: '0~100 사이 정수로 입력하세요.' })
    }
    // 전략별 필수 입력 — 고른 방식에 따라 비면 보낼 값이 없는 칸만 본다
    if (v.type === 'VR' && v.vrRecurringMode != null && v.vrRecurringMode !== 'HOLD' && !v.vrRecurringAmountAbs) {
      ctx.addIssue({ code: 'custom', path: ['vrRecurringAmountAbs'], message: v.vrRecurringMode === 'DEPOSIT' ? '적립금을 입력하세요.' : '인출금을 입력하세요.' })
    }
    if (v.type === 'DCA' && v.dcaRules.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['dcaRules'], message: '규칙을 추가하세요.' })
    }
    if (v.type === 'VR') refineVrRamp(v.vrRamp, rampDefaultsFor(v.vrRecurringMode), ctx)
  })
}

export type BacktestFormValues = z.infer<ReturnType<typeof createBacktestFormSchema>>

// 램프 교차 규칙 — 유효값(입력값 ?? 적립 모드별 자동 값)으로 판정한다. 문구는 VR 재설정 폼과 같다
function refineVrRamp(ramp: BacktestFormValues['vrRamp'], defaults: VrRampDefaults | null, ctx: z.RefinementCtx) {
  addGMaxBelowInitialIssue(ctx, {
    initialGradient: ramp.initialGradient ?? defaults?.initialGradient,
    gStepWeeks: ramp.gStepWeeks,
    gMax: ramp.gMax,
  }, ['vrRamp', 'gMax'])
  const initialPoolLimitRate = ramp.initialPoolLimitRate ?? defaults?.initialPoolLimitRate
  if (ramp.poolLimitFloor != null && initialPoolLimitRate != null && ramp.poolLimitFloor > initialPoolLimitRate) {
    ctx.addIssue({ code: 'custom', path: ['vrRamp', 'poolLimitFloor'], message: 'Pool 한도 하한은 초기값 이하여야 합니다.' })
  }
  // Pool 한도 단계 주기가 0(램프 비활성화)이 아니면 하한은 0보다 커야 한다
  if (ramp.poolLimitFloor === 0 && ramp.pStepWeeks !== 0) {
    ctx.addIssue({ code: 'custom', path: ['vrRamp', 'poolLimitFloor'], message: POOL_LIMIT_FLOOR_ZERO_MESSAGE })
  }
}

// 전략을 바꾸면 그 전략 전용 입력은 새 전략의 meta 기본값으로 돌아간다(기간·자금·DCA 규칙은 남긴다)
export const STRATEGY_SPECIFIC_DEFAULTS = {
  ticker: null,
  divisionCount: null,
  cycleAutoStart: true,
  cycleReinvestPercent: 100,
  vrBandWidth: null,
  vrIntervalWeeks: null,
  vrRecurringMode: null,
  vrRecurringAmountAbs: null,
  vrInitialValue: null,
  vrRamp: EMPTY_VR_RAMP,
} satisfies Partial<BacktestFormValues>

// 기간은 비워 두지 않는다 — 최근 1년, 끝은 확정 일봉이 있는 마지막 뉴욕 날짜
export function backtestDefaultValues(now: Date = new Date()): BacktestFormValues {
  const to = usLastSettledDate(now)
  const from = new Date(`${to}T00:00:00Z`)
  from.setUTCDate(from.getUTCDate() - DEFAULT_RANGE_DAYS)
  return {
    type: 'INFINITE',
    from: from.toISOString().slice(0, 10),
    to,
    seed: null,
    initialAvgPrice: null,
    initialHoldings: null,
    ...STRATEGY_SPECIFIC_DEFAULTS,
    dcaRules: [],
    dcaCashFlowMode: null,
  }
}
