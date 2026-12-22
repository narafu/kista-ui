import { describe, expect, it } from 'vitest'
import type { FinanceCategory } from '../model/types'
import { collectSubtreeIds, getCascadeLevels, getCategoryPath, groupLedgerCategories, orderedFlowRootIds, sortCategoryTree, withKeptCategory } from './categoryTree'

function category(overrides: Partial<FinanceCategory> & { id: string; name: string }): FinanceCategory {
  return { type: 'ASSET', sortOrder: 0, system: false, children: [], ...overrides }
}

// L1 > L2 > L3 3단 트리 — depth가 2단을 넘어가도 정상 동작하는지 검증한다.
// sortOrder를 서로 다르게 줘 getCascadeLevels의 sortCategoryTree 정렬(동순위 가나다 tie-break)이
// 이 트리의 배열 순서를 바꾸지 않게 한다 — 이 테스트들은 정렬이 아니라 depth 순회를 검증한다.
const TREE: FinanceCategory[] = [
  category({
    id: 'l1-a',
    name: '투자',
    sortOrder: 1,
    children: [
      category({
        id: 'l2-a',
        name: '주식',
        sortOrder: 1,
        children: [category({ id: 'l3-a', name: '국내주식', sortOrder: 1, children: [] })],
      }),
    ],
  }),
  category({ id: 'l1-b', name: '예적금', sortOrder: 2, children: [] }),
]

describe('getCategoryPath', () => {
  it('leaf까지의 조상 경로를 루트부터 반환한다', () => {
    expect(getCategoryPath(TREE, 'l3-a').map((c) => c.id)).toEqual(['l1-a', 'l2-a', 'l3-a'])
  })

  it('children이 없는 L1 노드는 자기 자신만 반환한다', () => {
    expect(getCategoryPath(TREE, 'l1-b').map((c) => c.id)).toEqual(['l1-b'])
  })

  it('존재하지 않는 id는 빈 배열을 반환한다', () => {
    expect(getCategoryPath(TREE, 'missing')).toEqual([])
  })
})

describe('collectSubtreeIds', () => {
  it('중간 depth 노드는 자기 자신 + 하위 전부를 반환한다', () => {
    expect(collectSubtreeIds(TREE, 'l2-a')).toEqual(['l2-a', 'l3-a'])
  })

  it('leaf 노드는 자기 자신만 반환한다', () => {
    expect(collectSubtreeIds(TREE, 'l3-a')).toEqual(['l3-a'])
  })

  it('존재하지 않는 id는 빈 배열을 반환한다', () => {
    expect(collectSubtreeIds(TREE, 'missing')).toEqual([])
  })
})

describe('getCascadeLevels', () => {
  it('선택 없음이면 루트 레벨만 반환한다', () => {
    expect(getCascadeLevels(TREE, [])).toEqual([TREE])
  })

  it('children이 있는 노드를 선택할 때마다 다음 레벨을 추가한다', () => {
    const levels = getCascadeLevels(TREE, ['l1-a', 'l2-a'])
    expect(levels.map((l) => l.map((c) => c.id))).toEqual([
      ['l1-a', 'l1-b'],
      ['l2-a'],
      ['l3-a'],
    ])
  })

  it('children이 없는 노드를 선택하면 그 이후 레벨을 만들지 않는다', () => {
    const levels = getCascadeLevels(TREE, ['l1-b'])
    expect(levels.map((l) => l.map((c) => c.id))).toEqual([['l1-a', 'l1-b']])
  })

  it('동순위(sortOrder 동일) 노드는 가나다순으로 정렬해 반환한다 — 계단식 Select 전 소비처 공용 tie-break', () => {
    const tied: FinanceCategory[] = [
      category({ id: 'a', name: '나비', sortOrder: 0 }),
      category({ id: 'b', name: '가재', sortOrder: 0 }),
    ]
    expect(getCascadeLevels(tied, [])[0].map((c) => c.id)).toEqual(['b', 'a'])
  })
})

