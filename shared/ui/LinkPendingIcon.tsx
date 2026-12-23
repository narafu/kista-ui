'use client'

import { useLinkStatus } from 'next/link'
import { Plus } from 'lucide-react'
import { Spinner } from '@shared/ui/Spinner'

// 버튼 모양 링크의 "+" 아이콘 — 이동 대기 중이면 스피너. useLinkStatus는 Link 안쪽에서만 상태를 읽는다
export function LinkPendingIcon() {
  const { pending } = useLinkStatus()
  return pending ? <Spinner size={14} /> : <Plus className="size-3.5" />
}
