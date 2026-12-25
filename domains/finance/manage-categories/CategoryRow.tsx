import { cn } from '@shared/lib/utils'
import { Badge } from '@shared/ui/Badge'
import { ShareableRowActions } from '@domains/finance/ui/ShareableRowActions'
import { GroupSharedBadge } from '@domains/finance/ui/GroupSharedBadge'
import { DELETED_CATEGORY_LABEL } from '@domains/finance/lib/categoryIndex'
import type { FinanceCategory } from '@domains/finance/model/types'

interface Props {
  category: FinanceCategory
  depth: number
  onEdit: (category: FinanceCategory) => void
  onDelete: (category: FinanceCategory) => void
  // 행별 진행 상태(id로 묻는다) — 한 행의 요청이 다른 행 버튼을 막지 않는다
  isDeletePending?: (id: string) => boolean
  /** true면 system 카테고리의 수정·삭제를 잠근다(그룹 스코프 기본값). 관리자 화면은 false로 넘겨 시스템 카테고리를 편집한다. */
  lockSystemCategories?: boolean
  /** 공유/귀속 버튼 게이팅(그룹 소속 여부) — 미전달 시 버튼 자체를 렌더하지 않는다(관리자 시스템 카테고리 화면). */
  canShare?: boolean
  onToggleShare?: (category: FinanceCategory) => void
  isSharePending?: (id: string) => boolean
}

const NOT_PENDING = () => false

// 행 왼쪽 여백 — depth 0은 px-4와 같고 한 단마다 1.5rem. 트리 depth 제한은 없지만 6단부터는 여백을 더 늘리지 않는다
const INDENT_BY_DEPTH = ['pl-4', 'pl-10', 'pl-16', 'pl-22', 'pl-28', 'pl-34'] as const

// 그룹 스코프에서는 system 카테고리를 kista-api가 PUT/DELETE 시 403을 낸다 — 수정·삭제 버튼을 여기서 비활성화한다.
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
}: Props) {
  const locked = lockSystemCategories && category.system
  // 공유/귀속은 예산/거래내역과 동일하게 하위(관리자 화면 진입 등)엔 노출하지 않는다 — system 카테고리는
  // 그룹 개념이 없다(userId도 groupId도 항상 null).
  const showShare = canShare && !category.system
  return (
    <>
      <li className={cn('flex items-center justify-between gap-3 border-t border-border py-3 pr-4 first:border-t-0', INDENT_BY_DEPTH[Math.min(depth, INDENT_BY_DEPTH.length - 1)])}>
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium">{category.name}</span>
          {category.system && <Badge tone="neutral" size="sm">시스템</Badge>}
          <GroupSharedBadge groupId={category.groupId} />
        </div>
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
          locked={locked}
        />
      </li>
      {category.children.map((child) => (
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
