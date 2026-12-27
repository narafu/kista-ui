'use client'

import { lazyDialog } from '@shared/ui/lazyDialog'

// 폼·검증 코드(zod)를 소비·수입·저축 첫 화면 코드에서 뺀다. 예산 관리 화면은 폼이 주 기능이라 BudgetFormDialog를 바로 쓴다
export const [LazyBudgetFormDialog, usePreloadBudgetFormDialog] =
  lazyDialog(() => import('./BudgetFormDialog').then((m) => m.BudgetFormDialog))
