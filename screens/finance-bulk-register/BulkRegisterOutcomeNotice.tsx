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
        {outcome.succeeded}건 등록, {outcome.failedCount}건 실패
      </h2>
      <p className="text-sm text-muted-foreground">
        {outcome.unconfirmedIds.size > 0
          ? '응답을 받지 못한 항목은 이미 저장됐을 수 있어 포함을 껐습니다. 가계부에서 확인한 뒤 "저장 확인 필요" 표시가 있는 줄 중 저장되지 않은 것만 다시 켜서 등록하세요.'
          : outcome.succeeded > 0
            ? '등록된 항목은 이미 저장돼 다시 보내지 않습니다. 원인을 고친 뒤 남은 항목만 다시 등록할 수 있습니다.'
            : '저장된 항목은 없습니다. 원인을 고친 뒤 다시 등록할 수 있습니다.'}
      </p>
      <ul aria-label="실패한 항목" className="list-disc space-y-1 pl-5 text-sm">
        {outcome.failureTexts.map((text, index) => <li key={index}>{text}</li>)}
      </ul>
      {/* 새 탭 — 이 화면을 떠나면 등록된 줄의 잠금이 사라져, 돌아와 다시 등록하면 중복된다 */}
      <Link href="/finance" target="_blank" className={buttonVariants({ variant: 'outline', size: 'sm' })}>새 탭에서 가계부 열기</Link>
    </Surface>
  )
}
