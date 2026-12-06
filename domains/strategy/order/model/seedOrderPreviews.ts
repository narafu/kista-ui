import type { QueryClient } from '@tanstack/react-query'
import type { ApiQueryClient } from '@shared/api/client'
import type { NextOrderPreview } from './types'

// 계좌 단위 배치 조회(GET /api/accounts/{accountId}/trading-cycles/previews) 결과를 전략별 preview 경로 키에 심는다 —
// initialData prop과 달리 dehydrate/hydrate를 타므로 다시 받은 서버 값이 이미 채워진 클라이언트 캐시를 덮어쓴다.
// 키는 서버 클라이언트(createServerApi)의 queryOptions로 만든다 — 브라우저 $api와 같은 키다
export function seedOrderPreviews(queryClient: QueryClient, serverApi: ApiQueryClient, previews: Record<string, NextOrderPreview>) {
  for (const [id, preview] of Object.entries(previews)) {
    queryClient.setQueryData(serverApi.queryOptions('get', '/api/trading-cycles/{id}/preview', { params: { path: { id } } }).queryKey, preview)
  }
}
