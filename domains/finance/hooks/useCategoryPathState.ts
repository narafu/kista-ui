'use client'

import { useEffect, useMemo, useState } from 'react'
import { $api } from '@shared/api/client'
import { DELETED_CATEGORY_LABEL } from '../lib/categoryIndex'
import { getCascadeLevels, getCategoryPath, groupLedgerCategories, withKeptCategory } from '../lib/categoryTree'
import type { FinanceCategory, FinanceCategoryType } from '../model/types'

// 조회 전·실패 시 useMemo 의존성 참조를 고정한다
const EMPTY_CATEGORIES: FinanceCategory[] = []

interface Options {
  type: FinanceCategoryType
  // 그룹 소유가 될 기록(공유 등록·그룹 기록 수정)인가 — 그러면 시스템·그룹 카테고리만 고를 수 있다(개인 카테고리면 서버 400)
  groupLedger: boolean
  // 처음 고른 상태로 둘 카테고리(수정·복제 원본, 빠른 등록)
  seedCategoryId?: string
  // 수정 전용 — 기록이 이미 가리키는 카테고리. 삭제됐거나 예전 그룹 기록의 개인 카테고리여도 선택지에 남겨 그대로 저장할 수 있게 한다
  keptCategoryId?: string
  // 목록에 없는(삭제된) keptCategoryId의 표시 이름
  keptCategoryName?: string
}

// 거래·자산·예산 폼의 계단식 카테고리 Select 공통 상태(목록 조회 + 장부별 선택지 + 고른 경로).
// 폼이 카테고리 목록보다 먼저 열릴 수 있어 seed 경로는 최초 렌더와 목록 도착 뒤 한 번 더 복원한다. 이미 고른 경로가 있으면 건드리지 않는다.
export function useCategoryPathState({ type, groupLedger, seedCategoryId, keptCategoryId, keptCategoryName = DELETED_CATEGORY_LABEL }: Options) {
  const categoriesQuery = $api.useQuery('get', '/api/finance/categories', { params: { query: { type } } })
  const allCategories = categoriesQuery.data?.items ?? EMPTY_CATEGORIES
  const loaded = categoriesQuery.isSuccess
  const categories = useMemo(() => {
    const options = groupLedger ? groupLedgerCategories(allCategories) : allCategories
    // 목록을 받기 전엔 "목록에 없음"을 판정할 수 없다 — 받은 뒤에만 남긴다
    return loaded ? withKeptCategory(options, allCategories, keptCategoryId, type, keptCategoryName) : options
  }, [allCategories, groupLedger, keptCategoryId, keptCategoryName, type, loaded])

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

  return { selectedPath: visiblePath, setSelectedPath, cascadeLevels, categoryId, excluded, categoriesQuery, loadFailed: categoriesQuery.isError && !categoriesQuery.data }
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

// 좁힌 선택지에 없는 seed도 전체 목록에서 경로를 찾아 둔다 — 그래야 "빠졌다"(excluded)를 알릴 수 있다
function seedPath(categories: FinanceCategory[], allCategories: FinanceCategory[], seedCategoryId: string | undefined): string[] {
  if (!seedCategoryId) return []
  const path = getCategoryPath(categories, seedCategoryId)
  return (path.length > 0 ? path : getCategoryPath(allCategories, seedCategoryId)).map((c) => c.id)
}
