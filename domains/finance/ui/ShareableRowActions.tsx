'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Copy, Pencil, Share2, Trash2, Undo2 } from 'lucide-react'
import { cn } from '@shared/lib/utils'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { IconButton } from '@shared/ui/IconButton'
import { ICON_LINK_GHOST_CLASS } from '@shared/ui/iconButtonStyles'

// 미전달 시 복제 버튼 자체를 렌더하지 않는다(계좌 목록처럼 복제 개념이 없는 리소스).
// duplicateHref가 있으면 <Link>로(자산 기록처럼 라우트 이동), onDuplicate만 있으면 onClick으로 렌더한다 —
// 판정 기준이 "값이 있는 쪽"이라 실수로 둘 다 넘기면 조용히 duplicateHref가 이기므로 타입으로 막는다.
type DuplicateAction =
  | { onDuplicate?: () => void; duplicateHref?: never }
  | { onDuplicate?: never; duplicateHref: string }

// onEdit(onClick) 또는 editHref(<Link>, 자산 기록처럼 라우트 이동) 중 정확히 하나를 전달한다 —
// 유니온으로 강제해 둘 다 비운 채 호출해 수정 버튼이 아무 동작도 하지 않는 실수를 컴파일 타임에 막는다.
type EditAction =
  | { onEdit: () => void; editHref?: never }
  | { onEdit?: never; editHref: string }

type Props = {
  // 행 이름 — 버튼 접근 이름에 붙인다("점심 식대 삭제"). 아이콘 버튼만 늘어선 목록에서 스크린리더가 어느 행인지 알 수 있게
  itemLabel: string
  canShare: boolean
  hasGroupId: boolean
  // 공유(개인 → 그룹)·귀속(그룹 → 개인) 전환 — hasGroupId로 방향이 정해진다(useShareToggle.toggle)
  onToggleShare: () => void
  // 귀속 확인에 덧붙일 문장 — 이 행 말고 함께 바뀌는 것이 있을 때(카테고리의 하위 등)
  unshareNote?: string
  // 이 행의 공유·귀속 요청 중(행별 — 다른 행 버튼은 막지 않는다)
  sharePending?: boolean
  onDelete: () => void
  // 확인 없이 바로 지우는 목록(실행 취소 토스트)에서 요청 중 연타로 두 번째 DELETE가 나가지 않게 막는다
  deletePending?: boolean
  // true면 수정·삭제를 비활성화한다(시스템 카테고리처럼 서버가 403을 내는 대상, 마감된 달처럼
  // 레코드 변경을 전면 차단하는 대상 등). 복제는 사용자가 폼에서 새 날짜를 고르는 신규 생성이라
  // 이 잠금과 무관해 영향받지 않는다.
  locked?: boolean
  // true면 공유·귀속도 함께 비활성화한다(마감된 달처럼 레코드 자체가 잠긴 대상 — locked와 함께 켠다).
  // 시스템 카테고리처럼 수정·삭제만 막고 공유는 그대로 둬야 하는 대상은 locked만 켠다.
  lockShare?: boolean
  // locked/lockShare로 비활성화된 버튼에 붙는 tooltip.
  lockTitle?: string
} & DuplicateAction & EditAction

// disabled 버튼이라 클릭은 이미 막힌다 — opacity만 낮추고 pointer-events는 남겨 hover 시 title(tooltip)이 뜨게 한다.
const DIMMED = 'opacity-40'

type ShareProps = Pick<Props, 'itemLabel' | 'canShare' | 'hasGroupId' | 'onToggleShare' | 'unshareNote'> & {
  sharePending: boolean
  shareDisabled: boolean
  lockTitle?: string
}

