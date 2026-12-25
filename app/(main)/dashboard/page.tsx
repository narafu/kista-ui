import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'

import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { hasValidToken } from '@shared/lib/auth/jwt'
import { todayKst } from '@shared/lib/format'
import { kstWeekStartDate } from '@shared/lib/date-range'
import { calendarWindow } from '@screens/dashboard/market-holiday-calendar/calendarWindow'
import { DashboardContent } from '@screens/dashboard/DashboardContent'
import { DashboardLogoutErrorToast } from '@domains/user/logout/DashboardLogoutErrorToast'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { seedOrderPreviews } from '@domains/strategy/order/model/seedOrderPreviews'

// ponytail: 고정 1.5s 상한, 느린 증권사면 스트리밍(Suspense)으로
const SEED_TIMEOUT_MS = 1500

// 화면을 붙잡지 않는 조회 — 상한을 넘거나 실패하면 fallback으로 넘어가고 클라이언트가 조회한다
function withinSeedTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return Promise.race([promise, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), SEED_TIMEOUT_MS))]).catch(() => fallback)
}

export const metadata: Metadata = {
  title: '대시보드',
}

export default async function DashboardPage() {
  const token = await getAuthToken()
  const isAuthenticated = hasValidToken(token)

  const initialToday = todayKst()
  const initialWeekStartDate = kstWeekStartDate()
  const { from, to, months } = calendarWindow(initialWeekStartDate)

  const queryClient = createQueryClient()
  // 비인증: 체결내역 없는 달력만 표시 (휴장일은 로그인 여부와 무관하게 public 엔드포인트로 로드).
  // 실패한 조회는 dehydrate에 포함되지 않으므로(react-query 기본 shouldDehydrateQuery가
  // status:'success'만 직렬화) 성공한 빈 달로 24시간 hydrate되지 않고 클라이언트가 재조회한다.
  // 공개 경로라 createServerApi가 토큰을 붙이지 않는다(만료 AT를 붙이면 permitAll 경로도 401)
  const serverApi = createServerApi(token)
  await Promise.all(months.map((query) =>
    queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/market/holidays', { params: { query } })).catch(() => undefined)))
  if (isAuthenticated) {
    // 실패한 조회는 dehydrate되지 않아 클라이언트가 다시 부른다 — 계좌를 모르면 미리보기 단계는 건너뛴다
    const accounts = await queryClient.fetchQuery(serverApi.queryOptions('get', '/api/accounts')).catch(() => undefined)
    // 오늘의 주문 구역: 전략 목록 + 계좌별 미리보기 배치 조회를 전략별 preview 키에 심어 첫 페인트부터 상태가 보이게 한다
    const previewOptions = (accountId: string) =>
      serverApi.queryOptions('get', '/api/accounts/{accountId}/trading-cycles/previews', { params: { path: { accountId } } })
    const accountIds = accounts?.items.map((a) => a.id) ?? []
    const [, , , ...previewMaps] = await Promise.all([
      queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/trading-cycles')).catch(() => undefined),
      // DCA 오늘 판정의 기준인 서버 거래일
      queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/market/session')).catch(() => undefined),
      // 달력의 체결 — 달력과 같은 키다. 계좌가 없으면 달력도 조회하지 않는다
      accountIds.length > 0 && withinSeedTimeout(queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/daily-trades', { params: { query: { from, to } } })), undefined),
      // 미리보기 배치는 증권사 조회를 포함해 느릴 수 있다 — 상한을 넘으면 심지 않고 클라이언트가 전략별로 조회한다
      ...accountIds.map((id) => withinSeedTimeout(queryClient.fetchQuery(previewOptions(id)), {})),
    ])
    accountIds.forEach((id, i) => {
      seedOrderPreviews(queryClient, serverApi, previewMaps[i])
      // 배치 응답은 전략별 키에 심었다 — 배치 키까지 dehydrate하면 같은 미리보기를 두 번 보낸다
      queryClient.removeQueries({ queryKey: previewOptions(id).queryKey })
    })
  }

  return (
    <>
      <DashboardLogoutErrorToast />
      <HydrationBoundary state={dehydrate(queryClient)}>
        <DashboardContent isAuthenticated={isAuthenticated} initialWeekStartDate={initialWeekStartDate} initialToday={initialToday} />
      </HydrationBoundary>
    </>
  )
}
