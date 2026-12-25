'use client'

import type { ReactNode } from 'react'
import { SavedAmountHiddenContext } from '@shared/lib/hooks/use-amount-hidden'

/** 서버가 쿠키에서 읽은 "금액 감추기" 설정(모르면 null)을 서버 렌더와 hydration 첫 렌더에 넘긴다 */
export function AmountHiddenProvider({ saved, children }: { saved: boolean | null; children: ReactNode }) {
  return <SavedAmountHiddenContext value={saved}>{children}</SavedAmountHiddenContext>
}
