'use client'

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/button'
import { Badge } from '@shared/ui/Badge'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { FormActions } from '@shared/ui/FormActions'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { DcaSettingsSection, DcaSizingSection } from './DcaSettingsSection'
import { DcaConditionsSection } from './DcaConditionsSection'
import { dcaRuleSchema, type DcaRuleFormValues } from '../model/dcaRuleSchema'

export interface DcaRuleEditorHandle {
  /** 뒤로가기로 닫아도 되면 true. 고친 내용이 있으면 버릴지 묻고 false */
  confirmLeave: () => boolean
}

interface Props {
  ref?: Ref<DcaRuleEditorHandle>
  initial: DcaRuleFormValues
  isNew: boolean
  onDone: (v: DcaRuleFormValues) => void
  onDelete?: () => void
  onCancel: () => void
  backtest?: boolean
}

// 규칙 하나의 편집 화면 — 자체 초안 폼이라 "이전"은 부모 규칙 목록을 건드리지 않는다.
// 부모 <form> 밖에서 렌더해야 한다(중첩 form이면 Enter·완료가 부모 제출로 이어진다)
export function DcaRuleEditor({ ref, initial, isNew, onDone, onDelete, onCancel, backtest }: Props) {
  const { findStrategyType, labelOf } = useMeta()
  const typeMeta = findStrategyType('DCA')
  const form = useForm<DcaRuleFormValues>({ resolver: zodResolver(dcaRuleSchema), defaultValues: initial })
  const titleRef = useRef<HTMLHeadingElement>(null)
  const direction = initial.direction

  useEffect(() => { titleRef.current?.focus() }, [])

  // 고친 내용이 있으면 버리기 전에 묻는다 — 말없이 사라지지 않게
  const [discardOpen, setDiscardOpen] = useState(false)
  // 칸마다 setValue로 바꾸는 입력이 있어 isDirty 대신 처음 값과 직접 비교한다
  const changed = () => JSON.stringify(form.getValues()) !== JSON.stringify(initial)
  const confirmLeave = () => {
    if (!changed()) return true
    setDiscardOpen(true)
    return false
  }
  const requestCancel = () => { if (confirmLeave()) onCancel() }
  useImperativeHandle(ref, () => ({ confirmLeave }))

  return (
    <form onSubmit={form.handleSubmit((v) => onDone(v))}>
      {/* 페이지 위 뒤로 가기와 겹치지 않게 규칙 목록으로 돌아가기는 아래 "이전" 하나만 둔다 */}
      <h2 ref={titleRef} tabIndex={-1} className="flex items-center gap-2 pb-2 text-lg font-extrabold outline-none">
        <Badge tone="none" size="md" className={directionBadgeClass(direction)}>{labelOf('orderDirections', direction)}</Badge>
        {' '}규칙
      </h2>
      <DcaSettingsSection
        form={form}
        // 서버 메타가 아직 시장가(MARKET)를 내려도 주식 주문 방식만 보인다
        orderTypes={(typeMeta?.orderTypes ?? []).filter((code) => code === 'MOO' || code === 'MOC')}
        frequencies={typeMeta?.frequencies ?? []}
      />
      <DcaConditionsSection form={form} indicators={typeMeta?.conditionIndicators ?? []} direction={direction} />
      <DcaSizingSection form={form} backtest={backtest} />
      {!isNew && onDelete && (
        <Button type="button" variant="destructive" size="form" className="mt-6 w-full" onClick={onDelete}>
          규칙 삭제
        </Button>
      )}
      <FormActions sticky="page" onCancel={requestCancel} cancelLabel="이전" label="완료" className="mt-3" />
      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="고친 내용을 버리시겠습니까?"
        description="완료를 누르지 않은 규칙 변경은 저장되지 않습니다."
        confirmLabel="버리기"
        onConfirm={() => { setDiscardOpen(false); onCancel() }}
        pending={false}
      />
    </form>
  )
}
