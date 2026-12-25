'use client'

import { useAccountsQuery } from '@domains/account/hooks/useAccountQueries'
import { DashboardEmpty } from './DashboardEmpty'
import { DashboardOverview } from './DashboardOverview'
import { DashboardSkeleton } from './DashboardSkeleton'
import { SectionError } from '@shared/ui/SectionError'

interface Props {
  initialWeekStartDate: string
  initialToday: string
  isAuthenticated: boolean
}

export function DashboardContent({ initialWeekStartDate, initialToday, isAuthenticated }: Props) {
  const query = useAccountsQuery({ enabled: isAuthenticated })
  const accounts = query.data

  if (!isAuthenticated) {
    return <DashboardEmpty initialWeekStartDate={initialWeekStartDate} initialToday={initialToday} isAuthenticated={isAuthenticated} />
  }

  // isPending이 아니라 isFetched로 가른다 — 실패한 조회를 다시 받으면 isPending으로 돌아가 아래 화면이 골격으로 바뀌고,
  // 달력(WeeklyMarketCalendar)이 다시 마운트되며 계좌를 또 조회해 서버가 실패하는 동안 요청이 끝없이 이어진다
  if (!accounts && !query.isFetched) {
    return <DashboardSkeleton />
  }

  // 계좌 조회 실패는 계좌와 무관한 공개 시장 패널까지 가리지 않는다. Empty로 떨어지면 기존 사용자에게
  // "첫 계좌 등록"을 권하게 되므로 Overview에 안내만 얹는다
  if (!accounts) {
    return (
      <DashboardOverview
        initialWeekStartDate={initialWeekStartDate}
        initialToday={initialToday}
        isAuthenticated={isAuthenticated}
        // 문장만 두면 다시 시도할 길이 없다 — 다른 구역과 같은 SectionError(다시 시도 포함)로
        notice={<div className="mb-4"><SectionError message="계좌 정보를 불러오지 못했습니다." error={query.error} /></div>}
      />
    )
  }

  if (accounts.length === 0) {
    return <DashboardEmpty initialWeekStartDate={initialWeekStartDate} initialToday={initialToday} isAuthenticated={isAuthenticated} />
  }

  return <DashboardOverview initialWeekStartDate={initialWeekStartDate} initialToday={initialToday} isAuthenticated={isAuthenticated} />
}
