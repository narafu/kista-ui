import { Skeleton } from '@/components/ui/skeleton'
import { CardSkeleton } from '@shared/ui/CardSkeleton'

// 라우트 loading.tsx와 계좌 조회 대기가 같은 모양을 쓰도록 실제 대시보드 배치를 따른다:
// 오늘의 주문 → 패널 3열 한 줄 → 차트는 lg 2열·xl 3열(1024px 본문 폭에 3열이면 가로로 넘친다. 패널 줄은 xl부터 3열). 모바일은 차트 2장만 펼쳐 두므로(MarketChartGrid) 3번째부터는 lg에서만 그린다
export function DashboardSkeleton() {
  return (
    <div>
      <div className="hidden lg:block mb-8">
        <Skeleton className="h-3 w-20 mb-2" />
        <Skeleton className="h-8 w-32" />
      </div>
      <CardSkeleton className="mb-4 h-32" />
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <CardSkeleton key={i} className="h-[420px]" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <CardSkeleton key={i} className={i >= 2 ? 'hidden h-[400px] lg:block' : 'h-[400px]'} />
        ))}
      </div>
    </div>
  )
}
