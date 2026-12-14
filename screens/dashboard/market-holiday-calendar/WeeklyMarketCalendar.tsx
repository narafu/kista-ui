'use client'

import { useState, useSyncExternalStore } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@shared/lib/utils'
import { fmtCompactMoneyNarrow, fmtMoney, maskAmount } from '@shared/lib/format'
import { useAmountHiddenPreference } from '@shared/lib/hooks/use-amount-hidden'
import { Surface } from '@shared/ui/Surface'
import { IconButton } from '@shared/ui/IconButton'
import { Spinner } from '@shared/ui/Spinner'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { useAccountsQuery } from '@domains/account/hooks/useAccountQueries'
import { useMonthlyHolidaysQuery } from '@domains/market/hooks/useMarketQueries'
import { useDailyTradesRangeQuery } from '@domains/strategy/trade/hooks/useDailyTradesRangeQuery'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { type DayTradeSummary } from '@domains/strategy/trade/model/types'

interface Props {
  initialWeekStartDate: string // 'YYYY-MM-DD', 이번 주 일요일
  isAuthenticated: boolean
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

function pad(n: number) { return String(n).padStart(2, '0') }

function toDateStr(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

/** 'YYYY-MM-DD' → 'M월 D일' */
function monthDayLabel(ds: string): string {
  const [, m, d] = ds.split('-').map(Number)
  return `${m}월 ${d}일`
}

function weekLabel(weekStart: Date): string {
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

// 통화·방향별 배지(라벨 + 금액) — 좁은 칸(모바일 약 33px)은 2줄로 쌓고 sm 이상에서만 한 줄로 쓴다. 금액은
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
              <span key={`${c.currency}-${dir}`} className={cn(badgeClassName, directionBadgeClass(dir), 'sm:whitespace-nowrap')} title={`${labelOf('orderDirections', dir)} ${masked ? maskAmount(fmtMoney(amount, c.currency)) : fmtMoney(amount, c.currency)}`}>
                {labelOf('orderDirections', dir)} <br className="sm:hidden" /><span className="whitespace-nowrap">{masked ? maskAmount(fmtCompactMoneyNarrow(amount, c.currency)) : fmtCompactMoneyNarrow(amount, c.currency)}</span>
              </span>
            )
          }),
      )}
    </span>
  )
}

const COMPACT_BADGE_CLASS = 'block rounded py-px text-[10px] leading-tight'

