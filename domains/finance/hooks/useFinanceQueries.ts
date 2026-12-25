'use client'

import { useCallback, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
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
  latestTransactionQuery,
} from '../model/aggregateQueries'
import type { AssetCompositionBasis, FinanceCategory, FinanceCategoryType } from '../model/types'
import type { Period, TrendRange } from '../lib/period'
import { DELETED_CATEGORY_LABEL } from '../lib/categoryIndex'

const UNKNOWN_CATEGORY_LABEL = '알 수 없는 카테고리'

// 한 줄 목록 조회는 hook을 두지 않는다 — 소비처가 $api.useQuery('get', '/api/finance/…')를 직접 쓰고 data?.items를 읽는다.
// 여기 남는 것은 기간 정규화·placeholder·enabled·select 같은 실제 로직이 있는 것뿐이다.

// 자동 월 보정용 — 오늘 기준 12개월 안 최신 거래일(없으면 null). 키는 latestTransactionQuery(서버 프리페치와 공유)
export function useLatestTransactionDateQuery({ todayMonth, enabled = true }: { todayMonth: string; enabled?: boolean }) {
  const options = latestTransactionQuery($api, todayMonth)
  const queryClient = useQueryClient()
  const query = useQuery({ ...options, select: (page) => page.items[0]?.transactionDate ?? null, enabled })
  // 시간이 지나 낡은 것과 달리, 등록·삭제가 무효화한 값은 틀렸을 수 있다 — 다시 받는 동안 true
  const isOutdated = query.isFetching && queryClient.getQueryState(options.queryKey)?.isInvalidated === true
  return { data: query.data, isLoading: query.isLoading, isOutdated }
}

// 그룹 소속이어야 개인 소유 거래내역/예산을 공유 전환할 수 있다 — 공유 버튼 게이팅을
// 호출부(FinanceRecordList/BudgetManager)마다 중복 계산하지 않고 여기서 한 번만 정의한다.
// enabled=false면 그룹 목록을 조회하지 않고 false — 관리자 시스템 카테고리처럼 그룹 개념이 없는 화면용
export function useCanShareToGroup({ enabled = true }: { enabled?: boolean } = {}): boolean {
  const { data } = $api.useQuery('get', '/api/finance/groups', undefined, { enabled })
  return (data?.items.length ?? 0) > 0
}

function collectCategoryNames(categories: readonly FinanceCategory[], names: Map<string, string>) {
  for (const category of categories) {
    names.set(category.id, category.name)
    collectCategoryNames(category.children ?? [], names)
  }
  return names
}

// 집계 응답은 카테고리를 categoryId만 싣는다 — 카테고리 목록에서 이름을 찾는다(AssetForm·AssetRecordList와 같은 init이라 요청이 합쳐진다).
// 목록은 트리라 하위(children)까지 모두 담는다. 미기록 경고처럼 하위 id가 올 수 있다.
// 자산 집계는 고정 L1 뒤에 사용자 루트(목록에 있어 이름이 나온다)와 기록이 가리키는 삭제된 루트(목록에 없다)를 싣는다.
// 로딩 중에는 "…", 다 받았는데 없으면(삭제된 카테고리) id 대신 "삭제된 카테고리"를 보인다 — UUID는 사용자에게 의미가 없다.
// 목록 조회가 실패하면 삭제 여부를 알 수 없어 "알 수 없는 카테고리"다 — 실패를 따로 보지 않으면 "…"가 로딩처럼 계속 남는다.
export function useAssetCategoryLabel(): (categoryId: string) => string {
  return useAssetCategoryLookup().labelOf
}

// labelOf에 더해 isDeleted — 목록을 다 받았는데 없는 id(삭제된 루트)인가. 그 카테고리로는 기록 목록을 거를 수 없어
// 카테고리별 현황 행을 누를 수 없게 한다(로딩 중·조회 실패는 삭제로 보지 않는다)
export function useAssetCategoryLookup(): { labelOf: (categoryId: string) => string; isDeleted: (categoryId: string) => boolean } {
  const { data, isError } = $api.useQuery('get', '/api/finance/categories', { params: { query: { type: 'ASSET' } } })
  const names = useMemo(() => collectCategoryNames(data?.items ?? [], new Map()), [data])
  const labelOf = useCallback(
    (categoryId: string) => names.get(categoryId) ?? (data ? DELETED_CATEGORY_LABEL : isError ? UNKNOWN_CATEGORY_LABEL : '…'),
    [names, data, isError],
  )
  const isDeleted = useCallback((categoryId: string) => !!data && !names.has(categoryId), [names, data])
  return { labelOf, isDeleted }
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
