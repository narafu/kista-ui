'use client'

import type { ReactNode } from 'react'
import { FormProvider, useFormContext } from 'react-hook-form'
import { FormActions } from '@shared/ui/FormActions'
import { useFieldRef } from '@shared/ui/form/useFieldRef'
import { Button } from '@/components/ui/button'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { StrategyValidationWarnings, cashWarningOf, withoutCashWarning } from '@domains/strategy/ui/StrategyValidationWarnings'
import { type Strategy } from '@domains/strategy/model/types'
import type { BrokerCode } from '@domains/account/model/types'
import { useStrategyForm } from './model/useStrategyForm'
import type { StrategyReasonField, UseStrategyFormReturn } from './model/strategyFormTypes'
import type { StrategyFormValues } from './model/strategyFormSchema'
import type { VrFields } from './model/vrFields'
import { StrategyTypeSection } from './sections/StrategyTypeSection'
import { StrategyTickerSection } from './sections/StrategyTickerSection'
import { SeedInputSection } from './sections/SeedInputSection'
import { ReadOnlySeedSection } from './sections/ReadOnlySeedSection'
import { CycleSeedSection } from './sections/CycleSeedSection'
import { DivisionCountSection } from './sections/DivisionCountSection'
import { VrSettingsSection } from './sections/VrSettingsSection'
import { InitialHoldingsSection } from './sections/InitialHoldingsSection'
import { ScheduledStartSection } from './sections/ScheduledStartSection'
import { DcaSection } from './sections/DcaSection'
import { StrategyFormSkeleton } from './StrategyFormSkeleton'

interface Props {
  accountId: string
  broker?: BrokerCode
  initial?: Strategy
  onSuccess?: () => void
  onCancel?: () => void
}

type Model = UseStrategyFormReturn

// VR 폼 이름(요청 바디) ↔ 입력 컴포넌트 이름(VrFields). 초기 V만 이름이 다르다
const vrName = (field: keyof VrFields) => (field === 'initialValue' ? 'initialVrValue' : field === 'avgPrice' ? 'initialAvgPrice' : field === 'quantity' ? 'initialHoldings' : field)

function SeedSection({ model, initial }: { model: Model; initial?: Strategy }) {
  const { watch, setValue } = useFormContext<StrategyFormValues>()
  if (initial && !model.canEditSeed) {
    return <ReadOnlySeedSection type={initial.type} initialDeposit={initial.initialDeposit} />
  }
  return (
    <SeedInputSection
      hint={initial ? '첫 매매 전이라 예수금 수정이 가능합니다' : undefined}
      seedUsdInput={watch('initialDeposit') ?? null}
      setSeedUsdInput={(v) => setValue('initialDeposit', v)}
      availableCash={model.availableCash}
      minSeed={model.minSeed}
      isBelowMinSeed={model.isBelowMinSeed}
      cashWarning={cashWarningOf(model.warnings)}
      loading={model.form.isPending}
      mockBadgeLabel={model.isMock ? '모의계좌' : undefined}
    />
  )
}

function InfiniteSettings({ model, reinvestPercentError }: { model: Model; reinvestPercentError?: string }) {
  const type = useFormContext<StrategyFormValues>().watch('type')
  if (type !== 'INFINITE' && type !== 'PRIVACY') return null
  return <InfiniteBranch model={model} reinvestPercentError={reinvestPercentError} />
}

// 무한매수·프라이버시 가지 — 비율 칸을 useController로 마운트해 서버 400의 칸 오류·포커스를 받는다(VrBranch와 같은 방식)
function InfiniteBranch({ model, reinvestPercentError }: { model: Model; reinvestPercentError?: string }) {
  const { control, watch, setValue, getFieldState, trigger, formState: { errors } } = useFormContext<StrategyFormValues>()
  const cycleReinvestPercentRef = useFieldRef(control, 'cycleReinvestPercent')
  const values = watch()
  if (values.type !== 'INFINITE' && values.type !== 'PRIVACY') return null
  // 칸 검증(zod·서버 400)이 먼저, 없으면 서버 사전 검증 사유
  const cycleReinvestPercentError = (errors as Partial<Record<string, { message?: string }>>).cycleReinvestPercent?.message ?? reinvestPercentError
  return (
    <CycleSeedSection
      cycleAutoStart={values.cycleAutoStart}
      setCycleAutoStart={(v) => setValue('cycleAutoStart', v)}
      cycleReinvestPercent={values.cycleReinvestPercent}
      setCycleReinvestPercent={(r) => {
        setValue('cycleReinvestPercent', r)
        // 이미 뜬 칸 오류만 다시 검사한다(제출 전에 새로 띄우지 않는다)
        if (getFieldState('cycleReinvestPercent').error) void trigger('cycleReinvestPercent')
      }}
      cycleReinvestPercentError={cycleReinvestPercentError}
      cycleReinvestPercentRef={cycleReinvestPercentRef}
      loading={model.form.isPending}
    />
  )
}

