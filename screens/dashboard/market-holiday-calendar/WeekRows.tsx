'use client'

import { cn } from '@shared/lib/utils'
import { fmtCompactMoneyNarrow, fmtMoney, maskAmount } from '@shared/lib/format'
import { useAmountHiddenPreference } from '@shared/lib/hooks/use-amount-hidden'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { type DayTradeSummary } from '@domains/strategy/trade/model/types'

// 주간 달력의 날짜 계산과 행 — 앞·뒤 주(CompactRow)는 요약만, 이번 주(CurrentRow)는 날짜별 거래·휴장을 보인다

function pad(n: number) { return String(n).padStart(2, '0') }

export function toDateStr(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

/** 'YYYY-MM-DD' → 'M월 D일' */
export function monthDayLabel(ds: string): string {
  const [, m, d] = ds.split('-').map(Number)
  return `${m}월 ${d}일`
}

export function weekLabel(weekStart: Date): string {
  const y = weekStart.getFullYear()
  const m = weekStart.getMonth() + 1
  const firstDow = new Date(y, weekStart.getMonth(), 1).getDay()
  const wn = Math.ceil((weekStart.getDate() + firstDow) / 7)
  return `${y}년 ${m}월 ${wn}주`
}

interface CompactRowProps {
  rowStart: Date
  summary: Map<string, DayTradeSummary>
  holidaySet: Set<string>
}

// 통화·방향별 배지(라벨 + 금액) — 격자 폭이 넉넉할 때(@lg, 칸 약 70px)만 한 줄로 쓰고 그보다 좁으면
// 2줄로 쌓는다. 화면 폭으로 가르면 PC에서 카드가 좁을 때 옆 칸을 덮는다. 금액은
// 유효숫자 2자리로 축약하고, 정확한 금액은 title로 노출한다. 통화가 다른 금액은 합치지 않고 배지를 따로 둔다
function TradeBadges({ summary, badgeClassName }: { summary: DayTradeSummary; badgeClassName: string }) {
  const { masked } = useAmountHiddenPreference()
  const { labelOf } = useMeta()
  return (
    <span className="flex w-full flex-col items-stretch gap-0.5">
      {summary.byCurrency.flatMap((c) =>
        (['BUY', 'SELL'] as const)
          .filter((dir) => (dir === 'BUY' ? c.buyCount : c.sellCount) > 0)
          .map((dir) => {
            const amount = dir === 'BUY' ? c.buyAmount : c.sellAmount
            return (
              <span key={`${c.currency}-${dir}`} className={cn(badgeClassName, directionBadgeClass(dir), '@lg:whitespace-nowrap')} title={`${labelOf('orderDirections', dir)} ${masked ? maskAmount(fmtMoney(amount, c.currency)) : fmtMoney(amount, c.currency)}`}>
                {labelOf('orderDirections', dir)} <br className="@lg:hidden" /><span className="whitespace-nowrap">{masked ? maskAmount(fmtCompactMoneyNarrow(amount, c.currency)) : fmtCompactMoneyNarrow(amount, c.currency)}</span>
              </span>
            )
          }),
      )}
    </span>
  )
}

const COMPACT_BADGE_CLASS = 'block rounded py-px text-[11px] leading-tight tabular-nums'

// 주말·미국 휴장일에도 체결이 있으면 배지를 그린다
export function CompactRow({ rowStart, summary, holidaySet }: CompactRowProps) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(rowStart, i)
    const ds = toDateStr(day)
    const isWeekend = i === 0 || i === 6
    const isHoliday = holidaySet.has(ds)
    const daySummary = summary.get(ds)

    return (
      <div key={ds} className="flex flex-col items-center gap-0.5 py-1">
        {/* 주말 숫자는 중립색 — 빨강·파랑은 바로 아래 매수·매도 칩이 쓰는 색이라 요일에 쓰면 뜻이 섞인다 */}
        <span className="text-xs text-muted-foreground">
          {day.getDate()}
        </span>
        {isHoliday && !isWeekend && (
          <span className="text-[10px] leading-none text-gold">휴장</span>
        )}
        {daySummary && <TradeBadges summary={daySummary} badgeClassName={COMPACT_BADGE_CLASS} />}
      </div>
    )
  })
}

// 좁은 칸에선 라벨·금액 2줄로 쌓아 칸 너비를 넘지 않게 한다(좌우 패딩 없음)
const DAY_BADGE_CLASS = 'block rounded py-px text-xs font-semibold leading-tight tabular-nums'

interface CurrentRowProps {
  weekStart: Date
  tradeSummary: Map<string, DayTradeSummary>
  holidaySet: Set<string>
  todayStr: string | null
  hasRealAccount: boolean
}

export function CurrentRow({ weekStart, tradeSummary, holidaySet, todayStr, hasRealAccount }: CurrentRowProps) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(weekStart, i)
    const ds = toDateStr(day)
    const isToday = ds === todayStr
    const isHoliday = holidaySet.has(ds)
    const isWeekend = i === 0 || i === 6
    const summary = tradeSummary.get(ds)

    // 주말과 미국 휴장일은 같은 단어("휴장")로 쓰고 색으로만 구분한다 — 주말은 중립, 공휴일 휴장은 금색
    const closedLabel = isWeekend
      ? <span className="text-xs px-1.5 py-px rounded bg-muted text-muted-foreground">휴장</span>
      : isHoliday
        ? <span className="text-xs font-semibold px-1.5 py-px rounded bg-gold/15 text-gold">휴장</span>
        : null

    let badge: React.ReactNode
    let sub: React.ReactNode = null

    if (summary) {
      badge = (
        <>
          {closedLabel}
          <TradeBadges summary={summary} badgeClassName={DAY_BADGE_CLASS} />
        </>
      )
      sub = <span className="text-xs text-muted-foreground">{summary.tradeCount}체결</span>
    } else if (closedLabel) {
      badge = closedLabel
    } else if (isToday && hasRealAccount) {
      badge = <span className="text-xs font-semibold px-1.5 py-px rounded bg-info-bg text-info">대기</span>
      sub = <span className="text-xs text-muted-foreground">오늘</span>
    } else if (hasRealAccount) {
      // 실계좌가 있을 때만 "체결 없음"(-)을 표시한다 — 비회원·실계좌 없는 회원에겐 체결이라는 개념이 없어 뜻 없는 기호가 된다
      badge = <span className="text-xs text-muted-foreground">-</span>
    } else {
      badge = null
    }

    return (
      <div
        key={ds}
        className={cn(
          'flex flex-col items-center gap-1 py-1.5 rounded-[10px]',
          isToday && 'border border-rose-200/70 bg-rose-50 dark:border-rose-400/35 dark:bg-rose-500/15',
        )}
      >
        <div className={cn(
          'w-[26px] h-[26px] flex items-center justify-center text-xs font-medium rounded-full',
          // 다크 --rose-500(#C77F63)은 흰 글자 대비 3.16이라 어두운 배경색 글자로 바꾼다
          isToday ? 'bg-rose-500 text-white dark:text-background font-bold' :
          isHoliday ? 'text-gold' :
          isWeekend ? 'text-muted-foreground' :
          'text-foreground',
        )}>
          {day.getDate()}
        </div>
        {badge}
        {sub}
      </div>
    )
  })
}
