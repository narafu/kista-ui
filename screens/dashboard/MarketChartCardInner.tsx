'use client'

import { useEffect, useRef, useState } from 'react'
import { createChart, CandlestickSeries, ColorType, LineSeries, LineStyle, type IChartApi, type Time } from 'lightweight-charts'
import { $api } from '@shared/api/client'
import { CHART_CANDLE_COUNT } from '@domains/market/model/constants'
import { cn } from '@shared/lib/utils'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { InfoPopover } from '@shared/ui/InfoPopover'
import type { MarketChartCategory } from './marketChartCategories'
import type { MarketChartRange } from './marketChartRange'
import { fmtDate } from '@shared/lib/format/date'
import { CardTitle } from '@shared/ui/CardTitle'
import { MA_LINES, pricePrecision, readChartColors, tickMarkLabel, timeToDateStr } from './marketChartTheme'

const CHART_HEIGHT = 280
const RSI_PANE_HEIGHT = 100
const RSI_OVERBOUGHT = 70
const RSI_OVERSOLD = 30
const LINE_OPTIONS = { lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false } as const

// RSI 단일 on/off 토글용 — SegmentedToggle은 택1 그룹이라 쓰지 않고, 카드 헤더 토글(SegmentedToggle sm, 공포·탐욕 카드)과 같은 색·크기를 맞춘다
function toggleButtonClass(active: boolean) {
  return cn(
    'flex min-h-10 items-center rounded px-2 text-xs font-medium transition-colors lg:min-h-6 lg:px-1.5',
    active ? 'bg-brand-fg-soft text-background' : 'text-muted-foreground hover:text-foreground hover:bg-accent',
  )
}

interface Props {
  category: MarketChartCategory
  // 표시 기간(거래일 수) — 대시보드 시장 구역 제목 옆 한 곳에서 모든 카드에 일괄 적용한다
  range: MarketChartRange
}

