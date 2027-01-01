'use client'

import { useMemo, useRef, useState } from 'react'
import type { ComponentProps, TouchEvent } from 'react'
import type { MouseHandlerDataParam } from 'recharts'
// 부모 PrivacyBaseChart.tsx의 next/dynamic({ ssr: false }) 셸이 이 파일 자체를 지연 로드한다. 룰은 파일 간
// 도달 가능성을 보지 않고 recharts import를 정적으로만 감지해 분리 구조와 무관하게 항상 발화한다
// (asset-trend/AssetTrendInner.tsx 등 기존 recharts 차트와 동일한 처리).
import { Area, Brush, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AXIS_TICK, CHART_INITIAL_DIMENSION } from '@shared/ui/chart/styles'
import { fmtSignedUsd, fmtUsd } from '@shared/lib/format/money'
import { fmtPercent } from '@shared/lib/format/number'
import { fmtMonthDay } from '@shared/lib/format/date'
import { CASH_THRESHOLD, LegendItems, PANEL_HEIGHT, PANEL_LEGEND, avgGapLevel, useIsNarrow } from './privacyChartParts'
import type { PrivacyChartRow } from './model/privacyChartSeries'
import { ActiveInfoBars, ChartTooltip, createActiveDateStore, fmtAvgPrice, fmtCash, fmtPeriod } from './PrivacyBaseChartInfo'

interface Props {
  rows: PrivacyChartRow[]
  ticker: string
  showOrders: boolean
  showAvgGap: boolean
  showPcTooltip: boolean
}

const SYNC_ID = 'privacy-base-chart'
const Y_AXIS_WIDTH = 52
// 세 패널의 플롯 영역 좌우 끝을 맞추기 위해 margin·축 폭을 공유한다
// right는 Brush 끝 날짜 라벨이 잘리지 않을 만큼 둔다
const MARGIN = { top: 4, right: 40, left: 0, bottom: 0 }
// 모바일은 Brush가 없어 끝 날짜 라벨 여백이 필요 없다 — 좁은 화면에서 플롯 폭을 돌려받는다
const MARGIN_NARROW = { ...MARGIN, right: 12 }
// 매수는 채운 원, 매도는 속이 빈 원 — 색만으로 구분하지 않는다
const ORDER_DOT_BUY = { r: 3, fill: 'var(--pos)', stroke: 'none' }
const ORDER_DOT_SELL = { r: 3, fill: 'var(--card)', stroke: 'var(--neg)', strokeWidth: 1.5 }
const CURSOR = { stroke: 'var(--muted-foreground)', strokeDasharray: '3 3' }
const CASH_TICKS = [0, 0.25, 0.5, 0.75, 1]
// 경고 기준(50%) 외에 25%·75%도 눈금선보다 진한 보조선으로 그어 비중을 가늠하게 한다
const CASH_GUIDES = [0.25, 0.75]

const confirmedProfit = (row: PrivacyChartRow) => Math.max(row.confirmedPnl, 0)
const confirmedLoss = (row: PrivacyChartRow) => Math.min(row.confirmedPnl, 0)

// 패널 제목 겸 요약 — 값이 툴팁에만 있으면 스크린리더·터치 사용자가 읽을 수 없어 최신 값을 캡션으로 노출한다
// legend는 이 패널에만 그려지는 장식의 범례 — 제목 줄 오른쪽에 둔다
function PanelCaption({ title, summary, srOnly, legend }: { title: string; summary: string; srOnly: string; legend?: ComponentProps<typeof LegendItems>['items'] }) {
  return (
    <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pl-1 text-xs">
      <span>
        <span className="font-medium text-muted-foreground">{title}</span>
        {summary && <span className="ml-2 tabular-nums text-foreground">{summary}</span>}
        <span className="sr-only">{srOnly}</span>
      </span>
      {legend && legend.length > 0 && <LegendItems items={legend} label={`${title} 범례`} />}
    </figcaption>
  )
}

