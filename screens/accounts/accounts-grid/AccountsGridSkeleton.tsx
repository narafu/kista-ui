import { CardSkeleton } from '@shared/ui/CardSkeleton'

// 계좌 카드 격자의 열 수 — 카드와 골격이 같은 자리에 놓이게 함께 쓴다
export const ACCOUNTS_GRID_CLASS = 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4'

export function AccountsGridSkeleton() {
  return (
    <div className={ACCOUNTS_GRID_CLASS}>
      {Array.from({ length: 4 }).map((_, i) => (
        <CardSkeleton key={i} className="h-40" />
      ))}
    </div>
  )
}
