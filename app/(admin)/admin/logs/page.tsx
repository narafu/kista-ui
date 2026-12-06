import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { LogsFilterChips } from '@domains/admin/logs/LogsFilterChips'
import { AnomaliesSection } from '@screens/admin-logs/admin-log-list/AnomaliesSection'
import { ErrorLogsSectionContent } from '@screens/admin-logs/admin-log-list/ErrorLogsSectionContent'
import { AuditLogsSection } from '@screens/admin-logs/admin-log-list/AuditLogsSection'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { parseRangePreset, resolveRange } from '@shared/lib/date-range'
import { createQueryClient } from '@shared/lib/query/createQueryClient'

const LOG_TYPES = ['all', 'audit', 'error', 'anomaly'] as const
type LogType = (typeof LOG_TYPES)[number]

function parseLogType(value?: string): LogType {
  return LOG_TYPES.find((type) => type === value) ?? 'all'
}

export const metadata: Metadata = {
  title: '운영 로그',
}

export default async function AdminLogsPage({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string
    anoRange?: string; anoFrom?: string; anoTo?: string
    errRange?: string; errFrom?: string; errTo?: string
    audRange?: string; audFrom?: string; audTo?: string
  }>
}) {
  const params = await searchParams
  const logType = parseLogType(params.type)

  const anoRange = parseRangePreset(params.anoRange, '7d')
  const errRange = parseRangePreset(params.errRange, '7d')
  const audRange = parseRangePreset(params.audRange, '7d')
  const token = await getAuthToken()

  const showAudit   = logType === 'all' || logType === 'audit'
  const showError   = logType === 'all' || logType === 'error'
  const showAnomaly = logType === 'all' || logType === 'anomaly'

  const anoPeriod = resolveRange(anoRange, params.anoFrom, params.anoTo)

  const anomalies = showAnomaly && token
    ? await createQueryClient()
        .fetchQuery(createServerApi(token).queryOptions('get', '/api/admin/logs/anomalies', { params: { query: { inactiveDays: 7, ...anoPeriod } } }))
        .catch(() => null)
    : null

  return (
    <div>
      <PageHeader title="운영 로그" description="관리자 · 오류 · 이상 징후 통합 뷰" className="mb-6" />

      <div className="mb-6">
        <Suspense fallback={null}><LogsFilterChips /></Suspense>
      </div>

      <div className="space-y-8 reveal-stagger">
        {showAnomaly && (
          <AnomaliesSection
            anomalies={anomalies}
            range={anoRange}
            from={params.anoFrom}
            to={params.anoTo}
          />
        )}
        {showError && <ErrorLogsSectionContent range={errRange} from={params.errFrom} to={params.errTo} />}
        {showAudit && <AuditLogsSection range={audRange} from={params.audFrom} to={params.audTo} />}
      </div>
    </div>
  )
}
