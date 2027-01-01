'use client'

import { useState, useSyncExternalStore } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Surface } from '@shared/ui/Surface'
import { CardTitle } from '@shared/ui/CardTitle'
import { IconButton } from '@shared/ui/IconButton'
import { Spinner } from '@shared/ui/Spinner'
import { isMockBroker } from '@shared/lib/api-schema'
import { todayKst } from '@shared/lib/format'
import { useAccountsQuery } from '@domains/account/hooks/useAccountQueries'
import { useMonthlyHolidaysQuery } from '@domains/market/hooks/useMarketQueries'
import { useDailyTradesRangeQuery } from '@domains/strategy/trade/hooks/useDailyTradesRangeQuery'
import { addDays, CompactRow, CurrentRow, monthDayLabel, weekLabel } from './WeekRows'

interface Props {
  initialWeekStartDate: string // 'YYYY-MM-DD', 이번 주 일요일
  initialToday: string // 'YYYY-MM-DD', 서버가 그릴 때의 KST 오늘
  isAuthenticated: boolean
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export function WeeklyMarketCalendar({ initialWeekStartDate, initialToday, isAuthenticated }: Props) {
  const { data: accounts } = useAccountsQuery({ enabled: isAuthenticated })
  // 서버 합계가 모의계좌를 빼므로 실계좌가 있을 때만 거래를 조회하고 범례·"체결 없음"을 보인다
  const accountIds = accounts?.filter((account) => !isMockBroker(account.broker)).map((account) => account.id) ?? []
  const hasRealAccount = accountIds.length > 0
  const hasMockAccount = accounts?.some((account) => isMockBroker(account.broker)) ?? false

  const [displayWeekStart, setDisplayWeekStart] = useState(
    () => new Date(initialWeekStartDate + 'T00:00:00'),
  )
  const weekEnd = addDays(displayWeekStart, 6)
  const prevWeekStart = addDays(displayWeekStart, -7)
  const nextWeekStart = addDays(displayWeekStart, 7)

  const todayStr = useSyncExternalStore(
    () => () => {},
    // 오늘은 KST 달력 날짜 — 주 시작(initialWeekStartDate)과 휴장일이 KST라 보는 사람의 시간대로 읽으면 해외에서 하루 어긋난다
    () => todayKst(),
    // 서버 렌더·hydrate는 서버가 정한 오늘 — 비워 두면 다가오는 휴장일이 화면이 뜬 뒤에 붙어 아래 내용이 밀리고,
    // 여기서 시각을 다시 읽으면 자정 전후로 서버 HTML과 어긋난다
    () => initialToday,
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
  const { data: trades, isFetching: anyFetching, isError: tradesFetchFailed } = useDailyTradesRangeQuery(
    accountIds,
    prevWeekStart,
    addDays(nextWeekStart, 6),
  )
  // 조회를 끄면 캐시의 옛 거래가 그대로 나온다 — 마지막 실계좌를 지운 뒤 남은 거래를 그리지 않는다
  const tradeSummary = (hasRealAccount && trades) || new Map()

  // 다가오는 휴장일(최대 3개) D-day — 조회된 휴일(표시 범위 달 범위) 중 오늘 이후 날짜 (감사 A-05)
  const upcomingHolidays = [...holidaySet].filter((d) => d >= todayStr).sort().slice(0, 3).map((d) => ({
    date: d,
    dday: Math.round((new Date(d + 'T00:00:00').getTime() - new Date(todayStr + 'T00:00:00').getTime()) / 86400000),
  }))

  return (
    <Surface size="compact" className="flex flex-col gap-1">
      <CardTitle>미국 휴장일 · 주간 거래</CardTitle>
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

      <div className="@container">
        <div className="grid grid-cols-7 text-center gap-0.5" aria-busy={anyFetching}>
          {WEEKDAYS.map((d) => (
            <div key={d} className="text-xs font-medium py-0.5 text-muted-foreground">
              {d}
            </div>
          ))}
          <CompactRow rowStart={prevWeekStart} summary={tradeSummary} holidaySet={holidaySet} />
          <CurrentRow weekStart={displayWeekStart} tradeSummary={tradeSummary} holidaySet={holidaySet} todayStr={todayStr} hasRealAccount={hasRealAccount} />
          <CompactRow rowStart={nextWeekStart} summary={tradeSummary} holidaySet={holidaySet} />
        </div>
      </div>

      <div className="mt-2 flex items-center gap-3 text-sm text-muted-foreground flex-wrap">
        <span className="flex items-center gap-1.5">
          <span className="size-[7px] rounded-full bg-gold shrink-0" />
          미국 휴장
        </span>
        {hasRealAccount && (
          <>
            <span className="flex items-center gap-1.5">
              <span className="size-[7px] rounded bg-pos shrink-0" />
              매수
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-[7px] rounded bg-neg shrink-0" />
              매도
            </span>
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
      </div>

      {hasMockAccount && <p className="pt-2 text-sm text-muted-foreground">모의계좌 체결은 제외합니다.</p>}
      {tradesFetchFailed && (
        <p className="pt-2 text-sm text-warn">거래 내역을 불러오지 못했습니다.</p>
      )}
      {holidayFetchFailed ? (
        <p className="pt-2 text-sm text-warn">휴장일 정보를 불러오지 못했습니다.</p>
      ) : upcomingHolidays.length > 0 && (
        <div className="pt-2 text-sm text-muted-foreground">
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
