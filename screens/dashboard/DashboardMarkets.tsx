import { WeeklyMarketCalendar } from '@screens/dashboard/market-holiday-calendar/WeeklyMarketCalendar'
import { FearGreedCard } from '@domains/market/fear-greed-card/FearGreedCard'
import { MarketChartGrid } from '@screens/dashboard/MarketChartGrid'
import { cn } from '@shared/lib/utils'
import { TodayOrdersSection } from './TodayOrdersSection'

interface Props {
  initialWeekStartDate: string
  initialToday: string
  isAuthenticated: boolean
  /** 계좌가 있는 회원에게만 오늘의 주문을 보인다 */
  showTodayOrders?: boolean
}

// 시장 패널·차트는 PC·모바일 공용 트리 하나로 렌더한다 — 반응형 분기를 CSS 숨김으로 두 벌 마운트하면
// 차트 인스턴스·조회 상태가 중복된다
export function DashboardMarkets({ initialWeekStartDate, initialToday, isAuthenticated, showTodayOrders = false }: Props) {
  return (
    <>
      {/* PC: 왼쪽 2/3에 주문·공포탐욕, 오른쪽 1/3에 달력. 모바일: 주문 → 달력 → 공포탐욕(DOM 순서) */}
      <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-3 xl:grid-rows-[auto_1fr]">
        {showTodayOrders && (
          <div className="min-w-0 xl:col-span-2">
            <TodayOrdersSection />
          </div>
        )}
        <div className="min-w-0 xl:col-start-3 xl:row-span-2 xl:row-start-1">
          <WeeklyMarketCalendar initialWeekStartDate={initialWeekStartDate} initialToday={initialToday} isAuthenticated={isAuthenticated} />
        </div>
        <div className={cn('min-w-0 xl:col-span-2 xl:col-start-1', showTodayOrders ? 'xl:row-start-2' : 'xl:row-span-2 xl:row-start-1')}>
          <FearGreedCard />
        </div>
      </div>
      {/* 주식형 자산 | 크립토 | 원자재 / 변동성 | 달러 | 채권 — 기간은 구역 제목 옆에서 일괄 선택 */}
      <MarketChartGrid />
    </>
  )
}
