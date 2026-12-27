'use client'

import { lazyDialog } from '@shared/ui/lazyDialog'

// 폼·검증 코드(zod)를 첫 화면 코드에서 뺀다 — 가계부 머리가 모든 탭에 있어 정적으로 가져오면 폼이 없는 자산 탭도 받는다
export const [LazyTransactionFormDialog, usePreloadTransactionFormDialog] =
  lazyDialog(() => import('./TransactionFormDialog').then((m) => m.TransactionFormDialog))
