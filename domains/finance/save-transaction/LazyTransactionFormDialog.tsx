'use client'

import { useEffect } from 'react'
import dynamic from 'next/dynamic'

// 폼·검증 코드(zod)를 첫 화면 코드에서 뺀다 — 가계부 머리가 모든 탭에 있어 정적으로 가져오면 폼이 없는 자산 탭도 받는다
const load = () => import('./TransactionFormDialog').then((m) => m.TransactionFormDialog)

export const LazyTransactionFormDialog = dynamic(load, { ssr: false })

/** 화면이 뜬 뒤 미리 받아 두어 버튼을 누르면 바로 열리게 한다. 실패하면 열 때 다시 받는다 */
export function usePreloadTransactionFormDialog() {
  useEffect(() => { load().catch(() => {}) }, [])
}
