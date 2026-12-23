'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Surface } from '@shared/ui/Surface'
import { ShareToGroupSwitch } from '@domains/finance/ui/ShareToGroupSwitch'
import { MonthClosedNotice } from '@domains/finance/ui/MonthClosedNotice'
import { SectionError } from '@shared/ui/SectionError'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { YearMonthSelect } from '@shared/ui/YearMonthSelect'
import { $api } from '@shared/api/client'
import { fmtYearMonthKo, todayKst } from '@shared/lib/format'
import { isMonthClosed } from '@domains/finance/lib/aggregate'
import { BULK_REGISTER_MAX_ITEMS } from '@domains/finance/model/inputLimits'
import { shiftMonth } from '@domains/finance/lib/period'
import { useBulkRegisterPreviewQuery, useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import type { BulkRegisterPreview } from '@domains/finance/model/types'
import { BulkRegisterOutcomeNotice } from './BulkRegisterOutcomeNotice'
import { BulkRegisterSection } from './BulkRegisterSection'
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
  const currentYear = Number(today.slice(0, 4))
  const [sourceMonth, setSourceMonth] = useState(defaultSourceMonth ?? shiftMonth(today.slice(0, 7), -1))
  const [targetMonth, setTargetMonth] = useState(defaultTargetMonth ?? today.slice(0, 7))
  // 같은 달을 소스·대상으로 고르면 그 달 기록이 그대로 한 벌 더 생긴다 — 확정을 막는다
  const sameMonth = sourceMonth === targetMonth

  // 그룹 소속일 때만 노출(useCanShareToGroup). 단건 폼과 동일하게 그룹이 있으면 기본 ON.
  const canShareToGroup = useCanShareToGroup()
  const [shareToGroup, setShareToGroup] = useState(true)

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

  const rows = useBulkRegisterRows(preview)
  const submission = useBulkRegisterSubmit({ sourceMonth, targetMonth, preview, rows, shareToGroup: canShareToGroup && shareToGroup })

  // 소스월을 바꾼 직후엔 이전 소스월 미리보기가 placeholder로 남아 있다 — 그 상태로 확정하면 다른 달 기록이 등록되므로 막는다.
  const submitDisabled = submission.isPending || rows.includedCount === 0 || rows.missingAmountCount > 0 || rows.overLimit || sameMonth || submission.pairLocked || targetMonthClosed || loadFailed || loading || previewQuery.isPlaceholderData

  const sectionProps = { rows, failureReasonOf: submission.failureReasonOf }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* 등록 중에는 월을 잠근다 — 바꾸면 도착한 결과가 화면의 월 조합과 어긋난다 */}
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <YearMonthSelect value={sourceMonth} onValueChange={setSourceMonth} today={today} label="소스" disabled={submission.isPending} />
          <span>기록으로</span>
          <YearMonthSelect value={targetMonth} onValueChange={setTargetMonth} today={today} label="대상" maxYear={currentYear + 1} disabled={submission.isPending} />
          <span>모두 등록</span>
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

      {canShareToGroup && (
        <Surface size="compact">
          <ShareToGroupSwitch
            id="bulkRegisterShareToGroup"
            checked={shareToGroup}
            onCheckedChange={setShareToGroup}
            disabled={submission.isPending}
          />
        </Surface>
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
          {rows.missingAmountCount > 0 && <span className="text-status-error"> · 금액이 빈 줄 {rows.missingAmountCount}건</span>}
          {rows.overLimit && <span className="text-status-error"> · 자산과 거래는 각각 {BULK_REGISTER_MAX_ITEMS}건까지 한 번에 등록할 수 있습니다</span>}
        </p>
        <Button onClick={submission.submit} disabled={submitDisabled}>
          일괄 등록하기
        </Button>
      </div>
    </div>
  )
}
