import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'

import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { hasValidToken } from '@shared/lib/auth/jwt'
import { todayKst } from '@shared/lib/format'
import { kstWeekStartDate } from '@shared/lib/date-range'
import { accountListQueryOptions } from '@entities/account'
import { DashboardContent } from '@widgets/dashboard/DashboardContent'
import { WeeklyMarketCalendar } from '@widgets/market-holiday-calendar'
import { FearGreedSection } from '@widgets/fear-greed-card'
import { DashboardLogoutErrorToast } from '@features/auth/logout'
import { HydrationBoundary, createQueryClient } from '@shared/lib/query'

export const metadata: Metadata = {
  title: '대시보드',
}

export default async function DashboardPage() {
  const token = await getAuthToken()
  const isAuthenticated = hasValidToken(token)

  const [calendarYear, calendarMonth] = todayKst().split('-').map(Number)
  const initialWeekStartDate = kstWeekStartDate()

  const queryClient = createQueryClient()
  // 비인증: 체결내역 없는 달력만 표시 (휴장일은 로그인 여부와 무관하게 public 엔드포인트로 로드).
  // 실패한 조회는 dehydrate에 포함되지 않으므로(react-query 기본 shouldDehydrateQuery가
  // status:'success'만 직렬화) 성공한 빈 달로 24시간 hydrate되지 않고 클라이언트가 재조회한다.
  // 공개 경로라 createServerApi가 토큰을 붙이지 않는다(만료 AT를 붙이면 permitAll 경로도 401)
  await queryClient
    .prefetchQuery(createServerApi(token).queryOptions('get', '/api/market/holidays', { params: { query: { year: calendarYear, month: calendarMonth } } }))
    .catch(() => undefined)
  if (isAuthenticated) {
    await queryClient.prefetchQuery(accountListQueryOptions(token))
  }

  return (
    <>
      <DashboardLogoutErrorToast />
      <HydrationBoundary state={dehydrate(queryClient)}>
        <DashboardContent
          isAuthenticated={isAuthenticated}
          marketPanels={
            <>
              <WeeklyMarketCalendar initialWeekStartDate={initialWeekStartDate} isAuthenticated={isAuthenticated} />
              <FearGreedSection />
            </>
          }
        />
      </HydrationBoundary>
    </>
  )
}
