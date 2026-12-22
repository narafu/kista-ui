import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { monthEndDate } from '@domains/finance/lib/period'
import type { BulkFailedItem, BulkRegisterPreview } from '@domains/finance/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { bulkRowLabel, matchFailedRows, toBulkRegisterBody } from './bulkRegisterPayload'
import type { BulkRegisterRows } from './useBulkRegisterRows'

// 실패가 있는 확정 결과 — 화면에 남아 실패 사유를 보여준다.
// byRow는 실패한 화면 행(미리보기 항목 id)별 사유, failureTexts는 확정 시점의 실패 목록 문구(화면 행 순서, 행을 못 찾은 것은 뒤)다
export interface BulkRegisterOutcome {
  succeeded: number
  byRow: Record<string, BulkFailedItem>
  failureTexts: string[]
}

interface Params {
  sourceMonth: string
  targetMonth: string
  preview: BulkRegisterPreview
  rows: BulkRegisterRows
  shareToGroup: boolean
}

/** 일괄 등록 확정 요청과 그 결과. 전부 성공하면 가계부로 이동하고, 실패가 있으면 결과를 월 조합별로 들고 있는다. */
export function useBulkRegisterSubmit({ sourceMonth, targetMonth, preview, rows, shareToGroup }: Params) {
  const router = useRouter()
  const { labelOf } = useMeta()
  const mutation = $api.useMutation('post', '/api/finance/bulk-register')
  // 소스→대상 조합별 결과 — 다른 월을 보다가 돌아와도 실패 사유와 잠긴 이유가 다시 보인다
  const [outcomes, setOutcomes] = useState<Record<string, BulkRegisterOutcome>>({})
  const pair = `${sourceMonth}>${targetMonth}`
  const outcome: BulkRegisterOutcome | undefined = outcomes[pair]
  const outcomeTitleRef = useRef<HTMLHeadingElement>(null)
  // 새 결과가 나왔을 때만 제목으로 포커스를 옮긴다(월을 바꿔 예전 결과가 다시 보일 때는 옮기지 않는다)
  useEffect(() => { outcomeTitleRef.current?.focus() }, [outcomes])

  // 실패 사유 — 코드 라벨(메타)과 서버 문구. 실패 줄과 결과 목록이 같은 문구를 쓴다
  const reasonText = (failed: BulkFailedItem) => `${labelOf('financeBulkFailureCodes', failed.code)} · ${failed.message}`

  function submit() {
    // 대상월의 마지막 일자로 등록한다 — 월말 마감 시점 기준 자산·거래 기록이라는 성격에 맞춘다.
    const { body, rowIds } = toBulkRegisterBody(preview, rows.rowState, monthEndDate(targetMonth))

    mutation.mutate(
      { body, params: { query: { shareToGroup: shareToGroup ? true : undefined } } },
      {
        onSuccess: (result) => {
          const succeeded = result.assetSuccessCount + result.transactionSuccessCount
          // failedItems가 없는 응답(api 3단계 이전 서버로 되돌린 경우)은 문구 목록 failures만 보인다
          const failedItems = result.failedItems ?? []
          if (failedItems.length === 0 && result.failures.length === 0) {
            toast.success(`${succeeded}건 일괄 등록했습니다`)
            router.push('/finance')
            return
          }
          // 실패가 있으면 화면에 남아 실패한 줄에 사유를 붙이고 목록으로도 보여준다(어떤 항목을 직접 등록할지 알 수 있게).
          // 성공분은 이미 저장돼 같은 조합으로 다시 확정하면 중복 등록되므로 그 조합은 잠근다.
          const { byRow, unmatched } = matchFailedRows(failedItems, rowIds)
          const failureTexts = failedItems.length > 0
            ? [
                ...rows.allItems.flatMap((item) => {
                  const failed = byRow[item.id]
                  return failed ? [`${bulkRowLabel(item)}: ${reasonText(failed)}`] : []
                }),
                ...unmatched.map((failed) => `${labelOf('financeBulkItemKinds', failed.kind)} ${failed.index + 1}번째: ${reasonText(failed)}`),
              ]
            : result.failures
          toast.warning(`${succeeded}건 등록, ${failureTexts.length}건 실패`)
          setOutcomes((prev) => ({ ...prev, [pair]: { succeeded, byRow, failureTexts } }))
        },
      },
    )
  }

  return {
    submit,
    isPending: mutation.isPending,
    outcome,
    outcomeTitleRef,
    // 일부라도 저장된 조합은 이 화면에서 다시 확정하지 못하게 잠근다 — 서버에 멱등 키가 없어 다시 보내면 성공분이 중복된다
    pairLocked: !!outcome && outcome.succeeded > 0,
    /** 이 줄의 실패 사유(실패하지 않았으면 undefined) */
    failureReasonOf: (itemId: string) => {
      const failed = outcome?.byRow[itemId]
      return failed && reasonText(failed)
    },
  }
}
