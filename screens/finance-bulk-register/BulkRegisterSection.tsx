'use client'

import { Switch } from '@/components/ui/switch'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { cn } from '@shared/lib/utils'
import type { BulkRegisterItem, CategoryGroupNode } from '@domains/finance/model/types'
import { flattenNode, flattenNodes } from './bulkRegisterPayload'
import { BulkRegisterRow } from './BulkRegisterRow'
import type { BulkRegisterRows } from './useBulkRegisterRows'

interface GroupContext {
  rows: BulkRegisterRows
  // 자산 구역만 계좌·시장·자산군을 함께 보인다
  showAssetColumns: boolean
  // 줄마다 개인·그룹 선택을 보인다(그룹이 없는 사용자는 고를 것이 없다)
  showOwnership: boolean
  failureReasonOf: (itemId: string) => string | undefined
  unconfirmedIds: ReadonlySet<string>
}

// 전체 포함 스위치가 켜는 줄 — 이미 저장된 줄은 다시 켤 수 없고, 저장됐는지 모르는 줄은 가계부에서 확인한 뒤 하나씩 켜야 한다(함께 켜면 중복 등록된다)
const bulkToggleItems = (items: BulkRegisterItem[], { rows, unconfirmedIds }: Pick<GroupContext, 'rows' | 'unconfirmedIds'>) =>
  items.filter((item) => !rows.isSaved(item) && !unconfirmedIds.has(item.id))

// 끌 때는 사용자가 다시 켠 "저장 확인 필요" 줄까지 모두 끈다 — 남으면 뺀 줄 알고 확정해 중복 등록된다
const setAllIncluded = (items: BulkRegisterItem[], context: Pick<GroupContext, 'rows' | 'unconfirmedIds'>, next: boolean) =>
  context.rows.setItemsIncluded(next ? bulkToggleItems(items, context) : items.filter((item) => !context.rows.isSaved(item)), next)

// 카테고리 경로 깊이(대/중/소분류)만큼 재귀 렌더링 — depth 0=대분류, 1=중분류, 2=소분류…
// 대분류(depth 0)는 수입/소비/저축이 서로 별도 카드로 나뉜 것과 같은 인상을 주도록 자체
// 박스(rounded border + 배경)로 감싸 영역을 분리한다 — 중/소분류는 그 안에서 좌측 보더로 들여쓴다.
// 하위 카테고리가 더 없는 노드(소분류, 트리 최하단)는 전체 토글을 두지 않는다 — 바로 아래
// 개별 항목 행 토글과 사실상 같은 대상을 중복 제어하게 되어 불필요하다. 대/중분류만 하위
// 전체를 켜고 끄는 전체 토글을 갖는다(계층적: 상위 off → 하위 전부 off).
function CategoryGroup({ node, depth, context }: { node: CategoryGroupNode; depth: number; context: GroupContext }) {
  const { rows, showAssetColumns, showOwnership, failureReasonOf, unconfirmedIds } = context
  const nodeItems = bulkToggleItems(flattenNode(node), context)
  const allIncluded = nodeItems.length > 0 && nodeItems.every((item) => rows.rowState(item).included)
  return (
    <div
      className={cn(
        'mb-4 last:mb-0',
        depth === 0 ? 'rounded-xl border border-border bg-muted/30 p-4' : 'pl-4 border-l border-border',
      )}
    >
      <div className="flex items-center justify-between gap-3 mb-1">
        <h3 className="min-w-0 text-xs font-semibold text-muted-foreground">{node.name}</h3>
        {node.children.length > 0 && nodeItems.length > 0 && (
          <Switch
            checked={allIncluded}
            onCheckedChange={(next) => setAllIncluded(flattenNode(node), context, next)}
            aria-label={`${node.name} 전체 포함`}
          />
        )}
      </div>
      {node.items.map((item) => (
        <BulkRegisterRow
          key={item.id}
          item={item}
          state={rows.rowState(item)}
          saved={rows.isSaved(item)}
          unconfirmed={unconfirmedIds.has(item.id)}
          showAssetColumns={showAssetColumns}
          showOwnership={showOwnership}
          failureReason={failureReasonOf(item.id)}
          onChange={(patch) => rows.updateRow(item, patch)}
        />
      ))}
      {node.children.map((child) => <CategoryGroup key={child.id} node={child} depth={depth + 1} context={context} />)}
    </div>
  )
}

/** 일괄 등록의 한 구역(자산·수입·소비·저축) — 카테고리 묶음과 구역 전체 포함 스위치 */
export function BulkRegisterSection({ title, nodes, showAssetColumns = false, rows, showOwnership, failureReasonOf, unconfirmedIds }: {
  title: string
  nodes: CategoryGroupNode[]
  showAssetColumns?: boolean
} & Pick<GroupContext, 'rows' | 'showOwnership' | 'failureReasonOf' | 'unconfirmedIds'>) {
  const sectionItems = bulkToggleItems(flattenNodes(nodes), { rows, unconfirmedIds })
  const allIncluded = sectionItems.length > 0 && sectionItems.every((item) => rows.rowState(item).included)
  return (
    <Surface as="section" aria-label={title}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <SectionTitle>{title}</SectionTitle>
        {sectionItems.length > 0 && (
          <Switch
            checked={allIncluded}
            onCheckedChange={(next) => setAllIncluded(flattenNodes(nodes), { rows, unconfirmedIds }, next)}
            aria-label={`${title} 전체 포함`}
          />
        )}
      </div>
      {nodes.length === 0 ? (
        <p className="text-sm text-muted-foreground">이 달 등록된 기록이 없습니다.</p>
      ) : (
        nodes.map((node) => <CategoryGroup key={node.id} node={node} depth={0} context={{ rows, showAssetColumns, showOwnership, failureReasonOf, unconfirmedIds }} />)
      )}
    </Surface>
  )
}
