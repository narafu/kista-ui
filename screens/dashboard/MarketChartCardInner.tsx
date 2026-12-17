'use client'

import { useEffect, useRef, useState } from 'react'
import { createChart, CandlestickSeries, ColorType, LineSeries, LineStyle, TickMarkType, type IChartApi, type Time } from 'lightweight-charts'
import { $api } from '@shared/api/client'
import { CHART_CANDLE_COUNT } from '@domains/market/model/constants'
import { cn } from '@shared/lib/utils'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { InfoPopover } from '@shared/ui/InfoPopover'
import type { MarketChartCategory } from './marketChartCategories'
import type { MarketChartRange } from './marketChartRange'
import { fmtDate, fmtMonthDay, roundDecimal } from '@shared/lib/format'

const CHART_HEIGHT = 280
const RSI_PANE_HEIGHT = 100
const RSI_OVERBOUGHT = 70
const RSI_OVERSOLD = 30
// 캔들이 상승 빨강(--pos)·하락 파랑(--neg)이라 겹치지 않는 금·초록·자주 계열 자산 팔레트를 쓰고(남색 4번은 RSI), 장기선 MA200은 회색으로 한 발 물린다
const MA_LINES = [
  { period: 20, key: 'sma20', colorVar: '--asset-series-3' },
  { period: 50, key: 'sma50', colorVar: '--asset-series-5' },
  { period: 120, key: 'sma120', colorVar: '--asset-series-6' },
  { period: 200, key: 'sma200', colorVar: '--muted-foreground' },
] as const // key = 서버 캔들의 SMA 필드(RAW 종가 기준)
// 기본선은 무채색 — 과매수·과매도 구간만 pos/neg로 칠해 색 자체가 신호가 되게 한다(남색 기본선은 neg 파랑과 1.2~1.4:1로 붙었다)
const RSI_COLOR_VAR = '--muted-foreground'
const LINE_OPTIONS = { lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false } as const

// RSI 단일 on/off 토글용 — SegmentedToggle은 택1 그룹이라 쓰지 않고, 카드 헤더 토글(SegmentedToggle sm, 공포·탐욕 카드)과 같은 색·크기를 맞춘다
function toggleButtonClass(active: boolean) {
  return cn(
    'flex min-h-8 items-center rounded px-2 text-xs font-medium transition-colors lg:min-h-6 lg:px-1.5',
    active ? 'bg-brand-fg-soft text-background' : 'text-muted-foreground hover:text-foreground hover:bg-accent',
  )
}

interface Props {
  category: MarketChartCategory
  // 표시 기간(거래일 수) — 대시보드 시장 구역 제목 옆 한 곳에서 모든 카드에 일괄 적용한다
  range: MarketChartRange
}

// 서버 캔들 날짜('YYYY-MM-DD')는 차트 안에서 BusinessDay 객체로 바뀌어 돌아온다 — 세 형태를 모두 'YYYY-MM-DD'로 되돌린다
function timeToDateStr(time: Time): string {
  if (typeof time === 'string') return time
  if (typeof time === 'number') return new Date(time * 1000).toISOString().slice(0, 10)
  return `${time.year}-${String(time.month).padStart(2, '0')}-${String(time.day).padStart(2, '0')}`
}

// 축 눈금을 앱의 다른 차트(공포탐욕 "11. 15.")와 같은 한글 표기로 맞춘다 — 기본값은 영어 월(Nov·Dec)이다
function tickMarkLabel(time: Time, type: TickMarkType): string {
  const dateStr = timeToDateStr(time)
  if (type === TickMarkType.Year) return `${dateStr.slice(0, 4)}년`
  if (type === TickMarkType.Month) return `${Number(dateStr.slice(5, 7))}월`
  return fmtMonthDay(dateStr)
}

// 가격 자릿수는 가격대로 정한다 — 800.00처럼 큰 값의 소수 2자리는 축을 무겁게 하고 아래 눈금이 잘린다
function pricePrecision(lastClose: number): number {
  if (lastClose >= 1000) return 0
  if (lastClose >= 100) return 1
  return 2
}

// Chrome 111+에서 getComputedStyle이 oklch를 lab() 형태로 반환하며 lightweight-charts가 파싱하지 못함.
// Canvas 픽셀 readback으로 항상 rgba()로 변환.
function toRgba(cssColor: string): string {
  if (cssColor.startsWith('rgb')) return cssColor
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = cssColor
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return `rgba(${r},${g},${b},${roundDecimal(a / 255, 3)})`
}

function readVar(varName: string, prop: 'color' | 'background-color' = 'color'): string {
  const el = document.createElement('div')
  el.style.setProperty(prop, `var(${varName})`)
  document.body.appendChild(el)
  const raw = prop === 'color' ? getComputedStyle(el).color : getComputedStyle(el).backgroundColor
  el.remove()
  return toRgba(raw)
}

function readChartColors() {
  return {
    // 카드(Surface)와 같은 배경 — --background를 쓰면 다크에서 카드 안에 더 어두운 사각형이 생긴다
    background: readVar('--card', 'background-color'),
    foreground: readVar('--foreground'),
    mutedForeground: readVar('--muted-foreground'),
    border: readVar('--border'),
    pos: readVar('--pos'),
    neg: readVar('--neg'),
    maLines: MA_LINES.map(({ colorVar }) => readVar(colorVar)),
    rsi: readVar(RSI_COLOR_VAR),
  }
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
          <span className="text-sm font-semibold tracking-widest uppercase text-brand-fg-soft">{category.title}</span>
          <span className="text-xs text-muted-foreground">일봉</span>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <InfoPopover label={selected.label} contentClassName="w-auto whitespace-nowrap">{selected.description}</InfoPopover>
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
