'use client'

import { FormDialog } from '@shared/ui/FormDialog'
import type { FinanceBudget } from '@domains/finance/model/types'
import type { FlowType } from '@domains/finance/lib/budgetRoutes'
import { BudgetForm } from './BudgetForm'

// 겹침 규칙은 서버 소유다: 같은 카테고리에 기간이 겹치는 예산이 있으면 앞쪽 예산을 새 예산 시작 전달까지 줄이거나,
// 기존 예산이 새 기간을 감싸면 409로 거부한다. 문구는 그 사실만 말한다(복제는 원본 기간 그대로면 원본이 감싸는 경우다)
const OVERLAP_NOTE = '같은 카테고리에 기간이 겹치는 예산이 있으면 앞쪽을 줄이거나 저장이 거부될 수 있습니다.'

const FORM_COPY = {
  create: { title: '예산 추가', description: `카테고리·적용 기간·월 예산을 입력합니다. ${OVERLAP_NOTE}` },
  duplicate: { title: '예산 복제', description: `적용 기간을 확인하세요. ${OVERLAP_NOTE}` },
  edit: { title: '예산 수정', description: `카테고리·적용 기간·월 예산을 입력합니다. ${OVERLAP_NOTE}` },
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
