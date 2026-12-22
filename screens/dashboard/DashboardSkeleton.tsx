import { Skeleton } from '@/components/ui/skeleton'
import { CardSkeleton } from '@shared/ui/CardSkeleton'

// 라우트 loading.tsx와 계좌 조회 대기가 같은 모양을 쓰도록 실제 대시보드 배치를 따른다:
// xl은 왼쪽 2/3에 주문·공포탐욕, 오른쪽에 달력(그 아래 폭은 주문 → 달력 → 공포탐욕 한 줄) → 차트는 lg 2열·xl 3열(1024px 본문 폭에 3열이면 가로로 넘친다). 모바일은 차트 2장만 펼쳐 두므로(MarketChartGrid) 3번째부터는 lg에서만 그린다
export function DashboardSkeleton() {
  return (
    <div>
      <div className="hidden lg:block mb-8">
        <Skeleton className="h-3 w-20 mb-2" />
        <Skeleton className="h-8 w-32" />
      </div>
      <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-3 xl:grid-rows-[auto_1fr]">
        <CardSkeleton className="h-32 xl:col-span-2" />
        <CardSkeleton className="h-[420px] xl:col-start-3 xl:row-span-2 xl:row-start-1" />
        <CardSkeleton className="h-[320px] xl:col-span-2 xl:col-start-1 xl:row-start-2" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <CardSkeleton key={i} className={i >= 2 ? 'hidden h-[400px] lg:block' : 'h-[400px]'} />
        ))}
      </div>
    </div>
  )
}
