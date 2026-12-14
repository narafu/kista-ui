'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { Spinner } from '@shared/ui/Spinner'
import { Button } from '@/components/ui/button'

interface Props {
  href?: string
  // 계좌가 이미 있는 화면에서는 주 버튼이 아니다 — 대시보드는 outline으로 낮춘다
  variant?: 'brand' | 'outline'
  className?: string
  children?: React.ReactNode
}

export function NewAccountButton({ href = '/accounts/new', variant = 'brand', className, children = '계좌 등록' }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function handleClick() {
    startTransition(() => router.push(href))
  }

  return (
    <Button
      variant={variant}
      size="cta"
      onClick={handleClick}
      // native disabled면 포커스가 body로 빠져 이동 대기 중·모달을 닫은 뒤 이 버튼으로 복귀하지 못한다 —
      // focusableWhenDisabled는 aria-disabled만 걸고 클릭·키 입력을 막는다
      disabled={isPending}
      focusableWhenDisabled
      className={className}
    >
      {isPending ? <Spinner size={14} /> : <Plus className="size-3.5" />}
      {children}
    </Button>
  )
}
