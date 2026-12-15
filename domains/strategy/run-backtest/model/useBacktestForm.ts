'use client'

import { useState } from 'react'
import { apiInlineMsg } from '@shared/api/errors'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { useBacktestMutation } from '@domains/strategy/backtest/hooks/useBacktestMutation'
import { useDcaFearGreedStart } from '@domains/strategy/backtest/hooks/useDcaFearGreedStart'
import type { BacktestParams, BacktestRunParams, BacktestType, DcaBacktestParams, DcaCashFlowMode } from '@domains/strategy/backtest/model/types'
import { toDcaRuleRequest } from '@domains/strategy/create-strategy/model/buildDcaPayload'
import { MAX_DCA_RULES, type DcaRuleFormValues } from '@domains/strategy/create-strategy/model/dcaRuleSchema'
import { EMPTY_VR_RAMP } from '@domains/strategy/model/vrRamp'
import { vrRampInvalidReason } from '@domains/strategy/model/poolLimitRamp'
import type { CycleSeedType } from '@domains/strategy/model/types'
import type { VrRampValues, VrRecurringMode } from '@domains/strategy/model/vrRamp'

// 기본은 매수 회차마다 입금 — 적립식의 실제 모습(매번 새 돈을 넣는다)을 그대로 본다(decisions.md "DCA 백테스트" D1)
const DEFAULT_DCA_CASH_FLOW_MODE: DcaCashFlowMode = 'DEPOSIT_PER_ROUND'