// 주말·미국 휴장일에도 체결이 있으면 배지를 그린다
function CompactRow({ rowStart, summary, holidaySet }: CompactRowProps) {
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
const DAY_BADGE_CLASS = 'block rounded py-px text-[11px] font-semibold leading-tight'

interface CurrentRowProps {
  weekStart: Date
  tradeSummary: Map<string, DayTradeSummary>
  holidaySet: Set<string>
  todayStr: string | null
  hasAccount: boolean
}

function CurrentRow({ weekStart, tradeSummary, holidaySet, todayStr, hasAccount }: CurrentRowProps) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(weekStart, i)
    const ds = toDateStr(day)
    const isToday = ds === todayStr
    const isHoliday = holidaySet.has(ds)
    const isWeekend = i === 0 || i === 6
    const summary = tradeSummary.get(ds)

    // 주말과 미국 휴장일은 같은 단어("휴장")로 쓰고 색으로만 구분한다 — 주말은 중립, 공휴일 휴장은 금색
    const closedLabel = isWeekend
      ? <span className="text-xs px-1.5 py-[1px] rounded bg-muted text-muted-foreground">휴장</span>
      : isHoliday
        ? <span className="text-xs font-semibold px-1.5 py-[1px] rounded bg-gold/15 text-gold">휴장</span>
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
    } else if (isToday && hasAccount) {
      badge = <span className="text-xs font-semibold px-1.5 py-[1px] rounded bg-info-bg text-info">대기</span>
      sub = <span className="text-xs text-muted-foreground">오늘</span>
    } else if (hasAccount) {
      // 계좌가 있을 때만 "체결 없음"(-)을 표시한다 — 비회원·계좌 없는 회원에겐 체결이라는 개념이 없어 뜻 없는 기호가 된다
      badge = <span className="text-xs text-muted-foreground">-</span>
    } else {
      badge = null
    }

    return (
      <div
        key={ds}
        className={cn(
          'flex flex-col items-center gap-[3px] py-1.5 rounded-[10px]',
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

export function WeeklyMarketCalendar({ initialWeekStartDate, isAuthenticated }: Props) {
  const { data: accounts } = useAccountsQuery({ enabled: isAuthenticated })
  const accountIds = accounts?.map((account) => account.id) ?? []
  const hasAccount = (accounts?.length ?? 0) > 0

  const [displayWeekStart, setDisplayWeekStart] = useState(
    () => new Date(initialWeekStartDate + 'T00:00:00'),
  )
  const weekEnd = addDays(displayWeekStart, 6)
  const prevWeekStart = addDays(displayWeekStart, -7)
  const nextWeekStart = addDays(displayWeekStart, 7)

  const todayStr = useSyncExternalStore(
    () => () => {},
    () => toDateStr(new Date()),
    () => null,
  )

  // 달 경계 주: 시작 달·끝 달 각각 조회 (queryKey 동일하면 캐시 재사용)
  const h1Query = useMonthlyHolidaysQuery(
    displayWeekStart.getFullYear(),
    displayWeekStart.getMonth() + 1,
  )
  const h2Query = useMonthlyHolidaysQuery(
    weekEnd.getFullYear(),
    weekEnd.getMonth() + 1,
  )
  // 전주 시작 달 / 다음주 끝 달 (달 경계 커버, 동일 month는 캐시 재사용)
  const hPrevQuery = useMonthlyHolidaysQuery(
    prevWeekStart.getFullYear(),
    prevWeekStart.getMonth() + 1,
  )
  const hNextQuery = useMonthlyHolidaysQuery(
    addDays(nextWeekStart, 6).getFullYear(),
    addDays(nextWeekStart, 6).getMonth() + 1,
  )
  const holidayQueries = [h1Query, h2Query, hPrevQuery, hNextQuery]
  const holidayFetchFailed = holidayQueries.some((query) => query.isError)
  const holidaySet = new Set(holidayQueries.flatMap((query) => query.holidays))

  // 전주 시작~다음주 끝(3주)을 1회 요청으로 조회 — 계좌별/주별 개별 요청 대신 배치 API 사용
  const { data: tradeSummary = new Map(), isFetching: anyFetching, isError: tradesFetchFailed } = useDailyTradesRangeQuery(
    accountIds,
    prevWeekStart,
    addDays(nextWeekStart, 6),
  )

  // 다가오는 휴장일(최대 3개) D-day — 조회된 휴일(표시 범위 달 범위) 중 오늘 이후 날짜 (감사 A-05).
  // PC에선 옆 게이지 카드 높이에 맞춰 카드 아래가 비므로 하나가 아니라 셋까지 보여 빈 자리를 정보로 채운다
  const upcomingHolidays = todayStr
    ? [...holidaySet].filter((d) => d >= todayStr).sort().slice(0, 3).map((d) => ({
      date: d,
      dday: Math.round((new Date(d + 'T00:00:00').getTime() - new Date(todayStr + 'T00:00:00').getTime()) / 86400000),
    }))
    : []

  return (
    <Surface size="compact" className="flex flex-col gap-1">
      <span className="text-sm font-semibold tracking-widest uppercase text-brand-fg-soft">
        미국 휴장일 · 주간 거래
      </span>
      <div className="flex items-center justify-between mb-1">
        <IconButton onClick={() => setDisplayWeekStart(d => addDays(d, -7))} aria-label="이전 주" className="-my-2.5">
          <ChevronLeft className="size-4" />
        </IconButton>
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          {weekLabel(displayWeekStart)}
          {anyFetching && <Spinner size={12} />}
        </span>
        <IconButton onClick={() => setDisplayWeekStart(d => addDays(d, 7))} aria-label="다음 주" className="-my-2.5">
          <ChevronRight className="size-4" />
        </IconButton>
      </div>

      <div className="grid grid-cols-7 text-center gap-0.5" aria-busy={anyFetching}>
        {WEEKDAYS.map((d) => (
          <div key={d} className="text-xs font-medium py-0.5 text-muted-foreground">
            {d}
          </div>
        ))}
        <CompactRow rowStart={prevWeekStart} summary={tradeSummary} holidaySet={holidaySet} />
        <CurrentRow weekStart={displayWeekStart} tradeSummary={tradeSummary} holidaySet={holidaySet} todayStr={todayStr} hasAccount={hasAccount} />
        <CompactRow rowStart={nextWeekStart} summary={tradeSummary} holidaySet={holidaySet} />
      </div>

      <div className="mt-2 flex items-center gap-3 text-sm text-muted-foreground flex-wrap">
        <span className="flex items-center gap-1.5">
          <span className="size-[7px] rounded-full bg-gold shrink-0" />
          미국 휴장
        </span>
        {accountIds.length > 0 && (
          <>
            <span className="flex items-center gap-1.5">
              <span className="size-[7px] rounded bg-pos shrink-0" />
              매수
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-[7px] rounded bg-neg shrink-0" />
              매도
            </span>
            {hasAccount && (
              <>
                <span className="flex items-center gap-1.5">
                  <span className="size-[7px] rounded bg-info shrink-0" />
                  대기
                </span>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="w-[7px] text-center leading-none">-</span>
                  체결 없음
                </span>
              </>
            )}
          </>
        )}
      </div>

      {tradesFetchFailed && (
        <p className="pt-2 text-sm text-warn">거래 내역을 불러오지 못했습니다.</p>
      )}
      {holidayFetchFailed ? (
        <p className="mt-auto pt-2 text-sm text-warn">휴장일 정보를 불러오지 못했습니다.</p>
      ) : upcomingHolidays.length > 0 && (
        <div className="mt-auto pt-2 text-sm text-muted-foreground">
          <p>다가오는 휴장일</p>
          <ul className="m-0 mt-1 list-none space-y-0.5 p-0">
            {upcomingHolidays.map(({ date, dday }) => (
              <li key={date}>
                <span className="font-medium text-gold">{monthDayLabel(date)}</span>
                <span className="num">{dday === 0 ? ' · 오늘' : ` · D-${dday}`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Surface>
  )
}
