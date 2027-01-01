import { dehydrate } from '@tanstack/react-query'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { assetSummaryQuery } from '@domains/finance/model/aggregateQueries'
import { todayKst } from '@shared/lib/format/date'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { AssetTabView } from '@screens/finance-assets/AssetTabView'

// 자산 탭 기본 월(최근 기록 월) 요약과 그 달 자산 기록 목록을 프리페치한다 — 없으면 첫 렌더가 이번 달로 조회했다가
// 최근 기록 월로 다시 조회한다. 목록은 월 필수라 요약 응답의 month를 받은 뒤 이어서 받는다(AssetTabView의 기본 월과 같은 값).
// 집계 라벨용 자산 카테고리 목록도 같이 받는다(라벨이 UUID로 깜빡이지 않게 — AssetRecordList가 이미 받던 요청의 위치 이동).
// 수입/소비/저축 탭엔 필요 없어 layout이 아니라 여기서 한다.
export default async function FinanceAssetPage() {
  const token = await getAuthToken()
  const queryClient = createQueryClient()
  if (token) {
    const serverApi = createServerApi(token)
    const [summary] = await Promise.all([
      queryClient.fetchQuery(assetSummaryQuery(serverApi, undefined)).catch(() => undefined),
      queryClient
        .prefetchQuery(serverApi.queryOptions('get', '/api/finance/categories', { params: { query: { type: 'ASSET' } } }))
        .catch(() => undefined),
    ])
    await queryClient
      .prefetchQuery(
        serverApi.queryOptions('get', '/api/finance/asset-snapshots', { params: { query: { month: summary?.month ?? todayKst().slice(0, 7) } } }),
      )
      .catch(() => undefined)
  }
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AssetTabView />
    </HydrationBoundary>
  )
}
