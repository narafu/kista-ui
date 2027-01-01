'use client'

import { fmtDate } from '@shared/lib/format/date'
import { Badge } from '@shared/ui/Badge'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { earliestNextExecution, latestLastExecution } from '@domains/strategy/model/dcaFormat'
import { StrategyCardFooterRow } from './StrategyCardFooterRow'
import { StrategyCardShell, type StrategyCardProps } from './StrategyCardShell'

// DCA 카드 — 미리보기(readiness·시드) 없이 설정 요약·다음 판정·최근 결과만 표시
export function DcaStrategyCard({ accountId, strategy, accountLabel }: StrategyCardProps) {
  const { labelOf } = useMeta()
  const { dca } = strategy // 서버가 dca를 누락해도 카드 셸은 렌더한다
  const rules = dca?.rules ?? []
  const buyCount = rules.filter(r => r.direction === 'BUY').length
  const sellCount = rules.length - buyCount
  const summary = dca && [
    ...(buyCount ? [`${labelOf('orderDirections', 'BUY')} ${buyCount}`] : []),
    ...(sellCount ? [`${labelOf('orderDirections', 'SELL')} ${sellCount}`] : []),
  ].join(' · ')
  const last = latestLastExecution(rules)
  const lastLabel = last
    ? `최근 ${labelOf('dcaExecutionStatuses', last.status)}${last.skipReason ? ` · ${labelOf('dcaSkipReasons', last.skipReason)}` : ''}`
    : null
  const next = earliestNextExecution(rules)
  const nextLabel = '다음 판정'
  // 배치는 운영중 전략만 주문한다 — 일시중지 중에는 날짜를 보이지 않는다
  const nextValue = strategy.status === 'PAUSED' ? '일시중지 중' : !next?.nextExecution ? '미정' : fmtDate(next.nextExecution.kstTradeDate)

  return (
    <StrategyCardShell
      accountId={accountId}
      strategy={strategy}
      accountLabel={accountLabel}
      badges={lastLabel && <Badge tone="neutral" size="sm">{lastLabel}</Badge>}
      mobile={{
        // PC 정보 행의 내용을 모바일은 배지 행에 둔다. 일시중지는 상태 배지가 이미 말한다
        badges: dca && strategy.status !== 'PAUSED' && <Badge tone="neutral" size="sm">{nextLabel} {nextValue}</Badge>,
        summary: summary && <span className="min-w-0 truncate text-sm font-semibold text-foreground">{summary}</span>,
      }}
      pc={{
        summary: summary && <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-foreground">{summary}</span>,
      }}
      footer={dca && (
        <StrategyCardFooterRow label={nextLabel}>
          <span className="whitespace-nowrap text-sm font-semibold text-foreground">{nextValue}</span>
        </StrategyCardFooterRow>
      )}
    />
  )
}
