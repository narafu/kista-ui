'use client'

import { useMemo, useRef, useState } from 'react'
import { useWatch } from 'react-hook-form'
import { $api } from '@shared/api/client'
import { apiFieldErrors, apiInlineMsg } from '@shared/api/errors'
import { usLastSettledDate } from '@shared/lib/date-range'
import { focusFirstInvalid } from '@shared/ui/form/focusFirstInvalid'
import { useAppForm, type AppForm } from '@shared/ui/form/useAppForm'
import type { MetaBundle } from '@domains/meta/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { useBacktestMutation } from '@domains/strategy/backtest/hooks/useBacktestMutation'
import type { BacktestParams, BacktestRunParams, BacktestType, DcaBacktestParams, DcaCashFlowMode } from '@domains/strategy/backtest/model/types'
import { toDcaRuleRequest, type DcaRuleFormValues } from '@domains/strategy/model/dcaRuleSchema'
import type { VrRecurringMode } from '@domains/strategy/model/vrRamp'
import { STRATEGY_SPECIFIC_DEFAULTS, backtestDefaultValues, createBacktestFormSchema, type BacktestFormValues } from './backtestFormSchema'

// 백테스트 폼 조립 — 입력·검증·제출은 useAppForm, 선택값 기본값은 resolveBacktestOptions, 요청 모양은 buildBacktestParams가 맡는다.
// 실행 결과(mutation)는 폼이 바뀌어도 남기고, 결과를 만든 입력과 비교해 낡음만 표시한다
export function useBacktestForm() {
  const { meta } = useMeta()
  const mutation = useBacktestMutation()
  // 기본 기간은 처음 그린 시각 기준으로 고정한다 — 다시 그릴 때마다 바뀌면 초기화·낡음 비교가 흔들린다
  const [defaults] = useState(() => backtestDefaultValues())
  // 기본 적립 모드와 램프 교차 검증의 "자동" 값은 meta에서 온다 — meta가 바뀔 때만 스키마를 다시 만든다
  const schema = useMemo(() => createBacktestFormSchema({ recurringMode: defaultRecurringMode(meta), rampFor: (mode) => vrRampDefaultsOf(meta, mode) }), [meta])
  // 막힌 제출의 포커스 대상을 찾을 폼 요소 — BacktestForm이 <form ref>로 붙인다(등록·재설정 폼과 같은 방식)
  const formRef = useRef<HTMLFormElement | null>(null)

  const appForm = useAppForm({
    schema,
    mutation,
    defaultValues: defaults,
    toPayload: (v: BacktestFormValues) => buildBacktestParams(v, resolveBacktestOptions(meta, v)),
    // 첫 오류 칸으로 — 램프·적립금 칸은 고급 설정(details) 안에 접혀 있을 수 있어 펼친 뒤 포커스한다.
    // 입력이 없는 규칙 목록 오류(data-submit-reason)도 대상이다(전략 등록 폼과 같은 선택자)
    onInvalid: () => focusFirstInvalid(formRef.current, '[aria-invalid="true"], [data-submit-reason]'),
  })

  // 지난 실행 오류는 새 제출을 시작하거나 전략을 바꾸면 치운다(검증에서 막혀 요청이 안 나가도) — 새 입력과 모순된 문구가 남지 않게.
  // mutation.reset()은 결과까지 지우므로 쓰지 않고, 치운 오류 객체만 기억해 그 오류를 숨긴다. 새 실패는 새 오류 객체라 다시 보인다.
  // 칸·root.server 오류는 RHF가 제출(handleSubmit)·reset 때 스스로 지운다
  const [dismissedError, setDismissedError] = useState<unknown>(null)
  const runError = mutation.error != null && mutation.error !== dismissedError ? mutation.error : null
  const form: AppForm<BacktestFormValues> = {
    ...appForm,
    submit: (e) => {
      setDismissedError(mutation.error)
      return appForm.submit(e)
    },
  }

  const values = useWatch({ control: form.control }) as BacktestFormValues
  const options = resolveBacktestOptions(meta, values)
  const coverage = useDcaFearGreedCoverage(values.type === 'DCA', values.dcaRules)

  // 전략을 바꾸면 전략 전용 입력을 새 전략의 meta 기본값으로 되돌린다
  function setType(next: BacktestType) {
    setDismissedError(mutation.error)
    form.reset({ ...form.getValues(), ...STRATEGY_SPECIFIC_DEFAULTS, type: next }, { keepDefaultValues: true })
  }

  function reset() {
    form.reset(defaults)
    mutation.reset()
  }

  // 결과를 만든 입력과 현재 폼 입력이 다르면 결과가 낡았음을 표시한다 — 값이 바뀔 때마다 결과를 지우지 않고 비교만 한다
  const isResultStale = mutation.variables != null
    && JSON.stringify(mutation.variables) !== JSON.stringify(buildBacktestParams(values, options))

  // 칸에 붙는 서버 오류(fieldErrors)는 useAppForm이 그 칸에 그린다 — 칸 오류가 없는 실패(업무 규칙 400·네트워크)만 폼 아래 문장으로
  const errorMessage = runError && apiFieldErrors(runError).length === 0
    ? apiInlineMsg(runError, '백테스트 실행에 실패했습니다. 잠시 후 다시 시도해주세요.')
    : null

  return {
    meta,
    /** 입력·검증·제출과 진행 상태(form.isPending) */
    form,
    formRef,
    values,
    options,
    setType,
    reset,
    /** 종료일로 고를 수 있는 마지막 날 — 확정 일봉이 있는 마지막 뉴욕 날짜 */
    maxTo: usLastSettledDate(),
    /** 공포탐욕 조건이 있을 때 고를 수 있는 가장 이른 시작일 — 없으면 제한 없음 */
    dcaMinFrom: coverage.minFrom,
    /** 공포탐욕 조건을 넣었는데 저장된 지수 이력이 없다 — 폼이 안내를 보인다 */
    dcaFearGreedUnavailable: coverage.unavailable,
    result: mutation.data,
    /** 결과를 만든 입력 — 폼이 바뀌어도 결과 해석은 이 값 기준이다 */
    resultParams: mutation.variables,
    isResultStale,
    errorMessage,
  }
}

