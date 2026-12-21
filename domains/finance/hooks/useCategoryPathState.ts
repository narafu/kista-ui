'use client'

import { useEffect, useMemo, useState } from 'react'
import { getCascadeLevels, getCategoryPath } from '../lib/categoryTree'
import type { FinanceCategory } from '../model/types'

// 계단식 카테고리 Select 공통 상태 — AssetForm/TransactionFormDialog/BudgetForm가 각자
// 구현하던 동일 패턴(경로 상태 + 카테고리 쿼리 늦은 로딩 대비 복원 useEffect)을 통합한다.
// seedCategoryId가 있으면(edit/duplicate) 최초 렌더와 카테고리 쿼리 도착 후 한 번 더 경로를 복원한다
// — 다이얼로그/폼이 카테고리 쿼리 로딩보다 먼저 열릴 수 있어서다. 이미 선택된 경로가 있으면 건드리지 않는다.
// allCategories: 선택지(categories)를 좁혀 넘길 때(그룹 기록은 시스템·그룹 카테고리만) 그 전 전체 목록 — seed가 좁힌 선택지에 없어도
// 전체 목록에서 경로를 복원해 "빠졌다"(excluded)를 알릴 수 있게 한다. 생략하면 categories
export function useCategoryPathState(categories: FinanceCategory[], seedCategoryId?: string, allCategories: FinanceCategory[] = categories) {
  const [selectedPath, setSelectedPath] = useState<string[]>(() => seedPath(categories, allCategories, seedCategoryId))
  useEffect(() => {
    if (seedCategoryId && selectedPath.length === 0 && categories.length > 0) {
      setSelectedPath(seedPath(categories, allCategories, seedCategoryId))
    }
  }, [seedCategoryId, categories, allCategories, selectedPath.length])
  // 선택지(categories)가 바뀌어(예: "그룹으로 저장"을 켜 개인 카테고리가 빠짐) 고른 경로가 트리에 없으면 이어지는 앞부분만 보이고
  // categoryId는 비운다 — 조상으로 조용히 바꾸지 않는다. 선택 상태 자체는 남겨, 선택지가 돌아오면 다시 그 값이 된다.
  // excluded: 고른 카테고리가 지금 선택지에서 빠졌는가(폼이 이유를 알린다)
  const visiblePath = useMemo(() => validPrefix(categories, selectedPath), [categories, selectedPath])
  const cascadeLevels = useMemo(() => getCascadeLevels(categories, visiblePath), [categories, visiblePath])
  const excluded = visiblePath.length < selectedPath.length
  const categoryId = excluded ? '' : (visiblePath[visiblePath.length - 1] ?? '')

  return { selectedPath: visiblePath, setSelectedPath, cascadeLevels, categoryId, excluded }
}

// 트리를 루트부터 따라 내려가며 이어지는 앞부분
function validPrefix(categories: FinanceCategory[], path: string[]): string[] {
  const out: string[] = []
  let nodes = categories
  for (const id of path) {
    const node = nodes.find((n) => n.id === id)
    if (!node) break
    out.push(id)
    nodes = node.children
  }
  return out.length === path.length ? path : out
}

function seedPath(categories: FinanceCategory[], allCategories: FinanceCategory[], seedCategoryId: string | undefined): string[] {
  if (!seedCategoryId) return []
  const path = getCategoryPath(categories, seedCategoryId)
  return (path.length > 0 ? path : getCategoryPath(allCategories, seedCategoryId)).map((c) => c.id)
}
