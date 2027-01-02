import { TrendingUp, TrendingDown, Info, AlertCircle } from 'lucide-react'
import { fmtMoney, fmtShares } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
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
// 폭도 일반 토스트와 맞춘다(sonner 기본 356px, 600px 이하는 화면 폭) — 다르면 겹쳤을 때 뒤 토스트가 옆으로 드러난다.
// 접힌 채 뒤에 깔리면 sonner가 바깥 높이를 앞 토스트에 맞춘다 — 카드도 따르고(h-full) 내용은 숨긴다(sonner가 일반 토스트에 하는 것과 같다)
const TOAST_SURFACE = cn(
  'flex items-start gap-3 p-3 w-full min-[601px]:w-[356px] h-full overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg',
  '*:transition-opacity motion-reduce:*:transition-none [[data-front=false][data-expanded=false]_&>*]:opacity-0',
)

// toast.custom에 className으로 넘긴다 — sonner가 바깥(li)과 카드 사이에 div를 두 겹 넣어, 맞춘 높이가 카드의 h-full까지 이어지지 않는다
export const TOAST_LAYER_CLASS = '[&>div]:h-full [&>div>div]:h-full'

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

// 몰려 온 체결 — 앞의 몇 건만 줄로 보이고 나머지는 건수로 알린다. 실패는 사유를 놓치지 않게 앞에 두고,
// 그래도 가려진 실패는 건수로 알린다(다 펼치면 휴대폰 화면을 덮는다)
const BATCH_VISIBLE = 3

export function TradeBatchToast({ events }: { events: TradeEvent[] }) {
  const ordered = [...events.filter((event) => event.kind === 'FAIL'), ...events.filter((event) => event.kind !== 'FAIL')]
  const shown = ordered.slice(0, BATCH_VISIBLE)
  const hidden = ordered.slice(BATCH_VISIBLE)
  const hiddenFails = hidden.filter((event) => event.kind === 'FAIL').length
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
                {/* 좁으면 계좌 이름만 줄인다 — 나눠 체결된 줄은 가격으로 구분된다 */}
                <p className="flex items-baseline">
                  <span className="shrink-0 whitespace-pre">
                    <span className={`text-xs font-bold ${cfg.color}`}>{cfg.label}</span>{' '}
                    <span className="font-semibold">{event.ticker}</span>
                    {event.quantity != null && ` ${fmtShares(event.quantity)}`}
                    {event.price != null && ` @ ${fmtMoney(event.price, event.currency ?? 'USD')}`}
                  </span>
                  <span className="min-w-0 truncate whitespace-pre text-xs text-muted-foreground"> · {event.accountNickname}</span>
                </p>
                {event.message && <p className="text-xs text-muted-foreground line-clamp-2">{event.message}</p>}
              </li>
            )
          })}
        </ul>
        {hidden.length > 0 && (
          <p className="text-xs text-muted-foreground mt-0.5">
            {hiddenFails === hidden.length ? '외 ' : `외 ${hidden.length}건`}
            {hiddenFails > 0 && (
              hiddenFails === hidden.length
                ? <span className="font-bold text-status-error">실패 {hiddenFails}건</span>
                : <> (<span className="font-bold text-status-error">실패 {hiddenFails}건</span> 포함)</>
            )}
          </p>
        )}
      </div>
    </div>
  )
}
