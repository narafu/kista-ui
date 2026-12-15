'use client'

import { useEffect, useRef, useState } from 'react'
import { Label } from '@/components/ui/label'
import { useSubviewHistory } from '@shared/lib/subviewHistory'
import type { DcaCashFlowMode } from '@domains/strategy/backtest/model/types'
import type { DcaDirection } from '@domains/strategy/model/types'
import { ChoiceButton } from '@domains/strategy/ui/VrFieldControls'
import { DcaRuleList } from '@domains/strategy/create-strategy/sections/DcaRuleList'
import { DcaRuleEditor } from '@domains/strategy/create-strategy/sections/DcaRuleEditor'
import { buildDcaRuleDefaults, type DcaRuleFormValues } from '@domains/strategy/create-strategy/model/dcaRuleSchema'
import type { UseBacktestFormResult } from './model/useBacktestForm'

const FIELD_LABEL_CLASS = 'mb-2 block text-sm font-bold'

// 편집 화면에서 돌아올 때 포커스 대상 — 규칙 줄 인덱스, 또는 줄이 없으면(새 규칙 이전·삭제) 해당 방향 추가 버튼
type FocusTarget = number | DcaDirection

// 규칙 하나의 편집 화면 상태 — 전략 등록(DcaSection)처럼 폼 자리를 편집 화면으로 바꾸고 브라우저 이력 한 칸을 쌓는다.
// 편집 화면은 BacktestForm이 폼 대신 그리고, 목록은 폼 안에 그린다
export function useDcaRuleEditing(form: UseBacktestFormResult) {
  const [editing, setEditing] = useState<{ index: number | null; direction: DcaDirection } | null>(null)
  const rowRefs = useRef(new Map<number, HTMLButtonElement>())
  const listRef = useRef<HTMLFieldSetElement>(null)
  const focusTarget = useRef<FocusTarget | null>(null)
  // history.back()의 popstate는 비동기라 그 사이 완료·삭제가 두 번 눌리지 않게 막는다
  const leaving = useRef(false)
  const { leave } = useSubviewHistory(editing !== null, () => {
    leaving.current = false
    setEditing(null)
  })

  useEffect(() => {
    if (editing || focusTarget.current == null) return
    const target = focusTarget.current
    focusTarget.current = null
    if (typeof target === 'number') rowRefs.current.get(target)?.focus()
    else listRef.current?.querySelector<HTMLButtonElement>(`[data-add-direction="${target}"]`)?.focus()
  }, [editing])

  const open = (index: number | null, direction: DcaDirection) => {
    focusTarget.current = index ?? direction
    leaving.current = false
    setEditing({ index, direction })
  }
  const exit = (apply: () => void) => {
    if (leaving.current) return
    leaving.current = true
    apply()
    leave()
  }

  const editor = editing && (() => {
    const { index, direction } = editing
    const rule: DcaRuleFormValues = index == null ? buildDcaRuleDefaults(direction) : form.dcaRules[index]
    return (
      <DcaRuleEditor
        initial={rule}
        isNew={index == null}
        onCancel={() => exit(() => {})}
        onDone={(v) => exit(() => {
          if (index == null) {
            focusTarget.current = form.dcaRules.length
            form.addDcaRule(v)
          } else {
            form.updateDcaRule(index, v)
          }
        })}
        onDelete={index == null ? undefined : () => exit(() => {
          const left = form.dcaRules.length - 1
          focusTarget.current = left === 0 ? direction : Math.min(index, left - 1)
          form.removeDcaRule(index)
        })}
      />
    )
  })()

  return {
    /** 편집 중이면 폼 자리에 그릴 규칙 편집 화면, 아니면 null */
    editor,
    open,
    listRef,
    registerRowRef: (i: number, el: HTMLButtonElement | null) => {
      if (el) rowRefs.current.set(i, el)
      else rowRefs.current.delete(i)
    },
  }
}

interface Props {
  form: UseBacktestFormResult
  editing: ReturnType<typeof useDcaRuleEditing>
}

// DCA 백테스트 입력 — 현금 흐름 방식과 규칙 목록. 규칙 모양·검증은 운영 DCA 등록과 같다
export function DcaBacktestRules({ form, editing }: Props) {
  const modes = form.meta.dcaCashFlowModes ?? []
  return (
    <>
      {modes.length > 0 && (
        <div>
          <Label id="backtestDcaCashFlowLabel" className={FIELD_LABEL_CLASS}>현금 흐름</Label>
          <div role="group" aria-labelledby="backtestDcaCashFlowLabel" className="grid grid-cols-2 gap-2">
            {modes.map((m) => (
              <ChoiceButton
                key={m.code}
                selected={form.dcaCashFlowMode === m.code}
                disabled={form.isLoading}
                onClick={() => form.setDcaCashFlowMode(m.code as DcaCashFlowMode)}
              >
                {m.label}
              </ChoiceButton>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {form.dcaCashFlowMode === 'DEPOSIT_PER_ROUND'
              ? '매수하는 날마다 금액 규칙의 합계를 새로 넣습니다. 예수금은 비워도 됩니다.'
              : '예수금 안에서만 매수하고, 바닥나면 그 회차를 건너뜁니다.'}
          </p>
        </div>
      )}
      <fieldset ref={editing.listRef} disabled={form.isLoading} className="min-w-0">
        <DcaRuleList
          rules={form.dcaRules}
          onSelect={(i) => editing.open(i, form.dcaRules[i].direction)}
          onAdd={(direction) => editing.open(null, direction)}
          registerRowRef={editing.registerRowRef}
        />
      </fieldset>
    </>
  )
}
