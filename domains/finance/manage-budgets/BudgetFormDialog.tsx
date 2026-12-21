'use client'

import { FormDialog } from '@shared/ui/FormDialog'
import type { FinanceBudget, FlowType } from '@domains/finance/model/types'
import { BudgetForm } from './BudgetForm'

// 겹침 규칙은 서버 소유다(kista-api FinanceBudgetService). 등록(추가·복제)은 같은 카테고리·같은 장부(개인끼리, 그룹끼리)의
// 겹치는 예산을 자동 조정한다 — 새 예산보다 먼저 시작해 새 기간 안에서 끝나는 것(또는 새 예산이 무기한)은 새 시작 전달까지 줄이고,
// 새 기간 안에 드는 것은 지운다. 기존 예산이 새 기간을 감싸거나(무기한 기존 포함) 새 종료 월 뒤로 이어지면 아무것도 바꾸지 않고 409.
// 개인 예산과 그룹 예산은 서로 조정하지 않는다. 수정은 자동 조정 없이 다른 예산과 겹치면 409다
const CREATE_OVERLAP_NOTE = '같은 카테고리에 겹치는 예산이 있으면 앞쪽은 새 시작 전달까지 줄이고 새 기간 안에 든 예산은 지웁니다. 기존 예산이 새 기간을 감싸거나 종료 월 뒤까지 이어지면 저장되지 않습니다.'
// 복제는 원본 기간 그대로면 원본이 새 기간 안에 들어 지워진다(같은 장부일 때) — 그룹으로 저장하면 개인 원본은 그대로다
const DUPLICATE_NOTE = '원본과 같은 장부(개인·그룹)에 같은 기간으로 저장하면 원본은 지워지고, 다른 장부로 저장하면 원본은 그대로 남습니다.'
const EDIT_OVERLAP_NOTE = '같은 카테고리에 기간이 겹치는 다른 예산이 있으면 저장되지 않습니다.'

const FORM_COPY = {
  create: { title: '예산 추가', description: `카테고리·적용 기간·월 예산을 입력합니다. ${CREATE_OVERLAP_NOTE}` },
  duplicate: { title: '예산 복제', description: `적용 기간을 확인하세요. ${DUPLICATE_NOTE} ${CREATE_OVERLAP_NOTE}` },
  edit: { title: '예산 수정', description: `카테고리·적용 기간·월 예산을 입력합니다. ${EDIT_OVERLAP_NOTE}` },
} as const

// 추가·복제·수정 공용 예산 폼 대화상자. 복제·수정은 원본 budget을 함께 넘긴다
export type BudgetFormTarget = { mode: 'create' } | { mode: 'duplicate'; budget: FinanceBudget } | { mode: 'edit'; budget: FinanceBudget }

interface Props {
  type: FlowType
  target: BudgetFormTarget
  open: boolean
  onClose: () => void
  defaultCategoryId?: string
}

export function BudgetFormDialog({ type, target, open, onClose, defaultCategoryId }: Props) {
  return (
    <FormDialog open={open} onClose={onClose} title={FORM_COPY[target.mode].title} description={FORM_COPY[target.mode].description}>
      {(close) => (
        <BudgetForm
          type={type}
          initial={target.mode === 'edit' ? target.budget : undefined}
          duplicateFrom={target.mode === 'duplicate' ? target.budget : undefined}
          defaultCategoryId={defaultCategoryId}
          onDone={close}
        />
      )}
    </FormDialog>
  )
}
