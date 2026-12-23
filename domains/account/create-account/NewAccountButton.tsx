'use client'

import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@shared/lib/utils'
import { LinkPendingIcon } from '@shared/ui/LinkPendingIcon'

interface Props {
  // 계좌가 이미 있는 화면에서는 주 버튼이 아니다 — 대시보드는 outline으로 낮춘다
  variant?: 'brand' | 'outline'
  className?: string
  children?: React.ReactNode
}

// 모양은 버튼이지만 이동이라 링크다 — 새 탭 열기·주소 복사가 된다
export function NewAccountButton({ variant = 'brand', className, children = '계좌 등록' }: Props) {
  return (
    <Link href="/accounts/new" className={cn(buttonVariants({ variant, size: 'cta' }), className)}>
      <LinkPendingIcon />
      {children}
    </Link>
  )
}
