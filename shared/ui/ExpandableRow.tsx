import { ChevronDown, ChevronRight } from 'lucide-react'
import type { HTMLAttributes } from 'react'
import { cn } from '@shared/lib/utils'
import { IconButton } from './IconButton'
import { TableDataCell } from './TableDataCell'

interface ExpandableRowProps extends Omit<HTMLAttributes<HTMLTableRowElement>, 'onClick'> {
  open: boolean
  onToggle: () => void
  // 펼칠 내용이 없으면 행 클릭도 펼침 버튼도 두지 않는다(첫 칸은 빈 칸으로 남아 열이 맞는다)
  expandable?: boolean
  // 펼친 내용의 id — 열렸을 때만 aria-controls로 잇는다
  detailsId: string
  // 펼침 버튼의 접근성 이름
  toggleLabel: string
}

// 펼침 행 — 행 전체 클릭과 첫 칸의 32px 펼침 버튼으로 아래 내용을 연다(관리자 계좌 현황, P 매매표).
// 버튼은 행 높이를 키우지 않도록 IconButton 기본 44px 대신 32px로 줄인다 — 행 전체 클릭으로도 펼쳐져 터치 영역은 그 이상이다
export function ExpandableRow({ open, onToggle, expandable = true, detailsId, toggleLabel, className, children, ...props }: ExpandableRowProps) {
  return (
    <tr
      className={cn('hover:bg-muted/30 transition-colors', expandable && 'cursor-pointer', className)}
      onClick={expandable ? onToggle : undefined}
      {...props}
    >
      <TableDataCell className="px-2 py-3 text-muted-foreground">
        {expandable && (
          <IconButton
            className="-my-1 size-8"
            onClick={(e) => { e.stopPropagation(); onToggle() }}
            aria-expanded={open}
            aria-controls={open ? detailsId : undefined}
            aria-label={toggleLabel}
          >
            {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </IconButton>
        )}
      </TableDataCell>
      {children}
    </tr>
  )
}
