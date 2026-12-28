'use client'

import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { FOCUS_RING } from '@shared/ui/focusRing'
import { cn } from '@shared/lib/utils'
import type { BulkRegisterItem, CategoryGroupNode } from '@domains/finance/model/types'
import { flattenNode, flattenNodes, isAmountMissing } from './bulkRegisterPayload'
import { BulkRegisterRow } from './BulkRegisterRow'
import type { BulkRegisterRows } from './useBulkRegisterRows'
import type { BulkRegisterOutcome } from './useBulkRegisterSubmit'

interface GroupContext {
  rows: BulkRegisterRows
  // 자산 구역만 계좌·시장·자산군을 함께 보인다
  showAssetColumns: boolean
  // 줄마다 개인·그룹 선택을 보인다(그룹이 없는 사용자는 고를 것이 없다)
  showOwnership: boolean
  failureReasonOf: (itemId: string) => string | undefined
  unconfirmedIds: ReadonlySet<string>
  // 접힌 대분류
  closedIds: ReadonlySet<string>
  setGroupOpen: (id: string, open: boolean) => void
}

/** 접기 버튼과 등록 건수 — 접혀 있어도 켜진 줄은 등록되므로 건수는 늘 보인다 */
function CollapseHeading({ title, items, rows, open, panelId, onOpenChange }: {
  title: string
  // 이 묶음의 모든 줄(저장된 줄 포함)
  items: BulkRegisterItem[]
  rows: BulkRegisterRows
  open: boolean
  panelId: string
  onOpenChange: (open: boolean) => void
}) {
  const remaining = items.filter((item) => !rows.isSaved(item))
  const includedCount = remaining.filter((item) => rows.rowState(item).included).length
  const missingCount = remaining.filter((item) => isAmountMissing(rows.rowState(item))).length
  const countId = `${panelId}-count`
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-describedby={countId}
        onClick={() => onOpenChange(!open)}
        className={cn('flex min-w-0 items-center gap-1.5 rounded-md text-left max-lg:min-h-10', FOCUS_RING)}
      >
        <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', !open && '-rotate-90')} />
        <span className="min-w-0">{title}</span>
      </button>
      <span id={countId} className="text-xs font-normal tabular-nums text-muted-foreground">
        {remaining.length === 0 ? '등록됨' : `${remaining.length}건 중 ${includedCount}건 등록`}
        {/* 펼쳐 있으면 빈 칸이 직접 보인다 */}
        {!open && missingCount > 0 && <span className="text-status-error"> · 금액이 빈 줄 {missingCount}건</span>}
      </span>
    </span>
  )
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
  const { rows, showAssetColumns, showOwnership, failureReasonOf, unconfirmedIds, closedIds, setGroupOpen } = context
  const panelId = useId()
  // 접기는 대분류만 — 중·소분류까지 두면 버튼만 많아진다
  const collapsible = depth === 0
  const open = !collapsible || !closedIds.has(node.id)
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
        <h3 className="min-w-0 text-xs font-semibold text-muted-foreground">
          {collapsible ? (
            <CollapseHeading title={node.name} items={flattenNode(node)} rows={rows} open={open} panelId={panelId} onOpenChange={(next) => setGroupOpen(node.id, next)} />
          ) : node.name}
        </h3>
        {node.children.length > 0 && nodeItems.length > 0 && (
          <Switch
            checked={allIncluded}
            onCheckedChange={(next) => {
              setAllIncluded(flattenNode(node), context, next)
              if (collapsible) setGroupOpen(node.id, next)
            }}
            aria-label={`${node.name} 전체 포함`}
          />
        )}
      </div>
      {open && (
        <div id={panelId}>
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
      )}
    </div>
  )
}

/**
 * 일괄 등록의 한 구역(자산·수입·소비·저축) — 카테고리 묶음과 구역 전체 포함 스위치.
 * 전체 포함을 끄면 접고 켜면 펼친다(등록하지 않을 긴 목록을 지나가지 않게). 접기 버튼은 보이기만 바꾸고 포함 여부는 그대로 둔다.
 */
