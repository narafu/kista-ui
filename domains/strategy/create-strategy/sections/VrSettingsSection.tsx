'use client'

import { useEffect, useId, useRef, type Ref } from 'react'
import { Label } from '@/components/ui/label'
import { StrategyFieldLabel } from '@domains/strategy/ui/StrategyFieldLabel'
import type { VrFields } from '../model/vrFields'
import { type StrategyFieldSettings } from '@domains/meta/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { OptionChoiceGroup, RecurringModeField, VrRampFields, VR_FIELD_LABEL_CLASS } from '@domains/strategy/ui/VrFieldControls'
import { AmountInput } from '@shared/ui/AmountInput'

interface Props {
  fields: VrFields
  setField: (field: keyof VrFields, value: number | null) => void
  recurringMode: 'DEPOSIT' | 'HOLD' | 'WITHDRAW'
  setRecurringMode: (mode: 'DEPOSIT' | 'HOLD' | 'WITHDRAW') => void
  loading: boolean
  // 램프 파라미터 미입력 시 서버로 전송될 실제값 — placeholder에 표시
  vrRampDefaults: {
    initialGradient: number
    gMax: number
    initialPoolLimitRate: number
    poolLimitFloor: number
  } | null
  settings: {
    recurringMode?: StrategyFieldSettings<string>
    bandWidth?: StrategyFieldSettings<number>
    intervalWeeks?: StrategyFieldSettings<number>
  }
  // 제출 불가 사유를 적립금 입력 아래에 표시
  recurringError?: string
  // 고급 설정 칸의 스키마 거절 문구
  errors?: Partial<Record<keyof VrFields, string>>
  // 서버 오류 포커스를 받는 칸(초기 V·적립금·램프) — 폼이 칸별 useController로 마운트해 넘긴다
  inputRefs?: Partial<Record<keyof VrFields, Ref<HTMLInputElement>>>
}

const ADVANCED_ERROR_KEYS = ['initialValue', 'initialGradient', 'gGraceWeeks', 'gStepWeeks', 'gMax', 'initialPoolLimitRate', 'pGraceWeeks', 'pStepWeeks', 'poolLimitFloor'] as const

function VrAdvancedSettings({
  fields, setField, disabled, vrRampDefaults, settings, errors, inputRefs,
}: Pick<Props, 'fields' | 'setField' | 'vrRampDefaults' | 'settings' | 'errors' | 'inputRefs'> & { disabled: boolean }) {
  const id = useId()
  const detailsRef = useRef<HTMLDetailsElement>(null)
  // 접힌 칸에 새 오류가 붙으면 연다(서버 400 포커스가 보이는 칸으로 가게) — 이미 있던 오류의 칸을 고치는 입력이나 사용자가 닫는 것은 막지 않는다
  const errorKeys = ADVANCED_ERROR_KEYS.filter((key) => errors?.[key]).join()
  const seenKeys = useRef(new Set<string>())
  useEffect(() => {
    const current = errorKeys ? errorKeys.split(',') : []
    if (current.some((key) => !seenKeys.current.has(key)) && detailsRef.current) detailsRef.current.open = true
    seenKeys.current = new Set(current)
  }, [errorKeys])
  const initialValueErrorId = errors?.initialValue ? `${id}-initialValue-error` : undefined
  return (
    <details ref={detailsRef} className="mt-4 group">
      <summary className="cursor-pointer select-none text-sm font-bold text-muted-foreground list-none [&::-webkit-details-marker]:hidden flex items-center gap-1.5">
        <span className="transition-transform group-open:rotate-90">▸</span>
        고급 설정
      </summary>
      <div className="grid grid-cols-1 gap-y-5 mt-4">
        <div>
          <Label htmlFor={`${id}-initialValue`} className={VR_FIELD_LABEL_CLASS}>초기 V</Label>
          <AmountInput
            id={`${id}-initialValue`}
            value={fields.initialValue}
            onChange={(v) => setField('initialValue', v)}
            unit="USD"
            disabled={disabled}
            currency="USD"
            errorId={initialValueErrorId}
            ref={inputRefs?.initialValue}
          />
          {errors?.initialValue && <p id={initialValueErrorId} role="alert" className="mt-1 text-sm text-status-error">{errors.initialValue}</p>}
        </div>
        <OptionChoiceGroup
          label="밴드 폭"
          suffix="%"
          value={fields.bandWidth}
          setting={settings.bandWidth}
          disabled={disabled}
          onSelect={(option) => setField('bandWidth', option)}
        />

        <OptionChoiceGroup
          label="리밸런싱 주기"
          suffix="주"
          value={fields.intervalWeeks}
          setting={settings.intervalWeeks}
          disabled={disabled}
          onSelect={(option) => setField('intervalWeeks', option)}
        />
      </div>
      <VrRampFields fields={fields} setField={setField} disabled={disabled} rampDefaults={vrRampDefaults} errors={errors} inputRefs={inputRefs} />
    </details>
  )
}

export function VrSettingsSection({ fields, setField, recurringMode, setRecurringMode, loading, vrRampDefaults, settings, recurringError, errors, inputRefs }: Props) {
  const { labelOf } = useMeta()
  const id = useId()
  const recurringMessage = errors?.recurringAmount ?? recurringError
  const recurringErrorId = recurringMessage ? `${id}-recurring-error` : undefined

  return (
    <div className="py-[18px] border-b border-border">
      <StrategyFieldLabel>밸류 리밸런싱 설정</StrategyFieldLabel>

      <div className="grid grid-cols-1 gap-y-5">
        <div>
          <RecurringModeField
            mode={recurringMode}
            setMode={setRecurringMode}
            modeLabel={(m) => labelOf('recurringModes', m)}
            amount={fields.recurringAmount}
            setAmount={(value) => setField('recurringAmount', value)}
            disabled={loading}
            setting={settings.recurringMode}
            errorId={recurringErrorId}
            inputRef={inputRefs?.recurringAmount}
          />
          {recurringMessage && <p id={recurringErrorId} role="alert" className="mt-1 text-sm text-status-error">{recurringMessage}</p>}
        </div>
      </div>

      <VrAdvancedSettings fields={fields} setField={setField} disabled={loading} vrRampDefaults={vrRampDefaults} settings={settings} errors={errors} inputRefs={inputRefs} />
    </div>
  )
}
