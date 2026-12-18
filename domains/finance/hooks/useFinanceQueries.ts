'use client'

import { useCallback, useMemo } from 'react'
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
import type { AssetCompositionBasis, FinanceCategory, FinanceCategoryType } from '../model/types'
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

const UNKNOWN_CATEGORY_LABEL = '알 수 없는 카테고리'

function collectCategoryNames(categories: readonly FinanceCategory[], names: Map<string, string>) {
  for (const category of categories) {
    names.set(category.id, category.name)
    collectCategoryNames(category.children ?? [], names)
  }
  return names
}

// 집계 응답은 카테고리를 categoryId만 싣는다 — 카테고리 목록에서 이름을 찾는다(AssetForm·AssetRecordList와 같은 init이라 요청이 합쳐진다).
// 목록은 트리라 하위(children)까지 모두 담는다. 미기록 경고처럼 하위 id가 올 수 있다.
// 로딩 중에는 "…", 다 받았는데 없거나(삭제된 카테고리 등) 목록 조회가 실패하면 id 대신 "알 수 없는 카테고리"를 보인다 — UUID는 사용자에게 의미가 없다.
// 실패를 따로 보지 않으면 "…"가 로딩처럼 계속 남는다.
export function useAssetCategoryLabel(): (categoryId: string) => string {
  const { data, isError } = $api.useQuery('get', '/api/finance/categories', { params: { query: { type: 'ASSET' } } })
  const names = useMemo(() => collectCategoryNames(data?.items ?? [], new Map()), [data])
  const loaded = !!data || isError
  return useCallback(
    (categoryId: string) => names.get(categoryId) ?? (loaded ? UNKNOWN_CATEGORY_LABEL : '…'),
    [names, loaded],
  )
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
