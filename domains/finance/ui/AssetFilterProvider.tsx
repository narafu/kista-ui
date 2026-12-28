'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { ALL_FILTER_VALUE } from './CascadingCategorySelect'

export interface AssetFilters {
  categoryPath: string[]
  assetClass: string
  market: string
  memoQuery: string
}

export const EMPTY_ASSET_FILTERS: AssetFilters = { categoryPath: [], assetClass: ALL_FILTER_VALUE, market: ALL_FILTER_VALUE, memoQuery: '' }

interface AssetFilterValue {
  filters: AssetFilters
  setFilters: (patch: Partial<AssetFilters>) => void
}

const AssetFilterContext = createContext<AssetFilterValue | null>(null)

// 자산 기록 목록의 필터 — 기록을 하나 고치고 돌아올 때마다 다시 걸지 않도록 조회 월(FinancePeriodProvider)처럼
// finance/layout.tsx에 둔다. 새로고침하면 초기화된다. 메모 검색어가 주소·접속 로그에 남지 않게 URL에는 싣지 않는다.
export function AssetFilterProvider({ children }: { children: ReactNode }) {
  const [filters, set] = useState(EMPTY_ASSET_FILTERS)
  const setFilters = useCallback((patch: Partial<AssetFilters>) => set((prev) => ({ ...prev, ...patch })), [])
  const value = useMemo(() => ({ filters, setFilters }), [filters, setFilters])
  return <AssetFilterContext.Provider value={value}>{children}</AssetFilterContext.Provider>
}

export function useAssetFilters(): AssetFilterValue {
  const value = useContext(AssetFilterContext)
  if (!value) throw new Error('useAssetFilters must be used within AssetFilterProvider')
  return value
}
