'use client'

import { useId, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@shared/ui/Badge'
import { IconButton } from '@shared/ui/IconButton'
import { InputWithUnit } from '@shared/ui/InputUnitSuffix'

type ValueSet<T extends string | number> = {
  allowedValues: T[]
  defaultValue: T
}

type EditorProps<T extends string | number> = {
  id: string
  label: string
  field: ValueSet<T>
  error?: string
  inputType?: 'text' | 'number'
  suggestions?: string[]
  unit?: string
  normalize: (value: string) => T | null
  onChange: (field: ValueSet<T>) => void
  inputRef?: (element: HTMLElement | null) => void
}

// suggestions: 서버가 받는 종목 전체 — 있으면 그 목록에서 고르고, 비어 있으면(낡은 meta) 직접 입력한다
// inputRef: 폼이 제출 시 첫 오류 필드로 포커스를 옮길 때 쓰는 주 입력
export function ValueListEditor<T extends string | number>(props: EditorProps<T>) {
  return props.suggestions?.length
    ? <ValueChecklist {...props} suggestions={props.suggestions} />
    : <ValueInputList {...props} />
}

// 지원 종목을 전부 나열하고 허용·기본값을 고른다. 허용값 중 지원 목록에 없는 지원 중단 종목은 뒤에 붙여 해제할 수 있게 한다(저장하면 400)
function ValueChecklist<T extends string | number>({ label, field, error, suggestions, onChange, inputRef }: EditorProps<T> & { suggestions: string[] }) {
  const [inputError, setInputError] = useState<string>()
  const isAllowed = (value: string) => field.allowedValues.some((item) => String(item) === value)
  const stale = field.allowedValues.map(String).filter((value) => !suggestions.includes(value))
  const rows = [...suggestions, ...stale]
  // 제출 시 오류 포커스 — 지원 중단 종목이 있으면 그 행으로 보낸다
  const focusRow = stale[0] ?? rows[0]
  const toggleAllowed = (value: string, checked: boolean) => {
    if (!checked && String(field.defaultValue) === value) {
      setInputError('기본값은 해제할 수 없습니다.')
      return
    }
    // 체크한 값은 끝에 붙인다 — 저장 바디의 순서가 관리자가 고른 순서다
    const allowedValues = checked
      ? [...field.allowedValues, value as T]
      : field.allowedValues.filter((item) => String(item) !== value)
    if (allowedValues.length === 0) {
      setInputError('허용값은 하나 이상 필요합니다.')
      return
    }
    setInputError(undefined)
    onChange({ ...field, allowedValues })
  }

  return (
    <div className="space-y-1.5">
      <div className="flex px-3 text-xs text-muted-foreground">
        <span>허용</span>
        <span className="ml-auto">기본값</span>
      </div>
      {/* RadioGroup(composite) 안의 Base UI Checkbox는 tabindex를 잃는다 — 허용 열과 기본값 열을 나눠 한 행처럼 이어 붙인다(RecurringModeEditor와 같은 구조) */}
      <div className="grid grid-cols-[1fr_auto]">
        <div className="space-y-1.5">
          {rows.map((value) => (
            <div key={value} className="flex min-h-11 items-center gap-3 rounded-l-md border border-r-0 border-border bg-background pl-3">
              <Checkbox
                ref={value === focusRow ? inputRef : undefined}
                checked={isAllowed(value)}
                onCheckedChange={(next) => toggleAllowed(value, next)}
                aria-label={`${value} 허용`}
              />
              <span className="min-w-0 truncate font-mono text-sm">{value}</span>
              {stale.includes(value) && <Badge tone="warn">지원 중단</Badge>}
            </div>
          ))}
        </div>
        <RadioGroup
          aria-label={`${label} 기본값`}
          value={String(field.defaultValue)}
          onValueChange={(value) => {
            setInputError(undefined)
            onChange({ ...field, defaultValue: value as T })
          }}
          className="gap-1.5"
        >
          {rows.map((value) => (
            <div key={value} className="flex min-h-11 items-center rounded-r-md border border-l-0 border-border bg-background px-3">
              <RadioGroupItem value={value} disabled={!isAllowed(value) || stale.includes(value)} aria-label={`${value} 기본값`} />
            </div>
          ))}
        </RadioGroup>
      </div>
      {(inputError || error) && <p role="alert" className="text-xs text-status-error">{inputError || error}</p>}
    </div>
  )
}

function ValueInputList<T extends string | number>({ id, label, field, error, inputType = 'text', unit, normalize, onChange, inputRef }: EditorProps<T>) {
  const unitId = useId()
  const [raw, setRaw] = useState('')
  const [inputError, setInputError] = useState<string>()

  const setDefault = (value: T) => {
    setInputError(undefined)
    onChange({ ...field, defaultValue: value })
  }

  const addValue = () => {
    const trimmed = raw.trim()
    if (trimmed === '') {
      setInputError('값을 입력하세요.')
      return
    }
    const parsed = normalize(raw)
    if (parsed === null) {
      setInputError(inputType === 'number' ? '올바른 숫자를 입력하세요.' : '값을 입력하세요.')
      return
    }
    if (field.allowedValues.includes(parsed)) {
      setInputError('이미 추가된 값입니다.')
      return
    }
    setInputError(undefined)
    setRaw('')
    onChange({ ...field, allowedValues: [...field.allowedValues, parsed] })
  }

  const deleteValue = (value: T) => {
    if (Object.is(value, field.defaultValue)) {
      setInputError('기본값은 삭제할 수 없습니다.')
      return
    }
    if (field.allowedValues.length <= 1) {
      setInputError('허용값은 하나 이상 필요합니다.')
      return
    }
    setInputError(undefined)
    onChange({ ...field, allowedValues: field.allowedValues.filter((item) => !Object.is(item, value)) })
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">선택한 값이 기본값입니다.</p>
      {/* RadioGroup(composite)은 안의 버튼에서 누른 화살표 키도 가로채 기본값을 바꾼다 — 기본값 열과 삭제 열을 나눠 한 행처럼 이어 붙인다.
          두 열 높이는 삭제 버튼(44px)+테두리에 맞춘다 */}
      <div className="grid grid-cols-[1fr_auto]">
        <RadioGroup
          aria-label={`${label} 기본값`}
          value={field.defaultValue}
          onValueChange={(value) => setDefault(value as T)}
          className="gap-1.5"
        >
          {field.allowedValues.map((value) => (
            <div key={String(value)} className="flex h-[46px] items-center gap-2 rounded-l-md border border-r-0 border-border bg-background pl-2">
              <RadioGroupItem value={value} aria-label={`${String(value)}${unit ?? ''} 기본값`} />
              <span className="min-w-0 flex-1 truncate font-mono text-sm">{String(value)}</span>
              {unit && <span aria-hidden className="pr-2 text-xs font-semibold text-muted-foreground">{unit}</span>}
            </div>
          ))}
        </RadioGroup>
        <div className="space-y-1.5">
          {field.allowedValues.map((value) => (
            <div key={String(value)} className="flex h-[46px] items-center rounded-r-md border border-l-0 border-border bg-background pr-2 pl-2">
              <IconButton
                aria-label={`${String(value)}${unit ?? ''} 삭제`}
                onClick={() => deleteValue(value)}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 className="size-4" />
              </IconButton>
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <InputWithUnit unit={unit ?? ''} unitId={unitId} className="flex-1">
          <Input
            id={`${id}-add`}
            ref={inputRef}
            value={raw}
            type="text"
            inputMode={inputType === 'number' ? 'decimal' : undefined}
            maxLength={100}
            aria-label={`${label} 추가`}
            aria-describedby={unit ? unitId : undefined}
            className={unit ? 'pr-10' : undefined}
            aria-invalid={Boolean(inputError || error)}
            onChange={(event) => {
              setRaw(event.target.value)
              setInputError(undefined)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addValue()
              }
            }}
          />
        </InputWithUnit>
        <Button type="button" variant="outline" size="icon" className="size-11" aria-label={`${label} 추가 확정`} onClick={addValue}>
          <Plus />
        </Button>
      </div>
      {(inputError || error) && <p role="alert" className="text-xs text-status-error">{inputError || error}</p>}
    </div>
  )
}
