import type { FinanceCategory, FinanceCategoryType } from '../model/types'

// id까지의 조상 경로(루트부터 자기 자신까지)를 반환한다. 없으면 빈 배열.
// 계단식 Select의 초기 선택 상태를 기존 categoryId로부터 복원할 때 사용한다.
export function getCategoryPath(categories: FinanceCategory[], id: string): FinanceCategory[] {
  for (const c of categories) {
    if (c.id === id) return [c]
    const childPath = getCategoryPath(c.children, id)
    if (childPath.length > 0) return [c, ...childPath]
  }
  return []
}

// id 노드 자신 + 그 아래 모든 하위 카테고리 id를 반환한다. 계단식 필터가 중간 depth에서
// 멈췄을 때(예: 3단 트리에서 2단만 선택) 그 하위 전부를 매칭하는 용도로 쓴다.
export function collectSubtreeIds(categories: FinanceCategory[], id: string): string[] {
  const path = getCategoryPath(categories, id)
  const node = path[path.length - 1]
  if (!node) return []

  const ids: string[] = [node.id]
  function walk(children: FinanceCategory[]) {
    for (const c of children) {
      ids.push(c.id)
      walk(c.children)
    }
  }
  walk(node.children)
  return ids
}

// selectedPath(각 단계에서 선택한 categoryId)를 기준으로 렌더링할 계단식 Select 단(레벨)을 계산한다.
// 마지막으로 선택한 노드에 children이 있을 때만 다음 단을 추가하므로, 트리 깊이가 늘어나도
// 이 함수 호출부는 그대로 유지된다.
// sortCategoryTree로 전체 트리를 미리 정렬해두면(재귀 정렬이라 한 번으로 모든 depth를 커버) 이후
// 단(level) 전환은 이미 정렬된 children을 그대로 쓴다 — 계단식 Select를 쓰는 모든 소비처가 이 함수
// 하나를 거치므로 동순위(가나다) tie-break이 여기 한 곳에만 있으면 전부에 적용된다.
export function getCascadeLevels(categories: FinanceCategory[], selectedPath: string[]): FinanceCategory[][] {
  const sorted = sortCategoryTree(categories)
  const levels: FinanceCategory[][] = [sorted]
  let nodes = sorted
  for (const id of selectedPath) {
    const selected = nodes.find((n) => n.id === id)
    if (!selected || selected.children.length === 0) break
    nodes = selected.children
    levels.push(nodes)
  }
  return levels
}

// 경로에서 지금 트리에 이어지는 앞부분만 남긴다 — 그대로면 같은 배열을 돌려준다. 트리를 받기 전(빈 배열)에는 판정하지 않는다
export function existingCategoryPath(categories: FinanceCategory[], path: string[]): string[] {
  if (categories.length === 0) return path
  let nodes = categories
  for (const [depth, id] of path.entries()) {
    const node = nodes.find((n) => n.id === id)
    if (!node) return path.slice(0, depth)
    nodes = node.children
  }
  return path
}

// sortOrder 오름차순, 동순위는 가나다순(ko locale)으로 트리 전체(재귀)를 정렬한 새 배열을 반환한다.
// 관리자 화면이 정렬순서 0을 허용하면서(일반 사용자는 1부터) 동순위 충돌이 늘어 표시 순서 tie-break이 필요해졌다.
export function sortCategoryTree(categories: FinanceCategory[]): FinanceCategory[] {
  return [...categories]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ko'))
    .map((c) => ({ ...c, children: sortCategoryTree(c.children) }))
}

// 수입·소비·저축 추이의 카테고리 계열 순서 — 트리 루트(sortOrder·가나다) 뒤에 트리에 없는 루트(삭제된 카테고리 —
// 서버가 합계에 넣어 byCategory에 싣는다)를 응답 순서대로 붙인다. 트리 루트만 그리면 카테고리별 선의 합이 합계 선과 어긋난다
export function orderedFlowRootIds(categoryTree: FinanceCategory[], points: readonly { byCategory: readonly { categoryId: string }[] }[]): string[] {
  const ids = new Set(sortCategoryTree(categoryTree).map((c) => c.id))
  for (const point of points) {
    for (const entry of point.byCategory) ids.add(entry.categoryId)
  }
  return [...ids]
}

// 그룹 소유가 될 기록(공유 등록·그룹 기록 수정 — 거래·자산·예산)이 쓸 수 있는 카테고리 — 시스템과 그 그룹 카테고리만.
// 개인 카테고리를 붙인 그룹 기록은 그룹원마다 합계가 달라져 kista-api가 400으로 거부한다. 목록의 그룹 카테고리는
// 모두 지금 그룹 것이다(1인 1그룹, 목록은 내 개인 ∪ 현재 그룹 ∪ 시스템). 개인 부모 아래는 통째로 빠진다
export function groupLedgerCategories(categories: FinanceCategory[]): FinanceCategory[] {
  return categories
    .filter((c) => c.system || !!c.groupId)
    .map((c) => ({ ...c, children: groupLedgerCategories(c.children) }))
}

// 수정 폼이 기록이 이미 가리키는 카테고리를 선택지에 남긴다 — 서버는 그대로 둔 카테고리를 다시 검사하지 않아 그 값으로 저장된다.
// 선택지(options)에 없으면, 전체 목록(all)에 있는 것(예전 그룹 기록의 개인 카테고리)은 그 경로를 선택지 트리에 이어 붙이고,
// 목록에도 없는 것(삭제된 카테고리)은 최상위 끝에 fallbackName 노드로 붙인다
export function withKeptCategory(
  options: FinanceCategory[],
  all: FinanceCategory[],
  keptId: string | undefined,
  type: FinanceCategoryType,
  fallbackName: string,
): FinanceCategory[] {
  if (!keptId || getCategoryPath(options, keptId).length > 0) return options
  const path = getCategoryPath(all, keptId)
  if (path.length > 0) return graftPath(options, path)
  return [...options, { id: keptId, type, name: fallbackName, sortOrder: Number.MAX_SAFE_INTEGER, system: false, children: [] }]
}

// path(루트→대상)를 트리에 잇는다 — 이미 있는 조상은 그대로 따라 내려가고, 없는 곳부터 그 사슬을 붙인다
function graftPath(nodes: FinanceCategory[], path: FinanceCategory[]): FinanceCategory[] {
  const [head, ...rest] = path
  if (!head) return nodes
  const existing = nodes.find((n) => n.id === head.id)
  if (existing) return nodes.map((n) => (n === existing ? { ...n, children: graftPath(n.children, rest) } : n))
  return [...nodes, chainOf(path)]
}

function chainOf([head, ...rest]: FinanceCategory[]): FinanceCategory {
  return { ...head, children: rest.length > 0 ? [chainOf(rest)] : [] }
}
