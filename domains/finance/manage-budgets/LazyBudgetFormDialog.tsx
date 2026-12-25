'use client'

import { useEffect } from 'react'
import dynamic from 'next/dynamic'

// 폼·검증 코드(zod)를 소비·수입·저축 첫 화면 코드에서 뺀다. 예산 관리 화면은 폼이 주 기능이라 BudgetFormDialog를 바로 쓴다
const load = () => import('./BudgetFormDialog').then((m) => m.BudgetFormDialog)

export const LazyBudgetFormDialog = dynamic(load, { ssr: false })

/** 화면이 뜬 뒤 미리 받아 두어 버튼을 누르면 바로 열리게 한다. 실패하면 열 때 다시 받는다 */
export function usePreloadBudgetFormDialog() {
  useEffect(() => { load().catch(() => {}) }, [])
}
