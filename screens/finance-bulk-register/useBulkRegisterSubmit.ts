import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { ApiError, apiInlineMsg } from '@shared/api/errors'
import { MUTATION_FALLBACK_MESSAGE } from '@shared/lib/query/createQueryClient'
import { EMPTY_ASSET_FILTERS, useAssetFilters } from '@domains/finance/ui/AssetFilterProvider'
import { monthEndDate } from '@domains/finance/lib/period'
import type { BulkFailedItem, BulkRegisterPreview } from '@domains/finance/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { bulkRowLabel, matchFailedRows, toBulkRegisterBody, type RowState } from './bulkRegisterPayload'
import type { BulkRegisterRows } from './useBulkRegisterRows'

// 실패가 있는 확정 결과 — 화면에 남아 실패 사유를 보여준다.
export interface BulkRegisterOutcome {
  // 이 월 조합으로 지금까지 저장된 건수와 그 화면 행(미리보기 항목 id → 보낸 값)
  succeeded: number
  savedRows: ReadonlyMap<string, RowState>
  // 응답을 받지 못해 저장됐는지 알 수 없는 행 — 포함을 꺼 두고, 사용자가 다시 켜서 보내면 뺀다
  unconfirmedIds: ReadonlySet<string>
  // 아래는 마지막 확정의 실패 — 행별 사유, 건수, 목록 문구(화면 행 순서, 행을 못 찾은 것과 요청째 실패한 것은 뒤)
  byRow: Record<string, BulkFailedItem>
  failedCount: number
  failureTexts: string[]
}

const NO_IDS: ReadonlySet<string> = new Set()
const NO_ROWS: ReadonlyMap<string, RowState> = new Map()

/**
 * 일괄 등록 확정과 그 결과. 서버의 shareToGroup은 요청당 하나라 그룹 줄과 개인 줄을 두 요청으로 나눠 보낸다.
 * 전부 성공하면 가계부로 이동하고, 실패가 있으면 결과를 월 조합별로 들고 있는다.
 */
