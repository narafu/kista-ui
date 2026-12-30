'use client'

import { type UseFormReturn } from 'react-hook-form'
import { Label } from '@/components/ui/label'
import { useFieldRef } from '@shared/ui/form/useFieldRef'
import { AmountInput } from '@shared/ui/AmountInput'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { RecurringModeField, VrRampFields } from '@domains/strategy/ui/VrFieldControls'
import { type VrRampValues, type VrRecurringMode } from '@domains/strategy/model/vrRamp'
import type { ReconfigureVrFormValues } from './model/reconfigureVrFormSchema'
import type { ReconfigureVrStrategy } from './model/reconfigureVrStrategy'

interface SectionProps {
  form: UseFormReturn<ReconfigureVrFormValues>
  vr: ReconfigureVrStrategy['vr']
  disabled: boolean
}

const toUndef = (v: number | null) => v ?? undefined

// 칸 오류 — id는 입력의 errorId(aria-invalid·설명 연결, 막힌 제출의 포커스 대상), node는 칸 아래 문구
function fieldError(form: SectionProps['form'], name: keyof ReconfigureVrFormValues) {
  const message = form.formState.errors[name]?.message
  const id = message ? `${name}-error` : undefined
  return { id, node: message && <p id={id} role="alert" className="text-sm text-status-error">{message}</p> }
}

// 기존 전략 재설정은 런타임 허용 목록(신규 생성 제약)을 적용하지 않는다 — setting을 생략하면 전부 잠기므로 모두 허용으로 넘긴다
const ALL_RECURRING_MODES = { customizable: true, allowedValues: ['DEPOSIT', 'HOLD', 'WITHDRAW'] }

export function initialRecurringMode(recurringAmount: number): VrRecurringMode {
  if (recurringAmount > 0) return 'DEPOSIT'
  return recurringAmount < 0 ? 'WITHDRAW' : 'HOLD'
}

export function ParamsSection({ form, vr, disabled }: SectionProps) {
  const { labelOf } = useMeta()
  const recurringMode = form.watch('recurringMode') ?? initialRecurringMode(vr.recurringAmount)
  const bandWidthError = fieldError(form, 'bandWidth')
  const intervalWeeksError = fieldError(form, 'intervalWeeks')
  const recurringError = fieldError(form, 'recurringAmount')
  const bandWidthRef = useFieldRef(form.control, 'bandWidth')
  const intervalWeeksRef = useFieldRef(form.control, 'intervalWeeks')
  const recurringRef = useFieldRef(form.control, 'recurringAmount')

  // 폼 값은 부호 있는 금액, 입력칸은 크기만 다룬다 — 부호는 mode가 결정. 비운 칸(null)은 제출 시 0
  function signed(mode: VrRecurringMode, magnitude: number | null) {
    if (magnitude === null || magnitude === 0) return magnitude
    return mode === 'WITHDRAW' ? -Math.abs(magnitude) : mode === 'DEPOSIT' ? Math.abs(magnitude) : 0
  }

  function handleRecurringModeChange(mode: VrRecurringMode) {
    form.setValue('recurringMode', mode)
    // 거치에서 적립으로 막 바꾼 순간(금액 0)엔 오류를 띄우지 않는다 — 이미 떠 있는 오류만 새 모드로 다시 검사
    form.setValue('recurringAmount', signed(mode, mode === 'HOLD' ? 0 : form.getValues('recurringAmount') ?? null), {
      shouldValidate: Boolean(form.formState.errors.recurringAmount),
    })
  }

  return (
      <section className="space-y-4">
        <SectionTitle>파라미터</SectionTitle>
        <div className="space-y-2">
          <Label htmlFor="bandWidth">밴드 폭</Label>
          <AmountInput id="bandWidth" unit="%" disabled={disabled} value={form.watch('bandWidth') ?? null} errorId={bandWidthError.id} ref={bandWidthRef}
            onChange={(v) => form.setValue('bandWidth', toUndef(v), { shouldValidate: true })} />
          {bandWidthError.node}
        </div>
        <div className="space-y-2">
          <Label htmlFor="intervalWeeks">리밸런싱 주기</Label>
          <AmountInput id="intervalWeeks" maxDecimals={0} unit="주" disabled={disabled} value={form.watch('intervalWeeks') ?? null} errorId={intervalWeeksError.id} ref={intervalWeeksRef}
            onChange={(v) => form.setValue('intervalWeeks', toUndef(v), { shouldValidate: true })} />
          {intervalWeeksError.node}
        </div>
        <RecurringModeField
          mode={recurringMode}
          setMode={handleRecurringModeChange}
          modeLabel={(m) => labelOf('recurringModes', m)}
          amount={form.watch('recurringAmount') ?? null}
          setAmount={(v) => form.setValue('recurringAmount', signed(recurringMode, v), { shouldValidate: true })}
          disabled={disabled}
          setting={ALL_RECURRING_MODES}
          errorId={recurringError.id}
          inputRef={recurringRef}
        />
        {recurringError.node}
      </section>
  )
}

const RAMP_FIELDS = [
  'initialGradient', 'gGraceWeeks', 'gStepWeeks', 'gMax',
  'initialPoolLimitRate', 'pGraceWeeks', 'pStepWeeks', 'poolLimitFloor',
] as const

export function RampSection({ form, vr, disabled }: SectionProps) {
  const values = form.watch()
  // 8칸을 이름대로 옮긴다 — Object.fromEntries는 키를 잃어 VrRampValues로 단정해야 했다
  const fields: VrRampValues = {
    initialGradient: values.initialGradient ?? null, gGraceWeeks: values.gGraceWeeks ?? null,
    gStepWeeks: values.gStepWeeks ?? null, gMax: values.gMax ?? null,
    initialPoolLimitRate: values.initialPoolLimitRate ?? null, pGraceWeeks: values.pGraceWeeks ?? null,
    pStepWeeks: values.pStepWeeks ?? null, poolLimitFloor: values.poolLimitFloor ?? null,
  }
  const { errors } = form.formState
  // 훅은 반복문 안에서 못 부르니 8칸을 명시적으로 부른다
  const inputRefs = {
    initialGradient: useFieldRef(form.control, 'initialGradient'), gGraceWeeks: useFieldRef(form.control, 'gGraceWeeks'),
    gStepWeeks: useFieldRef(form.control, 'gStepWeeks'), gMax: useFieldRef(form.control, 'gMax'),
    initialPoolLimitRate: useFieldRef(form.control, 'initialPoolLimitRate'), pGraceWeeks: useFieldRef(form.control, 'pGraceWeeks'),
    pStepWeeks: useFieldRef(form.control, 'pStepWeeks'), poolLimitFloor: useFieldRef(form.control, 'poolLimitFloor'),
  }

  return (
      <section className="space-y-4">
        <SectionTitle>램프 설정</SectionTitle>
        {/* 비운 램프 값은 서버가 현재 활성 버전 값을 그대로 이어받는다(inheritFrom) — placeholder도 현재 값 */}
        <VrRampFields
          fields={fields}
          setField={(f, v) => form.setValue(f, v ?? undefined, { shouldValidate: true, shouldDirty: true })}
          disabled={disabled}
          rampDefaults={vr}
          errors={Object.fromEntries(RAMP_FIELDS.map((f) => [f, errors[f]?.message]))}
          inputRefs={inputRefs}
        />
      </section>
  )
}
