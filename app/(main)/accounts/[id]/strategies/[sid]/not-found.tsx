'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'

import { buttonVariants } from '@/components/ui/button-variants'
import { EmptyState } from '@shared/ui/EmptyState'

// not-found는 params를 받지 못해 useParams로 계좌 id를 읽는다
export default function StrategyNotFound() {
  const { id } = useParams<{ id: string }>()
  return (
    <EmptyState
      title="전략을 찾을 수 없습니다"
      message="삭제되었거나 없는 전략입니다."
      action={<Link href={`/accounts/${id}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>계좌로 돌아가기</Link>}
    />
  )
}
