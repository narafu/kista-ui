'use client'

import { AlertTriangle, CalendarClock, CheckCircle2 } from 'lucide-react'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { SectionError } from '@shared/ui/SectionError'
import {
  formatAssetL1CategoryLabel,
  isMonthClosed,
  useAssetCheckQuery,
  useMonthlyClosingScopeGroupId,
} from '@entities/finance'
import { $api } from '@shared/api/client'
import { useMeta } from '@entities/meta'
import { ToggleMonthlyCheckButton } from '@features/asset/toggle-monthly-check'

interface Props {
  month: string
}

// entryDate('YYYY-MM-DD')를 Date로 파싱하지 않고 문자열에서 직접 M/D를 뽑는다 — Date 파싱은 타임존에 따라 날짜가 밀릴 수 있다.
function formatMonthDay(dateStr: string): string {
  const [, month, day] = dateStr.split('-')
  return `${Number(month)}/${Number(day)}`
}

export function AssetRecordCheck({ month }: Props) {
  const { labelOf } = useMeta()
  const assetCheckQuery = useAssetCheckQuery(month)
  const checksQuery = $api.useQuery('get', '/api/finance/monthly-closings')
  const closingScopeGroupId = useMonthlyClosingScopeGroupId()
  // 그룹 목록 로딩 전엔 스코프가 개인으로 잡혀 완료 상태가 잘못 그려진다 — 함께 로딩으로 막는다.
  const groupsQuery = $api.useQuery('get', '/api/finance/groups')
  const monthlyClosings = checksQuery.data?.items ?? []

  if (assetCheckQuery.isLoading || checksQuery.isLoading || groupsQuery.isLoading) {
    return (
      <Surface size="compact" className="flex flex-col gap-4 overflow-hidden text-sm">
        <div>
          <LoadingRow />
        </div>
      </Surface>
    )
  }
  if ([assetCheckQuery, checksQuery, groupsQuery].some((query) => query.isError && !query.data)) {
    return <SectionError message="기록 점검 정보를 불러오지 못했습니다." />
  }

  const previousMonth = assetCheckQuery.data?.previousMonth ?? null
  const missingCategories = assetCheckQuery.data?.missingCategoryIds ?? []
  // 계좌 식별 라벨 — 계좌 미연결(전세임차보증금 등)은 '계좌 미지정'. 서버는 구조체만 주고 표시 조립은 여기서 한다.
  const missingAccounts = (assetCheckQuery.data?.missingAccounts ?? []).map(
    (account) => `${account.accountName ?? '계좌 미지정'} · ${account.categoryName} · ${labelOf('assetClasses', account.assetClass)}`,
  )
  const dateGroups = assetCheckQuery.data?.dateGroups ?? []
  const completed = isMonthClosed(monthlyClosings, month, closingScopeGroupId)

  return (
    <Surface size="compact" className="flex flex-col gap-4 overflow-hidden text-sm">
      <SectionTitle>기록 점검</SectionTitle>
      <div className="space-y-4">
        {/* 월 전환 중 이전 달 점검 결과를 남기면 다른 달의 미기록으로 오해한다 — 결과만 로딩으로 바꾸고, 진행 중 토글이 끊기지 않게 버튼은 남긴다 */}
        {assetCheckQuery.isPlaceholderData ? (
          <LoadingRow />
        ) : (
          <>
            <section>
              <h3 className="text-sm font-semibold mb-1.5">미기록 카테고리</h3>
              {missingCategories.length === 0 ? (
                <p className="flex items-center gap-1.5 text-sm text-status-ok">
                  <CheckCircle2 className="size-4" /> 모든 카테고리 기록 완료
                </p>
              ) : (
                <div className="flex items-start gap-1.5 rounded-lg border border-warn bg-warn-bg px-3 py-2 text-sm text-warn">
                  <AlertTriangle className="size-4 mt-0.5 shrink-0" />
                  <span>{missingCategories.map(formatAssetL1CategoryLabel).join(', ')}</span>
                </div>
              )}
            </section>

            {previousMonth !== null && (
              <section>
                <h3 className="text-sm font-semibold mb-1.5">전월 대비 누락 계좌</h3>
                {missingAccounts.length === 0 ? (
                  <p className="flex items-center gap-1.5 text-sm text-status-ok">
                    <CheckCircle2 className="size-4" /> 전월 대비 누락 계좌 없음
                  </p>
                ) : (
                  <div className="flex items-start gap-1.5 rounded-lg border border-warn bg-warn-bg px-3 py-2 text-sm text-warn">
                    <AlertTriangle className="size-4 mt-0.5 shrink-0" />
                    <span>{missingAccounts.join(', ')}</span>
                  </div>
                )}
              </section>
            )}

            {dateGroups.length > 1 && (
              <section>
                <h3 className="text-sm font-semibold mb-1.5">기준일 혼재 경고</h3>
                <div className="flex items-start gap-1.5 rounded-lg border border-info bg-info-bg px-3 py-2 text-sm text-info">
                  <CalendarClock className="size-4 mt-0.5 shrink-0" />
                  <span>
                    선택한 달의 기록이 여러 날짜({dateGroups.map((group) => formatMonthDay(group.date)).join(', ')})에 나뉘어 있습니다. 확인하세요.
                  </span>
                </div>
              </section>
            )}
          </>
        )}

        <div className="space-y-1.5">
          <ToggleMonthlyCheckButton month={month} completed={completed} />
          <p className="whitespace-pre-line text-xs text-muted-foreground">
            {completed
              ? '재무 기록의 등록·수정·삭제가 잠겨 있습니다.\n편집하려면 위 버튼을 눌러 완료를 해제하세요.'
              : '완료로 설정하면 재무 기록의 등록·수정·삭제가 잠깁니다.'}
          </p>
        </div>
      </div>
    </Surface>
  )
}