// 공유는 바로, 귀속은 확인 뒤 전환한다 — 그룹원 누구나 누를 수 있는데 누른 사람이 되돌릴 수 없다(재공유는 입력한 사람만)
function ShareButton({ itemLabel, canShare, hasGroupId, onToggleShare, unshareNote, sharePending, shareDisabled, lockTitle }: ShareProps) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  if (!canShare) return null
  return (
    <>
      <IconButton
        aria-label={`${itemLabel} ${hasGroupId ? '귀속' : '공유'}`}
        onClick={hasGroupId ? () => setConfirmOpen(true) : onToggleShare}
        disabled={sharePending || shareDisabled}
        // 되돌리기 화살표만으로는 뜻이 불분명하다 — 마우스를 올리면 무엇을 하는지 문장으로 알린다
        title={shareDisabled ? lockTitle : hasGroupId ? '입력한 사람의 개인 소유로 되돌리기' : '그룹에 공유하기'}
        className={cn(shareDisabled && DIMMED)}
      >
        {hasGroupId ? <Undo2 className="size-4" /> : <Share2 className="size-4" />}
      </IconButton>
      {hasGroupId && (
        // 진행 표시는 행 버튼(sharePending)이 맡으므로 확인하면 바로 닫는다
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="개인 소유로 되돌리시겠습니까?"
          description={`${itemLabel} 항목이 입력한 사람의 개인 소유로 돌아가고, 다른 그룹원은 볼 수 없게 됩니다. 다시 공유하는 것은 입력한 사람만 할 수 있습니다.${unshareNote ? ` ${unshareNote}` : ''}`}
          confirmLabel="되돌리기"
          onConfirm={() => { setConfirmOpen(false); onToggleShare() }}
          pending={false}
        />
      )}
    </>
  )
}

function DuplicateButton({ itemLabel, duplicateHref, onDuplicate }: { itemLabel: string; duplicateHref?: string; onDuplicate?: () => void }) {
  if (duplicateHref) {
    return (
      <Link href={duplicateHref} aria-label={`${itemLabel} 복제`} title="복제" className={ICON_LINK_GHOST_CLASS}>
        <Copy className="size-4" />
      </Link>
    )
  }
  if (!onDuplicate) return null
  return (
    <IconButton aria-label={`${itemLabel} 복제`} title="복제" onClick={onDuplicate}>
      <Copy className="size-4" />
    </IconButton>
  )
}

type EditProps = { itemLabel: string; editHref?: string; onEdit?: () => void; editDisabled: boolean; lockTitle?: string }

function EditButton({ itemLabel, editHref, onEdit, editDisabled, lockTitle }: EditProps) {
  const label = `${itemLabel} 수정`
  if (editHref && !editDisabled) {
    return (
      <Link href={editHref} aria-label={label} title="수정" className={ICON_LINK_GHOST_CLASS}>
        <Pencil className="size-4" />
      </Link>
    )
  }
  if (editHref) {
    return (
      <IconButton aria-label={label} disabled title={lockTitle} className={DIMMED}>
        <Pencil className="size-4" />
      </IconButton>
    )
  }
  return (
    <IconButton aria-label={label} onClick={onEdit} disabled={editDisabled} title={editDisabled ? lockTitle : '수정'} className={cn(editDisabled && DIMMED)}>
      <Pencil className="size-4" />
    </IconButton>
  )
}

/**
 * 공유/귀속(조건부) → 복제(선택) → 수정 → 삭제 순서의 공용 행 작업 버튼 세트.
 * 거래내역·예산·계좌·카테고리·자산 기록 목록이 동일한 조합을 재사용한다. 자산 기록처럼 복제/수정이
 * 다이얼로그가 아니라 라우트 이동인 경우 duplicateHref/editHref(<Link>)를 쓴다 — 시각은
 * IconButton과 동일한 ICON_LINK_GHOST_CLASS를 공유해 onClick 버전과 구분되지 않는다.
 */
export function ShareableRowActions({
  itemLabel, canShare, hasGroupId, onToggleShare, unshareNote, sharePending = false,
  onDuplicate, duplicateHref, onEdit, editHref, onDelete, deletePending = false,
  locked = false, lockShare = false, lockTitle,
}: Props) {
  const editDisabled = locked
  return (
    <div className="flex shrink-0 items-center gap-1">
      <ShareButton
        itemLabel={itemLabel} canShare={canShare} hasGroupId={hasGroupId} onToggleShare={onToggleShare} unshareNote={unshareNote}
        sharePending={sharePending} shareDisabled={lockShare} lockTitle={lockTitle}
      />
      <DuplicateButton itemLabel={itemLabel} duplicateHref={duplicateHref} onDuplicate={onDuplicate} />
      <EditButton itemLabel={itemLabel} editHref={editHref} onEdit={onEdit} editDisabled={editDisabled} lockTitle={lockTitle} />
      <IconButton
        aria-label={`${itemLabel} 삭제`}
        onClick={onDelete}
        disabled={editDisabled || deletePending}
        // 접근 이름에는 행 이름이 붙지만 마우스 툴팁은 동작만 보인다
        title={editDisabled ? lockTitle : '삭제'}
        className={cn('text-destructive hover:text-destructive', editDisabled && DIMMED)}
      >
        <Trash2 className="size-4" />
      </IconButton>
    </div>
  )
}
