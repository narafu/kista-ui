'use client'

import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { ShareToGroupSwitch } from '@domains/finance/ui/ShareToGroupSwitch'
import { MonthClosedNotice } from '@domains/finance/ui/MonthClosedNotice'
import { SectionError } from '@shared/ui/SectionError'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { selectAllOnFocus } from '@shared/ui/select-all-on-focus'
import { InputWithUnit } from '@shared/ui/InputUnitSuffix'
import { $api } from '@shared/api/client'
import { cn } from '@shared/lib/utils'
import { digitsOnly, formatAmountDisplay, fmtKrw, fmtYearMonthKo, todayKst } from '@shared/lib/format'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { isMonthClosed } from '@domains/finance/lib/aggregate'
import { monthEndDate, shiftMonth } from '@domains/finance/lib/period'
import { useBulkRegisterPreviewQuery, useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import type { BulkRegisterItem, BulkRegisterPreview, CategoryGroupNode } from '@domains/finance/model/types'
import { YearMonthSelect } from '@shared/ui/YearMonthSelect'

// todayKst() 사용 — new Date()의 getFullYear/getMonth는 브라우저 로컬 타임존이라
// KST가 아닌 기기·자정 근처(UTC 기준 전날)에서 소스/타겟월 기본값이 하루 어긋날 수 있다.
function thisMonth(): string {
  return todayKst().slice(0, 7)
}

// 조회 전·실패 시 useMemo 의존성 참조를 고정한다
const EMPTY_PREVIEW: BulkRegisterPreview = { asset: [], income: [], expense: [], saving: [] }

interface RowState {
  included: boolean
  amount: number
}

interface Props {
  defaultSourceMonth?: string
  defaultTargetMonth?: string
}

function flattenNode(node: CategoryGroupNode): BulkRegisterItem[] {
  return [...node.items, ...node.children.flatMap(flattenNode)]
}
function flattenNodes(nodes: CategoryGroupNode[]): BulkRegisterItem[] {
  return nodes.flatMap(flattenNode)
}

export function BulkRegisterForm({ defaultSourceMonth, defaultTargetMonth }: Props) {
  const router = useRouter()
  const { labelOf } = useMeta()
  const today = todayKst()
  const currentYear = Number(today.slice(0, 4))
  const [sourceMonth, setSourceMonth] = useState(defaultSourceMonth ?? shiftMonth(thisMonth(), -1))
  const [targetMonth, setTargetMonth] = useState(defaultTargetMonth ?? thisMonth())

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

  const allItems = useMemo(
    () => flattenNodes([...items.asset, ...items.income, ...items.expense, ...items.saving]),
    [items],
  )
  const includedCount = allItems.filter((item) => rowState(item).included).length
  // 원본(소스월) 금액에서 바꾼 줄 수 — 하단 요약 바에서 무엇을 손댔는지 확인하게 한다
  const changedCount = allItems.filter((item) => {
    const state = rowState(item)
    return state.included && state.amount !== item.amount
  }).length

  function handleSubmit() {
    // 대상월의 마지막 일자로 등록한다 — 월말 마감 시점 기준 자산·거래 기록이라는 성격에 맞춘다.
    const targetDate = monthEndDate(targetMonth)

    const assets = flattenNodes(items.asset).flatMap((item) => {
      const state = rowState(item)
      return state.included ? [{
        categoryId: item.categoryId,
        accountId: item.accountId,
        entryDate: targetDate,
        assetClass: item.assetClass!,
        market: item.market!,
        strategy: item.strategy,
        memo: item.memo,
        amount: state.amount,
      }] : []
    })

    const transactionsPayload = flattenNodes([...items.income, ...items.expense, ...items.saving]).flatMap((item) => {
      const state = rowState(item)
      return state.included ? [{
        categoryId: item.categoryId,
        transactionDate: targetDate,
        amount: state.amount,
        memo: item.memo,
      }] : []
    })

    mutation.mutate(
      {
        body: { assets, transactions: transactionsPayload },
        params: { query: { shareToGroup: canShareToGroup && shareToGroup ? true : undefined } },
      },
      {
        onSuccess: (result) => {
          const succeeded = result.assetSuccessCount + result.transactionSuccessCount
          if (result.failures.length > 0) {
            // 성공분은 이미 저장돼 이 화면에서 다시 확정하면 중복 등록된다 — 머무르지 않고, 실패 사유를
            // 전부 보여줘 어떤 항목을 직접 등록해야 하는지 알 수 있게 한다.
            toast.warning(`${succeeded}건 등록, ${result.failures.length}건 실패`, {
              description: result.failures.join(' / '),
              duration: 15000,
            })
          } else {
            toast.success(`${succeeded}건 일괄 등록했습니다`)
          }
          router.push('/finance')
        },
      },
    )
  }

  function renderRow(item: BulkRegisterItem, showAssetColumns: boolean) {
    const state = rowState(item)
    // 같은 카테고리+메모 조합이 두 행 이상일 수 있어(예: 같은 가맹점 메모의 카드 결제 2건) 원본
    // 금액까지 이어 붙여 접근성 이름을 행마다 고유하게 만든다 — categoryName+memo만으로는 충돌한다.
    const rowLabel = `${item.categoryName}${item.memo ? ' ' + item.memo : ''} ${fmtKrw(item.amount)}`
    return (
      <div key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 border-t border-border first:border-t-0">
        {/* 카테고리명은 이미 그룹 헤더(대/중/소분류)가 표시하므로 행에서 반복하지 않는다. 자산은 계좌(계좌명·기관·소유자) /
            시장·자산군·운용전략 2줄로 고정하고 각 줄을 말줄임한다. 모바일은 카드 패딩 중첩 + 금액 입력·스위치를 빼면 글자 폭이
            거의 남지 않아 텍스트를 한 줄 전체(basis-full)로 올리고 금액·스위치는 다음 줄 오른쪽으로 내린다. */}
        {showAssetColumns ? (
          <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
            <p className="text-sm truncate">
              <span className="font-medium">{item.accountName ?? '계좌 미지정'}</span>
              {(item.accountInstitution || item.accountOwner) && (
                <span className="text-muted-foreground"> · {[item.accountInstitution, item.accountOwner].filter(Boolean).join(' · ')}</span>
              )}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {[labelOf('markets', item.market ?? ''), labelOf('assetClasses', item.assetClass ?? ''), item.strategy].filter(Boolean).join(' · ')}
            </p>
          </div>
        ) : (
          item.memo && (
            <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
              <p className="text-sm text-muted-foreground truncate">{item.memo}</p>
            </div>
          )
        )}
        <InputWithUnit unit="원" unitId={`${item.id}-unit`} className="ml-auto shrink-0">
          <Input
            inputMode="numeric"
            value={formatAmountDisplay(String(state.amount))}
            onChange={(e) => updateRow(item, { amount: Number(digitsOnly(e.target.value)) })}
            onFocus={selectAllOnFocus}
            disabled={!state.included}
            // 원본과 다른 금액은 테두리로 표시한다(바꾼 줄을 한눈에 찾게)
            data-changed={state.amount !== item.amount || undefined}
            className="h-9 w-32 pr-8 text-right tabular-nums data-[changed]:border-brand-fg-soft"
            aria-label={`${rowLabel} 금액`}
            aria-describedby={`${item.id}-unit`}
          />
        </InputWithUnit>
        <Switch
          checked={state.included}
          onCheckedChange={(next) => updateRow(item, { included: next })}
          aria-label={`${rowLabel} 포함`}
        />
      </div>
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
          <h3 className="text-xs font-semibold text-muted-foreground">{node.name}</h3>
          {node.children.length > 0 && nodeItems.length > 0 && (
            <Switch
              checked={allIncluded}
              onCheckedChange={(next) => setItemsIncluded(nodeItems, next)}
              aria-label={`${node.name} 전체 포함`}
            />
          )}
        </div>
        {node.items.map((item) => renderRow(item, showAssetColumns))}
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
  const submitDisabled = mutation.isPending || includedCount === 0 || targetMonthClosed || loadFailed || loading || previewQuery.isPlaceholderData

  return (
    <div className="space-y-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <YearMonthSelect value={sourceMonth} onValueChange={setSourceMonth} today={today} label="소스" />
          <span>기록으로</span>
          <YearMonthSelect value={targetMonth} onValueChange={setTargetMonth} today={today} label="대상" maxYear={currentYear + 1} />
          <span>모두 등록</span>
        </div>
      </div>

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
        </p>
        <Button onClick={handleSubmit} disabled={submitDisabled}>
          일괄 등록하기
        </Button>
      </div>
    </div>
  )
}
