import { ChevronDown, Plus } from 'lucide-react'
import { cn } from '@shared/lib/utils'
import { Badge } from '@shared/ui/Badge'
import { FOCUS_RING } from '@shared/ui/focusRing'
import { IconButton } from '@shared/ui/IconButton'
import { ShareableRowActions } from '@domains/finance/ui/ShareableRowActions'
import { GroupSharedBadge } from '@domains/finance/ui/GroupSharedBadge'
import { DELETED_CATEGORY_LABEL } from '@domains/finance/lib/categoryIndex'
import { collectSubtreeIds } from '@domains/finance/lib/categoryTree'
import type { FinanceCategory } from '@domains/finance/model/types'

interface Props {
  category: FinanceCategory
  depth: number
  onEdit: (category: FinanceCategory) => void
  onDelete: (category: FinanceCategory) => void
  // 행별 진행 상태(id로 묻는다) — 한 행의 요청이 다른 행 버튼을 막지 않는다
  isDeletePending?: (id: string) => boolean
  /** true면 system 카테고리의 수정·삭제를 숨긴다(그룹 스코프 기본값). 관리자 화면은 false로 넘겨 시스템 카테고리를 편집한다. */
  lockSystemCategories?: boolean
  /** 공유/귀속 버튼 게이팅(그룹 소속 여부) — 미전달 시 버튼 자체를 렌더하지 않는다(관리자 시스템 카테고리 화면). */
  canShare?: boolean
  onToggleShare?: (category: FinanceCategory) => void
  isSharePending?: (id: string) => boolean
  /** 대분류의 접기 상태 — onToggleExpand가 없으면 접지 않고 하위를 늘 보인다(관리자 화면). */
  expanded?: boolean
  onToggleExpand?: () => void
  /** 대분류 행의 "하위 추가" — 미전달 시 버튼을 두지 않는다. */
  onAddChild?: () => void
}

const NOT_PENDING = () => false

// 행 왼쪽 여백 — depth 0은 px-4와 같고 한 단마다 1.5rem. 트리 depth 제한은 없지만 6단부터는 여백을 더 늘리지 않는다
const INDENT_BY_DEPTH = ['pl-4', 'pl-10', 'pl-16', 'pl-22', 'pl-28', 'pl-34'] as const

// 이름 옆 보조 정보. 모바일은 행 버튼에 폭을 내주느라 이름 아랫줄로 내린다
function CategoryLabel({ category, childCount, locked }: { category: FinanceCategory; childCount: number; locked: boolean }) {
  const hasMeta = category.system || !!category.groupId || childCount > 0
  return (
    <span className="flex min-w-0 flex-col lg:flex-row lg:items-center lg:gap-2">
      <span className="truncate text-sm font-medium">{category.name}</span>
      {hasMeta && (
        <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs text-muted-foreground tabular-nums">
          {/* 잠긴 행은 버튼이 없는 것으로 구분되니 배지 대신 글자만 둔다 */}
          {category.system && (locked ? <span title="기본 카테고리는 수정하거나 삭제할 수 없습니다.">기본</span> : <Badge tone="neutral" size="sm">시스템</Badge>)}
          <GroupSharedBadge groupId={category.groupId} />
          {childCount > 0 && <span>하위 {childCount}개</span>}
        </span>
      )}
    </span>
  )
}

// 그룹 스코프에서는 system 카테고리를 kista-api가 PUT/DELETE 시 403을 낸다 — 누를 수 없는 버튼을 늘어놓지 않고 아예 뺀다.
export function CategoryRow({
  category,
  depth,
  onEdit,
  onDelete,
  isDeletePending = NOT_PENDING,
  lockSystemCategories = true,
  canShare = false,
  onToggleShare,
  isSharePending = NOT_PENDING,
  expanded = false,
  onToggleExpand,
  onAddChild,
}: Props) {
  const locked = lockSystemCategories && category.system
  // 공유/귀속은 예산/거래내역과 동일하게 하위(관리자 화면 진입 등)엔 노출하지 않는다 — system 카테고리는
  // 그룹 개념이 없다(userId도 groupId도 항상 null).
  const showShare = canShare && !category.system
  const collapsible = !!onToggleExpand && category.children.length > 0
  const childCount = collapsible ? collectSubtreeIds([category], category.id).length - 1 : 0
  const label = <CategoryLabel category={category} childCount={childCount} locked={locked} />
  return (
    <>
      <li className={cn('flex min-h-14 items-center justify-between gap-2 border-t border-border py-1 pr-2 first:border-t-0 lg:min-h-12 lg:py-0.5', INDENT_BY_DEPTH[Math.min(depth, INDENT_BY_DEPTH.length - 1)])}>
        {collapsible ? (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={onToggleExpand}
            className={cn('flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md text-left', FOCUS_RING)}
          >
            {label}
            <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', !expanded && '-rotate-90')} />
          </button>
        ) : label}
        <div className="flex shrink-0 items-center gap-1">
          {onAddChild && (
            // 공유까지 버튼 넷이 되는 행은 360px에서 이름이 두 글자만 남는다 — 모바일은 "카테고리 추가"에서 상위를 고른다
            <IconButton aria-label={`${category.name} 하위 추가`} title="하위 추가" onClick={onAddChild} className={cn(showShare && 'max-lg:hidden')}>
              <Plus className="size-4" />
            </IconButton>
          )}
          {!locked && (
            <ShareableRowActions
              itemLabel={category.name}
              canShare={showShare}
              hasGroupId={!!category.groupId}
              onToggleShare={() => onToggleShare?.(category)}
              unshareNote={`하위 카테고리도 함께 돌아가고, 이 카테고리를 쓴 그룹 기록은 다른 그룹원에게 "${DELETED_CATEGORY_LABEL}"로 보입니다.`}
              sharePending={isSharePending(category.id)}
              onEdit={() => onEdit(category)}
              onDelete={() => onDelete(category)}
              deletePending={isDeletePending(category.id)}
            />
          )}
        </div>
      </li>
      {(!collapsible || expanded) && category.children.map((child) => (
        <CategoryRow
          key={child.id}
          category={child}
          depth={depth + 1}
          onEdit={onEdit}
          onDelete={onDelete}
          isDeletePending={isDeletePending}
          lockSystemCategories={lockSystemCategories}
          canShare={canShare}
          onToggleShare={onToggleShare}
          isSharePending={isSharePending}
        />
      ))}
    </>
  )
}