function VrSection({ model, recurringError }: { model: Model; recurringError?: string }) {
  const values = useFormContext<StrategyFormValues>().watch()
  if (values.type !== 'VR') return null
  return <VrBranch model={model} values={values} recurringError={recurringError} />
}

// VR 가지 — 숫자 칸(초기 V·적립금·램프 8칸)을 칸별 useController로 마운트한다(훅은 반복문 안에서 못 부르니 명시 호출)
function VrBranch({ model, values, recurringError }: { model: Model; values: Extract<StrategyFormValues, { type: 'VR' }>; recurringError?: string }) {
  const { control, setValue, getFieldState, trigger, formState: { errors } } = useFormContext<StrategyFormValues>()
  const inputRefs = {
    initialValue: useFieldRef(control, 'initialVrValue'), recurringAmount: useFieldRef(control, 'recurringAmount'),
    initialGradient: useFieldRef(control, 'initialGradient'), gGraceWeeks: useFieldRef(control, 'gGraceWeeks'),
    gStepWeeks: useFieldRef(control, 'gStepWeeks'), gMax: useFieldRef(control, 'gMax'),
    initialPoolLimitRate: useFieldRef(control, 'initialPoolLimitRate'), pGraceWeeks: useFieldRef(control, 'pGraceWeeks'),
    pStepWeeks: useFieldRef(control, 'pStepWeeks'), poolLimitFloor: useFieldRef(control, 'poolLimitFloor'),
  }
  const fields: VrFields = {
    avgPrice: values.initialAvgPrice ?? null, quantity: values.initialHoldings ?? null,
    intervalWeeks: values.intervalWeeks ?? null, bandWidth: values.bandWidth ?? null,
    recurringAmount: values.recurringAmount ?? null, initialValue: values.initialVrValue ?? null,
    initialGradient: values.initialGradient ?? null, gGraceWeeks: values.gGraceWeeks ?? null,
    gStepWeeks: values.gStepWeeks ?? null, gMax: values.gMax ?? null,
    initialPoolLimitRate: values.initialPoolLimitRate ?? null, pGraceWeeks: values.pGraceWeeks ?? null,
    pStepWeeks: values.pStepWeeks ?? null, poolLimitFloor: values.poolLimitFloor ?? null,
  }
  const fieldErrors = errors as Partial<Record<string, { message?: string }>>
  const vrErrors = Object.fromEntries((Object.keys(fields) as (keyof VrFields)[]).map((key) => [key, fieldErrors[vrName(key)]?.message]))
  return (
    <VrSettingsSection
      fields={fields}
      setField={(field, value) => {
        const name = vrName(field) as Parameters<typeof getFieldState>[0]
        // 적립 금액은 절댓값 — 부호는 적립 방향이 정한다
        setValue(name, field === 'recurringAmount' && value !== null ? Math.abs(value) : value)
        // 이미 뜬 칸 오류만 다시 검사한다(제출 전에 새로 띄우지 않는다)
        if (getFieldState(name).error) void trigger(name)
      }}
      recurringMode={values.recurringMode}
      setRecurringMode={(mode) => {
        setValue('recurringMode', mode)
        if (mode === 'HOLD') setValue('recurringAmount', 0)
      }}
      loading={model.form.isPending}
      vrRampDefaults={model.vrRampDefaults}
      settings={model.vrSettings}
      recurringError={recurringError}
      errors={vrErrors}
      inputRefs={inputRefs}
    />
  )
}

