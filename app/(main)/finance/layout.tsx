import type { ReactNode } from 'react'
import { AssetFilterProvider } from '@domains/finance/ui/AssetFilterProvider'
import { FinancePeriodProvider } from '@domains/finance/ui/FinancePeriodProvider'

// 조회 월·모드·추이 기간과 자산 목록 필터 상태를 가계부 전체(탭 + 자산 등록·수정·복제, 예산, 일괄 등록 화면)에 둔다.
// (dashboard) 안에 두면 그 바깥 형제 라우트로 갔다 오는 순간 Provider가 다시 마운트돼 고른 월과 필터가 초기화된다.
export default function FinanceLayout({ children }: { children: ReactNode }) {
  return (
    <FinancePeriodProvider>
      <AssetFilterProvider>{children}</AssetFilterProvider>
    </FinancePeriodProvider>
  )
}
