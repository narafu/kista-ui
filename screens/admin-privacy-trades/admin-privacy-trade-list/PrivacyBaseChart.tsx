'use client'

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { usePathname, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { $api } from '@shared/api/client'
import { EmptyState } from '@shared/ui/EmptyState'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { kstDateMinusDays } from '@shared/lib/date-range'
import type { RangePreset } from '@shared/lib/date-range'
import { buildPrivacyChartSeries, candleRangeFor, latestYearlyResetByTicker, sliceSeriesByRange } from './model/privacyChartSeries'
import { ChartSkeleton, COMMON_LEGEND, LegendItems, useIsNarrow } from './privacyChartParts'
import { useMeta } from '@domains/meta/providers/MetaProvider'

// recharts는 무거워 Inner로 분리해 지연 로드한다 (asset-trend/AssetTrend + AssetTrendInner 패턴)
const PrivacyBaseChartInner = dynamic(() => import('./PrivacyBaseChartInner'), {
  ssr: false,
  loading: () => <ChartSkeleton />,
})

interface Props {
  range: RangePreset
  from?: string
  to?: string
}

// 표와 같은 서버 의미의 기간 창 — LAST_N_DAYS는 오늘 포함 N일(from = 오늘−(N−1)), custom은 from~to 양끝 포함
const LAST_DAYS = { '7d': 7, '30d': 30, '90d': 90, '180d': 180 } as const

export function PrivacyBaseChart({ range, from, to }: Props) {
  const pathname = usePathname()
  const narrow = useIsNarrow()
  const searchParams = useSearchParams()
  // 기본 종목은 PRIVACY 전략의 첫 지원 종목(메타) — 화면에 종목을 하드코딩하지 않는다
  const { meta } = useMeta()
  const defaultTicker = meta.strategyTypes.find((type) => type.code === 'PRIVACY')?.availableTickers[0]
  const { data: basesData, isError: basesError, isLoading: basesLoading, refetch: refetchBases } = $api.useQuery('get', '/api/admin/privacy-trade-bases/series')
  const allBases = useMemo(() => basesData?.items ?? [], [basesData])
  const tickers = useMemo(() => [...new Set(allBases.map((b) => b.ticker))].sort(), [allBases])
  // 선택 종목은 URL(?ticker=)이 SSOT — 공유·새로고침해도 유지된다. 목록에 없는 값은 기본 종목으로 돌린다
  const pickedTicker = searchParams.get('ticker')
  const ticker = pickedTicker && tickers.includes(pickedTicker)
    ? pickedTicker
    : defaultTicker && tickers.includes(defaultTicker) ? defaultTicker : tickers[0] ?? defaultTicker ?? ''

  function pickTicker(value: string | null) {
    if (!value) return
    const params = new URLSearchParams(searchParams.toString())
    params.set('ticker', value)
    // 종목은 클라이언트 차트만 쓰는 값이라 router.replace로 서버 페이지(매매표 prefetch)를 다시 그리지 않고
    // history만 바꾼다 — Next가 useSearchParams와 동기화한다
    window.history.replaceState(null, '', `${pathname}?${params.toString()}`)
  }

  // 누적 손익의 연초 재설정 판정·추정에 전체 이력이 필요해 종목 전체로 계산한 뒤 조회 기간으로 자른다.
  // 종가도 전체 이력 범위(최대 5년)로 받는다 — 기간 필터를 바꿔도 같은 키라 다시 조회하지 않는다.
  // ponytail: 이력이 5년을 넘으면 오래된 구간은 종가·현금비중·재설정 추정이 빈다 — 그때 기간별로 나눠 조회한다
  const tickerBases = useMemo(() => allBases.filter((b) => b.ticker === ticker), [allBases, ticker])
  const candleRange = useMemo(() => candleRangeFor(tickerBases), [tickerBases])
  // 기간 조회(양 끝 포함, 최대 5년 — 초과 시 400). 기간이 없으면 조회하지 않는다
  const candlesQuery = $api.useQuery(
    'get',
    '/api/market/candles',
    { params: { query: { ticker, from: candleRange?.from, to: candleRange?.to } } },
    { enabled: candleRange != null },
  )
  const windowFrom = range === 'ytd' ? latestYearlyResetByTicker(tickerBases).get(ticker)
    : range === 'custom' ? from || undefined
    : range === 'all' ? undefined
    : kstDateMinusDays(LAST_DAYS[range] - 1)
  const windowTo = range === 'custom' ? to || undefined : undefined
  // 주문 점은 가격선을 가릴 때가 있어 끌 수 있게 한다. 종목·기간이 바뀌어 차트가 다시 마운트돼도 유지되도록 여기 둔다
  const [showOrders, setShowOrders] = useState(false)
  // 평단가-종가 괴리 강조 — 켜면 괴리 10%·20% 이상 구간의 평단가를 색으로 표시한다
  const [showAvgGap, setShowAvgGap] = useState(false)
  // PC 차트 툴팁 — 값은 모바일처럼 차트 아래 정보 줄에 항상 나오고, 그래프를 가리는 떠다니는 툴팁은 켰을 때만 추가로 띄운다(기본 꺼짐)
  const [showPcTooltip, setShowPcTooltip] = useState(false)
  const series = useMemo(() => buildPrivacyChartSeries(tickerBases, candlesQuery.data?.items ?? []), [tickerBases, candlesQuery.data])
  const rows = useMemo(() => sliceSeriesByRange(series.rows, windowFrom, windowTo), [series.rows, windowFrom, windowTo])
  const missingCloseCount = rows.filter((r) => r.close == null).length

  function renderBody() {
    if (basesError && !basesData) {
      return (
        <div role="alert" className="py-8 text-center">
          <p className="text-sm text-muted-foreground">P 매매표를 불러오지 못했습니다.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetchBases()}>다시 시도</Button>
        </div>
      )
    }
    if (basesLoading) return <ChartSkeleton />
    if (allBases.length === 0) return <EmptyState variant="text" message="P 매매표가 없습니다." />
    if (rows.length === 0) return <EmptyState variant="text" message="선택한 기간에 매매표가 없습니다. 기간을 넓혀 보세요." />
    if (candlesQuery.isLoading) return <ChartSkeleton />
    return (
      <div className="space-y-3">
        {candlesQuery.isError && !candlesQuery.data ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 pl-1 text-xs text-warn">
            <span>종가를 불러오지 못해 종가·현금비중을 표시하지 않습니다.</span>
            <Button variant="outline" size="sm" onClick={() => void candlesQuery.refetch()}>다시 시도</Button>
          </div>
        ) : missingCloseCount > 0 ? (
          <p className="pl-1 text-xs text-muted-foreground">종가 조회 범위(최대 5년) 밖이거나 종가가 없는 {missingCloseCount}일은 종가·현금비중을 표시하지 않습니다.</p>
        ) : null}

        {/* 공통 범례와 토글을 한 줄에 둔다 — 패널 전용 범례는 각 패널 제목 줄에 있다 */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pl-1 text-xs text-muted-foreground">
          <LegendItems items={COMMON_LEGEND} label="공통 범례" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="inline-flex items-center gap-2">
              <Switch id="privacy-chart-show-orders" size="sm" checked={showOrders} onCheckedChange={setShowOrders} />
              <Label htmlFor="privacy-chart-show-orders" className="cursor-pointer text-xs font-normal">매수·매도 주문 표시</Label>
            </span>
            <span className="inline-flex items-center gap-2">
              <Switch id="privacy-chart-show-avg-gap" size="sm" checked={showAvgGap} onCheckedChange={setShowAvgGap} />
              <Label htmlFor="privacy-chart-show-avg-gap" className="cursor-pointer text-xs font-normal">평단가 괴리 강조</Label>
            </span>
            <span className="hidden items-center gap-2 sm:inline-flex">
              <Switch id="privacy-chart-show-pc-tooltip" size="sm" checked={showPcTooltip} onCheckedChange={setShowPcTooltip} />
              <Label htmlFor="privacy-chart-show-pc-tooltip" className="cursor-pointer text-xs font-normal">차트 툴팁 표시</Label>
            </span>
          </div>
        </div>

        {/* 종목·기간·건수가 바뀌거나 화면 폭이 모바일로 넘어가면(Brush가 사라져 되돌릴 수단이 없음) 구간을 처음(전체)으로 되돌리도록 다시 마운트한다 */}
        <PrivacyBaseChartInner key={`${ticker}|${windowFrom}|${windowTo}|${rows.length}|${narrow}`} rows={rows} ticker={ticker} showOrders={showOrders} showAvgGap={showAvgGap} showPcTooltip={showPcTooltip} />
      </div>
    )
  }

  // overflow-hidden은 스크롤 컨테이너를 만들어 모바일 정보 줄의 sticky를 막는다 — clip은 잘라내기만 한다
  return (
    <Surface size="flush" className="mb-6 flex flex-col gap-4 overflow-clip py-4 text-sm">
      <div className="px-4 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle>P 매매표 추이</SectionTitle>
          {/* 현재 PRIVACY는 SOXL 한 종목뿐이라 고를 게 있을 때만 보인다 — 종목명은 가격 패널 제목에 나온다 */}
          {tickers.length > 1 && (
            <Select value={ticker} onValueChange={pickTicker}>
              <SelectTrigger aria-label="종목" className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                {tickers.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>
      <div className="px-2 pb-4 sm:px-6 sm:pb-6">{renderBody()}</div>
    </Surface>
  )
}
