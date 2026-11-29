import { fetchEither } from '@shared/lib/api-client'
import { buildQueryString } from '@shared/lib/query-string'
import type {
  CycleHistoryPage,
  DailyTransactionResult,
  PortfolioSummary,
} from '../model/types'

export async function getAccountCycleHistory(
  accountId: string,
  params: { from?: string; to?: string; cursor?: string; size?: number },
  token?: string
): Promise<CycleHistoryPage> {
  const qs = buildQueryString(params)
  return fetchEither<CycleHistoryPage>(`/api/accounts/${accountId}/cycle-history${qs}`, { method: 'GET' }, token)
}

export async function getStrategyCycleHistory(
  strategyId: string,
  params: { from?: string; to?: string; cursor?: string; size?: number },
  token?: string
): Promise<CycleHistoryPage> {
  const qs = buildQueryString(params)
  return fetchEither<CycleHistoryPage>(`/api/trading-cycles/${strategyId}/history${qs}`, { method: 'GET' }, token)
}

export async function getAccountPortfolio(accountId: string, token?: string): Promise<PortfolioSummary> {
  return fetchEither<PortfolioSummary>(`/api/accounts/${accountId}/portfolio`, { method: 'GET' }, token)
}

// 유저 스코프 배치 조회 — 보유 계좌 전체를 계좌 구분 없이 합쳐 1회 요청으로 반환
export async function getDailyTransactionsBatch(
  params: { from: string; to: string },
  token?: string
): Promise<DailyTransactionResult> {
  const q = new URLSearchParams({ from: params.from, to: params.to })
  return fetchEither<DailyTransactionResult>(`/api/daily-trades?${q}`, { method: 'GET' }, token)
}
