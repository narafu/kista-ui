import { headers } from 'next/headers'
import { dehydrate, type QueryClient } from '@tanstack/react-query'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { todayKst } from '@shared/lib/format'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { withinSeedTimeout } from '@shared/lib/query/withinSeedTimeout'
import { autoAdjustedMonth, type Period } from '@domains/finance/lib/period'
import { budgetProgressQuery, flowSummaryQuery, latestTransactionQuery } from '@domains/finance/model/aggregateQueries'
import type { FlowType } from '@domains/finance/model/types'
import { FlowPageView } from './FlowPageView'

// 첫 화면에 보이는 요약·예산 대비를 프리페치한다 — 없으면 화면 코드를 다 받은 뒤에야 조회를 시작해 금액이 늦게 나온다.
// 주소로 처음 열 때(문서 요청)만 받는다. 앱 안에서 탭을 옮길 때 받으면 조회가 끝날 때까지 이전 탭에 멈춰 있고, 코드는 이미 있어 이득도 없다.
// 기본 달은 useFinanceFlowData의 자동 월 보정과 같은 규칙(최근 거래 월)이라 최신 거래일을 먼저 받는다. 키는 화면과 같다.
// 아래쪽 카드인 추이·내역은 화면이 받는다. 실패는 직렬화되지 않아 화면이 다시 받는다.
// 세 조회를 묶어 상한을 둔다 — 집계가 느리면 그때까지 받은 것만 싣고 화면부터 그린다.
export async function FlowPage({ type }: { type: FlowType }) {
  const isDocumentRequest = (await headers()).get('sec-fetch-dest') === 'document'
  const token = isDocumentRequest ? await getAuthToken() : undefined
  const queryClient = createQueryClient()
  // 상한을 넘으면 이 요청 전용 queryClient의 조회를 모두 멈춘다
  if (token) await withinSeedTimeout(seedFlow(queryClient, token, type), undefined, () => void queryClient.cancelQueries())
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <FlowPageView type={type} />
    </HydrationBoundary>
  )
}

async function seedFlow(queryClient: QueryClient, token: string, type: FlowType): Promise<void> {
  const serverApi = createServerApi(token)
  const todayMonth = todayKst().slice(0, 7)
  const latest = await queryClient.fetchQuery(latestTransactionQuery(serverApi, todayMonth))
  const month = autoAdjustedMonth(todayMonth, latest.items.map((t) => t.transactionDate)) ?? todayMonth
  const period: Period = { month, mode: 'monthly' }
  await Promise.all([
    queryClient.prefetchQuery(flowSummaryQuery(serverApi, type, period)),
    queryClient.prefetchQuery(budgetProgressQuery(serverApi, type, period)),
  ])
}
