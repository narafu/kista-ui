import type { ReactNode } from 'react'
import { dehydrate } from '@tanstack/react-query'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { todayKst } from '@shared/lib/format/date'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { latestTransactionQuery } from '@domains/finance/model/aggregateQueries'

const FLOW_TYPES = ['INCOME', 'EXPENSE', 'SAVING'] as const

// 수입/소비/저축 세 탭이 첫 단계로 기다리는 조회(카테고리 3종 + 자동 월 보정용 최신 거래일)를 프리페치한다 —
// 없으면 이 넷이 끝나야 요약·예산 대비·추이·목록 조회가 시작돼 첫 진입이 요청 2단이 된다.
// 키는 클라이언트와 같다(useFinanceFlowData의 $api 카테고리 조회, latestTransactionQuery). 세 탭이 같은 넷을 쓰고
// 레이아웃은 탭 사이 이동에 다시 그려지지 않아 page가 아니라 여기서 한 번 받는다. 실패는 직렬화되지 않아 클라이언트가 다시 받는다.
export default async function FinanceFlowLayout({ children }: { children: ReactNode }) {
  const token = await getAuthToken()
  const queryClient = createQueryClient()
  if (token) {
    const serverApi = createServerApi(token)
    await Promise.all([
      ...FLOW_TYPES.map((type) =>
        queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/finance/categories', { params: { query: { type } } })).catch(() => undefined),
      ),
      queryClient.prefetchQuery(latestTransactionQuery(serverApi, todayKst().slice(0, 7))).catch(() => undefined),
    ])
  }
  return <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>
}
