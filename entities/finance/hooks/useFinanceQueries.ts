'use client'

import { useQuery } from '@tanstack/react-query'
import { $api } from '@shared/api/client'
import {
  assetCheckQuery,
  assetCompositionQuery,
  assetSummaryQuery,
  assetTrendQuery,
  budgetProgressQuery,
  bulkRegisterPreviewQuery,
  flowSummaryQuery,
  flowTrendQuery,
} from '../model/aggregateQueries'
import type { AssetCompositionBasis, FinanceCategoryType } from '../model/types'
import type { Period, TrendRange } from '../lib/period'

// 한 줄 목록 조회는 hook을 두지 않는다 — 소비처가 $api.useQuery('get', '/api/finance/…')를 직접 쓰고 data?.items를 읽는다.
// 여기 남는 것은 기간 정규화·placeholder·enabled·select 같은 실제 로직이 있는 것뿐이다.

// 자동 월 보정용 — 범위(from/to) 안 최신 거래일 1건만 조회한다(type 없음 = 세 타입 전체). 없으면 null.
// 무한 목록(useFinanceTransactionsInfiniteQuery)과 init이 달라(size·sort 고정) 키가 겹치지 않는다
export function useLatestTransactionDateQuery({ from, to, enabled = true }: { from: string; to: string; enabled?: boolean }) {
  return $api.useQuery(
    'get',
    '/api/finance/transactions',
    { params: { query: { from, to, sort: 'transactionDate,desc', size: 1 } } },
    { select: (page) => page.items[0]?.transactionDate ?? null, enabled },
  )
}

// 그룹 소속이어야 개인 소유 거래내역/예산을 공유 전환할 수 있다 — 공유 버튼 게이팅을
// 호출부(FinanceRecordList/BudgetManager)마다 중복 계산하지 않고 여기서 한 번만 정의한다.
// enabled=false면 그룹 목록을 조회하지 않고 false — 관리자 시스템 카테고리처럼 그룹 개념이 없는 화면용
export function useCanShareToGroup({ enabled = true }: { enabled?: boolean } = {}): boolean {
  const { data } = $api.useQuery('get', '/api/finance/groups', undefined, { enabled })
  return (data?.items.length ?? 0) > 0
}

// 월 마감 판정 스코프. kista-api는 마감 조회·저장·쓰기 가드(MonthlyClosingGuard) 전부를 실제 그룹
// 소속(findCurrentGroupId)으로 판정한다 — 1인 1그룹이라 소속 그룹 = groups[0]. 마감 목록은 개인 행과
// 그룹 행이 섞여 오므로 이 값으로 행을 고른다. 클라이언트가 그룹 스코프를 아는 유일한 지점이다.
// 그룹 목록 로딩 전에는 undefined(개인 스코프)라 호출부가 필요하면 isLoading으로 게이팅한다.
export function useMonthlyClosingScopeGroupId(): string | undefined {
  return $api.useQuery('get', '/api/finance/groups').data?.items[0]?.id
}

// ── 서버 집계. 수입/소비/저축 집계의 enabled: 자동 월 보정이 끝나기 전(기간 미확정)에는 조회하지 않게 한다.
export function useAssetSummaryQuery(month?: string) {
  return useQuery(assetSummaryQuery($api, month))
}

export function useAssetTrendQuery(range: TrendRange, endMonth?: string) {
  return useQuery(assetTrendQuery($api, range, endMonth))
}

export function useAssetCompositionQuery(basis: AssetCompositionBasis, range: TrendRange, endMonth?: string) {
  return useQuery(assetCompositionQuery($api, basis, range, endMonth))
}

export function useAssetCheckQuery(month: string) {
  return useQuery(assetCheckQuery($api, month))
}

export function useFlowSummaryQuery(type: FinanceCategoryType, period: Period, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ ...flowSummaryQuery($api, type, period), enabled })
}

export function useFlowTrendQuery(type: FinanceCategoryType, period: Period, range: TrendRange, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ ...flowTrendQuery($api, type, period, range), enabled })
}

export function useBudgetProgressQuery(type: FinanceCategoryType, period: Period, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ ...budgetProgressQuery($api, type, period), enabled })
}

export function useBulkRegisterPreviewQuery(sourceMonth: string) {
  return useQuery(bulkRegisterPreviewQuery($api, sourceMonth))
}
