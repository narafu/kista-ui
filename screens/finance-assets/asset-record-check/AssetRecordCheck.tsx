'use client'

import { AlertTriangle, CalendarClock, CheckCircle2 } from 'lucide-react'
import { Surface } from '@shared/ui/Surface'
import { Badge } from '@shared/ui/Badge'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { SectionError } from '@shared/ui/SectionError'
import { useAssetCategoryLabel, useAssetCheckQuery } from '@domains/finance/hooks/useFinanceQueries'
import { isMonthClosed } from '@domains/finance/lib/aggregate'
import { $api } from '@shared/api/client'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { ToggleMonthlyCheckButton } from '@domains/finance/toggle-monthly-check/ToggleMonthlyCheckButton'
import { CardTitle } from '@shared/ui/CardTitle'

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
  const categoryLabel = useAssetCategoryLabel()
  const assetCheckQuery = useAssetCheckQuery(month)
  const checksQuery = $api.useQuery('get', '/api/finance/monthly-closings')
  const monthlyClosings = checksQuery.data?.items ?? []

  if (assetCheckQuery.isLoading || checksQuery.isLoading) {
    return (
      <Surface size="compact" className="flex flex-col gap-4 overflow-hidden text-sm">
        <div>
          <LoadingRow />
        </div>
      </Surface>
    )
  }
  const failedQuery = [assetCheckQuery, checksQuery].find((query) => query.isError && !query.data)
  if (failedQuery) {
    return <SectionError message="기록 점검 정보를 불러오지 못했습니다." error={failedQuery.error} />
  }

  const previousMonth = assetCheckQuery.data?.previousMonth ?? null
  const missingCategories = assetCheckQuery.data?.missingCategoryIds ?? []
  // 계좌 식별 라벨 — 계좌 미연결(전세임차보증금 등)은 '계좌 미지정'. 서버는 구조체만 주고 표시 조립은 여기서 한다.
  // 이름이 같은 계좌가 여러 건 올 수 있어 기관·소유자를 함께 보인다.
  const missingAccounts = (assetCheckQuery.data?.missingAccounts ?? []).map(
    (account) => [
      account.accountName ?? '계좌 미지정', account.accountInstitution, account.accountOwner,
      account.categoryName, labelOf('assetClasses', account.assetClass),
    ].filter(Boolean).join(' · '),
  )
  const dateGroups = assetCheckQuery.data?.dateGroups ?? []
  const completed = isMonthClosed(monthlyClosings, month)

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
              <CardTitle className="mb-1.5 flex items-center gap-1.5">
                <span>미기록 카테고리</span>
                {missingCategories.length > 0 && <Badge tone="warn" size="sm">{missingCategories.length}개</Badge>}
              </CardTitle>
              {missingCategories.length === 0 ? (
                <p className="flex items-center gap-1.5 text-sm text-status-ok">
                  <CheckCircle2 className="size-4" /> 모든 카테고리 기록 완료
                </p>
              ) : (
                <div className="flex items-start gap-1.5 rounded-lg border border-warn bg-warn-bg px-3 py-2 text-sm text-warn">
                  <AlertTriangle className="size-4 mt-0.5 shrink-0" />
                  {/* 한 문단에 쉼표로 이으면 몇 개인지·어느 것인지 훑기 어렵다 — 한 줄에 하나씩 */}
                  <ul className="min-w-0 space-y-0.5">
                    {missingCategories.map((category) => <li key={category}>{categoryLabel(category)}</li>)}
                  </ul>
                </div>
              )}
            </section>

            {previousMonth !== null && (
              <section>
                <CardTitle className="mb-1.5 flex items-center gap-1.5">
                  <span>전월 대비 누락 계좌</span>
                  {missingAccounts.length > 0 && <Badge tone="warn" size="sm">{missingAccounts.length}개</Badge>}
                </CardTitle>
                {missingAccounts.length === 0 ? (
                  <p className="flex items-center gap-1.5 text-sm text-status-ok">
                    <CheckCircle2 className="size-4" /> 전월 대비 누락 계좌 없음
                  </p>
                ) : (
                  <div className="flex items-start gap-1.5 rounded-lg border border-warn bg-warn-bg px-3 py-2 text-sm text-warn">
                    <AlertTriangle className="size-4 mt-0.5 shrink-0" />
                    <ul className="min-w-0 space-y-0.5">
                      {/* 기관·소유자까지 같은 계좌도 있을 수 있어 라벨은 key가 못 된다 — 상태 없는 목록이라 순번을 쓴다 */}
                      {missingAccounts.map((account, index) => <li key={index}>{account}</li>)}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {dateGroups.length > 1 && (
              <section>
                <CardTitle className="mb-1.5">기준일 혼재 경고</CardTitle>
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
