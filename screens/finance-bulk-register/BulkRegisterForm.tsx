'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { ShareToGroupSwitch } from '@domains/finance/ui/ShareToGroupSwitch'
import { MonthClosedNotice } from '@domains/finance/ui/MonthClosedNotice'
import { SectionError } from '@shared/ui/SectionError'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { $api } from '@shared/api/client'
import { cn } from '@shared/lib/utils'
import { fmtYearMonthKo, todayKst } from '@shared/lib/format'
import { isMonthClosed } from '@domains/finance/lib/aggregate'
import { BULK_REGISTER_MAX_ITEMS } from '@domains/finance/model/inputLimits'
import { monthEndDate, shiftMonth } from '@domains/finance/lib/period'
import { useBulkRegisterPreviewQuery, useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import type { BulkFailedItem, BulkRegisterItem, BulkRegisterPreview, CategoryGroupNode } from '@domains/finance/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { YearMonthSelect } from '@shared/ui/YearMonthSelect'
import { bulkRowLabel, flattenNode, flattenNodes, isAmountMissing, isOverBulkLimit, matchFailedRows, toBulkRegisterBody, type RowState } from './bulkRegisterPayload'
import { BulkRegisterRow } from './BulkRegisterRow'

// todayKst() 사용 — new Date()의 getFullYear/getMonth는 브라우저 로컬 타임존이라
// KST가 아닌 기기·자정 근처(UTC 기준 전날)에서 소스/타겟월 기본값이 하루 어긋날 수 있다.
function thisMonth(): string {
  return todayKst().slice(0, 7)
}

// 조회 전·실패 시 useMemo 의존성 참조를 고정한다
const EMPTY_PREVIEW: BulkRegisterPreview = { asset: [], income: [], expense: [], saving: [] }

// 실패가 있는 확정 결과 — 화면에 남아 실패 사유를 보여준다.
// byRow는 실패한 화면 행(미리보기 항목 id)별 사유, failureTexts는 확정 시점의 실패 목록 문구(화면 행 순서, 행을 못 찾은 것은 뒤)다
interface BulkRegisterOutcome {
  succeeded: number
  byRow: Record<string, BulkFailedItem>
  failureTexts: string[]
}

interface Props {
  defaultSourceMonth?: string
  defaultTargetMonth?: string
}

export function BulkRegisterForm({ defaultSourceMonth, defaultTargetMonth }: Props) {
  const router = useRouter()
  const { labelOf } = useMeta()
  const today = todayKst()
  const currentYear = Number(today.slice(0, 4))
  const [sourceMonth, setSourceMonth] = useState(defaultSourceMonth ?? shiftMonth(thisMonth(), -1))
  const [targetMonth, setTargetMonth] = useState(defaultTargetMonth ?? thisMonth())
  // 같은 달을 소스·대상으로 고르면 그 달 기록이 그대로 한 벌 더 생긴다 — 확정을 막는다
  const sameMonth = sourceMonth === targetMonth
  const pair = `${sourceMonth}>${targetMonth}`
  // 소스→대상 조합별 결과 — 다른 월을 보다가 돌아와도 실패 사유와 잠긴 이유가 다시 보인다
  const [outcomes, setOutcomes] = useState<Record<string, BulkRegisterOutcome>>({})
  const outcome = outcomes[pair]
  // 일부라도 저장된 조합은 이 화면에서 다시 확정하지 못하게 잠근다 — 서버에 멱등 키가 없어 다시 보내면 성공분이 중복된다
  const pairLocked = !!outcome && outcome.succeeded > 0
  const outcomeTitleRef = useRef<HTMLHeadingElement>(null)
  // 새 결과가 나왔을 때만 제목으로 포커스를 옮긴다(월을 바꿔 예전 결과가 다시 보일 때는 옮기지 않는다)
  useEffect(() => { outcomeTitleRef.current?.focus() }, [outcomes])

  // 그룹 소속일 때만 노출(useCanShareToGroup). 단건 폼과 동일하게 그룹이 있으면 기본 ON.
  const canShareToGroup = useCanShareToGroup()
  const [shareToGroup, setShareToGroup] = useState(true)

  // 대상월이 기록 점검 완료(마감)된 달이면 서버가 모든 항목을 409로 거부한다 — 확정 자체를 막는다.
  const { data: monthlyClosingsData } = $api.useQuery('get', '/api/finance/monthly-closings')
  const monthlyClosings = monthlyClosingsData?.items ?? []
  const targetMonthClosed = isMonthClosed(monthlyClosings, targetMonth)

  // 소스월의 자산·수입·소비·저축 기록을 서버가 카테고리 계층 그룹 트리로 묶어 준다(삭제된 카테고리의 거래는 제외).
  const previewQuery = useBulkRegisterPreviewQuery(sourceMonth)
  const items = previewQuery.data ?? EMPTY_PREVIEW
  // 기본값으로 채운 빈 목록만 보면 로딩·실패가 "이 달 기록 없음"으로 보인다 — 원본 data 유무로 판정해
  // 목록 대신 안내하고 확정을 막는다.
  const loadFailed = previewQuery.isError && !previewQuery.data
  const loading = !loadFailed && !previewQuery.data

  // 소스월에 실제로 등록된 데이터만 매번 다시 조회해 만드는 목록이라, 제외 토글을 끈 항목은
  // 다음 달 미리보기에도 자동으로 다시 나타나지 않는다 — 별도로 "제외 이력"을 저장하지 않는다.
  // 포함 여부는 서버가 주지 않는 UI 상태라 기본값은 포함(true)이다.
  const [rowStates, setRowStates] = useState<Record<string, RowState>>({})

  function rowState(item: BulkRegisterItem): RowState {
    return rowStates[item.id] ?? { included: true, amount: item.amount }
  }
  function updateRow(item: BulkRegisterItem, patch: Partial<RowState>) {
    setRowStates((prev) => ({ ...prev, [item.id]: { ...rowState(item), ...patch } }))
  }
  // 그룹(섹션/대분류/중분류/소분류) 전체 토글 — 부분 선택 상태는 무시하고 하위 전체를 받은
  // 값으로 맞춘다. 헤더 Switch는 하위 전체 포함일 때만 checked라 부분 선택 중 클릭하면
  // 항상 전체 on부터 시작한다. 상위 레벨을 끄면 하위 모든 레벨이 함께 꺼지는 계층 동작이다.
  function setItemsIncluded(items: BulkRegisterItem[], included: boolean) {
    setRowStates((prev) => {
      const next = { ...prev }
      for (const item of items) {
        next[item.id] = { ...(prev[item.id] ?? { included: true, amount: item.amount }), included }
      }
      return next
    })
  }

  const mutation = $api.useMutation('post', '/api/finance/bulk-register')
  // 실패 사유 — 코드 라벨(메타)과 서버 문구. 실패 줄과 결과 목록이 같은 문구를 쓴다
  const failureReason = (failed: BulkFailedItem) => `${labelOf('financeBulkFailureCodes', failed.code)} · ${failed.message}`

  const allItems = useMemo(
    () => flattenNodes([...items.asset, ...items.income, ...items.expense, ...items.saving]),
    [items],
  )
  const includedCount = allItems.filter((item) => rowState(item).included).length
  const missingAmountCount = allItems.filter((item) => isAmountMissing(rowState(item))).length
  const overLimit = isOverBulkLimit(items, rowState)
  // 원본(소스월) 금액에서 바꾼 줄 수 — 하단 요약 바에서 무엇을 손댔는지 확인하게 한다
  const changedCount = allItems.filter((item) => {
    const state = rowState(item)
    return state.included && state.amount !== item.amount
  }).length

  function handleSubmit() {
    // 대상월의 마지막 일자로 등록한다 — 월말 마감 시점 기준 자산·거래 기록이라는 성격에 맞춘다.
    const targetDate = monthEndDate(targetMonth)

    const { body, rowIds } = toBulkRegisterBody(items, rowState, targetDate)

    mutation.mutate(
      {
        body,
        params: { query: { shareToGroup: canShareToGroup && shareToGroup ? true : undefined } },
      },
      {
        onSuccess: (result) => {
          const succeeded = result.assetSuccessCount + result.transactionSuccessCount
          // failedItems가 없는 응답(api 3단계 이전 서버로 되돌린 경우)은 문구 목록 failures만 보인다
          const failedItems = result.failedItems ?? []
          if (failedItems.length > 0 || result.failures.length > 0) {
            // 실패가 있으면 화면에 남아 실패한 줄에 사유를 붙이고 목록으로도 보여준다(어떤 항목을 직접 등록할지 알 수 있게).
            // 성공분은 이미 저장돼 같은 조합으로 다시 확정하면 중복 등록되므로 그 조합은 잠근다.
            const { byRow, unmatched } = matchFailedRows(failedItems, rowIds)
            const failureTexts = failedItems.length > 0
              ? [
                  ...allItems.flatMap((item) => {
                    const failed = byRow[item.id]
                    return failed ? [`${bulkRowLabel(item)}: ${failureReason(failed)}`] : []
                  }),
                  ...unmatched.map((failed) => `${labelOf('financeBulkItemKinds', failed.kind)} ${failed.index + 1}번째: ${failureReason(failed)}`),
                ]
              : result.failures
            toast.warning(`${succeeded}건 등록, ${failureTexts.length}건 실패`)
            setOutcomes((prev) => ({ ...prev, [pair]: { succeeded, byRow, failureTexts } }))
            return
          }
          toast.success(`${succeeded}건 일괄 등록했습니다`)
          router.push('/finance')
        },
      },
    )
  }

  // 카테고리 경로 깊이(대/중/소분류)만큼 재귀 렌더링 — depth 0=대분류, 1=중분류, 2=소분류…
  // 대분류(depth 0)는 수입/소비/저축이 서로 별도 카드로 나뉜 것과 같은 인상을 주도록 자체
  // 박스(rounded border + 배경)로 감싸 영역을 분리한다 — 중/소분류는 그 안에서 좌측 보더로 들여쓴다.
  // 하위 카테고리가 더 없는 노드(소분류, 트리 최하단)는 전체 토글을 두지 않는다 — 바로 아래
  // 개별 항목 행 토글과 사실상 같은 대상을 중복 제어하게 되어 불필요하다. 대/중분류만 하위
  // 전체를 켜고 끄는 전체 토글을 갖는다(계층적: 상위 off → 하위 전부 off).
  function renderGroupNode(node: CategoryGroupNode, depth: number, showAssetColumns: boolean) {
    const nodeItems = flattenNode(node)
    const allIncluded = nodeItems.length > 0 && nodeItems.every((item) => rowState(item).included)
    return (
      <div
        key={node.id}
        className={cn(
          'mb-4 last:mb-0',
          depth === 0 ? 'rounded-xl border border-border bg-muted/30 p-4' : 'pl-4 border-l border-border',
        )}
      >
        <div className="flex items-center justify-between gap-3 mb-1">
          <h3 className="min-w-0 text-xs font-semibold text-muted-foreground">{node.name}</h3>
          {node.children.length > 0 && nodeItems.length > 0 && (
            <Switch
              checked={allIncluded}
              onCheckedChange={(next) => setItemsIncluded(nodeItems, next)}
              aria-label={`${node.name} 전체 포함`}
            />
          )}
        </div>
        {node.items.map((item) => (
          <BulkRegisterRow
            key={item.id}
            item={item}
            state={rowState(item)}
            showAssetColumns={showAssetColumns}
            failureReason={outcome?.byRow[item.id] ? failureReason(outcome.byRow[item.id]) : undefined}
            onChange={(patch) => updateRow(item, patch)}
          />
        ))}
        {node.children.map((child) => renderGroupNode(child, depth + 1, showAssetColumns))}
      </div>
    )
  }

  function renderSection(title: string, nodes: CategoryGroupNode[], showAssetColumns = false) {
    const sectionItems = flattenNodes(nodes)
    const allIncluded = sectionItems.length > 0 && sectionItems.every((item) => rowState(item).included)
    return (
      <Surface as="section" aria-label={title}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <SectionTitle>{title}</SectionTitle>
          {sectionItems.length > 0 && (
            <Switch
              checked={allIncluded}
              onCheckedChange={(next) => setItemsIncluded(sectionItems, next)}
              aria-label={`${title} 전체 포함`}
            />
          )}
        </div>
        {nodes.length === 0 ? (
          <p className="text-sm text-muted-foreground">이 달 등록된 기록이 없습니다.</p>
        ) : (
          nodes.map((node) => renderGroupNode(node, 0, showAssetColumns))
        )}
      </Surface>
    )
  }

  // 소스월을 바꾼 직후엔 이전 소스월 미리보기가 placeholder로 남아 있다 — 그 상태로 확정하면 다른 달 기록이 등록되므로 막는다.
  const submitDisabled = mutation.isPending || includedCount === 0 || missingAmountCount > 0 || overLimit || sameMonth || pairLocked || targetMonthClosed || loadFailed || loading || previewQuery.isPlaceholderData

  return (
    <div className="space-y-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* 등록 중에는 월을 잠근다 — 바꾸면 도착한 결과가 화면의 월 조합과 어긋난다 */}
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <YearMonthSelect value={sourceMonth} onValueChange={setSourceMonth} today={today} label="소스" disabled={mutation.isPending} />
          <span>기록으로</span>
          <YearMonthSelect value={targetMonth} onValueChange={setTargetMonth} today={today} label="대상" maxYear={currentYear + 1} disabled={mutation.isPending} />
          <span>모두 등록</span>
        </div>
      </div>

      {sameMonth && (
        <p role="status" className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
          소스월과 대상월이 같습니다. 같은 달로 등록하면 기록이 한 벌 더 생기니 다른 대상월을 고르세요.
        </p>
      )}

      {outcome && (
        <Surface as="section" aria-labelledby="bulkRegisterOutcomeTitle" className="space-y-3 border-destructive/40">
          <h2 id="bulkRegisterOutcomeTitle" ref={outcomeTitleRef} tabIndex={-1} className="text-base font-semibold outline-none">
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
      )}

      {targetMonthClosed && (
        <MonthClosedNotice
          subject={`${fmtYearMonthKo(targetMonth)}은 `}
          hint="자산 탭 기록 점검에서 완료를 해제하거나 다른 대상월을 고르세요."
        />
      )}

      {canShareToGroup && (
        <Surface size="compact">
          <ShareToGroupSwitch
            id="bulkRegisterShareToGroup"
            checked={shareToGroup}
            onCheckedChange={setShareToGroup}
            disabled={mutation.isPending}
          />
        </Surface>
      )}

      {loadFailed ? (
        <SectionError message="일괄 등록할 기록을 불러오지 못했습니다." />
      ) : loading ? (
        <LoadingRow />
      ) : (
        <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-2">
          <div>{renderSection('자산', items.asset, true)}</div>
          <div className="space-y-[18px]">
            {renderSection('수입', items.income)}
            {renderSection('소비', items.expense)}
            {renderSection('저축', items.saving)}
          </div>
        </div>
      )}

      {/* 등록 버튼은 하단 고정 요약 바 하나에 둔다 — 목록이 길어 위·아래 어디에 두어도 스크롤해야 보였다.
          건수·바꾼 줄 수를 버튼 옆에 같이 보여 무엇을 등록하는지 확인하고 누르게 한다 */}
      <div className="sticky bottom-2 z-10 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-card">
        <p className="text-sm">
          {/* 낭독은 건수만 — 금액을 고칠 때마다 문장 전체가 읽히지 않게 한다 */}
          <span aria-live="polite" className="font-semibold tabular-nums">{includedCount}건</span> 등록
          {changedCount > 0 && <span className="text-muted-foreground"> · 금액 바꾼 줄 {changedCount}건</span>}
          {missingAmountCount > 0 && <span className="text-destructive"> · 금액이 빈 줄 {missingAmountCount}건</span>}
          {overLimit && <span className="text-destructive"> · 자산과 거래는 각각 {BULK_REGISTER_MAX_ITEMS}건까지 한 번에 등록할 수 있습니다</span>}
        </p>
        <Button onClick={handleSubmit} disabled={submitDisabled}>
          일괄 등록하기
        </Button>
      </div>
    </div>
  )
}
