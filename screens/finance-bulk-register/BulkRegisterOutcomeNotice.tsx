import type { RefObject } from 'react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button-variants'
import { Surface } from '@shared/ui/Surface'
import type { BulkRegisterOutcome } from './useBulkRegisterSubmit'

// 실패가 있는 확정 결과 안내 — 건수, 다시 등록해도 되는지, 실패한 항목 목록
export function BulkRegisterOutcomeNotice({ outcome, titleRef }: {
  outcome: BulkRegisterOutcome
  titleRef: RefObject<HTMLHeadingElement | null>
}) {
  return (
    <Surface as="section" aria-labelledby="bulkRegisterOutcomeTitle" className="space-y-3 border-destructive/40">
      <h2 id="bulkRegisterOutcomeTitle" ref={titleRef} tabIndex={-1} className="text-base font-semibold outline-none">
        {outcome.succeeded}건 등록, {outcome.failureTexts.length}건 실패
      </h2>
      <p className="text-sm text-muted-foreground">
        {outcome.succeeded > 0
          ? '등록된 항목은 이미 저장됐습니다. 같은 월로 다시 등록하면 중복되니 실패한 항목만 직접 등록하세요. 실패한 줄에도 사유를 표시했습니다.'
          : '저장된 항목은 없습니다. 원인을 고친 뒤 다시 등록할 수 있습니다.'}
      </p>
      <ul aria-label="실패한 항목" className="list-disc space-y-1 pl-5 text-sm">
        {outcome.failureTexts.map((text, index) => <li key={index}>{text}</li>)}
      </ul>
      <Link href="/finance" className={buttonVariants({ variant: 'outline', size: 'sm' })}>가계부로 이동</Link>
    </Surface>
  )
}
