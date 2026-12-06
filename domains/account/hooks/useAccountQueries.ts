'use client'

import { $api } from '@shared/api/client'
import type { operations } from '@shared/lib/api-types'
import { sortMockLast } from '../model/sortAccounts'

export function useAccountsQuery(options?: { enabled?: boolean }) {
  return $api.useQuery('get', '/api/accounts', undefined, {
    // 모의계좌를 항상 마지막에 — 계좌를 나열하는 모든 화면(목록·필터·선택지)이 이 순서를 따른다.
    // 캐시는 서버 순서 그대로라 등록·수정 후 캐시 갱신(upsert)이 섞어 놓아도 다시 정렬된다
    select: (data) => sortMockLast(data.items),
    enabled: options?.enabled ?? true,
  })
}

export type PriceMap = Record<string, number>
// 스펙은 종목 enum — 종목은 메타가 SSOT라 string으로 받는다
type PriceTickers = operations['getPrices']['parameters']['query']['tickers']

// 라이브 시세(staleTime 0 — STALE_TIMES). 키의 종목은 정렬해 같은 집합이면 같은 키다
export function useAccountPricesQuery(accountId: string, tickers: string[], options?: { enabled?: boolean }) {
  return $api.useQuery(
    'get',
    '/api/accounts/{accountId}/prices',
    { params: { path: { accountId }, query: { tickers: [...tickers].sort() as PriceTickers } } },
    {
      // 시세를 못 받은 종목(null)은 빼서 소비처가 '가격 모름'으로 다루게 한다(0원으로 보이지 않게)
      select: (data): PriceMap =>
        Object.fromEntries(data.prices.flatMap(({ ticker, price }) => (price == null ? [] : [[ticker, price]]))),
      enabled: options?.enabled !== false && !!accountId && tickers.length > 0,
    },
  )
}
