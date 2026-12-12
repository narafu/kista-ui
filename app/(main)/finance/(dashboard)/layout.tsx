import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { dehydrate } from '@tanstack/react-query'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { TITLE_TEMPLATE } from '@shared/lib/metadata'
import { FinanceHeader } from '@screens/finance-shell/FinanceHeader'
import { FinancePeriodProvider } from '@domains/finance/ui/FinancePeriodProvider'

// 탭(자산/수입/소비/저축/설정) 페이지 본문이 client component라 각자 metadata를 export하지
// 않는다(Next.js 제약) — 그룹 전체에 하나의 정적 title만 부여한다. 기존에도 client 탭 전환이라
// 탭 이동 시 title이 바뀌지 않았으므로 동작 변화는 없다.
export const metadata: Metadata = {
  // 문자열 title은 하위 탭으로 template 상속을 끊는다 — default + template 형태 유지
  title: { default: '가계부', template: TITLE_TEMPLATE },
  description: '개인 자산·부채·수입·소비·저축 기록을 관리합니다',
}

export default async function FinanceDashboardLayout({ children }: { children: ReactNode }) {
  const token = await getAuthToken()
  const queryClient = createQueryClient()
  if (token) {
    const serverApi = createServerApi(token)
    await Promise.all([
      queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/finance/monthly-closings')).catch(() => undefined),
      // 공유 버튼 게이팅(useCanShareToGroup)이 그룹 목록을 쓴다 — 프리페치 없으면 첫 렌더에 공유 버튼이 늦게 나타난다.
      queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/finance/groups')).catch(() => undefined),
    ])
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <FinancePeriodProvider>
        <FinanceHeader />
        {children}
      </FinancePeriodProvider>
    </HydrationBoundary>
  )
}
