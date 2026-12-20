'use client'

import { Label } from '@/components/ui/label'
import { AmountInput } from '@shared/ui/AmountInput'
import { FormField } from '@shared/ui/form/FormField'
import { amountFieldProps } from '@shared/ui/form/amountFieldProps'
import { useFieldRef } from '@shared/ui/form/useFieldRef'
import { useOpenOnNewError } from '@shared/ui/form/useOpenOnNewError'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { VrRampValues } from '@domains/strategy/model/vrRamp'
import { OptionChoiceGroup, RecurringModeField, VrRampFields, VR_FIELD_LABEL_CLASS } from '@domains/strategy/ui/VrFieldControls'
import type { UseBacktestFormResult } from './model/useBacktestForm'
import { FIELD_LABEL_CLASS } from './fieldLabelClasses'

interface Props {
  backtest: UseBacktestFormResult
}

const RECURRING_ERROR_ID = 'backtestVrRecurring-error'

// VR 설정 — 적립 방식·금액과 고급 설정(초기 V·밴드 폭·주기·램프). 램프·적립금 칸은 setValue로 값을 넣고,
// 오류 칸 포커스(막힌 제출·서버 400)는 칸마다 useFieldRef로 마운트한 ref가 받는다(전략 등록 VrBranch와 같은 방식)
export function VrBacktestSettings({ backtest }: Props) {
  const { labelOf } = useMeta()
  const { form, values, options } = backtest
  const { control } = form
  const disabled = form.isPending
  const errors = form.formState.errors
  const validateOnChange = { shouldValidate: form.formState.isSubmitted }

  const recurringRef = useFieldRef(control, 'vrRecurringAmountAbs')
  const rampRefs = {
    initialGradient: useFieldRef(control, 'vrRamp.initialGradient'),
    gGraceWeeks: useFieldRef(control, 'vrRamp.gGraceWeeks'),
    gStepWeeks: useFieldRef(control, 'vrRamp.gStepWeeks'),
    gMax: useFieldRef(control, 'vrRamp.gMax'),
    initialPoolLimitRate: useFieldRef(control, 'vrRamp.initialPoolLimitRate'),
    pGraceWeeks: useFieldRef(control, 'vrRamp.pGraceWeeks'),
    pStepWeeks: useFieldRef(control, 'vrRamp.pStepWeeks'),
    poolLimitFloor: useFieldRef(control, 'vrRamp.poolLimitFloor'),
  }

  const rampErrors = Object.fromEntries(
    Object.entries(errors.vrRamp ?? {}).map(([field, e]) => [field, (e as { message?: string } | undefined)?.message]),
  ) as Partial<Record<keyof VrRampValues, string>>
  const recurringError = errors.vrRecurringAmountAbs?.message
  // 접힌 고급 설정 안 칸에 새 오류(램프 교차 검증·서버 400의 초기 V)가 붙으면 펼친다
  const advancedErrorKeys = [
    ...(errors.vrInitialValue ? ['vrInitialValue'] : []),
    ...Object.keys(rampErrors).filter((key) => rampErrors[key as keyof VrRampValues]),
  ]
  const detailsRef = useOpenOnNewError(advancedErrorKeys)

  return (
    <div className="py-[18px] border-t border-border">
      <Label className={FIELD_LABEL_CLASS}>밸류 리밸런싱 설정</Label>

      <div className="grid grid-cols-1 gap-y-5">
        <div>
          <RecurringModeField
            mode={options.vrRecurringMode}
            setMode={(m) => form.setValue('vrRecurringMode', m)}
            modeLabel={(m) => labelOf('recurringModes', m)}
            amount={values.vrRecurringAmountAbs}
            setAmount={(v) => form.setValue('vrRecurringAmountAbs', v !== null ? Math.round(v) : null, validateOnChange)}
            disabled={disabled}
            setting={options.settings?.recurringMode}
            errorId={recurringError ? RECURRING_ERROR_ID : undefined}
            inputRef={recurringRef}
          />
          {recurringError && <p id={RECURRING_ERROR_ID} role="alert" className="mt-1 text-sm text-status-error">{recurringError}</p>}
        </div>
      </div>

      <details ref={detailsRef} className="mt-4 group">
        <summary className="cursor-pointer select-none text-sm font-bold text-muted-foreground list-none flex items-center gap-1.5">
          <span className="transition-transform group-open:rotate-90">▸</span>
          고급 설정
        </summary>
        <div className="grid grid-cols-1 gap-y-5 mt-4">
          {/* 고급 설정 안 칸들(VrFieldControls)과 같은 라벨 모양 */}
          <FormField control={control} name="vrInitialValue" id="backtestVrInitialValue" label="초기 V" labelClassName={VR_FIELD_LABEL_CLASS} className="">
            {(f) => (
              <AmountInput {...amountFieldProps(f)}
                unit="USD" currency="USD" disabled={disabled} />
            )}
          </FormField>
          <OptionChoiceGroup
            label="밴드 폭"
            suffix="%"
            value={options.vrBandWidth}
            setting={options.settings?.bandWidth}
            disabled={disabled}
            onSelect={(v) => form.setValue('vrBandWidth', v)}
          />
          <OptionChoiceGroup
            label="리밸런싱 주기"
            suffix="주"
            value={options.vrIntervalWeeks}
            setting={options.settings?.intervalWeeks}
            disabled={disabled}
            onSelect={(v) => form.setValue('vrIntervalWeeks', v)}
          />
        </div>
        {options.rampDefaults && (
          <VrRampFields
            fields={values.vrRamp}
            setField={(field, value) => form.setValue(`vrRamp.${field}`, value, validateOnChange)}
            disabled={disabled}
            rampDefaults={options.rampDefaults}
            errors={rampErrors}
            inputRefs={rampRefs}
          />
        )}
      </details>
    </div>
  )
}