// 운영 전략 등록과 같은 범위로 백테스트한다 — 분할 수·밴드 폭·주기·적립 모드의 선택지·기본값과 VR 램프 기본값표는 meta가 SSOT.
// 사용자가 고르지 않은 값은 state에 복사하지 않고(null) 읽는 시점에 meta 기본값으로 파생한다(서버 상태를 useState에 미러링 금지)
export function useBacktestForm() {
  const { meta } = useMeta()
  const mutation = useBacktestMutation()

  const [type, setTypeState] = useState<BacktestType>('INFINITE')
  const [tickerOverride, setTicker] = useState<string | null>(null)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [seed, setSeed] = useState<number | null>(null)
  const [avgPrice, setAvgPrice] = useState<number | null>(null)
  const [quantity, setQuantity] = useState<number | null>(null)
  const [divisionCountOverride, setDivisionCount] = useState<number | null>(null)
  const [cycleSeedType, setCycleSeedType] = useState<CycleSeedType>('MAX')
  const [bandWidthOverride, setVrBandWidth] = useState<number | null>(null)
  const [intervalWeeksOverride, setVrIntervalWeeks] = useState<number | null>(null)
  const [recurringModeOverride, setVrRecurringMode] = useState<VrRecurringMode | null>(null)
  const [vrRecurringAmountAbs, setVrRecurringAmountAbs] = useState<number | null>(null)
  const [vrInitialValue, setVrInitialValue] = useState<number | null>(null)
  const [vrRamp, setVrRamp] = useState<VrRampValues>(EMPTY_VR_RAMP)
  // DCA 규칙 — 규칙 편집 화면(DcaRuleEditor)이 zod로 검증한 값만 들어온다. 전략 전환에도 남겨 두고 초기화에서만 비운다
  const [dcaRules, setDcaRules] = useState<DcaRuleFormValues[]>([])
  const [dcaCashFlowMode, setDcaCashFlowMode] = useState<DcaCashFlowMode>(DEFAULT_DCA_CASH_FLOW_MODE)

  const typeMeta = meta.strategyTypes.find((t) => t.code === type)
  const settings = typeMeta?.fields
  const availableTickers = typeMeta?.availableTickers ?? []
  const ticker = tickerOverride ?? settings?.ticker?.defaultValue ?? availableTickers[0] ?? ''
  const divisionCountOptions = settings?.divisionCount?.allowedValues ?? typeMeta?.divisionCounts ?? []
  const divisionCount = divisionCountOverride ?? settings?.divisionCount?.defaultValue ?? divisionCountOptions[0] ?? null
  const vrBandWidth = bandWidthOverride ?? settings?.bandWidth?.defaultValue ?? null
  const vrIntervalWeeks = intervalWeeksOverride ?? settings?.intervalWeeks?.defaultValue ?? null
  const vrRecurringMode: VrRecurringMode = recurringModeOverride ?? settings?.recurringMode?.defaultValue ?? 'HOLD'
  const rampDefaults = typeMeta?.vrRampDefaults?.[vrRecurringMode]
  const isDca = type === 'DCA'
  // 공포탐욕 조건은 저장된 지수 이력 시작일 이후로만 판정할 수 있다(decisions.md "DCA 백테스트" D9)
  const usesFearGreed = isDca && dcaRules.some((r) => r.conditions.some((c) => c.indicator === 'FEAR_GREED'))
  const fearGreedStart = useDcaFearGreedStart(usesFearGreed)
  const dcaMinFrom = usesFearGreed ? (fearGreedStart.data ?? null) : null

  function addDcaRule(rule: DcaRuleFormValues) {
    setDcaRules((prev) => [...prev, rule])
  }

  function updateDcaRule(index: number, rule: DcaRuleFormValues) {
    setDcaRules((prev) => prev.map((r, i) => (i === index ? rule : r)))
  }

  function removeDcaRule(index: number) {
    setDcaRules((prev) => prev.filter((_, i) => i !== index))
  }

  function setVrRampField(field: keyof VrRampValues, value: number | null) {
    setVrRamp((prev) => ({ ...prev, [field]: value }))
  }

  function setType(next: BacktestType) {
    setTypeState(next)
    setTicker(null)
    setDivisionCount(null)
    setCycleSeedType('MAX')
    setVrBandWidth(null)
    setVrIntervalWeeks(null)
    setVrRecurringMode(null)
    setVrRecurringAmountAbs(null)
    setVrInitialValue(null)
    setVrRamp(EMPTY_VR_RAMP)
  }

  const vrRecurringAmount =
    vrRecurringMode === 'HOLD' ? 0 : vrRecurringMode === 'WITHDRAW' ? -(vrRecurringAmountAbs ?? 0) : (vrRecurringAmountAbs ?? 0)

  function getSubmitDisabledReason(): string | null {
    if (!ticker) return '종목을 선택하세요.'
    if (!from || !to) return '기간을 선택하세요.'
    if (from > to) return '시작일이 종료일보다 늦을 수 없습니다.'
    if (avgPrice != null && avgPrice < 0) return '평단가는 0 이상이어야 합니다.'
    if (quantity != null && quantity < 0) return '수량은 0 이상이어야 합니다.'
    const hasSeed = seed != null && seed > 0
    const hasHoldings = quantity != null && quantity > 0
    // DCA 회차마다 입금은 첫 매수 회차에 돈이 들어오므로 예수금·보유 없이 시작할 수 있다
    const needsStartingCapital = !isDca || dcaCashFlowMode === 'SEED_ONLY'
    if (needsStartingCapital && !hasSeed && !hasHoldings) return '예수금 또는 평단가·수량 중 하나는 입력하세요.'
    if (hasHoldings && (avgPrice == null || avgPrice <= 0)) return '수량을 입력했다면 평단가도 입력하세요.'
    if (avgPrice != null && avgPrice > 0 && !hasHoldings) return '평단가를 입력했다면 수량도 입력하세요.'
    if (isDca) return getDcaDisabledReason()
    if (type === 'INFINITE' && divisionCountOptions.length > 0 && divisionCount == null) {
      return '분할 수를 선택하세요.'
    }
    if (type === 'VR') {
      // VR 선택지(밴드 폭·주기·적립 모드)와 램프 기본값은 meta에서만 온다 — 없으면 고를 수 없으니 원인을 안내
      if (!settings?.bandWidth || !settings.intervalWeeks || !rampDefaults) {
        return 'VR 설정값을 불러오지 못했습니다. 새로고침 후 다시 시도해주세요.'
      }
      if (vrBandWidth == null || vrBandWidth <= 0) return 'VR 밴드 폭을 선택하세요.'
      if (vrIntervalWeeks == null || vrIntervalWeeks <= 0) return 'VR 리밸런싱 주기를 선택하세요.'
      // 초기 V는 선택 — 비우면 서버가 첫 거래일 종가×보유수량으로 산출한다(운영 등록과 같은 규칙)
      if (vrInitialValue != null && vrInitialValue < 0) return 'VR 초기 V값은 0 이상이어야 합니다.'
      if (vrRecurringMode !== 'HOLD' && !vrRecurringAmountAbs) return '적립금/인출금을 입력하세요.'
      // 서버 Integer 필드 — 소수 입력은 보존하고 여기서 차단(전략 등록 폼과 같은 방식)
      const integerRampFields = [vrRamp.initialGradient, vrRamp.gGraceWeeks, vrRamp.gStepWeeks, vrRamp.gMax, vrRamp.pGraceWeeks, vrRamp.pStepWeeks]
      if (integerRampFields.some((v) => v != null && !Number.isInteger(v))) return 'gradient와 주 단위 값은 정수로 입력하세요.'
      // 램프 검증 — 전략 등록(isInvalidVr)·서버 validateVrCommand와 같은 규칙
      const effectiveInitialGradient = vrRamp.initialGradient ?? rampDefaults.initialGradient
      const effectiveInitialPoolLimitRate = vrRamp.initialPoolLimitRate ?? rampDefaults.initialPoolLimitRate
      if (effectiveInitialPoolLimitRate > 1) return '초기 poolLimitRate는 100% 이하여야 합니다.'
      const rampReason = vrRampInvalidReason({
        gStepWeeks: vrRamp.gStepWeeks, gMax: vrRamp.gMax, pStepWeeks: vrRamp.pStepWeeks, poolLimitFloor: vrRamp.poolLimitFloor,
        initialGradient: effectiveInitialGradient, initialPoolLimitRate: effectiveInitialPoolLimitRate,
      })
      if (rampReason) return rampReason
    }
    return null
  }
  function getDcaDisabledReason(): string | null {
    if (dcaRules.length === 0) return '규칙을 추가하세요.'
    if (dcaRules.length > MAX_DCA_RULES) return `규칙은 최대 ${MAX_DCA_RULES}개입니다.`
    if (!usesFearGreed) return null
    if (fearGreedStart.isError) return '공포탐욕 데이터 범위를 불러오지 못했습니다. 새로고침 후 다시 시도해주세요.'
    if (fearGreedStart.isPending) return '공포탐욕 데이터 범위를 확인하고 있습니다.'
    if (dcaMinFrom == null) return '공포탐욕 이력이 없어 공포탐욕 조건을 쓸 수 없습니다.'
    if (from < dcaMinFrom) return `공포탐욕 조건이 있으면 시작일은 ${dcaMinFrom} 이후여야 합니다.`
    return null
  }
  const submitDisabledReason = getSubmitDisabledReason()

  function buildDcaParams(): DcaBacktestParams {
    const hasHoldings = quantity != null && quantity > 0
    return {
      type: 'DCA',
      // 폼 ticker는 meta 문자열이고 요청 스키마는 종목 enum이다 — 허용 종목은 서버가 판정한다
      ticker: ticker as DcaBacktestParams['ticker'],
      from,
      to,
      seed: seed ?? 0,
      initialHoldings: hasHoldings ? quantity : undefined,
      initialAvgPrice: hasHoldings ? (avgPrice ?? undefined) : undefined,
      cashFlowMode: dcaCashFlowMode,
      rules: dcaRules.map(toDcaRuleRequest),
    }
  }

  function buildRunParams(): BacktestRunParams {
    return isDca ? buildDcaParams() : buildParams()
  }

  function buildParams(): BacktestParams {
    const isVr = type === 'VR'
    const vrRampParam = (value: number | null) => (isVr ? (value ?? undefined) : undefined)
    return {
      type: type as BacktestParams['type'],
      ticker,
      from,
      to,
      seed: seed ?? 0,
      initialHoldings: quantity != null && quantity > 0 ? quantity : undefined,
      initialAvgPrice: quantity != null && quantity > 0 ? (avgPrice ?? undefined) : undefined,
      divisionCount: type === 'INFINITE' ? (divisionCount ?? undefined) : undefined,
      cycleSeedType: isVr ? undefined : cycleSeedType,
      vrBandWidth: isVr ? (vrBandWidth ?? undefined) : undefined,
      vrIntervalWeeks: isVr ? (vrIntervalWeeks ?? undefined) : undefined,
      vrRecurringAmount: isVr ? vrRecurringAmount : undefined,
      vrInitialValue: isVr ? (vrInitialValue ?? undefined) : undefined,
      // 램프 미입력(null)은 생략 — 서버가 운영 등록과 같은 recurringMode별 기본값으로 채운다
      vrInitialGradient: vrRampParam(vrRamp.initialGradient),
      vrGGraceWeeks: vrRampParam(vrRamp.gGraceWeeks),
      vrGStepWeeks: vrRampParam(vrRamp.gStepWeeks),
      vrGMax: vrRampParam(vrRamp.gMax),
      vrInitialPoolLimitRate: vrRampParam(vrRamp.initialPoolLimitRate),
      vrPGraceWeeks: vrRampParam(vrRamp.pGraceWeeks),
      vrPStepWeeks: vrRampParam(vrRamp.pStepWeeks),
      vrPoolLimitFloor: vrRampParam(vrRamp.poolLimitFloor),
    }
  }

  // 결과를 만든 입력과 현재 폼 입력이 다르면 결과가 낡았음을 표시한다 — 값이 바뀔 때마다 결과를 지우지 않고 비교만 한다
  const isResultStale = mutation.variables != null
    && JSON.stringify(mutation.variables) !== JSON.stringify(buildRunParams())

  function run() {
    if (submitDisabledReason) return
    mutation.mutate(buildRunParams())
  }

  function reset() {
    setType('INFINITE')
    setFrom('')
    setTo('')
    setSeed(null)
    setAvgPrice(null)
    setQuantity(null)
    setDcaRules([])
    setDcaCashFlowMode(DEFAULT_DCA_CASH_FLOW_MODE)
    mutation.reset()
  }

  return {
    meta,
    type,
    setType,
    ticker,
    setTicker,
    availableTickers,
    from,
    setFrom,
    to,
    setTo,
    seed,
    setSeed,
    avgPrice,
    setAvgPrice,
    quantity,
    setQuantity,
    divisionCount,
    setDivisionCount,
    divisionCountOptions,
    cycleSeedType,
    setCycleSeedType,
    vrSettings: settings,
    vrBandWidth,
    setVrBandWidth,
    vrIntervalWeeks,
    setVrIntervalWeeks,
    vrRecurringMode,
    setVrRecurringMode,
    vrRecurringAmountAbs,
    setVrRecurringAmountAbs,
    vrInitialValue,
    setVrInitialValue,
    vrRamp,
    setVrRampField,
    rampDefaults,
    dcaRules,
    addDcaRule,
    updateDcaRule,
    removeDcaRule,
    dcaCashFlowMode,
    setDcaCashFlowMode,
    /** 공포탐욕 조건이 있을 때 고를 수 있는 가장 이른 시작일 — 없으면 제한 없음 */
    dcaMinFrom,
    submitDisabledReason,
    run,
    reset,
    result: mutation.data,
    /** 결과를 만든 입력 — 폼이 바뀌어도 결과 해석은 이 값 기준이다 */
    resultParams: mutation.variables,
    isResultStale,
    isLoading: mutation.isPending,
    errorMessage: mutation.error ? apiInlineMsg(mutation.error, '백테스트 실행에 실패했습니다. 잠시 후 다시 시도해주세요.') : null,
  }
}

export type UseBacktestFormResult = ReturnType<typeof useBacktestForm>
