import { TrendingUp, TrendingDown, Info, AlertCircle } from 'lucide-react'
import { fmtMoney, fmtShares } from '@shared/lib/format'
import type { TradeEvent } from '@domains/strategy/trade/model/types'

interface Props {
  event: TradeEvent
}

const KIND_CONFIG = {
  BUY:  { icon: TrendingUp,   color: 'text-pos',                    bg: 'bg-pos/10',   label: '매수 체결' },
  SELL: { icon: TrendingDown, color: 'text-neg',                    bg: 'bg-neg/10',   label: '매도 체결' },
  INFO: { icon: Info,         color: 'text-brand-fg-soft', bg: 'bg-brand-soft', label: '알림' },
  FAIL: { icon: AlertCircle,  color: 'text-status-error',           bg: 'bg-status-error-bg', label: '실패' },
} as const

// toast.custom은 sonner의 기본 배경·테두리를 입히지 않는다 — 다른 토스트(components/ui/sonner.tsx의 --normal-*)와 같은 면(rounded-lg = --radius)을 직접 준다
const TOAST_SURFACE = 'flex items-start gap-3 p-3 min-w-[240px] w-full rounded-lg border border-border bg-popover text-popover-foreground shadow-lg'

export function TradeToast({ event }: Props) {
  const cfg = KIND_CONFIG[event.kind] ?? KIND_CONFIG.INFO
  const Icon = cfg.icon
  // null(구버전 메시지·INFO/FAIL)은 USD
  const currency = event.currency ?? 'USD'

  return (
    <div className={TOAST_SURFACE}>
      <div className={`size-8 rounded-full ${cfg.bg} flex items-center justify-center shrink-0 mt-0.5`}>
        <Icon className={`size-4 ${cfg.color}`} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <span className={`text-xs font-bold ${cfg.color}`}>{cfg.label}</span>
          <span className="text-xs text-muted-foreground truncate">{event.accountNickname}</span>
        </div>
        <p className="text-sm font-semibold text-foreground mt-0.5">
          {event.ticker}
          {event.quantity != null && ` ${fmtShares(event.quantity)}`}
          {event.price != null && ` @ ${fmtMoney(event.price, currency)}`}
        </p>
        {event.message && (
          <p className="text-xs text-muted-foreground mt-0.5">{event.message}</p>
        )}
      </div>
    </div>
  )
}

// 몰려 온 체결 — 앞의 몇 건만 줄로 보이고 나머지는 건수로 알린다. 실패는 사유를 놓치지 않게 앞에 둔다
const BATCH_VISIBLE = 3

export function TradeBatchToast({ events }: { events: TradeEvent[] }) {
  const ordered = [...events.filter((event) => event.kind === 'FAIL'), ...events.filter((event) => event.kind !== 'FAIL')]
  const shown = ordered.slice(0, BATCH_VISIBLE)
  const rest = events.length - shown.length
  return (
    <div className={TOAST_SURFACE}>
      <div className="size-8 rounded-full bg-brand-soft flex items-center justify-center shrink-0 mt-0.5">
        <Info className="size-4 text-brand-fg-soft" />
      </div>
      <div className="flex-1 min-w-0">
        <span className="text-xs font-bold text-brand-fg-soft">체결 알림 {events.length}건</span>
        <ul className="mt-0.5 space-y-0.5">
          {shown.map((event, index) => {
            const cfg = KIND_CONFIG[event.kind] ?? KIND_CONFIG.INFO
            return (
              <li key={index} className="text-sm text-foreground">
                <p className="truncate">
                  <span className={`text-xs font-bold ${cfg.color}`}>{cfg.label}</span>{' '}
                  <span className="font-semibold">{event.ticker}</span>
                  {event.quantity != null && ` ${fmtShares(event.quantity)}`}
                  <span className="text-xs text-muted-foreground"> · {event.accountNickname}</span>
                </p>
                {event.message && <p className="text-xs text-muted-foreground line-clamp-2">{event.message}</p>}
              </li>
            )
          })}
        </ul>
        {rest > 0 && <p className="text-xs text-muted-foreground mt-0.5">외 {rest}건</p>}
      </div>
    </div>
  )
}
