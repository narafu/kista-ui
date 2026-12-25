'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { FinanceCategoryType } from '@domains/finance/model/types'
import { LazyTransactionFormDialog, usePreloadTransactionFormDialog } from './LazyTransactionFormDialog'

interface Props {
  type: FinanceCategoryType
  className?: string
}

// 등록 날짜 상한(이번 달 말일)은 TransactionFormDialog가 직접 정한다
export function NewTransactionButton({ type, className }: Props) {
  const [open, setOpen] = useState(false)
  usePreloadTransactionFormDialog()

  return (
    <>
      <Button variant="brand" size="cta" onClick={() => setOpen(true)} className={className}>
        <Plus className="size-3.5" />
        거래내역 등록
      </Button>
      {/* CategoryManager 등 다른 CRUD 다이얼로그와 동일하게 조건부 마운트 — 항상 마운트해두면
          내부 useState(날짜·카테고리·금액·메모)가 다음 열림에도 초기화되지 않고 이전 입력값이 남는다. */}
      {open && (
        <LazyTransactionFormDialog
          open
          onClose={() => setOpen(false)}
          type={type}
        />
      )}
    </>
  )
}
