'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSubviewHistory } from '@shared/lib/subviewHistory'
import type { DcaDirection } from '@domains/strategy/model/types'
import { buildDcaRuleDefaults, type DcaRuleFormValues } from '@domains/strategy/model/dcaRuleSchema'
import { DcaRuleEditor, type DcaRuleEditorHandle } from './DcaRuleEditor'

// 편집 화면에서 돌아올 때 포커스 대상 — 규칙 줄 인덱스, 또는 줄이 없으면(새 규칙 이전·삭제) 해당 방향 추가 버튼
type FocusTarget = number | DcaDirection

// 규칙 목록을 어디에 두는지(react-hook-form useFieldArray·useState)만 호출부가 정한다
interface DcaRuleStore {
  ruleAt: (index: number) => DcaRuleFormValues | undefined
  count: number
  add: (rule: DcaRuleFormValues) => void
  update: (index: number, rule: DcaRuleFormValues) => void
  remove: (index: number) => void
  backtest?: boolean
}

// 규칙 하나의 편집 화면 상태 — 호출부는 편집 중이면 폼 자리에 editor를 그리고, 목록은 listRef 안에 registerRowRef로 줄을 등록한다.
// 편집 화면은 브라우저 이력 한 칸을 쌓아 뒤로가기가 목록으로 돌아가게 하고, 돌아오면 편집하던 줄(없으면 그 방향 추가 버튼)로 포커스한다.
// 전략 등록(DcaSection)과 DCA 백테스트(BacktestForm)가 함께 쓴다
export function useDcaRuleEditor({ ruleAt, count, add, update, remove, backtest }: DcaRuleStore) {
  const [editing, setEditing] = useState<{ index: number | null; direction: DcaDirection } | null>(null)
  const rowRefs = useRef(new Map<number, HTMLButtonElement>())
  const listRef = useRef<HTMLFieldSetElement>(null)
  const focusTarget = useRef<FocusTarget | null>(null)
  // history.back()의 popstate는 비동기라 그 사이 완료·삭제가 두 번 눌리지 않게 막는다
  const leaving = useRef(false)
  const editorRef = useRef<DcaRuleEditorHandle>(null)
  const { leave } = useSubviewHistory(editing !== null, () => {
    // 브라우저 뒤로가기도 "이전" 버튼처럼 고친 내용을 버릴지 묻는다 — 완료·삭제·버리기가 부른 back이면 바로 닫는다
    if (!leaving.current && editorRef.current?.confirmLeave() === false) return false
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

  let editor: ReactNode = null
  // 삭제한 규칙은 편집 화면이 닫히기 전(history.back의 popstate는 비동기) 한 번 더 그려질 때 이미 없다 — 그 사이엔 그리지 않는다
  const initial = editing && (editing.index == null ? buildDcaRuleDefaults(editing.direction) : ruleAt(editing.index))
  if (editing && initial) {
    const { index, direction } = editing
    editor = (
      <DcaRuleEditor
        ref={editorRef}
        initial={initial}
        isNew={index == null}
        backtest={backtest}
        onCancel={() => exit(() => {})}
        onDone={(v) => exit(() => {
          if (index == null) {
            focusTarget.current = count
            add(v)
          } else {
            update(index, v)
          }
        })}
        onDelete={index == null ? undefined : () => exit(() => {
          const left = count - 1
          focusTarget.current = left === 0 ? direction : Math.min(index, left - 1)
          remove(index)
        })}
      />
    )
  }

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
