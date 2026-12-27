'use client'

import { toCurrency, type Currency } from '@shared/lib/api-schema'
import { $api } from '@shared/api/client'
import { useUrlState } from '@shared/lib/hooks/use-url-state'

/** 선택이 없으면 USD가 있으면 USD, 없으면 첫 통화. 목록을 받기 전(undefined)에는 선택을 그대로 쓴다 */
export function resolveStatsCurrency(selected: Currency | undefined, available: Currency[] | undefined): Currency {
  if (!available) return selected ?? 'USD'
  if (selected && available.includes(selected)) return selected
  return available.length === 0 || available.includes('USD') ? 'USD' : available[0]
}

/**
 * 통계·벤치마크 공통 합산 통화 선택(주소 `currency`, 기본 USD는 적지 않는다). 통화 목록(availableCurrencies)은 요청 통화와 무관하므로 USD summary 캐시에서 읽는다.
 */
export function useStatsCurrency() {
  const [selected, setCurrencyParam] = useUrlState('currency', (raw) => toCurrency(raw) ?? undefined)
  const { data } = $api.useQuery('get', '/api/stats/summary', { params: { query: { currency: 'USD' } } })
  const options = (data?.availableCurrencies ?? []).map(toCurrency).filter((c): c is Currency => c != null)
  return { currency: resolveStatsCurrency(selected, data && options), options, setCurrency: (next: Currency) => setCurrencyParam(next === 'USD' ? null : next) }
}