export type UseBacktestFormResult = ReturnType<typeof useBacktestForm>

// --- meta 기본값 파생 ---

function typeMetaOf(meta: MetaBundle, type: BacktestType) {
  return meta.strategyTypes.find((t) => t.code === type)
}

// 고르지 않은 적립 모드 — 스키마 검증·화면 선택 표시·요청이 같은 값을 쓴다
function defaultRecurringMode(meta: MetaBundle): VrRecurringMode {
  return typeMetaOf(meta, 'VR')?.fields?.recurringMode?.defaultValue ?? 'HOLD'
}

// 적립 모드의 VR 램프 "자동" 값 — 스키마의 램프 교차 검증과 입력 placeholder가 같은 값을 쓴다
function vrRampDefaultsOf(meta: MetaBundle, mode: VrRecurringMode) {
  return typeMetaOf(meta, 'VR')?.vrRampDefaults?.[mode] ?? null
}

// 운영 전략 등록과 같은 범위로 백테스트한다 — 선택지·기본값과 VR 램프 기본값표는 meta가 SSOT.
// 사용자가 고르지 않은 값(null)은 읽는 시점에 meta 기본값으로 파생한다(서버 상태를 폼 값에 미러링 금지)
export function resolveBacktestOptions(meta: MetaBundle, values: BacktestFormValues) {
  const typeMeta = typeMetaOf(meta, values.type)
  const settings = typeMeta?.fields
  const availableTickers = typeMeta?.availableTickers ?? []
  const divisionCountOptions = settings?.divisionCount?.allowedValues ?? typeMeta?.divisionCounts ?? []
  const vrRecurringMode: VrRecurringMode = values.vrRecurringMode ?? defaultRecurringMode(meta)
  return {
    settings,
    availableTickers,
    ticker: values.ticker ?? settings?.ticker?.defaultValue ?? availableTickers[0] ?? '',
    divisionCountOptions,
    divisionCount: values.divisionCount ?? settings?.divisionCount?.defaultValue ?? divisionCountOptions[0] ?? null,
    vrBandWidth: values.vrBandWidth ?? settings?.bandWidth?.defaultValue ?? null,
    vrIntervalWeeks: values.vrIntervalWeeks ?? settings?.intervalWeeks?.defaultValue ?? null,
    vrRecurringMode,
    rampDefaults: vrRampDefaultsOf(meta, vrRecurringMode),
    // 고르지 않았으면 서버가 cashFlowMode 생략 시 쓰는 기본값(meta)
    dcaCashFlowMode: (values.dcaCashFlowMode ?? meta.dcaCashFlowModeDefault) as DcaCashFlowMode,
  }
}

export type BacktestOptions = ReturnType<typeof resolveBacktestOptions>

// --- 요청 조립 ---

// 폼 값(+ meta로 채운 선택값) → 실행 입력. 비운 칸(null)은 생략해 서버 기본값을 쓴다
export function buildBacktestParams(values: BacktestFormValues, options: BacktestOptions): BacktestRunParams {
  return values.type === 'DCA' ? buildDcaParams(values, options) : buildSeedParams(values, options)
}

// 보유 수량이 있을 때만 시작 포지션을 보낸다 — 평단가만 있으면 스키마가 막는다
function startingPosition(values: BacktestFormValues) {
  const holdings = values.initialHoldings
  const hasHoldings = holdings != null && holdings > 0
  return {
    initialHoldings: hasHoldings ? holdings : undefined,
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
  const vrOnly = <T,>(value: T | null | undefined) => (isVr ? (value ?? undefined) : undefined)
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
    vrInitialGradient: vrOnly(ramp.initialGradient),
    vrGGraceWeeks: vrOnly(ramp.gGraceWeeks),
    vrGStepWeeks: vrOnly(ramp.gStepWeeks),
    vrGMax: vrOnly(ramp.gMax),
    vrInitialPoolLimitRate: vrOnly(ramp.initialPoolLimitRate),
    vrPGraceWeeks: vrOnly(ramp.pGraceWeeks),
    vrPStepWeeks: vrOnly(ramp.pStepWeeks),
    vrPoolLimitFloor: vrOnly(ramp.poolLimitFloor),
  }
}

// --- 공포탐욕 이력 ---

// 공포탐욕 조건은 저장된 지수 이력 시작일 이후로만 판정할 수 있다(decisions.md "DCA 백테스트" D9).
// 시작일 입력의 min과 이력이 없을 때의 안내에만 쓴다 — 이른 시작일 거부는 서버 400이 판정한다
function useDcaFearGreedCoverage(isDca: boolean, rules: DcaRuleFormValues[]) {
  const usesFearGreed = isDca && rules.some((r) => r.conditions.some((c) => c.indicator === 'FEAR_GREED'))
  const coverage = $api.useQuery('get', '/api/backtest/dca/coverage', {}, {
    enabled: usesFearGreed,
    select: (d) => d.fearGreedFrom ?? null,
  })
  return {
    minFrom: usesFearGreed ? (coverage.data ?? null) : null,
    // 조회는 성공했는데 이력이 없음 — 실패·조회 중과 구분해 안내한다
    unavailable: usesFearGreed && coverage.isSuccess && coverage.data == null,
  }
}
