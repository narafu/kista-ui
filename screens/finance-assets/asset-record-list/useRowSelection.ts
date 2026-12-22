import { useCallback, useMemo, useState } from 'react'

/** 표의 행 선택 상태. `visibleIds`는 지금 화면에 보이는 행의 id(필터·정렬 적용 뒤) */
export function useRowSelection(visibleIds: string[]) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  // 화면에 있는 행만 선택으로 센다 — 한 건 삭제·다른 탭의 변경으로 사라진 행이 선택에 남아도 세거나 지우지 않는다
  const selectedVisibleIds = useMemo(() => visibleIds.filter((id) => selectedIds.has(id)), [visibleIds, selectedIds])
  const allSelected = visibleIds.length > 0 && selectedVisibleIds.length === visibleIds.length

  function update(change: (ids: Set<string>) => void) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      change(next)
      return next
    })
  }

  // effect 의존성에 넣을 수 있게 참조를 고정한다
  const clear = useCallback(() => setSelectedIds(new Set()), [])

  return {
    selectedIds,
    selectedVisibleIds,
    allSelected,
    someSelected: selectedVisibleIds.length > 0,
    toggle: (id: string) => update((ids) => { if (!ids.delete(id)) ids.add(id) }),
    toggleAll: () => update((ids) => visibleIds.forEach((id) => (allSelected ? ids.delete(id) : ids.add(id)))),
    deselect: (removedIds: string[]) => update((ids) => removedIds.forEach((id) => ids.delete(id))),
    clear,
  }
}
