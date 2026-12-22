import { compareAssetDetail, compareCategoryPath } from '@domains/finance/lib/assetSort'
import type { CategoryIndex } from '@domains/finance/lib/categoryIndex'
import type { AssetSnapshot } from '@domains/finance/model/types'
import type { MetaBundle } from '@domains/meta/model/types'
import { ALL_FILTER_VALUE, type AssetFilterValue } from './AssetRecordFilters'
import type { AssetRowContext, SortKey } from './AssetRecordRows'

// 자산 기록 목록의 필터·정렬 계산 — 서버가 선택한 달의 기록 전량만 주므로 그 안의 즉시 반응은 클라이언트가 한다

export interface AssetRecordFilter {
  // 고른 카테고리와 그 하위 전부의 id. null이면 전체
  categorySubtreeIds: Set<string> | null
  assetClass: AssetFilterValue
  market: AssetFilterValue
  memoQuery: string
}

export function filterAssetRecords(snapshots: AssetSnapshot[], { categorySubtreeIds, assetClass, market, memoQuery }: AssetRecordFilter): AssetSnapshot[] {
  const q = memoQuery.trim().toLowerCase()
  return snapshots.filter((snapshot) =>
    (categorySubtreeIds === null || categorySubtreeIds.has(snapshot.categoryId)) &&
    (assetClass === ALL_FILTER_VALUE || snapshot.assetClass === assetClass) &&
    (market === ALL_FILTER_VALUE || snapshot.market === market) &&
    (q === '' || (snapshot.memo?.toLowerCase().includes(q) ?? false)),
  )
}

interface SortOptions {
  sortKey: SortKey
  sortDirection: 'asc' | 'desc'
  categoryIndex: CategoryIndex
  meta: Pick<MetaBundle, 'assetClasses' | 'markets'>
  labelOf: AssetRowContext['labelOf']
}

// 표에 보이는 값 그대로 비교한다. 값이 없으면(null·빈 문자열) null
function sortValue(snapshot: AssetSnapshot, sortKey: SortKey, labelOf: SortOptions['labelOf']): string | number | null {
  switch (sortKey) {
    case 'entryDate': return snapshot.entryDate
    case 'amount': return snapshot.amount
    case 'owner': return snapshot.accountOwner || null
    case 'institution': return snapshot.accountInstitution || null
    case 'accountName': return snapshot.accountName || null
    case 'strategy': return snapshot.strategy || null
    case 'market': return labelOf('markets', snapshot.market) || null
    case 'assetClass': return labelOf('assetClasses', snapshot.assetClass) || null
    case 'memo': return snapshot.memo || null
    default: return null
  }
}

/**
 * 기본 정렬은 카테고리 헤더 asc = 공용 체인(카테고리 경로→소유자→기관→계좌명→전략→시장→자산군→금액 큰 순→메모→id, 일괄등록 투자 섹션과 동일).
 * 다른 헤더는 그 값으로 먼저 정렬하고, 값이 없는 행은 방향과 무관하게 맨 아래, 동점은 체인 asc로 순서를 고정한다.
 */
export function sortAssetRecords(records: AssetSnapshot[], { sortKey, sortDirection, categoryIndex, meta, labelOf }: SortOptions): AssetSnapshot[] {
  const sign = sortDirection === 'asc' ? 1 : -1
  const chain = (a: AssetSnapshot, b: AssetSnapshot) =>
    compareCategoryPath(categoryIndex.get(a.categoryId)?.path, categoryIndex.get(b.categoryId)?.path) ||
    compareAssetDetail(a, b, meta)
  if (sortKey === 'category') return [...records].sort((a, b) => sign * chain(a, b))
  return [...records].sort((a, b) => {
    const va = sortValue(a, sortKey, labelOf)
    const vb = sortValue(b, sortKey, labelOf)
    if (va === null || vb === null) return va === vb ? chain(a, b) : va === null ? 1 : -1
    const diff = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'ko')
    return sign * diff || chain(a, b)
  })
}