export default function MarketChartCardInner({ category, range }: Props) {
  const [symbol, setSymbol] = useState(category.options[0].symbol)
  const [showRsi, setShowRsi] = useState(true)
  const selected = category.options.find((o) => o.symbol === symbol) ?? category.options[0]
  // 이평선·RSI의 선행 구간을 채우려고 항상 최대치로 조회하고, 캔들 개수 선택은 보이는 범위로만 반영한다
  const { data, error, isError, isPending } = $api.useQuery('get', '/api/market/candles', { params: { query: { ticker: symbol, count: CHART_CANDLE_COUNT } } })
  const candles = data?.items
  // 컨테이너는 차트를 그릴 때만 마운트된다 — 다시 마운트될 때 새 컨테이너에 차트를 붙이도록 effect deps에 넣는다.
  // 재조회 실패는 이미 받은 candles를 덮지 않는다(데이터가 없을 때만 오류 표시)
  const showChart = !isPending && !!candles?.length
  // 로딩·빈 상태 자리도 차트와 같은 높이로 잡아 로드 후 카드가 튀지 않게 한다
  const chartHeightClass = showRsi ? 'h-[380px]' : 'h-[280px]'
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container || !candles) return

    const { background, foreground, mutedForeground, border, pos, neg, maLines, rsi: rsiColor } = readChartColors()

    const chart = createChart(container, {
      width: container.clientWidth,
      height: showRsi ? CHART_HEIGHT + RSI_PANE_HEIGHT : CHART_HEIGHT,
      layout: {
        background: { type: ColorType.Solid, color: background },
        textColor: foreground,
        // 창 구분선(가격·RSI 사이)도 격자와 같은 border 토큰 — 기본값은 다크에서 흰 선으로 튄다
        panes: { separatorColor: border, separatorHoverColor: border },
      },
      grid: {
        vertLines: { color: border },
        horzLines: { color: border },
      },
      localization: {
        locale: 'ko-KR',
        timeFormatter: (time: Time) => fmtDate(timeToDateStr(time)),
      },
      timeScale: { borderColor: border, tickMarkFormatter: tickMarkLabel },
      // 기본값은 세로 터치 드래그·휠을 차트가 먹어 모바일에서 차트 위로 페이지가 안 내려가고, PC 휠은 확대가 된다.
      // 가로 끌기와 핀치만 차트가 받고 세로 스크롤·휠은 페이지로 넘긴다
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true, axisDoubleClickReset: true },
      // 위아래 여백을 넉넉히 둬 가장 낮은 가격 눈금이 잘리지 않게 한다
      rightPriceScale: { borderColor: border, scaleMargins: { top: 0.1, bottom: 0.12 } },
    })
    chartRef.current = chart

    const sorted = candles.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    const precision = pricePrecision(sorted[sorted.length - 1]?.close ?? 0)
    const series = chart.addSeries(CandlestickSeries, {
      priceFormat: { type: 'price', precision, minMove: 1 / 10 ** precision },
      upColor: pos,
      downColor: neg,
      borderVisible: false,
      wickUpColor: pos,
      wickDownColor: neg,
    })

    series.setData(
      sorted.map((c) => ({ time: c.date, open: c.open, high: c.high, low: c.low, close: c.close })),
    )

    // 지표는 서버 계산값을 쓴다 — null/누락은 점을 뺀다
    const toLineData = (pick: (c: (typeof sorted)[number]) => number | null | undefined) =>
      sorted.flatMap((c) => {
        const value = pick(c)
        return value == null ? [] : [{ time: c.date, value }]
      })
    const rsiValues = toLineData((c) => (showRsi ? c.rsi14 : null))
    // 과매수(70 이상)는 상승색, 과매도(30 이하)는 하락색으로 점별 색을 입힌다 — 테마 전환 시 색을 다시 읽어 setData한다
    const colorRsi = (colors: { pos: string; neg: string; rsi: string }) =>
      rsiValues.map((point) => ({
        ...point,
        color: point.value >= RSI_OVERBOUGHT ? colors.pos : point.value <= RSI_OVERSOLD ? colors.neg : colors.rsi,
      }))

    const maSeries = MA_LINES.map(({ key }, index) => {
      const line = chart.addSeries(LineSeries, { ...LINE_OPTIONS, color: maLines[index], priceFormat: { type: 'price', precision, minMove: 1 / 10 ** precision } })
      line.setData(toLineData((c) => c[key]))
      return line
    })

    // RSI는 별도 pane(index 1)에 0~100 고정 눈금 + 70/30 기준선으로 그린다
    const rsiSeries = showRsi
      ? chart.addSeries(
          LineSeries,
          {
            ...LINE_OPTIONS,
            lineWidth: 2,
            color: rsiColor,
            lastValueVisible: true,
            priceFormat: { type: 'price', precision: 0, minMove: 1 },
            autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
          },
          1,
        )
      : null
    const rsiGuideLines = rsiSeries
      ? [RSI_OVERBOUGHT, RSI_OVERSOLD].map((price) =>
          rsiSeries.createPriceLine({ price, color: mutedForeground, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false }),
        )
      : []
    if (rsiSeries) {
      rsiSeries.setData(colorRsi({ pos, neg, rsi: rsiColor }))
      chart.panes()[1]?.setHeight(RSI_PANE_HEIGHT)
    }

    const resizeObserver = new ResizeObserver(() => {
      chart.applyOptions({ width: container.clientWidth })
    })
    resizeObserver.observe(container)

    // html class 변경(테마 전환)을 감지해 차트 색상 갱신.
    // React effects는 자식→부모 순으로 실행되므로 ThemeProvider의 classList 업데이트보다
    // 이 effect가 먼저 실행됨. MutationObserver는 DOM 변경 직후 마이크로태스크로 실행되어
    // 타이밍 문제 없이 올바른 테마 색상을 읽음.
    const themeObserver = new MutationObserver(() => {
      const colors = readChartColors()
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: colors.background },
          textColor: colors.foreground,
          panes: { separatorColor: colors.border, separatorHoverColor: colors.border },
        },
        grid: { vertLines: { color: colors.border }, horzLines: { color: colors.border } },
        timeScale: { borderColor: colors.border },
        rightPriceScale: { borderColor: colors.border },
      })
      series.applyOptions({ upColor: colors.pos, downColor: colors.neg, borderVisible: false, wickUpColor: colors.pos, wickDownColor: colors.neg })
      maSeries.forEach((line, index) => line.applyOptions({ color: colors.maLines[index] }))
      rsiSeries?.applyOptions({ color: colors.rsi })
      rsiSeries?.setData(colorRsi(colors))
      rsiGuideLines.forEach((line) => line.applyOptions({ color: colors.mutedForeground }))
    })
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

    return () => {
      resizeObserver.disconnect()
      themeObserver.disconnect()
      chart.remove()
      chartRef.current = null
    }
  }, [candles, showChart, showRsi])

  // 기간 선택 = 최근 N봉만 보이게 범위 지정 (차트를 다시 만들지 않는다)
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || !candles?.length) return
    chart.timeScale().setVisibleLogicalRange({
      from: Math.max(0, candles.length - range) - 0.5,
      to: candles.length - 0.5,
    })
  }, [range, candles, showChart, showRsi])

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <CardTitle>{category.title}</CardTitle>
          <span className="text-xs text-muted-foreground">일봉</span>
        </div>
        <div className="ml-auto flex items-center gap-1">
          {/* 넓은 화면은 설명을 한 줄로, 좁은 화면은 화면 폭 안에서 줄을 바꾼다 — 설명이 25~45자라 한 줄 고정이면 모바일에서 화면 밖으로 잘린다 */}
          <InfoPopover label={selected.label} contentClassName="w-max max-w-[calc(100vw-2rem)]">{selected.description}</InfoPopover>
        </div>
      </div>
      <Select value={symbol} onValueChange={(value) => value && setSymbol(value)}>
        <SelectTrigger size="sm" className="w-full" aria-label={`${category.title} 종목 선택`}>
          <SelectValue>{selected.label}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {category.options.map((option) => (
            <SelectItem key={option.symbol} value={option.symbol}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {MA_LINES.map(({ period, colorVar }) => (
            <span key={period} className="inline-flex items-center gap-1">
              <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ backgroundColor: `var(${colorVar})` }} />
              MA{period}
            </span>
          ))}
        </div>
        <button type="button" onClick={() => setShowRsi((prev) => !prev)} aria-pressed={showRsi} className={toggleButtonClass(showRsi)}>
          RSI
        </button>
      </div>
      <AsyncSection
        data={candles}
        isLoading={isPending}
        isError={isError}
        error={error}
        errorMessage="시장 차트를 불러오지 못했습니다."
        isEmpty={() => !showChart}
        empty="표시할 시세가 없습니다."
        skeleton="chart"
        fallbackClassName={chartHeightClass}
      >
        {() => (
          <div
            ref={containerRef}
            role="figure"
            aria-label={`${selected.label} 일봉 차트`}
            className={cn('w-full', chartHeightClass)}
          />
        )}
      </AsyncSection>
    </>
  )
}
