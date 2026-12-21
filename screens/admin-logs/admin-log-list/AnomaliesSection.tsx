import { Suspense } from 'react'
import { EmptyState } from '@shared/ui/EmptyState'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Badge } from '@shared/ui/Badge'
import { SectionError } from '@shared/ui/SectionError'
import type { AdminAnomalies } from '@domains/admin/model/types'
import { AccountTable } from './AccountTable'
import { InactiveDaysFilter } from './InactiveDaysFilter'
import type { InactiveDays } from './inactiveDays'

// 일시중지 계좌는 지금 상태라 기간과 무관하다. 기준 선택은 비활성 계좌 판정(최근 N일 거래 없음)에만 쓴다
export function AnomaliesSection({
  anomalies, inactiveDays,
}: {
  /** null이면 조회 실패 */
  anomalies: AdminAnomalies | null
  inactiveDays: InactiveDays
}) {
  const total = anomalies ? anomalies.pausedAccounts.length + anomalies.inactiveAccounts.length : 0
  return (
    <Surface as="section" size="compact">
      <div className="mb-4 lg:flex lg:items-center lg:gap-3">
        <SectionTitle className="shrink-0 mb-2 lg:mb-0">
          이상 징후
          {total > 0 && <Badge tone="warn" size="sm" className="ml-2">{total}</Badge>}
        </SectionTitle>
      </div>
      {!anomalies ? (
        <SectionError message="이상 징후를 불러오지 못했습니다." serverRetry />
      ) : (
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-muted-foreground mb-2">
              일시중지 계좌
              {anomalies.pausedAccounts.length > 0 && (
                <span className="ml-2 font-medium text-warn">
                  {anomalies.pausedAccounts.length}
                </span>
              )}
            </h3>
            {anomalies.pausedAccounts.length === 0 ? (
              <EmptyState message="일시중지된 계좌가 없습니다." />
            ) : (
              <AccountTable accounts={anomalies.pausedAccounts} label="일시중지 계좌" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-muted-foreground mb-2">
              비활성 계좌{' '}
              <span className="font-normal">({inactiveDays}일 거래 없음)</span>
              {anomalies.inactiveAccounts.length > 0 && (
                <span className="ml-2 font-medium text-foreground">
                  {anomalies.inactiveAccounts.length}
                </span>
              )}
            </h3>
            <div className="mb-2">
              <Suspense fallback={null}>
                <InactiveDaysFilter current={inactiveDays} />
              </Suspense>
            </div>
            {anomalies.inactiveAccounts.length === 0 ? (
              <EmptyState message="비활성 계좌가 없습니다." />
            ) : (
              <AccountTable accounts={anomalies.inactiveAccounts} label="비활성 계좌" />
            )}
          </div>
        </div>
      )}
    </Surface>
  )
}
