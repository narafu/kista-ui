import { dehydrate } from '@tanstack/react-query'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { AssetSettingsPanel } from '@screens/finance-settings/asset-settings/AssetSettingsPanel'

// StrategySuggestionManager가 $api.useQuery('get', '/api/auth/me')로 분기한다 — 서버에 me가 없으면 로딩 행을 그린다. 레이아웃(FcmBridge)이 같은 쿼리를
// 먼저 만들어도 @shared/lib/query의 HydrationBoundary가 첫 렌더에 채워 서버와 같은 편집기를 그린다(/settings와 같은 처리)
export default async function FinanceSettingsPage() {
  const token = await getAuthToken()
  const queryClient = createQueryClient()
  if (token) await queryClient.prefetchQuery(createServerApi(token).queryOptions('get', '/api/auth/me'))

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AssetSettingsPanel />
    </HydrationBoundary>
  )
}
