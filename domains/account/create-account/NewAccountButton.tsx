'use client'

import Link, { useLinkStatus } from 'next/link'
import { Plus } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@shared/lib/utils'
import { Spinner } from '@shared/ui/Spinner'

interface Props {
  // 계좌가 이미 있는 화면에서는 주 버튼이 아니다 — 대시보드는 outline으로 낮춘다
  variant?: 'brand' | 'outline'
  className?: string
  children?: React.ReactNode
}

// useLinkStatus는 Link 안쪽에서만 이동 대기 상태를 읽는다
function PendingIcon() {
  const { pending } = useLinkStatus()
  return pending ? <Spinner size={14} /> : <Plus className="size-3.5" />
}

// 모양은 버튼이지만 이동이라 링크다 — 새 탭 열기·주소 복사가 된다
export function NewAccountButton({ variant = 'brand', className, children = '계좌 등록' }: Props) {
  return (
    <Link href="/accounts/new" className={cn(buttonVariants({ variant, size: 'cta' }), className)}>
      <PendingIcon />
      {children}
    </Link>
  )
}
