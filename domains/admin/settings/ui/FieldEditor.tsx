'use client'

import type { ReactNode } from 'react'
import { Switch } from '@/components/ui/switch'
import { ReadOnlyBox } from '@domains/strategy/ui/ReadOnlyBox'
import type { RuntimeFieldSettings } from '../model/runtimeSettings'
import { normalizeText } from '../model/normalizers'
import { ValueListEditor } from './ValueListEditor'
import { SettingFieldRow } from './SettingFieldRow'

// 바꿀 수 없는 값 한 칸 — 옆의 추가 입력칸(Input compact)과 같은 높이
function FixedValue({ children }: { children: ReactNode }) {
  return (
    <ReadOnlyBox className="flex h-10 items-center px-2.5 py-0 font-mono text-sm text-muted-foreground lg:h-9">
      {children} <span className="ml-auto font-sans text-xs">고정</span>
    </ReadOnlyBox>
  )
}

export function FieldEditor<T extends string | number>({ id, label, field, error, fixed, suggestions, unit, inputType = 'text', normalize, invalidMessage, optionName, lockedValue, onChange, inputRef }: {
  id: string
  label: string
  field: RuntimeFieldSettings<T>
  error?: string
  fixed?: boolean
  suggestions?: string[]
  unit?: string
  inputType?: 'text' | 'number'
  normalize?: (value: string) => T | null
  invalidMessage?: string
  optionName?: (value: string) => string
  // 사용자 변경을 끄면 이 값 하나로 고정한다(정기 입출금은 HOLD). 없으면 지금 기본값으로 고정한다
  lockedValue?: T
  onChange: (field: RuntimeFieldSettings<T>) => void
  // 제출 시 오류 포커스용 — 사용자 변경을 허용하면 추가 입력칸, 고정이면 허용 스위치
  inputRef?: (element: HTMLElement | null) => void
}) {
  const normalizeValue = normalize ?? ((value: string) => normalizeText(value) as T)
  const display = (value: T) => optionName?.(String(value)) ?? String(value)

  if (fixed) {
    return (
      <SettingFieldRow label={label}>
        <FixedValue>{display(field.defaultValue)}</FixedValue>
      </SettingFieldRow>
    )
  }
  const lockTo = lockedValue ?? field.defaultValue

  return (
    <SettingFieldRow
      label={label}
      action={
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">사용자 변경</span>
          <Switch
            ref={field.customizable ? undefined : inputRef}
            checked={field.customizable}
            onCheckedChange={(customizable) => onChange(customizable
              ? { ...field, customizable: true }
              : { customizable: false, allowedValues: [lockTo], defaultValue: lockTo })}
            aria-label={`${label} 사용자 변경 허용`}
            size="sm"
          />
        </div>
      }
    >
      <div className="space-y-2">
        {field.customizable ? (
          <ValueListEditor
            id={id}
            label={label}
            field={field}
            error={error}
            inputType={inputType}
            suggestions={suggestions}
            unit={unit}
            normalize={normalizeValue}
            invalidMessage={invalidMessage}
            optionName={optionName}
            inputRef={inputRef}
            onChange={(value) => onChange({ ...field, ...value })}
          />
        ) : (
          <FixedValue>{display(field.defaultValue)}</FixedValue>
        )}
        {!field.customizable && error && <p role="alert" className="text-xs text-status-error">{error}</p>}
      </div>
    </SettingFieldRow>
  )
}