export default function PrivacyBaseChartInner({ rows, ticker, showOrders, showAvgGap, showPcTooltip }: Props) {
  // 주문 점 계열 수는 보이는 기간 기준 — 전체 이력 최대치로 그리면 빈 계열이 생긴다
  // 호버마다 다시 그려지므로 rows에서 파생되는 값은 한 번만 계산한다
  const { maxBuyOrders, maxSellOrders, rowByDate, boundaries } = useMemo(() => ({
    maxBuyOrders: Math.max(0, ...rows.map((r) => r.buys.length)),
    maxSellOrders: Math.max(0, ...rows.map((r) => r.sells.length)),
    rowByDate: new Map(rows.map((r) => [r.date, r])),
    boundaries: rows.filter((r) => r.cycleBoundary).map((r) => r.date),
  }), [rows])

  // 괴리 단계가 같은 연속 구간 → 배경 띠. x축이 날짜 점(폭 없음)이라 평단가 계단(stepAfter)처럼 구간 마지막 날의
  // 다음 날 x까지 칠한다 — 하루짜리 구간도 폭이 생긴다. ponytail: 마지막 날 하루만 해당하면 폭 0이라 안 보인다(툴팁·정보 줄 색으로 대신)
  const avgGapBands = useMemo(() => {
    if (!showAvgGap) return []
    const bands: Array<{ x1: string; x2: string; level: 1 | 2 }> = []
    rows.forEach((r, i) => {
      const level = avgGapLevel(r.close, r.avgPrice)
      const x2 = rows[i + 1]?.date ?? r.date
      const prev = bands[bands.length - 1]
      if (level === 0) return
      if (prev?.level === level && prev.x2 === r.date) prev.x2 = x2
      else bands.push({ x1: r.date, x2, level })
    })
    return bands
  }, [rows, showAvgGap])

  // 마지막으로 가리키거나 누른 날짜 — 하단 정보 줄이 쓴다(없으면 최신 일자)
  const [activeDateStore] = useState(createActiveDateStore)
  const narrow = useIsNarrow()
  const pickActive = (state: MouseHandlerDataParam) => {
    if (state.activeLabel == null) return
    activeDateStore.set(String(state.activeLabel))
  }

  // 터치는 mouseleave가 없어 한 번 만진 패널이 자기 hover를 쥔 채 남는다. recharts는 자기 hover를 다른 패널 sync보다
  // 우선해, 다른 패널을 만져도 그 패널은 멈춘다(iOS에서 위 → 가운데 순서로 만지면 위 패널 점이 고정).
  // 새 패널을 만지는 순간 나머지 패널에 mouseleave를 보내 hover를 놓게 한다 — React onMouseLeave는 mouseout에서 합성된다
  const rootRef = useRef<HTMLDivElement>(null)
  const releaseOtherPanels = (_: MouseHandlerDataParam, e: TouchEvent<SVGGraphicsElement>) => {
    const touched = (e.target as Element).closest('.recharts-wrapper')
    rootRef.current?.querySelectorAll('.recharts-wrapper').forEach((wrapper) => {
      if (wrapper !== touched) wrapper.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))
    })
  }

  const first = rows[0]
  const last = rows[rows.length - 1]
  const lastClose = rows.findLast((r) => r.close != null)
  const lastCash = rows.findLast((r) => r.cashRatio != null)
  const lowCashDays = rows.filter((r) => r.cashRatio != null && r.cashRatio < CASH_THRESHOLD).length
  const period = `${first.date}부터 ${last.date}까지 ${rows.length}일`

  const priceSummary = [
    lastClose?.close != null ? `종가 ${fmtUsd(lastClose.close)}` : null,
    last.avgPrice != null ? `평단가 ${fmtAvgPrice(last.avgPrice, lastClose?.close)}` : null,
  ].filter(Boolean).join(' · ')
  const cashSummary = lastCash ? fmtCash(lastCash) : ''
  const pnlSummary = fmtSignedUsd(last.cumulativePnl)

  return (
    <div ref={rootRef} className="space-y-3">
      <figure className="w-full">
        <PanelCaption
          title={`${ticker} 가격`}
          summary={priceSummary ? `${priceSummary} (최신)` : ''}
          srOnly={`${period}. 최신 ${last.date} 기준 ${priceSummary || '종가·평단가 없음'}.`}
          legend={showAvgGap ? PANEL_LEGEND.avgGap : undefined}
        />
        <div className={PANEL_HEIGHT.price}>
          <ResponsiveContainer width="100%" height="100%" initialDimension={CHART_INITIAL_DIMENSION}>
            <ComposedChart data={rows} syncId={SYNC_ID} margin={narrow ? MARGIN_NARROW : MARGIN} onMouseMove={pickActive} onClick={pickActive} onTouchMove={pickActive} onTouchStart={releaseOtherPanels} title={`${ticker} 종가·평단가·주문 가격`}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
              <XAxis dataKey="date" hide />
              <YAxis tickFormatter={(v) => fmtUsd(Number(v), 0)} tick={AXIS_TICK} tickLine={false} axisLine={false} width={Y_AXIS_WIDTH} domain={['auto', 'auto']} />
              {/* 아래 패널을 눌러도 툴팁이 가격 패널 위쪽에 고정돼 화면 밖으로 밀리지 않게 y를 고정한다 */}
              <Tooltip position={{ y: 0 }} content={({ active, label }) => showPcTooltip && <div className="hidden lg:block"><ChartTooltip row={active ? rowByDate.get(String(label)) : undefined} ticker={ticker} showAvgGap={showAvgGap} /></div>} cursor={CURSOR} />
              {/* 괴리 구간은 패널 전체 높이 배경 띠 — 선 굵기만으로는 눈에 덜 띄어 면적으로 보여준다(현금비중 50% 미만 음영과 같은 방식) */}
              {avgGapBands.map((b) => (
                <ReferenceArea key={b.x1} x1={b.x1} x2={b.x2} fill={b.level === 2 ? 'var(--avg-gap-2-bg)' : 'var(--avg-gap-1-bg)'} fillOpacity={1} ifOverflow="hidden" />
              ))}
              {boundaries.map((d) => <ReferenceLine key={d} x={d} stroke="var(--muted-foreground)" strokeDasharray="4 4" />)}
              {showOrders && Array.from({ length: maxBuyOrders }, (_, i) => (
                <Line key={`buy${i}`} dataKey={`buy${i}`} stroke="var(--pos)" strokeWidth={0} dot={ORDER_DOT_BUY} activeDot={false} isAnimationActive={false} />
              ))}
              {showOrders && Array.from({ length: maxSellOrders }, (_, i) => (
                <Line key={`sell${i}`} dataKey={`sell${i}`} stroke="var(--neg)" strokeWidth={0} dot={ORDER_DOT_SELL} activeDot={false} isAnimationActive={false} />
              ))}
              {/* 종가·평단가 선은 주문 점보다 나중에 그려 점에 가리지 않게 한다. 종가는 매일 바뀌는 값이라 곡선,
                  평단가는 체결 때만 바뀌므로 계단+점선으로 구분한다 */}
              <Line type="monotone" dataKey="close" stroke="var(--chart-2)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              <Line type="stepAfter" dataKey="avgPrice" stroke="var(--foreground)" strokeWidth={1.5} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </figure>

      <figure className="w-full">
        <PanelCaption
          title="현금비중"
          summary={cashSummary ? `${cashSummary} (최신)` : ''}
          srOnly={`${cashSummary ? `최신 ${lastCash?.date} 기준 ${cashSummary}` : '현금비중 데이터 없음'}. 50% 미만인 날 ${lowCashDays}일.`}
          legend={PANEL_LEGEND.cash}
        />
        <div className={PANEL_HEIGHT.cash}>
          <ResponsiveContainer width="100%" height="100%" initialDimension={CHART_INITIAL_DIMENSION}>
            <ComposedChart data={rows} syncId={SYNC_ID} margin={narrow ? MARGIN_NARROW : MARGIN} onMouseMove={pickActive} onClick={pickActive} onTouchMove={pickActive} onTouchStart={releaseOtherPanels} title="현금비중">
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
              <XAxis dataKey="date" hide />
              <YAxis domain={[0, 1]} ticks={CASH_TICKS} tickFormatter={(v) => fmtPercent(Number(v))} tick={AXIS_TICK} tickLine={false} axisLine={false} width={Y_AXIS_WIDTH} />
              <Tooltip content={() => null} cursor={CURSOR} />
              <ReferenceArea y1={0} y2={CASH_THRESHOLD} fill="var(--warn-bg)" ifOverflow="hidden" />
              <ReferenceLine y={CASH_THRESHOLD} stroke="var(--warn)" strokeDasharray="4 4" />
              {CASH_GUIDES.map((y) => <ReferenceLine key={y} y={y} stroke="var(--muted-foreground)" strokeDasharray="2 3" />)}
              {boundaries.map((d) => <ReferenceLine key={d} x={d} stroke="var(--muted-foreground)" strokeDasharray="4 4" />)}
              <Area type="stepAfter" dataKey="cashRatio" stroke="var(--info)" strokeWidth={1.5} fill="var(--info)" fillOpacity={0.15} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </figure>

      <figure className="w-full">
        <PanelCaption
          title="누적 실현손익"
          summary={`${pnlSummary} (${fmtPeriod(first.date, last.date)})`}
          srOnly={`${period}. 기간 마지막 날 누적 실현손익 ${pnlSummary}.`}
          legend={PANEL_LEGEND.pnl}
        />
        <div className={PANEL_HEIGHT.pnl}>
          <ResponsiveContainer width="100%" height="100%" initialDimension={CHART_INITIAL_DIMENSION}>
            <ComposedChart data={rows} syncId={SYNC_ID} margin={narrow ? MARGIN_NARROW : MARGIN} onMouseMove={pickActive} onClick={pickActive} onTouchMove={pickActive} onTouchStart={releaseOtherPanels} title="누적 실현손익">
              <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-muted" />
              <XAxis dataKey="date" tickFormatter={(d) => fmtMonthDay(String(d))} tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis tickFormatter={(v) => fmtUsd(Number(v), 0)} tick={AXIS_TICK} tickLine={false} axisLine={false} width={Y_AXIS_WIDTH} />
              <Tooltip content={() => null} cursor={CURSOR} />
              <ReferenceLine y={0} stroke="var(--muted-foreground)" />
              {boundaries.map((d) => <ReferenceLine key={d} x={d} stroke="var(--muted-foreground)" strokeDasharray="4 4" />)}
              {/* 구간 슬라이더 — 같은 syncId의 위 두 패널도 recharts가 같은 구간으로 맞춘다.
                  라벨 글자색은 recharts가 stroke를 그대로 쓰므로 stroke가 곧 텍스트 토큰이다 */}
              {/* 모바일은 손잡이가 작아 조작이 어렵고 상단 기간 필터로 충분해 PC에만 둔다 */}
              {!narrow && <Brush
                dataKey="date"
                height={32}
                travellerWidth={18}
                tickFormatter={(d) => fmtMonthDay(String(d))}
                stroke="var(--muted-foreground)"
                fill="var(--card)"
              />}
              {/* 확정분(종료 사이클 손익 = 시작금액 증감)은 0 기준 이익/손실 두 영역으로 칠하고(그라디언트 분기점은
                  Brush로 보이는 구간이 바뀌면 0과 어긋난다), 진행 중 사이클까지 더한 누적은 선으로 얹는다.
                  영역과 선 사이 간격이 진행 중 사이클 손익이다 */}
              <Area type="stepAfter" dataKey={confirmedProfit} stroke="none" activeDot={false} fill="var(--pos)" fillOpacity={0.25} isAnimationActive={false} />
              <Area type="stepAfter" dataKey={confirmedLoss} stroke="none" activeDot={false} fill="var(--neg)" fillOpacity={0.25} isAnimationActive={false} />
              <Line type="stepAfter" dataKey="cumulativePnl" stroke="var(--chart-4)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <ActiveInfoBars store={activeDateStore} rowByDate={rowByDate} last={last} ticker={ticker} showAvgGap={showAvgGap} />
    </div>
  )
}
