import { fmtKrw } from '@shared/lib/format'
import { BULK_REGISTER_MAX_ITEMS } from '@domains/finance/model/inputLimits'
import type { BulkFailedItem, BulkRegisterItem, BulkRegisterPreview, CategoryGroupNode } from '@domains/finance/model/types'

// 일괄 등록 요청 바디 — 소스월 미리보기 트리에서 포함한 줄만 대상월 말일 기록으로 바꾼다

// 포함 여부는 서버가 주지 않는 UI 상태라 기본값은 포함(true)이다.
// amount null = 사용자가 금액 칸을 비운 상태 — 0원으로 보내지 않고 확정을 막는다(0은 직접 입력한 0원)
export interface RowState {
  included: boolean
  amount: number | null
}

// 포함했는데 금액이 빈 줄 — 확정 전에 채워야 한다
export function isAmountMissing(state: RowState): boolean {
  return state.included && state.amount === null
}

export function flattenNode(node: CategoryGroupNode): BulkRegisterItem[] {
  return [...node.items, ...node.children.flatMap(flattenNode)]
}
export function flattenNodes(nodes: CategoryGroupNode[]): BulkRegisterItem[] {
  return nodes.flatMap(flattenNode)
}

// 자산·거래 어느 한쪽이라도 서버의 한 번 등록 상한을 넘는가 — 넘으면 서버가 전체를 400으로 거절한다
export function isOverBulkLimit(items: BulkRegisterPreview, rowState: (item: BulkRegisterItem) => RowState): boolean {
  return [items.asset, [...items.income, ...items.expense, ...items.saving]]
    .some((nodes) => flattenNodes(nodes).filter((item) => rowState(item).included).length > BULK_REGISTER_MAX_ITEMS)
}

// 요청 배열 순번 → 화면 행 id. 포함을 끈 줄·금액이 빈 줄은 요청에서 빠지므로 서버 failedItems[].index는 화면 순서가 아니다
export type BulkRequestRowIds = Record<BulkFailedItem['kind'], string[]>

export function toBulkRegisterBody(items: BulkRegisterPreview, rowState: (item: BulkRegisterItem) => RowState, targetDate: string) {
  const rowIds: BulkRequestRowIds = { ASSET: [], TRANSACTION: [] }
  const assets = flattenNodes(items.asset).flatMap((item) => {
    const state = rowState(item)
    if (!state.included || state.amount === null) return []
    rowIds.ASSET.push(item.id)
    return [{
      categoryId: item.categoryId,
      accountId: item.accountId,
      entryDate: targetDate,
      assetClass: item.assetClass!,
      market: item.market!,
      strategy: item.strategy,
      memo: item.memo,
      amount: state.amount,
    }]
  })
  const transactions = flattenNodes([...items.income, ...items.expense, ...items.saving]).flatMap((item) => {
    const state = rowState(item)
    if (!state.included || state.amount === null) return []
    rowIds.TRANSACTION.push(item.id)
    return [{
      categoryId: item.categoryId,
      transactionDate: targetDate,
      amount: state.amount,
      memo: item.memo,
    }]
  })
  return { body: { assets, transactions }, rowIds }
}

// 실패 항목을 화면 행에 붙인다 — 요청 순번으로 행을 찾지 못한 것(서버·화면 어긋남)은 unmatched로 남겨 목록에만 보인다
export function matchFailedRows(failedItems: BulkFailedItem[], rowIds: BulkRequestRowIds) {
  const byRow: Record<string, BulkFailedItem> = {}
  const unmatched: BulkFailedItem[] = []
  for (const failed of failedItems) {
    const rowId = rowIds[failed.kind]?.[failed.index]
    if (rowId === undefined) unmatched.push(failed)
    else byRow[rowId] = failed
  }
  return { byRow, unmatched }
}

// 행의 접근 이름·실패 목록에 쓰는 이름 — 같은 카테고리+메모 조합이 두 행 이상일 수 있어(예: 같은 가맹점 메모의 카드 결제 2건)
// 원본 금액까지 이어 붙여 행마다 고유하게 만든다
export function bulkRowLabel(item: BulkRegisterItem): string {
  return `${item.categoryName}${item.memo ? ' ' + item.memo : ''} ${fmtKrw(item.amount)}`
}
