'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { isMockBroker } from '@shared/lib/api-schema'
import { serverErrorFieldNames, useAppForm } from '@shared/ui/form/useAppForm'
import { actionState } from '@domains/strategy/model/actionState'
import { useStrategyValidationQuery } from '@domains/strategy/hooks/useStrategyQueries'
import type { Strategy } from '@domains/strategy/model/types'
import type { VrRampDefaults } from '@domains/strategy/model/vrRamp'
import { useAccountPricesQuery } from '@domains/account/hooks/useAccountQueries'
import { type BrokerCode } from '@domains/account/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import {
  isInvalidBootstrap, isInvalidScheduledStart, isInvalidVr, isRuntimeValueInvalid, computeCannotSubmit, computeSubmitDisabled, computeVrAssets,
  type SeedCheck,
} from './strategyFormGuards'
import {
  deriveRuntimeFields, deriveSeedPreview, isBelowMinSeed, isInvalidSeed, resolveSubmitReason, sameSeedScope, usableStrategyTypes, type ValidationBody,
} from './strategyFormRuntime'
import type { UseStrategyFormReturn } from './strategyFormTypes'
import { useStrategySave } from './useStrategySave'
import { toStrategySubmission, type StrategySubmission, type SubmissionContext } from './strategySubmission'
import { toVrFields } from './vrFields'
import { createStrategyFormSchema, strategyFormDefaults, type StrategyFormValues } from './strategyFormSchema'

interface UseStrategyFormOptions {
  accountId: string
  broker?: BrokerCode
  initial?: Strategy
  onSuccess?: () => void
}

// 현재가 조회의 서버 상한(종목 수) — 넘으면 400
const MAX_PRICE_TICKERS = 10
// 오류가 칸 아래에 그려지는 입력 — 보유(등록만)·초기 V·램프(VR만). 간격·밴드는 칸 오류 자리가 없다
const HOLDINGS_KEYS = ['initialAvgPrice', 'initialHoldings']
const VR_INLINE_ERROR_KEYS = [
  'initialVrValue', 'recurringAmount', 'initialGradient', 'gGraceWeeks', 'gStepWeeks', 'gMax',
  'initialPoolLimitRate', 'pGraceWeeks', 'pStepWeeks', 'poolLimitFloor',
]
// 무한매수·프라이버시의 재투자 비율 칸 — 등록·수정 모두 있다
const CYCLE_INLINE_ERROR_KEYS = ['cycleReinvestPercent']

// 초기 로딩 완료 후엔 true로 고정 — 타입 전환 시 재스켈레톤 방지
function useInitializing(loadingBase: boolean) {
  const [initialized, setInitialized] = useState(false)
  if (!loadingBase && !initialized) setInitialized(true)
  return !initialized && loadingBase
}

// 실제 쿼리 실패만 알린다 — 값이 null인지로 판정하면 현재가 조회가 아직 진행 중인 경우까지 실패로 오탐한다.
// 모의계좌는 실제 시세 조회 대상이 아니라 제외한다
function useLoadFailToast(isMock: boolean, pricesError: boolean) {
  useEffect(() => {
    if (isMock) return
    if (pricesError) toast.error('현재가 조회에 실패했습니다', { id: 'strategy-form-load-fail' })
  }, [isMock, pricesError])
}

