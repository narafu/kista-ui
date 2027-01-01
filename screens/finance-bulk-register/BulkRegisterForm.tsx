'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { MonthClosedNotice } from '@domains/finance/ui/MonthClosedNotice'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { SectionError } from '@shared/ui/SectionError'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { YearMonthSelect } from '@shared/ui/YearMonthSelect'
import { $api } from '@shared/api/client'
import { fmtYearMonthKo, todayKst } from '@shared/lib/format/date'
import { isMonthClosed } from '@domains/finance/lib/aggregate'
import { BULK_REGISTER_MAX_ITEMS } from '@domains/finance/model/inputLimits'
import { lastSelectableYear, shiftMonth } from '@domains/finance/lib/period'
import { useBulkRegisterPreviewQuery, useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import type { BulkRegisterPreview } from '@domains/finance/model/types'
import { BulkRegisterOutcomeNotice } from './BulkRegisterOutcomeNotice'
import { BulkRegisterSection } from './BulkRegisterSection'
import { flattenNodes } from './bulkRegisterPayload'
import { useBulkRegisterRows } from './useBulkRegisterRows'
import { useBulkRegisterSubmit } from './useBulkRegisterSubmit'

// 조회 전·실패 시 useMemo 의존성 참조를 고정한다
const EMPTY_PREVIEW: BulkRegisterPreview = { asset: [], income: [], expense: [], saving: [] }

interface Props {
  defaultSourceMonth?: string
  defaultTargetMonth?: string
}

export function BulkRegisterForm({ defaultSourceMonth, defaultTargetMonth }: Props) {
  // todayKst() 사용 — new Date()의 getFullYear/getMonth는 브라우저 로컬 타임존이라
  // KST가 아닌 기기·자정 근처(UTC 기준 전날)에서 소스/타겟월 기본값이 하루 어긋날 수 있다.
  const today = todayKst()
  const [sourceMonth, setSourceMonth] = useState(defaultSourceMonth ?? shiftMonth(today.slice(0, 7), -1))
  const [targetMonth, setTargetMonth] = useState(defaultTargetMonth ?? today.slice(0, 7))
  // 같은 달을 소스·대상으로 고르면 그 달 기록이 그대로 한 벌 더 생긴다 — 확정을 막는다
  const sameMonth = sourceMonth === targetMonth

  const canShareToGroup = useCanShareToGroup()

  // 대상월이 기록 점검 완료(마감)된 달이면 서버가 모든 항목을 409로 거부한다 — 확정 자체를 막는다.
  const { data: monthlyClosingsData } = $api.useQuery('get', '/api/finance/monthly-closings')
  const monthlyClosings = monthlyClosingsData?.items ?? []
  const targetMonthClosed = isMonthClosed(monthlyClosings, targetMonth)

  // 소스월의 자산·수입·소비·저축 기록을 서버가 카테고리 계층 그룹 트리로 묶어 준다(삭제된 카테고리의 거래는 제외).
  const previewQuery = useBulkRegisterPreviewQuery(sourceMonth)
  const preview = previewQuery.data ?? EMPTY_PREVIEW
  // 기본값으로 채운 빈 목록만 보면 로딩·실패가 "이 달 기록 없음"으로 보인다 — 원본 data 유무로 판정해
  // 목록 대신 안내하고 확정을 막는다.
  const loadFailed = previewQuery.isError && !previewQuery.data
  const loading = !loadFailed && !previewQuery.data

  const submission = useBulkRegisterSubmit({ sourceMonth, targetMonth })
  const rows = useBulkRegisterRows(preview, submission.savedRows)
  // 그룹 목록을 못 받았어도 그룹 기록이 있으면 소유를 보인다 — 무엇이 그룹에 등록되는지 숨기지 않는다
  const showOwnership = canShareToGroup || rows.allItems.some((item) => item.groupId)

  // 대상월에 이미 있는 기록 — 서버에 중복 검사가 없어 두 번 등록하면 한 벌 더 생긴다. 막지는 않고 확정 전에 확인받는다.
  // 이 화면에서 방금 저장한 줄은 뺀다(일부 실패 뒤 나머지를 다시 확정할 때). 조회에 실패했으면 null(모름)
  const targetQuery = useBulkRegisterPreviewQuery(targetMonth)
  const targetData = targetQuery.isPlaceholderData ? undefined : targetQuery.data
  const targetLoading = !targetData && !targetQuery.isError
  const knownCount = targetData
    ? Math.max(0, flattenNodes([...targetData.asset, ...targetData.income, ...targetData.expense, ...targetData.saving]).length - submission.savedRows.size)
    : null
  // 다시 받는 중이거나(오프라인이라 멈춘 것 포함) 재조회에 실패했으면 0건을 믿지 않는다.
  // 저장됐는지 모르는 줄을 다시 보낼 때도 그렇다 — 서버 저장이 재조회보다 늦게 끝났을 수 있다
  const resendsUnconfirmed = rows.allItems.some((item) => submission.outcome?.unconfirmedIds.has(item.id) && rows.rowState(item).included)
  const existingCount = knownCount === 0 && (targetQuery.fetchStatus !== 'idle' || targetQuery.isError || resendsUnconfirmed) ? null : knownCount
  const [confirmOpen, setConfirmOpen] = useState(false)
  const targetMonthLabel = fmtYearMonthKo(targetMonth)

  // 소스월을 바꾼 직후엔 이전 소스월 미리보기가 placeholder로 남아 있다 — 그 상태로 확정하면 다른 달 기록이 등록되므로 막는다.
  const submitDisabled = submission.isPending || rows.includedCount === 0 || rows.missingAmountCount > 0 || rows.overLimit || sameMonth || targetMonthClosed || loadFailed || loading || previewQuery.isPlaceholderData || targetLoading

  const sectionProps = { rows, showOwnership, failureReasonOf: submission.failureReasonOf, outcome: submission.outcome, unconfirmedIds: submission.unconfirmedIds }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* 등록 중에는 월을 잠근다 — 바꾸면 도착한 결과가 화면의 월 조합과 어긋난다 */}
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <YearMonthSelect value={sourceMonth} onValueChange={setSourceMonth} today={today} label="소스" disabled={submission.isPending} />
          <span>기록으로</span>
          <YearMonthSelect value={targetMonth} onValueChange={setTargetMonth} today={today} label="대상" maxYear={lastSelectableYear(today)} disabled={submission.isPending} />
          <span>일괄 등록</span>
        </div>
      </div>

      {sameMonth && (
        <p role="status" className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
          소스월과 대상월이 같습니다. 같은 달로 등록하면 기록이 한 벌 더 생기니 다른 대상월을 고르세요.
        </p>
      )}

      {submission.outcome && <BulkRegisterOutcomeNotice outcome={submission.outcome} titleRef={submission.outcomeTitleRef} />}

      {targetMonthClosed && (
        <MonthClosedNotice
          subject={`${fmtYearMonthKo(targetMonth)}은 `}
          hint="자산 탭 기록 점검에서 완료를 해제하거나 다른 대상월을 고르세요."
        />
      )}

      {/* 등록 중에는 숨긴다 — 저장 직후의 재조회가 방금 저장한 기록까지 세어, 화면이 넘어가기 전 중복 등록처럼 보인다 */}
      {!sameMonth && !targetMonthClosed && !submission.isPending && !!existingCount && (
        <p role="status" className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
          {targetMonthLabel}에 이미 기록 {existingCount}건이 있습니다. 등록하면 기존 기록에 더해집니다.
        </p>
      )}

      {showOwnership && (
        <p className="text-sm text-muted-foreground">
          개인 기록은 개인으로, 그룹 기록은 그룹으로 등록합니다. 다르게 등록하려면 줄의 개인·그룹 표시를 누르세요.
        </p>
      )}

      {loadFailed ? (
        <SectionError message="일괄 등록할 기록을 불러오지 못했습니다." error={previewQuery.error} />
      ) : loading ? (
        <LoadingRow />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div><BulkRegisterSection title="자산" nodes={preview.asset} showAssetColumns {...sectionProps} /></div>
          <div className="space-y-4">
            <BulkRegisterSection title="수입" nodes={preview.income} {...sectionProps} />
            <BulkRegisterSection title="소비" nodes={preview.expense} {...sectionProps} />
            <BulkRegisterSection title="저축" nodes={preview.saving} {...sectionProps} />
          </div>
        </div>
      )}

      {/* 등록 버튼은 하단 고정 요약 바 하나에 둔다 — 목록이 길어 위·아래 어디에 두어도 스크롤해야 보였다.
          건수·바꾼 줄 수를 버튼 옆에 같이 보여 무엇을 등록하는지 확인하고 누르게 한다 */}
      <div className="sticky bottom-2 z-10 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-card">
        <p className="text-sm">
          {/* 낭독은 건수만 — 금액을 고칠 때마다 문장 전체가 읽히지 않게 한다 */}
          <span aria-live="polite" className="font-semibold tabular-nums">{rows.includedCount}건</span> 등록
          {rows.changedCount > 0 && <span className="text-muted-foreground"> · 금액 바꾼 줄 {rows.changedCount}건</span>}
          {rows.ownershipChangedCount > 0 && <span className="text-muted-foreground"> · 등록할 곳 바꾼 줄 {rows.ownershipChangedCount}건</span>}
          {rows.missingAmountCount > 0 && <span className="text-status-error"> · 금액이 빈 줄 {rows.missingAmountCount}건</span>}
          {rows.overLimit && <span className="text-status-error"> · 자산과 거래는 {showOwnership && '개인·그룹별로 '}각각 {BULK_REGISTER_MAX_ITEMS}건까지 한 번에 등록할 수 있습니다</span>}
        </p>
        <Button onClick={() => (existingCount === 0 ? void submission.submit(preview, rows) : setConfirmOpen(true))} disabled={submitDisabled}>
          일괄 등록하기
        </Button>
      </div>

      {/* 결과(부분 실패 안내·이동)는 화면이 보이므로 확인하면 바로 닫는다 */}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={existingCount ? '이미 기록이 있는 달에 등록하시겠습니까?' : `${targetMonthLabel}에 등록하시겠습니까?`}
        description={existingCount === 0
          // 창이 열린 동안 대상월을 다시 받아 비어 있다고 확인된 경우
          ? `${targetMonthLabel}에는 아직 기록이 없습니다. ${rows.includedCount}건을 등록합니다.`
          : `${existingCount === null ? `${targetMonthLabel}에 이미 기록이 있는지 확인하지 못했습니다.` : `${targetMonthLabel}에 이미 기록 ${existingCount}건이 있습니다.`} 같은 기록을 다시 등록하면 한 벌 더 생깁니다. ${rows.includedCount}건을 등록합니다.`}
        confirmLabel="등록"
        destructive={false}
        onConfirm={() => { setConfirmOpen(false); void submission.submit(preview, rows) }}
        pending={false}
      />
    </div>
  )
}
