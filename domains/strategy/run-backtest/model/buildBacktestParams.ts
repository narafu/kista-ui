import type { BacktestParams, BacktestRunParams, DcaBacktestParams } from '@domains/strategy/backtest/model/types'
import { toDcaRuleRequest } from '@domains/strategy/model/dcaRuleSchema'
import type { BacktestFormValues } from './backtestFormSchema'
import type { BacktestOptions } from './backtestOptions'

// 폼 값(+ meta로 채운 선택값) → 실행 입력. 비운 칸(null)은 생략해 서버 기본값을 쓴다
export function buildBacktestParams(values: BacktestFormValues, options: BacktestOptions): BacktestRunParams {
  return values.type === 'DCA' ? buildDcaParams(values, options) : buildSeedParams(values, options)
}

// 보유 수량이 있을 때만 시작 포지션을 보낸다 — 평단가만 있는 경우의 짝 검증은 서버가 한다
function startingPosition(values: BacktestFormValues) {
  const hasHoldings = values.initialHoldings != null && values.initialHoldings > 0
  return {
    initialHoldings: hasHoldings ? values.initialHoldings! : undefined,
    initialAvgPrice: hasHoldings ? (values.initialAvgPrice ?? undefined) : undefined,
  }
}

function buildDcaParams(values: BacktestFormValues, options: BacktestOptions): DcaBacktestParams {
  return {
    type: 'DCA',
    // 폼 ticker는 meta 문자열이고 요청 스키마는 종목 enum이다 — 허용 종목은 서버가 판정한다
    ticker: options.ticker as DcaBacktestParams['ticker'],
    from: values.from,
    to: values.to,
    seed: values.seed ?? 0,
    ...startingPosition(values),
    cashFlowMode: options.dcaCashFlowMode,
    rules: values.dcaRules.map(toDcaRuleRequest),
  }
}

function buildSeedParams(values: BacktestFormValues, options: BacktestOptions): BacktestParams {
  const isVr = values.type === 'VR'
  const vrOnly = <T,>(value: T | null) => (isVr ? (value ?? undefined) : undefined)
  const recurringAbs = values.vrRecurringAmountAbs ?? 0
  const vrRecurringAmount = options.vrRecurringMode === 'HOLD' ? 0 : options.vrRecurringMode === 'WITHDRAW' ? -recurringAbs : recurringAbs
  const ramp = values.vrRamp
  return {
    type: values.type as BacktestParams['type'],
    ticker: options.ticker as BacktestParams['ticker'],
    from: values.from,
    to: values.to,
    seed: values.seed ?? 0,
    ...startingPosition(values),
    divisionCount: values.type === 'INFINITE' ? (options.divisionCount ?? undefined) : undefined,
    cycleAutoStart: isVr ? undefined : values.cycleAutoStart,
    // 비운 칸은 생략 — 서버가 100으로 채운다. 자동 시작을 끄면 비율은 의미가 없어 보내지 않는다
    cycleReinvestPercent: isVr || !values.cycleAutoStart ? undefined : (values.cycleReinvestPercent ?? undefined),
    vrBandWidth: vrOnly(options.vrBandWidth),
    vrIntervalWeeks: vrOnly(options.vrIntervalWeeks),
    vrRecurringAmount: isVr ? vrRecurringAmount : undefined,
    vrInitialValue: vrOnly(values.vrInitialValue),
    // 램프 미입력(null)은 생략 — 서버가 운영 등록과 같은 recurringMode별 기본값으로 채운다
    vrInitialGradient: vrOnly(ramp.initialGradient ?? null),
    vrGGraceWeeks: vrOnly(ramp.gGraceWeeks ?? null),
    vrGStepWeeks: vrOnly(ramp.gStepWeeks ?? null),
    vrGMax: vrOnly(ramp.gMax ?? null),
    vrInitialPoolLimitRate: vrOnly(ramp.initialPoolLimitRate ?? null),
    vrPGraceWeeks: vrOnly(ramp.pGraceWeeks ?? null),
    vrPStepWeeks: vrOnly(ramp.pStepWeeks ?? null),
    vrPoolLimitFloor: vrOnly(ramp.poolLimitFloor ?? null),
  }
}