export function useStrategyForm({ accountId, broker, initial, onSuccess }: UseStrategyFormOptions): UseStrategyFormReturn {
  const isMock = isMockBroker(broker)
  const { meta, findStrategyType } = useMeta()
  const enabledStrategyTypes = usableStrategyTypes(meta, broker)
  // 유형별 운영 설정(enabled·fields) — 메타가 SSOT
  const settingsOf = (code: string) => meta.strategyTypes.find((t) => t.code === code)
  const runtimeOf = (code: string) => deriveRuntimeFields(
    initial, settingsOf(code),
    (ticker) => meta.tickers.some((t) => t.code === ticker),
    (findStrategyType(code)?.divisionCounts.length ?? 0) > 0,
  )
  // 목록 첫 항목(P전략) 대신 무한매수법이 기본 — P전략이 기본이면 매매표가 없는 날 폼을 열자마자 등록 불가 안내부터 보인다
  const defaultType = initial?.type
    ?? (enabledStrategyTypes.includes('INFINITE') ? 'INFINITE' : enabledStrategyTypes[0])
    ?? ''

  // gMax 교차검증의 초기 gradient 대체값 — 메타 VR 유형의 램프표(없으면 교차검증을 건너뛴다)
  const vrRampTable = findStrategyType('VR')?.vrRampDefaults ?? undefined
  const schema = useMemo(() => createStrategyFormSchema(vrRampTable), [vrRampTable])

  // 등록은 예수금·보유 수량·적립 금액을 입력하거나 제출하기 전까지 입력값 경고를 보이지 않는다(차단은 그대로). 수정은 바로 보인다
  const [touched, setTouched] = useState(false)
  const revealed = !!initial || touched
  const [resolverValidationReason, setResolverValidationReason] = useState<string | null>(null)

  const mutation = useStrategySave(accountId, initial)

  // 마지막으로 본 사이클 설정(자동 시작·재투자 비율) — VR·DCA 가지에는 칸이 없어, 무한매수류로 돌아올 때 되살린다(옛 폼은 이 값을 계속 들고 있었다)
  const lastCycleSettings = useRef<{ cycleAutoStart: boolean; cycleReinvestPercent: number | null } | null>(null)

  // 막힌 제출은 사유로 포커스를 옮긴다 — 사유는 렌더 뒤에 생길 수 있어 다음 프레임에 찾는다. 접힌 고급 설정 안의 칸이면 펼친다
  const formRef = useRef<HTMLFormElement | null>(null)
  const focusReason = () => requestAnimationFrame(() => {
    const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-submit-reason]')
    const details = target?.closest('details')
    if (details) details.open = true
    target?.focus()
  })

  const form = useAppForm({
    schema,
    defaultValues: strategyFormDefaults(initial, defaultType, settingsOf(defaultType), runtimeOf(defaultType).defaultTicker),
    mutation,
    // 검증 바디와 같은 함수 — ctx는 아래에서 지금 유형으로 만든다(제출 시점에 읽는다)
    toPayload: (values) => toStrategySubmission(values, ctx),
    onDone: onSuccess,
    onInvalid: (invalid) => {
      // 오류가 전부 칸 아래에 그려지면 하단 일반 문구는 중복이다 — 그려질 칸이 없는 오류가 있을 때만 남긴다. DCA는 칸·규칙 목록이 그린다
      const drawn = (key: string) => isDca || (!initial && HOLDINGS_KEYS.includes(key)) || (isVr && VR_INLINE_ERROR_KEYS.includes(key))
        || (!isVr && CYCLE_INLINE_ERROR_KEYS.includes(key))
      if (!Object.keys(invalid).every(drawn)) setResolverValidationReason('입력값을 다시 확인하세요.')
      focusReason()
    },
  })
  const { watch, clearErrors } = form

  useEffect(() => {
    const subscription = watch((v, { name }) => {
      setResolverValidationReason(null)
      // 입력 이벤트만 센다(유형 전환 reset은 name이 없다). 거치 선택이 금액을 0으로 되돌리는 호출은 입력이 아니다
      if (name === 'initialDeposit' || name === 'initialHoldings'
        || (name === 'recurringAmount' && v.type === 'VR' && v.recurringMode !== 'HOLD')) setTouched(true)
    })
    return () => subscription.unsubscribe()
  }, [watch])

  const values = watch()
  const { type } = values
  const isVr = type === 'VR'
  const isDca = type === 'DCA'
  // 지원 종류·보유·종료 사이클·보관 판정은 서버가 한다
  const canEditSeed = !!initial && actionState(initial, 'EDIT_SEED').kind === 'allowed'

  const typeMeta = findStrategyType(type)
  const runtimeStrategy = settingsOf(type)
  const {
    availableTickers, defaultTicker, divisionCountSettings, usesDivisionCount, tickerCustomizable, vrSettings,
  } = runtimeOf(type)
  // 선택 가능한 종목의 현재가만 조회한다(종목 카드 표시용, basePrice 계산엔 미사용)
  // ponytail: 한 유형의 허용 종목이 상한을 넘으면 뒤 종목은 가격 없이 보인다 — 그때 나눠 조회
  const { data: pricesData, isError: pricesError } = useAccountPricesQuery(accountId, availableTickers.slice(0, MAX_PRICE_TICKERS))
  const prices = pricesData ?? null
  const requiresPrivacyBase = typeMeta?.requiresPrivacyBase ?? false
  const recurringMode = values.type === 'VR' ? values.recurringMode : 'HOLD'
  const rampDefaults: VrRampDefaults | null = typeMeta?.vrRampDefaults?.[recurringMode] ?? null

  const ctx: SubmissionContext = {
    initial, canEditSeed, usesDivisionCount, divisionCountSettings, runtimeStrategy, rampDefaults, tickerCustomizable, defaultTicker,
  }
  // DCA 규칙은 편집 화면이 검증한 값만 목록에 들어가 보통 만들어지지만, 못 만들면 검증하지 않는다
  let submission: StrategySubmission | null
  try {
    submission = toStrategySubmission(values, ctx)
  } catch {
    submission = null
  }

  // 서버 검증 — 바디는 제출 바디 그대로. DCA 수정(규칙 재설정)은 검증하지 않는다
  const dcaRuleCount = values.type === 'DCA' ? values.rules.length : 0
  const validation = useStrategyValidationQuery<ValidationBody>(
    initial ? { kind: 'update', strategyId: initial.id } : { kind: 'create', accountId },
    submission && submission.kind !== 'dca-config' ? submission.body : null,
    isDca
      ? initial
        ? { enabled: false }
        // 디바운스된 바디로 판정 — 첫 규칙을 추가한 직후 규칙 없는 이전 바디를 보내지 않게
        : { enabled: (body) => !!body?.ticker && !!body.dca?.rules.length, keepWhile: (a, b) => a?.type === b?.type && a?.ticker === b?.ticker }
      : { enabled: !!type && !!values.ticker, keepWhile: sameSeedScope },
  )
  const derived = validation.data?.derived
  const { basePrice, minSeed, seedUnavailableReason, availableCash } = deriveSeedPreview(isVr, derived)

  const seedUsd = values.initialDeposit ?? null
  const avgPrice = values.initialAvgPrice ?? null
  const quantity = values.initialHoldings ?? null
  const belowMinSeed = isBelowMinSeed({ seedUsd, minSeed, avgPrice, quantity })
  const invalidSeed = isInvalidSeed({ seedUsd, avgPrice, quantity })
  const loadingBase = !isVr && !isDca && validation.isLoading
  const initializing = useInitializing(loadingBase)
  useLoadFailToast(isMock, pricesError)

  // 제출 400(칸에 붙은 type 'server'와 버튼 위 root.server)은 새 검증 결과가 도착할 때(입력이 바뀐 뒤) 지운다 — 결과가 이미 있는 채 난 400은 그대로 보인다.
  // 결과가 "있는 동안" 지우면 제출 전에 이미 결과가 있어 문장이 한 번도 보이지 않는다. zod 오류는 건드리지 않는다
  const currentValidation = validation.current
  const { errors: formErrors } = form.formState
  useEffect(() => {
    if (!currentValidation) return
    const names = serverErrorFieldNames(formErrors)
    if (formErrors.root?.server) names.push('root.server')
    if (names.length) clearErrors(names as never)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 도착 시점의 오류만 본다(formErrors를 deps에 넣으면 400 직후 바로 지운다)
  }, [currentValidation, clearErrors])

  // 서버가 검증하지 않는 PRIVACY 최소 시드·NO_PRIVACY_BASE는 서버 파생값이 있어야 판정한다. 수정은 시드를 실제로 바꿀 때만 판정한다 —
  // 자동 시작 등 다른 설정만 바꾸는 저장을 검증 실패·기준표 없음으로 막지 않게(서버는 시드 수정(보유 0)일 때만 값을 준다)
  // 서버가 지금 입력을 거절했으면 그 사유가 막는다(거절 응답은 파생값이 비어 있을 수 있다 — 해석 실패·400)
  const judgesSeed = !initial || (canEditSeed && seedUsd !== (initial.initialDeposit ?? null))
  const seedCheck: SeedCheck = isDca || !judgesSeed || !requiresPrivacyBase || minSeed !== null || seedUnavailableReason !== null
    || (validation.current?.fieldErrors.length ?? 0) > 0
    ? 'ok'
    : validation.isError || validation.data ? 'failed' : 'loading'

  const vrFields = toVrFields(values)
  const { bandWidth, intervalWeeks } = vrFields
  const vrAssets = computeVrAssets({ vrFields, seedUsd, recurringMode })
  const runtimeConfigUnavailable = !initial && enabledStrategyTypes.length === 0
  const invalidScheduledStart = isInvalidScheduledStart({ initial, scheduledStartDate: values.scheduledStartDate ?? null })
  const runtimeValueInvalid = isRuntimeValueInvalid({
    initial, runtimeStrategy, ticker: values.ticker, divisionCountSettings,
    divisionCount: values.type === 'INFINITE' || values.type === 'PRIVACY' ? values.divisionCount : 1,
    isVr, bandWidth, intervalWeeks, recurringMode,
  })
  // DCA는 가드(시드·VR·허용값) 대상이 아니다 — 형식은 zod, 거절은 서버 검증
  const cannotSubmit = !isDca && computeCannotSubmit({
    initial, canEditSeed, runtimeConfigUnavailable,
    isRuntimeValueInvalid: runtimeValueInvalid,
    isInvalidBootstrap: isInvalidBootstrap({ initial, avgPrice, quantity }),
    isInvalidScheduledStart: invalidScheduledStart,
    isInvalidVr: isInvalidVr({ isVr, vrFields, recurringMode, vrAssets, rampDefaults }),
    isBelowMinSeed: belowMinSeed, isVr, isInvalidSeed: invalidSeed, seedCheck,
  })

  const guardInput = {
    initial, canEditSeed, runtimeConfigUnavailable,
    isInvalidScheduledStart: invalidScheduledStart,
    isVr, vrFields, recurringMode, vrAssets, rampDefaults,
    isRuntimeValueInvalid: runtimeValueInvalid,
    seedUnavailableReason: judgesSeed ? seedUnavailableReason : null, isBelowMinSeed: belowMinSeed, minSeed, isInvalidSeed: invalidSeed, seedCheck,
  }
  const preSubmitDisabled = isDca ? null : computeSubmitDisabled(guardInput)

  const untouchedLocal = revealed || isDca ? null : computeSubmitDisabled({ ...guardInput, revealInputReasons: false })
  const { submitDisabled, shownDisabled } = resolveSubmitReason({
    revealed, isDca, isVr, isEdit: !!initial, dcaRuleCount,
    fieldErrors: validation.current?.fieldErrors, preSubmitDisabled, untouchedLocal,
  })
  const submitDisabledReason = shownDisabled?.message ?? resolverValidationReason
  // 특정 입력칸의 사유면 그 칸 아래에 표시한다(하단은 여러 칸에 걸친 사유·resolver 사유만)
  const submitDisabledField = shownDisabled?.field ?? null
  // 사유가 있으면 막는다 — NO_PRIVACY_BASE처럼 cannotSubmit이 보지 않는 사유도 있다(서버도 거절하지 않는다, Q-35)
  const blocked = cannotSubmit || submitDisabled !== null

  // 제출 버튼은 진행 중·잠금일 때만 비활성 — 막힌 제출은 사유를 남기고 그 사유로 포커스를 옮긴다
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    formRef.current = e.currentTarget ?? null
    if (!isDca) setTouched(true)
    if (blocked) {
      e.preventDefault()
      // DCA는 칸 형식 오류도 함께 보인다(옛 DCA 폼은 zod를 먼저 돌렸다)
      if (isDca) await form.trigger()
      // 사유 문장 없이 막는 조합(비VR 허용값 밖 등)도 무엇이 문제인지 남긴다
      else if (!submitDisabled) setResolverValidationReason('입력값을 다시 확인하세요.')
      focusReason()
      return
    }
    await form.submit(e)
  }

  // 유형을 바꾸면 그 유형 가지의 기본값으로 다시 채운다(종목·분할 수·VR 값·DCA 규칙·예수금은 버린다).
  // 옛 전환처럼 보유·시작예정일·사이클 설정(그 가지에 칸이 있을 때)은 남긴다
  function setType(t: string) {
    if (t === type) return
    const current = form.getValues()
    if (current.type === 'INFINITE' || current.type === 'PRIVACY') {
      lastCycleSettings.current = { cycleAutoStart: current.cycleAutoStart, cycleReinvestPercent: current.cycleReinvestPercent }
    }
    const next = strategyFormDefaults(undefined, t, settingsOf(t), runtimeOf(t).defaultTicker)
    const keepsCycle = (next.type === 'INFINITE' || next.type === 'PRIVACY') && lastCycleSettings.current
    // reset이 오류를 지운다 — 남는 보유 칸에 뜬 오류가 있었으면 다시 검사해 되살린다(없던 오류를 제출 전에 새로 띄우지 않는다)
    const hadHoldingsError = !!(form.getFieldState('initialHoldings').error || form.getFieldState('initialAvgPrice').error)
    const { initialHoldings, initialAvgPrice } = current
    form.reset({
      ...next,
      initialHoldings, initialAvgPrice,
      scheduledStartDate: current.scheduledStartDate ?? next.scheduledStartDate,
      ...(keepsCycle ? lastCycleSettings.current : {}),
    } as StrategyFormValues)
    if (hadHoldingsError) void form.trigger(['initialHoldings', 'initialAvgPrice'])
    // 전환 뒤에도 남는 입력은 보유 수량뿐이다(예수금·적립 금액은 0으로 돌아간다) — 남아 있으면 경고를 계속 보인다
    setTouched((initialHoldings ?? 0) > 0)
  }

  return {
    form, submission, onSubmit: (e) => { void onSubmit(e) }, setType,
    usesDivisionCount, canEditSeed,
    availableTickers, defaultTicker, basePrice, prices,
    availableCash, hasValidationDerived: !!derived, minSeed, isBelowMinSeed: revealed && belowMinSeed,
    isMock,
    divisionCountSettings, tickerCustomizable,
    enabledStrategyTypes, runtimeConfigUnavailable,
    vrRampDefaults: rampDefaults,
    vrSettings,
    initializing,
    cannotSubmit,
    submitDisabledReason,
    submitDisabledField,
    seedCheck,
    retryValidation: () => { void validation.refetch() },
    warnings: validation.current?.warnings ?? [],
    validationUnavailable: validation.isError && seedCheck !== 'failed',
  }
}
