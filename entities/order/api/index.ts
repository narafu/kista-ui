import { clientFetch, fetchEither } from '@shared/lib/api-client'
import { buildQueryString } from '@shared/lib/query-string'
import type { CursorPage } from '@shared/lib/query'
import { normalizePlacedOrderBase } from '@shared/model/placed-order'
import type { PlacedOrder } from '@shared/model/placed-order'
import { toNum } from '@shared/lib/utils'
import type { AccountCashCheck, AccountHoldingsCheck, LedgerCheck, NextOrderPreview, OrderWarning, SkipReason, StrategyOrder } from '../model/types'

interface CancelOrdersResult {
  cancelledCount: number
  failedCount: number
  credentialFailedCount: number // failedCount 중 증권사 키 만료·철회 건수 — 재시도로 안 풀려 계좌 키 재등록 필요
}

function normalizeLedgerCheck(raw: unknown): LedgerCheck | null {
  if (raw == null) return null
  const r = raw as Record<string, unknown>
  return {
    remainingLedger: toNum(r.remainingLedger),
    requiredBuyUsd: toNum(r.requiredBuyUsd),
    sufficient: Boolean(r.sufficient),
    trimmed: Boolean(r.trimmed),
  }
}

function normalizeAccountCashCheck(raw: unknown): AccountCashCheck | null {
  if (raw == null) return null
  const r = raw as Record<string, unknown>
  return { availableUsd: toNum(r.availableUsd), requiredBuyUsd: toNum(r.requiredBuyUsd), correctionBuyUsd: toNum(r.correctionBuyUsd), sufficient: Boolean(r.sufficient) }
}

function normalizeAccountHoldingsCheck(raw: unknown): AccountHoldingsCheck | null {
  if (raw == null) return null
  const r = raw as Record<string, unknown>
  return { availableQuantity: toNum(r.availableQuantity), requiredSellQuantity: toNum(r.requiredSellQuantity), sufficient: Boolean(r.sufficient) }
}

// 구버전 응답(warnings 없음)은 경고 없음으로 본다 — 정보 표시일 뿐 주문 실행 판정은 서버가 한다
function normalizeWarnings(raw: unknown): OrderWarning[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((w): w is Record<string, unknown> => typeof w === 'object' && w !== null && typeof (w as Record<string, unknown>).code === 'string')
    .map((r) => ({ code: r.code as OrderWarning['code'], detail: String(r.detail ?? '') }))
}

function normalizePreview(raw: unknown): NextOrderPreview {
  const r = raw as Record<string, unknown>
  const rawPos = r.position as Record<string, unknown> | null
  const orders = (r.orders as unknown[]).map((o) => {
    const item = o as Record<string, unknown>
    return {
      ticker: String(item.ticker),
      orderType: String(item.orderType),
      timing: item.timing == null ? undefined : String(item.timing),
      direction: String(item.direction),
      quantity: Number(item.quantity),
      price: String(item.price),
    }
  })
  const position = rawPos
    ? {
        ticker: String(rawPos.ticker),
        holdings: Number(rawPos.holdings),
        averagePrice: String(rawPos.averagePrice),
        deposit: String(rawPos.deposit),
        totalAssets: String(rawPos.totalAssets),
        priceOffsetRate: String(rawPos.priceOffsetRate),
        currentRound: Number(rawPos.currentRound),
        unitAmount: String(rawPos.unitAmount),
        referencePrice: String(rawPos.referencePrice),
        targetPrice: String(rawPos.targetPrice),
      }
    : null
  const skipReason = (r.skipReason as SkipReason | null | undefined) ?? null
  const todayOrders = ((r.todayOrders as unknown[]) ?? []).map((o) => {
    const timing = (o as Record<string, unknown>).timing
    return { ...(normalizePlacedOrderBase(o) as PlacedOrder), timing: timing == null ? undefined : String(timing) }
  })
  const otherStrategiesPlannedBuyUsd = String(r.otherStrategiesPlannedBuyUsd ?? '0')
  const ledgerCheck = normalizeLedgerCheck(r.ledgerCheck)
  const accountCashCheck = normalizeAccountCashCheck(r.accountCashCheck)
  const accountHoldingsCheck = normalizeAccountHoldingsCheck(r.accountHoldingsCheck)
  const marketClosedToday = typeof r.marketClosedToday === 'boolean' ? r.marketClosedToday : undefined
  return { tradeDate: String(r.tradeDate), marketClosedToday, position, orders, skipReason, todayOrders, otherStrategiesPlannedBuyUsd, ledgerCheck, accountCashCheck, accountHoldingsCheck, warnings: normalizeWarnings(r.warnings) }
}

// token 있으면 Server Component에서 kista-api 직접 호출, 없으면 Client Component에서 Route Handler 경유
export async function getStrategyOrdersPreview(strategyId: string, token?: string): Promise<NextOrderPreview> {
  const raw = await fetchEither<unknown>(`/api/trading-cycles/${strategyId}/preview`, { method: 'GET' }, token)
  return normalizePreview(raw)
}

// 계좌 단위 다음 주문 미리보기 일괄 조회 — GET /api/accounts/{accountId}/trading-cycles/previews
// 계좌 내 전략 N개를 개별 호출하는 대신 1회 요청으로 묶어 kista-api 쪽 라이브 예수금 중복 조회도 함께 줄인다
export async function getAccountOrderPreviews(accountId: string, token: string): Promise<Record<string, NextOrderPreview>> {
  const raw = await fetchEither<Record<string, unknown>>(`/api/accounts/${accountId}/trading-cycles/previews`, { method: 'GET' }, token)
  return Object.fromEntries(Object.entries(raw).map(([id, v]) => [id, normalizePreview(v)]))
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
  const raw = await clientFetch<{ items: unknown[]; nextCursor?: string | null; hasMore: boolean }>(`/api/trading-cycles/${strategyId}/orders${query}`)
  const items = raw.items.map((o) => {
    const item = o as Record<string, unknown>
    // 전략 주문 내역 응답(Item)에는 ticker 필드가 없다 — base의 ticker는 버리고 나머지 공통 필드만 재사용한다
    const { ticker: _ticker, ...base } = normalizePlacedOrderBase(item)
    return {
      ...base,
      tradeDate: String(item.tradeDate),
      filledQuantity: item.filledQuantity != null ? Number(item.filledQuantity) : null,
      filledPrice: item.filledPrice != null ? String(item.filledPrice) : null,
    }
  })
  return { items, nextCursor: raw.nextCursor, hasMore: raw.hasMore }
}
