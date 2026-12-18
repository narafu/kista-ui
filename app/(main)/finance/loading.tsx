import { Skeleton } from '@/components/ui/skeleton'
import { CardSkeleton } from '@shared/ui/CardSkeleton'

// 실제 가계부 화면(머리 → 탭 → KPI 4칸 → 추이 차트 → 목록)과 같은 배치 — 다르면 로딩 뒤 화면이 크게 튄다
export default function AssetsLoading() {
  return (
    <div className="space-y-4">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <Skeleton className="mb-2 h-3 w-16" />
          <Skeleton className="h-8 w-24" />
        </div>
        <Skeleton className="h-9 w-24" />
      </div>
      <Skeleton className="h-10 w-full max-w-sm" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <CardSkeleton key={i} className="h-24" />
        ))}
      </div>
      <CardSkeleton className="h-72" />
      <CardSkeleton className="h-48" />
    </div>
  )
}
