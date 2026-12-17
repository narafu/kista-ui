'use client'

import { useMemo } from 'react'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ALL_FILTER_VALUE, CascadingCategorySelect } from '@domains/finance/ui/CascadingCategorySelect'
import type { EnumMeta } from '@domains/meta/model/types'
import type { FinanceCategory } from '@domains/finance/model/types'
import { getCascadeLevels } from '@domains/finance/lib/categoryTree'

export { ALL_FILTER_VALUE }
export type AssetFilterValue = typeof ALL_FILTER_VALUE | string

interface Props {
  categoryTree: FinanceCategory[]
  categoryPath: string[]
  assetClass: AssetFilterValue
  market: AssetFilterValue
  memoQuery: string
  assetClasses: EnumMeta[]
  markets: EnumMeta[]
  onCategoryPathChange: (path: string[]) => void
  onAssetClassChange: (value: AssetFilterValue) => void
  onMarketChange: (value: AssetFilterValue) => void
  onMemoQueryChange: (value: string) => void
}

// 기준월은 페이지 상단 AssetOverview의 select와 통일돼 여기 자체 필터로는 없다 — 카테고리·자산군·시장
// 순으로 배치한다. 모바일은 grid-cols-2라 자연스럽게 1행(카테고리·자산군)·2행(시장)이 된다.
export function AssetRecordFilters({
  categoryTree,
  categoryPath,
  assetClass,
  market,
  memoQuery,
  assetClasses,
  markets,
  onCategoryPathChange,
  onAssetClassChange,
  onMarketChange,
  onMemoQueryChange,
}: Props) {
  const assetClassOptions = [[ALL_FILTER_VALUE, '자산군 전체'], ...assetClasses.map((c) => [c.code, c.label] as const)] as const
  const marketOptions = [[ALL_FILTER_VALUE, '시장 전체'], ...markets.map((m) => [m.code, m.label] as const)] as const

  // 계단식 카테고리 필터: 특정 depth에서 멈추면 그 하위 전부를 포함해 매칭한다(AssetRecordList의
  // collectSubtreeIds 참고).
  const cascadeLevels = useMemo(() => getCascadeLevels(categoryTree, categoryPath), [categoryTree, categoryPath])

  return (
    <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center lg:flex-wrap">
      <div className="flex flex-wrap gap-2">
        <CascadingCategorySelect levels={cascadeLevels} path={categoryPath} onPathChange={onCategoryPathChange} className="w-full lg:w-36" />
      </div>

      <Select items={assetClassOptions.map(([value, label]) => ({ value, label }))} value={assetClass} onValueChange={(value) => { if (value) onAssetClassChange(value) }}>
        <SelectTrigger aria-label="자산군" className="w-full lg:w-32"><SelectValue /></SelectTrigger>
        <SelectContent>
          {assetClassOptions.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select items={marketOptions.map(([value, label]) => ({ value, label }))} value={market} onValueChange={(value) => { if (value) onMarketChange(value) }}>
        <SelectTrigger aria-label="시장" className="w-full lg:w-32"><SelectValue /></SelectTrigger>
        <SelectContent>
          {marketOptions.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
      {/* 메모 검색은 서버 파라미터가 없어 클라이언트에서 거른다(한 달 전량을 받아 둔 상태). 마크업은 거래 목록과 같다 */}
      <Input
        type="search"
        value={memoQuery}
        onChange={(e) => onMemoQueryChange(e.target.value)}
        placeholder="메모 검색"
        aria-label="메모 검색"
        className="col-span-2 w-full lg:col-span-1 lg:w-48"
      />
    </div>
  )
}
