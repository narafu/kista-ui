import { useMemo, useState } from 'react'
import type { BulkRegisterItem, BulkRegisterPreview } from '@domains/finance/model/types'
import { flattenNodes, isAmountMissing, isOwnershipChanged, initialRowState, isOverBulkLimit, type RowState } from './bulkRegisterPayload'

/**
 * 일괄 등록 미리보기 줄의 화면 상태(포함 여부·고친 금액·등록할 소유)와 그 집계.
 * 소스월에 실제로 등록된 데이터만 매번 다시 조회해 만드는 목록이라, 제외 토글을 끈 항목은
 * 다음 달 미리보기에도 자동으로 다시 나타나지 않는다 — 별도로 "제외 이력"을 저장하지 않는다.
 * 포함 여부는 서버가 주지 않는 UI 상태라 기본값은 포함(true)이다.
 * savedRows(이 월 조합으로 이미 저장된 줄과 보낸 값)는 보낸 값 그대로 보이고 늘 포함에서 빠진다 — 서버에 멱등 키가 없어 다시 보내면 중복 등록된다.
 */
export function useBulkRegisterRows(preview: BulkRegisterPreview, savedRows: ReadonlyMap<string, RowState>) {
  const [rowStates, setRowStates] = useState<Record<string, RowState>>({})

  function rowState(item: BulkRegisterItem): RowState {
    const saved = savedRows.get(item.id)
    return saved ? { ...saved, included: false } : rowStates[item.id] ?? initialRowState(item)
  }

  function updateRow(item: BulkRegisterItem, patch: Partial<RowState>) {
    setRowStates((prev) => ({ ...prev, [item.id]: { ...(prev[item.id] ?? initialRowState(item)), ...patch } }))
  }

  // 그룹(섹션/대분류/중분류/소분류) 전체 토글 — 부분 선택 상태는 무시하고 하위 전체를 받은
  // 값으로 맞춘다. 헤더 Switch는 하위 전체 포함일 때만 checked라 부분 선택 중 클릭하면
  // 항상 전체 on부터 시작한다. 상위 레벨을 끄면 하위 모든 레벨이 함께 꺼지는 계층 동작이다.
  function setItemsIncluded(items: BulkRegisterItem[], included: boolean) {
    setRowStates((prev) => {
      const next = { ...prev }
      for (const item of items) {
        next[item.id] = { ...(prev[item.id] ?? initialRowState(item)), included }
      }
      return next
    })
  }

  const allItems = useMemo(
    () => flattenNodes([...preview.asset, ...preview.income, ...preview.expense, ...preview.saving]),
    [preview],
  )

  return {
    allItems,
    rowState,
    isSaved: (item: BulkRegisterItem) => savedRows.has(item.id),
    updateRow,
    setItemsIncluded,
    includedCount: allItems.filter((item) => rowState(item).included).length,
    missingAmountCount: allItems.filter((item) => isAmountMissing(rowState(item))).length,
    // 원본(소스월) 금액에서 바꾼 줄 수 — 하단 요약 바에서 무엇을 손댔는지 확인하게 한다
    changedCount: allItems.filter((item) => {
      const state = rowState(item)
      return state.included && state.amount !== item.amount
    }).length,
    // 소유를 바꾼 줄 수 — 잘못 눌러 개인 기록이 그룹에 공개되는 것을 확정 전에 알아채게 한다
    ownershipChangedCount: allItems.filter((item) => {
      const state = rowState(item)
      return state.included && isOwnershipChanged(item, state)
    }).length,
    overLimit: isOverBulkLimit(preview, rowState),
  }
}

export type BulkRegisterRows = ReturnType<typeof useBulkRegisterRows>