// 막힌 제출 사유(칸에 붙지 않는 것)·경고·버튼 — 모든 유형 공통
// seedInputShown: 예수금 입력 칸이 있으면 가용 예수금 초과 경고는 그 칸 아래에 있다
function Footer({ model, onCancel, initial, seedInputShown }: { model: Model; onCancel?: () => void; initial?: Strategy; seedInputShown: boolean }) {
  return (
    <>
      <div aria-live="polite">
        {model.submitDisabledReason && !model.submitDisabledField && (
          <div className="flex items-center gap-3 py-3">
            <p data-submit-reason tabIndex={-1} className="text-sm font-semibold text-warn">
              {model.submitDisabledReason}
            </p>
            {model.seedCheck === 'failed' && (
              <Button type="button" variant="outline" size="sm" onClick={model.retryValidation}>다시 시도</Button>
            )}
          </div>
        )}
      </div>
      <StrategyValidationWarnings warnings={seedInputShown ? withoutCashWarning(model.warnings) : model.warnings} unavailable={model.validationUnavailable} />
      {/* 제출 400 중 칸에 붙지 않는 문장(root.server)은 FormActions가 버튼 위에 그린다 */}
      <FormActions sticky="page"
        form={model.form}
        onCancel={onCancel}
        locked={model.runtimeConfigUnavailable}
        label={initial ? '저장' : '등록'}
        className="mt-3"
      />
    </>
  )
}

export function StrategyForm({ accountId, broker, initial, onSuccess, onCancel }: Props) {
  const { meta } = useMeta()
  const model = useStrategyForm({ accountId, broker, initial, onSuccess })
  const { form } = model
  const type = form.watch('type')
  const enabledTypeSet = new Set(model.enabledStrategyTypes)
  const strategyTypes = initial
    ? meta.strategyTypes
    : meta.strategyTypes.filter(({ code }) => enabledTypeSet.has(code))

  if (model.initializing) {
    return <StrategyFormSkeleton hasCancel={!!onCancel} />
  }

  // 저장 중 유형을 바꾸면 성공 처리 전에 폼 값이 갈린다 — 진행 중에는 유형 선택을 잠근다
  const typeSection: ReactNode = (
    <fieldset disabled={form.isPending} className="min-w-0">
      <StrategyTypeSection
        initial={initial}
        type={type}
        setType={model.setType}
        loading={form.isPending}
        strategyTypes={strategyTypes}
      />
    </fieldset>
  )
  // SeedSection·DcaSection이 예수금 입력 칸을 그리는 조건과 같다
  const seedInputShown = !initial || (type !== 'DCA' && model.canEditSeed)
  const footer = <Footer model={model} onCancel={onCancel} initial={initial} seedInputShown={seedInputShown} />
  const fieldError = (f: StrategyReasonField) => (model.submitDisabledField === f ? model.submitDisabledReason ?? undefined : undefined)

  return (
    <FormProvider {...form}>
      {type === 'DCA' ? (
        // DCA 규칙 편집은 화면 전체를 바꾼다(유형 선택·제출 버튼 없음) — 섹션이 목록/편집 화면 전환을 갖는다
        <DcaSection accountId={accountId} model={model} initial={initial} header={typeSection} footer={footer} />
      ) : (
        <>
          {typeSection}
          <form onSubmit={model.onSubmit}>
            <DivisionCountSection
              visible={model.usesDivisionCount}
              divisionCount={form.watch('divisionCount') ?? 1}
              setDivisionCount={(n) => form.setValue('divisionCount', n)}
              loading={form.isPending}
              isEdit={!!initial}
              options={model.divisionCountSettings?.allowedValues ?? (initial?.divisionCount ? [initial.divisionCount] : [])}
              customizable={model.divisionCountSettings?.customizable ?? false}
            />

            <StrategyTickerSection
              initial={initial}
              ticker={form.watch('ticker')}
              availableTickers={model.availableTickers}
              prices={model.prices}
              basePrice={model.basePrice}
              loading={form.isPending}
              onTickerChange={(code) => form.setValue('ticker', code)}
              customizable={model.tickerCustomizable}
              error={fieldError('ticker')}
            />

            {!initial && <InitialHoldingsSection loading={form.isPending} error={form.formState.errors.initialAvgPrice || form.formState.errors.initialHoldings ? undefined : fieldError('holdings')} />}
            {!initial && <ScheduledStartSection loading={form.isPending} error={fieldError('scheduledStart')} />}

            <VrSection model={model} recurringError={fieldError('recurring')} />

            <SeedSection model={model} initial={initial} />

            <InfiniteSettings model={model} reinvestPercentError={fieldError('reinvestPercent')} />

            {footer}
          </form>
        </>
      )}
    </FormProvider>
  )
}
