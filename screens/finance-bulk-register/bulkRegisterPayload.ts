import type { BulkRegisterItem, BulkRegisterPreview, CategoryGroupNode } from '@domains/finance/model/types'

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

export function toBulkRegisterBody(items: BulkRegisterPreview, rowState: (item: BulkRegisterItem) => RowState, targetDate: string) {
  const assets = flattenNodes(items.asset).flatMap((item) => {
    const state = rowState(item)
    return state.included && state.amount !== null ? [{
      categoryId: item.categoryId,
      accountId: item.accountId,
      entryDate: targetDate,
      assetClass: item.assetClass!,
      market: item.market!,
      strategy: item.strategy,
      memo: item.memo,
      amount: state.amount,
    }] : []
  })
  const transactions = flattenNodes([...items.income, ...items.expense, ...items.saving]).flatMap((item) => {
    const state = rowState(item)
    return state.included && state.amount !== null ? [{
      categoryId: item.categoryId,
      transactionDate: targetDate,
      amount: state.amount,
      memo: item.memo,
    }] : []
  })
  return { assets, transactions }
}