describe('sortCategoryTree', () => {
  it('sortOrder 오름차순으로 정렬한다', () => {
    const tree = [
      category({ id: 'a', name: '나', sortOrder: 2 }),
      category({ id: 'b', name: '가', sortOrder: 1 }),
    ]
    expect(sortCategoryTree(tree).map((c) => c.id)).toEqual(['b', 'a'])
  })

  it('sortOrder가 같으면 가나다순으로 정렬한다', () => {
    const tree = [
      category({ id: 'a', name: '다람쥐', sortOrder: 0 }),
      category({ id: 'b', name: '가나다', sortOrder: 0 }),
      category({ id: 'c', name: '나비', sortOrder: 0 }),
    ]
    expect(sortCategoryTree(tree).map((c) => c.id)).toEqual(['b', 'c', 'a'])
  })

  it('children도 재귀적으로 같은 규칙으로 정렬한다', () => {
    const tree = [
      category({
        id: 'l1',
        name: '루트',
        sortOrder: 0,
        children: [
          category({ id: 'l2-b', name: '나', sortOrder: 0 }),
          category({ id: 'l2-a', name: '가', sortOrder: 0 }),
        ],
      }),
    ]
    expect(sortCategoryTree(tree)[0].children.map((c) => c.id)).toEqual(['l2-a', 'l2-b'])
  })

  it('원본 배열을 변경하지 않는다', () => {
    const tree = [category({ id: 'a', name: '나', sortOrder: 2 }), category({ id: 'b', name: '가', sortOrder: 1 })]
    sortCategoryTree(tree)
    expect(tree.map((c) => c.id)).toEqual(['a', 'b'])
  })
})

describe('orderedFlowRootIds', () => {
  it('트리 루트(정렬순) 뒤에 트리에 없는 루트(삭제된 카테고리)를 응답 순서대로 붙인다', () => {
    const points = [
      { byCategory: [{ categoryId: 'l1-b' }, { categoryId: 'gone-1' }] },
      { byCategory: [{ categoryId: 'gone-2' }, { categoryId: 'gone-1' }, { categoryId: 'l1-a' }] },
    ]
    expect(orderedFlowRootIds(TREE, points)).toEqual(['l1-a', 'l1-b', 'gone-1', 'gone-2'])
  })

  it('응답이 없으면 트리 루트만', () => {
    expect(orderedFlowRootIds(TREE, [])).toEqual(['l1-a', 'l1-b'])
  })
})

// 시스템 부모 아래 개인·그룹 하위, 개인 루트, 그룹 루트
const LEDGER_TREE: FinanceCategory[] = [
  category({ id: 'sys', name: '생활', system: true, children: [
    category({ id: 'sys-mine', name: '내 생활', parentId: 'sys' }),
    category({ id: 'sys-group', name: '우리 생활', parentId: 'sys', groupId: 'g1' }),
  ] }),
  category({ id: 'mine', name: '용돈', children: [category({ id: 'mine-child', name: '간식', parentId: 'mine' })] }),
  category({ id: 'group', name: '식비', groupId: 'g1' }),
]

describe('groupLedgerCategories', () => {
  it('시스템·그룹 카테고리만 남기고 개인 카테고리는 하위까지 뺀다', () => {
    const ids = (nodes: FinanceCategory[]): unknown[] => nodes.map((n) => (n.children.length ? [n.id, ids(n.children)] : n.id))
    expect(ids(groupLedgerCategories(LEDGER_TREE))).toEqual([['sys', ['sys-group']], 'group'])
  })
})

describe('withKeptCategory', () => {
  const options = groupLedgerCategories(LEDGER_TREE)

  it('선택지에 있으면 그대로', () => {
    expect(withKeptCategory(options, LEDGER_TREE, 'sys-group', 'ASSET', '삭제된 카테고리')).toBe(options)
  })

  it('선택지에서 빠졌지만 전체 목록에 있으면 그 경로를 이어 붙인다', () => {
    const kept = withKeptCategory(options, LEDGER_TREE, 'mine-child', 'ASSET', '삭제된 카테고리')
    expect(getCategoryPath(kept, 'mine-child').map((c) => c.id)).toEqual(['mine', 'mine-child'])
    const underSystem = withKeptCategory(options, LEDGER_TREE, 'sys-mine', 'ASSET', '삭제된 카테고리')
    expect(underSystem.find((c) => c.id === 'sys')!.children.map((c) => c.id)).toEqual(['sys-group', 'sys-mine'])
  })

  it('목록에도 없으면(삭제됨) 최상위 끝에 대체 이름 노드로 붙인다', () => {
    const kept = withKeptCategory(options, LEDGER_TREE, 'gone', 'ASSET', '해외주식')
    expect(kept.at(-1)).toMatchObject({ id: 'gone', name: '해외주식', children: [] })
    expect(sortCategoryTree(kept).at(-1)!.id).toBe('gone')
  })
})

