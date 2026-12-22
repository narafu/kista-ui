import { Skeleton } from '@/components/ui/skeleton'
import { AccountsGridSkeleton } from '@screens/accounts/accounts-grid/AccountsGridSkeleton'

// PageHeader(eyebrow + h1 + CTA)와 계좌 카드 격자의 실제 배치에 맞춘다
export default function AccountsLoading() {
  return (
    <div>
      <div className="flex items-end justify-between gap-4 mb-8">
        <div className="space-y-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-8 w-28" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>
      <AccountsGridSkeleton />
    </div>
  )
}
