import { keepPreviousData } from '@tanstack/react-query'
import type { ApiQueryClient } from '@shared/api/client'
import { monthEndDate, monthStartDate, shiftMonth, type Period, type TrendRange } from '../lib/period'
import type { AssetCompositionBasis, FinanceCategoryType } from './types'

// 서버 집계 쿼리 옵션 — 서버 prefetch(createServerApi(token))와 브라우저($api)가 이 함수 하나로 같은 키를 만든다.
// 여기 남는 이유는 실제 로직이 있어서다: 기간 정규화(연간 month → YYYY-01, TrendRange 'all' → 생략)와
// 키(월·모드·기간)가 바뀌는 동안 이전 응답을 유지하는 placeholderData(카드가 로딩으로 깜빡이지 않게 — 카드의
// isLoading은 placeholder가 있으면 false). 무효화는 전역 규칙이 /api/finance 아래 GET을 전부 덮는다(cachePolicy R1b).

// TrendRange 'all'은 range·months를 생략해 서버가 전체 기간을 쓰게 한다
function rangeParam(range: TrendRange): number | undefined {
  return range === 'all' ? undefined : range
}

// 연간 모드 집계는 서버(kista-api FlowPeriod)가 선택 연도만 쓴다(mm은 무시). 월간 탭에서 보던 달이 남은 mm을
// 키·요청에서 지워 같은 연도의 중복 캐시를 없앤다
function flowQuery(type: FinanceCategoryType, { month, mode }: Period) {
  return mode === 'yearly'
    ? { type, mode: 'YEARLY' as const, month: `${month.slice(0, 4)}-01` }
    : { type, mode: 'MONTHLY' as const, month }
}

const keep = { placeholderData: keepPreviousData }

// 수입/소비/저축 탭 자동 월 보정용 — 오늘 기준 12개월 안 최신 거래 1건(type 없음 = 세 타입 전체).
// 범위를 보고 있는 달이 아니라 오늘로 잡아 키가 고정된다 — (flow)/layout.tsx가 같은 키로 프리페치한다.
// 무한 목록(useFinanceTransactionsInfiniteQuery)과 init이 달라(size·sort 고정) 키가 겹치지 않는다
export const latestTransactionQuery = (api: ApiQueryClient, todayMonth: string) =>
  api.queryOptions('get', '/api/finance/transactions', {
    params: { query: { from: monthStartDate(shiftMonth(todayMonth, -11)), to: monthEndDate(todayMonth), sort: 'transactionDate,desc', size: 1 } },
  })

// month 생략 = 서버가 최근 기록 월로 응답한다(자산 탭 기본 월). 생략 키는 page prefetch와 같아야 한다
export const assetSummaryQuery = (api: ApiQueryClient, month?: string) =>
  api.queryOptions('get', '/api/finance/asset-snapshots/summary', { params: { query: { month } } }, keep)

export const assetTrendQuery = (api: ApiQueryClient, range: TrendRange, endMonth?: string) =>
  api.queryOptions('get', '/api/finance/asset-snapshots/trend', { params: { query: { months: rangeParam(range), endMonth } } }, keep)

export const assetCompositionQuery = (api: ApiQueryClient, basis: AssetCompositionBasis, range: TrendRange, endMonth?: string) =>
  api.queryOptions('get', '/api/finance/asset-snapshots/composition', { params: { query: { basis, months: rangeParam(range), endMonth } } }, keep)

export const assetCheckQuery = (api: ApiQueryClient, month: string) =>
  api.queryOptions('get', '/api/finance/asset-snapshots/check', { params: { query: { month } } }, keep)

export const flowSummaryQuery = (api: ApiQueryClient, type: FinanceCategoryType, period: Period) =>
  api.queryOptions('get', '/api/finance/transactions/summary', { params: { query: flowQuery(type, period) } }, keep)

// range: 버킷 수(1~120). 생략하면 가장 오래된 거래부터 전체
export const flowTrendQuery = (api: ApiQueryClient, type: FinanceCategoryType, period: Period, range: TrendRange) =>
  api.queryOptions('get', '/api/finance/transactions/trend', { params: { query: { ...flowQuery(type, period), range: rangeParam(range) } } }, keep)

export const budgetProgressQuery = (api: ApiQueryClient, type: FinanceCategoryType, period: Period) =>
  api.queryOptions('get', '/api/finance/transactions/budget-progress', { params: { query: flowQuery(type, period) } }, keep)

// 소스월의 자산·수입·소비·저축 기록을 카테고리 계층 그룹 트리로 받는다(정렬은 서버)
export const bulkRegisterPreviewQuery = (api: ApiQueryClient, sourceMonth: string) =>
  api.queryOptions('get', '/api/finance/bulk-register/preview', { params: { query: { sourceMonth } } }, keep)
