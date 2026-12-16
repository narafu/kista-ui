import type { ReactNode } from 'react'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { NewAccountButton } from '@domains/account/create-account/NewAccountButton'
import { DashboardMarkets } from '@screens/dashboard/DashboardMarkets'
import { TodayOrdersSection } from './TodayOrdersSection'

interface Props {
  initialWeekStartDate: string
  isAuthenticated: boolean
  notice?: ReactNode
}

export function DashboardOverview({ initialWeekStartDate, isAuthenticated, notice }: Props) {
  return (
    <div className="reveal-stagger">
      <div className="hidden lg:block">
        <PageHeader
          eyebrow="대시보드"
          title="개요"
          actions={
            <NewAccountButton variant="outline">계좌 등록</NewAccountButton>
          }
        />
      </div>
      <h1 className="sr-only lg:hidden">개요</h1>
      {notice}
      <TodayOrdersSection />
      <DashboardMarkets initialWeekStartDate={initialWeekStartDate} isAuthenticated={isAuthenticated} />
    </div>
  )
}
