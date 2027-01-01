'use client'

import { Check } from 'lucide-react'
import { fmtDecimal } from '@shared/lib/format/number'
import { fmtDate } from '@shared/lib/format/date'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { $api } from '@shared/api/client'
import { topOrderWarning } from '@domains/strategy/order/model/signal'
import type { OrderSignalTone } from '@domains/strategy/order/model/signal'
import type { OrderWarning } from '@domains/strategy/order/model/types'
import { cycleRestartBadgeClass, cycleRestartLabel } from '@domains/strategy/model/badges'
import { Badge } from '@shared/ui/Badge'
import { Amount } from '@shared/ui/Amount'
import { DcaStrategyCard } from './DcaStrategyCard'
import { StrategyCardFooterRow } from './StrategyCardFooterRow'
import { StrategyCardShell, type StrategyCardProps } from './StrategyCardShell'

interface OrderSignal {
  color: string
  // 색만으로 전달하지 않도록 같은 판정의 텍스트를 함께 둔다 — 정상(접수됨)은 배지 없이 스크린리더 텍스트만
  tone: OrderSignalTone | null
  label: string
}

const NEXT_ROLLOVER_LABEL = '다음 사이클 시작'

const TONE_COLOR = { error: 'var(--status-error)', warn: 'var(--warn)' } as const

// 미접수는 부족이 확인되지 않아도 최소 경고 처리해 "타 방향은 접수됨" 하나만 보고 초록으로 오인시키지 않는다.
// 배지는 한 줄 고정이라 메타 라벨(짧은 상태)만 보여주고 금액이 담긴 서버 문장(detail)은 상세 배너에 둔다
function getOrderSignal(warnings: OrderWarning[], hasTodayOrders: boolean, labelOf: (category: 'orderPreviewWarningCodes', code: string) => string): OrderSignal | null {
  const top = topOrderWarning(warnings)
  if (top) return { color: TONE_COLOR[top.tone], tone: top.tone, label: labelOf('orderPreviewWarningCodes', top.code) }
  if (hasTodayOrders) return { color: 'var(--status-ok)', tone: null, label: '오늘 주문 접수됨' }
  return null
}

// 정상(접수 완료)은 초록 테두리 대신 체크 + "접수됨" 배지로 알린다 — 테두리는 경고·오류에만 써서 눈에 띄게 한다
function OrderSignalBadge({ signal }: { signal: OrderSignal | null }) {
  if (!signal) return null
  if (!signal.tone) {
    return (
      // span에 붙인 aria-label은 읽히지 않는 경우가 많다 — 보이는 글자는 숨기고 전체 문구를 sr-only로 둔다
      <Badge tone="ok" size="sm" className="gap-1">
        <Check className="size-3" aria-hidden="true" />
        <span aria-hidden="true">접수됨</span>
        <span className="sr-only">{signal.label}</span>
      </Badge>
    )
  }
  return <Badge tone={signal.tone} size="sm">{signal.label}</Badge>
}

function CycleStrategyCard({ accountId, strategy, accountLabel }: StrategyCardProps) {
  const { findStrategyType, labelOf } = useMeta()
  const { data: preview } = $api.useQuery('get', '/api/trading-cycles/{id}/preview', { params: { path: { id: strategy.id } } })
  const usesDivisionCount = (findStrategyType(strategy.type)?.divisionCounts?.length ?? 0) > 0
  const { vr } = strategy // VR 전략 여부 — vr 필드 존재 여부로 판정
  // 부족·미접수 판정은 서버 warnings가 SSOT — marketSession(장 시간대)이 아니라 이 전략의 실제 주문 시도 결과 기준이다
  const hasTodayOrders = (preview?.todayOrders ?? []).length > 0
  // 미리보기는 일시중지 중에도 계획·부족 판정을 내려준다 — 실행되지 않을 주문의 경고를 띄우지 않도록 운영중일 때만 표시 (NextOrderCard와 동일)
  const orderSignal = strategy.status === 'ACTIVE' ? getOrderSignal(preview?.warnings ?? [], hasTodayOrders, labelOf) : null

  const seedBadge = !vr && <Badge tone="none" size="sm" className={cycleRestartBadgeClass(strategy)}>{cycleRestartLabel(strategy)}</Badge>
  const reverseBadge = strategy.isReverseMode && <Badge tone="warn" size="sm">리버스모드</Badge>
  // 분할 수 또는 VR의 V값 — 모바일은 티커 옆, PC는 배지 행에 둔다
  const sizeBadges = (
    <>
      {usesDivisionCount && <Badge tone="neutral" size="sm">{strategy.divisionCount}분할</Badge>}
      {vr && <Badge tone="neutral" size="sm">V <Amount value={vr.value} currency="USD" revealable={false} /></Badge>}
    </>
  )
  const round = usesDivisionCount && (strategy.currentRound ?? 0) > 0 ? `${fmtDecimal(strategy.currentRound!, 1)}회차` : null
  // 상세와 같은 값(vr.nextRolloverDate)
  const nextRollover = vr?.nextRolloverDate ? fmtDate(vr.nextRolloverDate) : null

  return (
    <StrategyCardShell
      accountId={accountId}
      strategy={strategy}
      accountLabel={accountLabel}
      // 경고·오류만 테두리로 감싼다
      orderBorderColor={orderSignal?.tone ? orderSignal.color : undefined}
      badges={<OrderSignalBadge signal={orderSignal} />}
      mobile={{
        // PC 정보 행의 내용을 모바일은 배지 행에 둔다
        badges: <>{seedBadge}{nextRollover && <Badge tone="neutral" size="sm">{NEXT_ROLLOVER_LABEL} {nextRollover}</Badge>}{reverseBadge}</>,
        summary: <>{sizeBadges}{round && <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-foreground">{round}</span>}</>,
      }}
      pc={{
        badges: <>{sizeBadges}{reverseBadge}</>,
        trailing: round && <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-foreground">{round}</span>,
      }}
      footer={vr ? (
        <StrategyCardFooterRow label={NEXT_ROLLOVER_LABEL}>
          <span className="whitespace-nowrap text-sm font-semibold text-foreground">{nextRollover ?? (strategy.startDate ? '-' : '미설정')}</span>
        </StrategyCardFooterRow>
      ) : (
        <StrategyCardFooterRow label="다음 사이클">{seedBadge}</StrategyCardFooterRow>
      )}
    />
  )
}

// DCA 카드는 주문 신호 없이 다음 판정일만 보인다(제품 결정 D10, 서버 미리보기는 DCA도 지원) — 미리보기 훅이 실행되기 전에 래퍼에서 분기한다
export function StrategyCard(props: StrategyCardProps) {
  const { strategy } = props
  if (strategy.type === 'DCA') {
    return <DcaStrategyCard {...props} />
  }
  return <CycleStrategyCard {...props} />
}
