import { clientFetch, fetchEither } from '@shared/lib/api-client'
import { buildQueryString } from '@shared/lib/query-string'
import type { CursorPage } from '@shared/lib/query'
import type { CancelOrdersResult, NextOrderPreview, StrategyOrder } from '../model/types'

// token 있으면 Server Component에서 kista-api 직접 호출, 없으면 Client Component에서 Route Handler 경유
export async function getStrategyOrdersPreview(strategyId: string, token?: string): Promise<NextOrderPreview> {
  return fetchEither<NextOrderPreview>(`/api/trading-cycles/${strategyId}/preview`, { method: 'GET' }, token)
}

// 계좌 단위 다음 주문 미리보기 일괄 조회 — GET /api/accounts/{accountId}/trading-cycles/previews
// 계좌 내 전략 N개를 개별 호출하는 대신 1회 요청으로 묶어 kista-api 쪽 라이브 예수금 중복 조회도 함께 줄인다
export async function getAccountOrderPreviews(accountId: string, token: string): Promise<Record<string, NextOrderPreview>> {
  return fetchEither<Record<string, NextOrderPreview>>(`/api/accounts/${accountId}/trading-cycles/previews`, { method: 'GET' }, token)
}

// 리스트 화면 Server Component 프리페치 전용 — 전략들을 계좌 단위로 묶어 배치 preview를 병렬 조회해 strategyId 맵으로 반환.
// 실패한 계좌는 생략 — 해당 계좌의 카드는 initialData 없이 클라이언트에서 개별 재조회한다
export async function getStrategyOrderPreviewsById(
  strategies: { id: string; accountId: string }[],
  token: string,
): Promise<Record<string, NextOrderPreview>> {
  const accountIds = [...new Set(strategies.map((s) => s.accountId))]
  const results = await Promise.all(
    accountIds.map((accountId) => getAccountOrderPreviews(accountId, token).catch((): Record<string, NextOrderPreview> => ({}))),
  )
  return Object.assign({}, ...results)
}

// 오늘 등록된 PLANNED + PLACED 주문 전체 취소 — DELETE /api/trading-cycles/{id}/execute
export async function cancelAllOrders(strategyId: string): Promise<CancelOrdersResult> {
  return clientFetch<CancelOrdersResult>(`/api/trading-cycles/${strategyId}/execute`, {
    method: 'DELETE',
  })
}

// 개별 주문 1건 취소 — DELETE /api/orders/{orderId}
export async function cancelOneOrder(orderId: string): Promise<void> {
  await clientFetch<void>(`/api/orders/${orderId}`, { method: 'DELETE' })
}

export interface StrategyOrdersParams {
  from?: string
  to?: string
  direction?: string
  orderType?: string
  status?: string
  cursor?: string
  size?: number
}

// 전략 주문 내역 조회(커서 페이지) — GET /api/trading-cycles/{id}/orders. 정렬은 서버 고정(trade_date DESC, id DESC)
export async function listStrategyOrders(strategyId: string, params: StrategyOrdersParams = {}): Promise<CursorPage<StrategyOrder>> {
  const query = buildQueryString({ ...params })
  return clientFetch<CursorPage<StrategyOrder>>(`/api/trading-cycles/${strategyId}/orders${query}`)
}
