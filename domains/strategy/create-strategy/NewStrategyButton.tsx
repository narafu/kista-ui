import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button-variants'
import { LinkPendingIcon } from '@shared/ui/LinkPendingIcon'

// 모양은 버튼이지만 이동이라 링크다 — 새 탭 열기·주소 복사가 된다(NewAccountButton과 같다)
export function NewStrategyButton({ accountId }: { accountId: string }) {
  return (
    <Link href={`/accounts/${accountId}/strategies/new`} className={buttonVariants({ variant: 'brand', size: 'cta' })}>
      <LinkPendingIcon />
      전략 등록
    </Link>
  )
}