export function BulkRegisterSection({ title, nodes, showAssetColumns = false, rows, showOwnership, failureReasonOf, unconfirmedIds, outcome }: {
  title: string
  nodes: CategoryGroupNode[]
  showAssetColumns?: boolean
  outcome: BulkRegisterOutcome | undefined
} & Pick<GroupContext, 'rows' | 'showOwnership' | 'failureReasonOf' | 'unconfirmedIds'>) {
  const panelId = useId()
  const [open, setOpen] = useState(true)
  const [closedIds, setClosedIds] = useState<ReadonlySet<string>>(new Set())
  const setGroupOpen = (id: string, next: boolean) => setClosedIds((prev) => {
    const ids = new Set(prev)
    if (next) ids.delete(id)
    else ids.add(id)
    return ids
  })

  const allItems = flattenNodes(nodes)
  const includedIds = allItems.filter((item) => rows.rowState(item).included).map((item) => item.id)

  // 접힌 채로는 알 수 없는 변화가 생긴 줄의 구역과 대분류를 펼친다 — 그 뒤 다시 접는 것은 막지 않는다.
  // - 새로 등록 대상이 된 줄: 소스월을 바꾸거나 다시 조회해 들어온 줄, 대상월을 바꿔 "등록됨"이 풀린 줄(모르는 채 등록되지 않게)
  // - 새 결과에서 손봐야 할 줄: 실패, 응답 없음
  const [seen, setSeen] = useState({ outcome, includedIds })
  const outcomeChanged = outcome !== seen.outcome
  if (outcomeChanged || includedIds.join() !== seen.includedIds.join()) {
    setSeen({ outcome, includedIds })
    const seenIncluded = new Set(seen.includedIds)
    const revealIds = new Set(includedIds.filter((id) => !seenIncluded.has(id)))
    if (outcomeChanged && outcome) [...Object.keys(outcome.byRow), ...outcome.unconfirmedIds].forEach((id) => revealIds.add(id))
    const revealed = nodes.filter((node) => flattenNode(node).some((item) => revealIds.has(item.id))).map((node) => node.id)
    if (revealed.length > 0) {
      setOpen(true)
      setClosedIds(new Set([...closedIds].filter((id) => !revealed.includes(id))))
    }
  }

  const sectionItems = bulkToggleItems(allItems, { rows, unconfirmedIds })
  const allIncluded = sectionItems.length > 0 && sectionItems.every((item) => rows.rowState(item).included)
  return (
    <Surface as="section" aria-label={title}>
      <div className={cn('flex items-center justify-between gap-3', open && 'mb-3')}>
        <SectionTitle className="min-w-0">
          {nodes.length === 0 ? title : <CollapseHeading title={title} items={allItems} rows={rows} open={open} panelId={panelId} onOpenChange={setOpen} />}
        </SectionTitle>
        {sectionItems.length > 0 && (
          <Switch
            checked={allIncluded}
            onCheckedChange={(next) => {
              setAllIncluded(allItems, { rows, unconfirmedIds }, next)
              setOpen(next)
              // 켜면 접힌 줄도 등록 대상이 되므로 접어 둔 대분류까지 펼쳐 보인다
              if (next) setClosedIds(new Set())
            }}
            aria-label={`${title} 전체 포함`}
          />
        )}
      </div>
      {nodes.length === 0 ? (
        <p className="text-sm text-muted-foreground">이 달 등록된 기록이 없습니다.</p>
      ) : open && (
        <div id={panelId}>
          {nodes.map((node) => <CategoryGroup key={node.id} node={node} depth={0} context={{ rows, showAssetColumns, showOwnership, failureReasonOf, unconfirmedIds, closedIds, setGroupOpen }} />)}
        </div>
      )}
    </Surface>
  )
}
