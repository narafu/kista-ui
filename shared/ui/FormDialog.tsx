'use client'

import { Fragment, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useSubviewHistory } from '@shared/lib/subviewHistory'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  // 폼은 받은 close로만 닫는다(취소·제출 성공). 부모가 open을 직접 false로 내리면 열 때 쌓은 이력 칸이 남는다
  children: (close: () => void) => ReactNode
}

// 작은 폼 공용 셸 — PC(sm 이상)는 가운데 다이얼로그, 모바일은 전체 화면 시트.
// 열 때 이력 한 칸을 쌓아 모바일 뒤로 가기가 화면을 떠나지 않고 폼만 닫는다. X·ESC·배경·close가 모두
// history.back()을 거쳐 popstate에서 닫히므로 닫는 경로가 하나다. 본문은 닫혀 있는 동안 unmount돼 열 때마다 초기값이 새로 잡힌다.
export function FormDialog({ open, onClose, title, description, children }: Props) {
  // 열림마다 회차를 매기고 close는 렌더 시점 회차를 잡는다. 이미 닫힌 회차의 close는 무시한다 —
  // 연타(popstate 전 두 번째 close), 뒤로 가기로 닫힌 뒤 늦게 끝난 mutation의 onDone, 다시 연 다이얼로그에
  // 도착한 이전 회차의 onDone이 history.back()을 한 번 더 불러 화면을 떠나지 않게
  const [session, setSession] = useState(open ? 1 : 0)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setSession((s) => s + 1)
  }
  const closedSession = useRef(0)
  const { leave } = useSubviewHistory(open, () => {
    closedSession.current = session
    onClose()
  })
  const close = () => {
    if (closedSession.current >= session) return
    closedSession.current = session
    leave()
  }
  // 닫기 시작한 회차의 제출은 폼에 닿기 전에 막는다 — 성공 뒤 popstate·닫힘 애니메이션이 끝날 때까지 폼이 남아 있어, 다시 누르면 한 번 더 저장된다.
  // 제출 이벤트 없이 저장하는 폼(확인창)은 그 버튼을 직접 잠근다(CapitalForm)
  const blockClosed = (e: FormEvent) => {
    if (closedSession.current < session) return
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) close() }}>
      <DialogContent onSubmitCapture={blockClosed} className="top-0 h-dvh max-h-none content-start rounded-none sm:h-auto sm:max-h-[85vh] sm:max-w-lg sm:overflow-y-auto sm:rounded-xl sm:p-6">
        <DialogHeader className="pr-8">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {/* 닫히는 도중 다시 열면 이전 폼이 남은 채라 새 폼으로 바꾼다 */}
        <Fragment key={session}>{children(close)}</Fragment>
      </DialogContent>
    </Dialog>
  )
}
