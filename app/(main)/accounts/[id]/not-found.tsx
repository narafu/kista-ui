import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button-variants'
import { EmptyState } from '@shared/ui/EmptyState'

export default function AccountNotFound() {
  return (
    <EmptyState
      title="계좌를 찾을 수 없습니다"
      message="삭제되었거나 없는 계좌입니다."
      action={<Link href="/accounts" className={buttonVariants({ variant: 'outline', size: 'sm' })}>계좌 목록으로</Link>}
    />
  )
}