export function useBulkRegisterSubmit({ sourceMonth, targetMonth }: { sourceMonth: string; targetMonth: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { setFilters } = useAssetFilters()
  const { labelOf } = useMeta()
  // 두 요청의 실패를 결과 안내와 토스트 하나로 모아 보인다 — 전역 토스트를 끈다
  const mutation = $api.useMutation('post', '/api/finance/bulk-register', { meta: { silent: true } })
  // mutation.isPending은 두 요청 사이에서 잠깐 풀린다
  const [isPending, setIsPending] = useState(false)
  // 소스→대상 조합별 결과 — 다른 월을 보다가 돌아와도 실패 사유와 저장된 줄이 다시 보인다
  const [outcomes, setOutcomes] = useState<Record<string, BulkRegisterOutcome>>({})
  const pair = `${sourceMonth}>${targetMonth}`
  const outcome: BulkRegisterOutcome | undefined = outcomes[pair]
  const outcomeTitleRef = useRef<HTMLHeadingElement>(null)
  // 새 결과가 나왔을 때만 제목으로 포커스를 옮긴다(월을 바꿔 예전 결과가 다시 보일 때는 옮기지 않는다)
  useEffect(() => { outcomeTitleRef.current?.focus() }, [outcomes])

  // 등록 중에 다른 화면으로 떠났으면 끝난 뒤 가계부로 끌고 가지 않는다
  const mountedRef = useRef(false)
  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  // 실패 사유 — 코드 라벨(메타)과 서버 문구. 실패 줄과 결과 목록이 같은 문구를 쓴다
  const reasonText = (failed: BulkFailedItem) => `${labelOf('financeBulkFailureCodes', failed.code)} · ${failed.message}`

  async function submit(preview: BulkRegisterPreview, rows: BulkRegisterRows) {
    setIsPending(true)
    let succeeded = outcome?.succeeded ?? 0
    const savedRows = new Map(outcome?.savedRows)
    const unconfirmedIds = new Set(outcome?.unconfirmedIds)
    const newlyUnconfirmed = new Set<string>()
    const sentStates = new Map(rows.allItems.map((item) => [item.id, rows.rowState(item)]))
    const byRow: Record<string, BulkFailedItem> = {}
    const otherTexts: string[] = []
    let failedCount = 0

    // 대상월의 마지막 일자로 등록한다 — 월말 마감 시점 기준 자산·거래 기록이라는 성격에 맞춘다.
    // 바디는 보내기 전에 모두 만든다. 첫 요청이 성공하면 미리보기가 다시 조회된다
    const requests = [true, false]
      .map((shared) => ({ shared, ...toBulkRegisterBody(preview, rows.rowState, monthEndDate(targetMonth), shared) }))
      .filter(({ body }) => body.assets.length + body.transactions.length > 0)

    // 한 요청이 실패해도 다른 요청은 보낸다
    for (const { shared, body, rowIds } of requests) {
      const sentIds = [...rowIds.ASSET, ...rowIds.TRANSACTION]
      sentIds.forEach((id) => unconfirmedIds.delete(id))
      try {
        const result = await mutation.mutateAsync({ body, params: { query: { shareToGroup: shared ? true : undefined } } })
        const requestSucceeded = result.assetSuccessCount + result.transactionSuccessCount
        succeeded += requestSucceeded
        // failedItems가 없는 응답(api 3단계 이전 서버로 되돌린 경우)은 문구 목록 failures만 보인다
        const failedItems = result.failedItems ?? []
        const matched = matchFailedRows(failedItems, rowIds)
        Object.assign(byRow, matched.byRow)
        failedCount += failedItems.length || result.failures.length
        otherTexts.push(...(failedItems.length > 0
          ? matched.unmatched.map((failed) => `${labelOf('financeBulkItemKinds', failed.kind)} ${failed.index + 1}번째: ${reasonText(failed)}`)
          : result.failures))
        // 어느 줄이 실패했는지 모르면 저장된 것으로 본다 — 다시 보내 중복시키지 않는다
        if (requestSucceeded > 0) sentIds.filter((id) => !matched.byRow[id]).forEach((id) => savedRows.set(id, sentStates.get(id)!))
      } catch (error) {
        failedCount += sentIds.length
        otherTexts.push(`${shared ? '그룹' : '개인'}으로 등록할 ${sentIds.length}건: ${apiInlineMsg(error, MUTATION_FALLBACK_MESSAGE)}`)
        // 4xx는 서버가 저장 전에 거절한 것이다. 5xx·연결 끊김은 저장 도중이었을 수 있다
        if (!(error instanceof ApiError && error.status < 500)) sentIds.forEach((id) => newlyUnconfirmed.add(id))
      }
    }

    // 가계부로 돌아갔을 때 걸어 둔 필터에 새 기록이 가려 저장되지 않은 것처럼 보이지 않게 비운다(다시 등록하면 중복된다)
    setFilters(EMPTY_ASSET_FILTERS)
    // 실패한 mutation은 무효화하지 않는다 — 가계부에서 저장 여부를 확인할 때 낡은 목록이 보이지 않게 한다
    if (newlyUnconfirmed.size > 0) {
      void invalidateApiPaths(queryClient, ['/api/finance'])
      // 그대로 다시 누르면 중복될 수 있다 — 확인한 줄만 사용자가 다시 켠다
      rows.setItemsIncluded(rows.allItems.filter((item) => newlyUnconfirmed.has(item.id)), false)
      newlyUnconfirmed.forEach((id) => unconfirmedIds.add(id))
    }
    if (failedCount === 0) {
      toast.success(`${succeeded}건 일괄 등록했습니다`)
      // 잠금(isPending)은 풀지 않는다 — 이동이 끝나기 전에 다시 누르면 중복 등록된다
      if (mountedRef.current) router.push('/finance')
      return
    }
    setIsPending(false)
    // 실패가 있으면 화면에 남아 실패한 줄에 사유를 붙이고 목록으로도 보여준다(어떤 항목을 고칠지 알 수 있게)
    const failureTexts = [
      ...rows.allItems.flatMap((item) => (byRow[item.id] ? [`${bulkRowLabel(item)}: ${reasonText(byRow[item.id])}`] : [])),
      ...otherTexts,
    ]
    toast.warning(`${succeeded}건 등록, ${failedCount}건 실패`)
    setOutcomes((prev) => ({ ...prev, [pair]: { succeeded, savedRows, unconfirmedIds, byRow, failedCount, failureTexts } }))
  }

  return {
    submit,
    isPending,
    outcome,
    outcomeTitleRef,
    // 이 월 조합으로 이미 저장된 줄 — 서버에 멱등 키가 없어 다시 보내면 중복된다
    savedRows: outcome?.savedRows ?? NO_ROWS,
    // 저장됐는지 알 수 없는 줄 — 사용자가 직접 뺀 줄과 구분해 보이고, 전체 포함 스위치로는 켜지 않는다
    unconfirmedIds: outcome?.unconfirmedIds ?? NO_IDS,
    /** 이 줄의 실패 사유(실패하지 않았으면 undefined) */
    failureReasonOf: (itemId: string) => {
      const failed = outcome?.byRow[itemId]
      return failed && reasonText(failed)
    },
  }
}
