'use client'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { focusIfLost } from '@shared/ui/focusIfLost'
import { IconButton } from '@shared/ui/IconButton'

interface AddFormProps {
  id: string
  label: string
  values: string[]
  /** 저장이 끝나면 부모가 폼을 닫는다. 실패하면 입력을 그대로 두고 다시 시도할 수 있게 한다. */
  onAdd: (value: string) => void
  onCancel: () => void
  // 서버 검증 상한 — 값 하나의 글자 수, 목록 항목 수
  maxLength: number
  maxCount: number
  disabled?: boolean
}

// 열 때마다 새로 마운트돼 입력·오류가 초기화된다
function AddForm({ id, label, values, onAdd, onCancel, maxLength, maxCount, disabled }: AddFormProps) {
  const [raw, setRaw] = useState('')
  const [inputError, setInputError] = useState<string>()
  const inputRef = useRef<HTMLInputElement>(null)
  // 방금 누른 "추가" 버튼이 연 칸이라 바로 입력할 수 있게 한다
  useEffect(() => inputRef.current?.focus(), [])
  const errorId = `${id}-add-error`

  const addValue = () => {
    if (disabled) return
    const parsed = raw.trim()
    if (parsed === '') {
      setInputError('값을 입력하세요.')
      return
    }
    if (values.length >= maxCount) {
      setInputError(`최대 ${maxCount}개까지 추가할 수 있습니다.`)
      return
    }
    if (values.includes(parsed)) {
      setInputError('이미 추가된 값입니다.')
      return
    }
    setInputError(undefined)
    // "추가" 버튼은 저장 중 잠기며 포커스를 잃는다 — 거절되면 바로 고칠 수 있게 칸으로 돌려 둔다
    inputRef.current?.focus()
    onAdd(parsed)
  }

  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <Input
          id={`${id}-add`}
          size="compact"
          className="max-w-xs read-only:cursor-not-allowed read-only:bg-input/50 read-only:opacity-50 dark:read-only:bg-input/80"
          ref={inputRef}
          value={raw}
          maxLength={maxLength}
          placeholder={`${label} 이름`}
          aria-label={`${label} 이름`}
          aria-invalid={Boolean(inputError)}
          aria-describedby={inputError ? errorId : undefined}
          // disabled로 잠그면 포커스를 받지 못하거나 잃는다
          readOnly={disabled}
          onChange={(event) => {
            setRaw(event.target.value)
            setInputError(undefined)
          }}
          onKeyDown={(event) => {
            // 한글 조합을 끝내는 Enter·Esc는 입력기의 것이다
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter') {
              event.preventDefault()
              addValue()
            }
            // 저장 중에는 취소 버튼처럼 잠근다 — 닫으면 거절됐을 때 고칠 값이 사라진다
            if (event.key === 'Escape' && !disabled) onCancel()
          }}
        />
        <Button type="button" size="lg" onClick={addValue} disabled={disabled}>추가</Button>
        <Button type="button" variant="outline" size="lg" onClick={onCancel} disabled={disabled}>취소</Button>
      </div>
      {inputError && <p id={errorId} role="alert" className="text-xs text-status-error">{inputError}</p>}
    </div>
  )
}

interface Props extends AddFormProps {
  /** 추가 칸을 열었는지 — 여는 버튼은 구역 머리(호출부)에 있다 */
  adding: boolean
  /** 확인 없이 바로 부른다 — 되돌리기는 호출부가 토스트로 준다 */
  onDelete: (value: string) => void
}

// ValueListEditor와 달리 "기본값" 개념이 없는 순수 추천 목록 편집기 — 필드 자체가 여전히
// 자유 입력이라(자산 등록 폼의 세부 카테고리/기관/자산군/운용전략) 값 하나를 defaultValue로
// 강제할 이유가 없다. disabled면 추가·삭제를 잠근다 — 저장 중 연속 클릭이 서로를 덮어쓰지 않게.
export function SuggestionListEditor({ adding, onDelete, ...form }: Props) {
  const { label, values, disabled } = form
  const listRef = useRef<HTMLUListElement>(null)
  // 지운 값은 버튼째 사라진다 — 포커스가 body로 빠졌으면 목록으로 옮긴다
  const deletingRef = useRef<string>(undefined)
  useEffect(() => {
    if (deletingRef.current === undefined || values.includes(deletingRef.current)) return
    deletingRef.current = undefined
    focusIfLost(listRef.current)
  }, [values])

  function handleDelete(value: string) {
    if (disabled) return
    deletingRef.current = value
    onDelete(value)
  }

  return (
    <div className="space-y-3">
      {adding && <AddForm {...form} />}
      <ul ref={listRef} tabIndex={-1} aria-label={`${label} 목록`} className="m-0 flex list-none flex-wrap gap-2 p-0 outline-none">
        {values.length === 0 && <li className="text-xs text-muted-foreground">등록된 값이 없습니다.</li>}
        {values.map((value) => (
          <li key={value} className="inline-flex items-center rounded-full bg-muted py-1.5 pl-3 text-sm font-medium">
            {value}
            <IconButton
              aria-label={`${value} 삭제`}
              onClick={() => handleDelete(value)}
              // native disabled면 누른 버튼이 저장 중 포커스를 잃어, 거절돼도 돌아오지 못한다
              aria-disabled={disabled}
              className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:text-muted-foreground -my-2.5 -ml-1 rounded-full hover:bg-transparent hover:text-destructive"
            >
              <X className="size-3.5" />
            </IconButton>
          </li>
        ))}
      </ul>
    </div>
  )
}
