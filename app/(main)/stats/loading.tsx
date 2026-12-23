import { CardSkeleton } from '@shared/ui/CardSkeleton'

export default function StatsLoading() {
  return (
    <div>
      {/* 실제 KPI 줄(StatsKpiRow)과 같은 3칸 배치 — 다르면 로딩 뒤 화면이 튄다 */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <CardSkeleton key={i} className="h-20 last:col-span-2 sm:last:col-span-1" />
        ))}
      </div>
      <CardSkeleton className="mb-4 h-[300px] sm:h-[380px]" />
      <CardSkeleton className="h-48" />
    </div>
  )
}
