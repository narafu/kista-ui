'use client'

import { Line, ReferenceLine } from 'recharts'
import { fmtDecimal } from '@shared/lib/format/number'
import { fmtDate } from '@shared/lib/format/date'
import { dateAxisTickFormatter, monthStartTicks } from '@shared/lib/format/axis'
import { ChartFrame } from './ChartFrame'

interface EquityLineChartRow {
  date: string
  asset: number
  principal: number
}

interface Props {
  rows: EquityLineChartRow[]
  /** 차트 svg의 접근 가능한 이름 — recharts accessibilityLayer가 svg를 탭 순서에 넣으므로 필요 */
  title: string
  assetLabel?: string
  principalLabel?: string
  /** 툴팁에 표시할 값 포맷터. 기본값은 기존 동작(소수 1자리)을 그대로 유지한다 */
  valueFormatter?: (value: number) => string
  /** Y축 너비. 기본값 32(기존 100-base 지수 값 기준) */
  yAxisWidth?: number
  /** Y축 눈금 포맷터. 미지정 시 recharts 기본 포맷(기존 동작)을 그대로 사용한다 */
  yAxisTickFormatter?: (value: number) => string
  /** X축 눈금 날짜 포맷터. 기본값은 rows 범위로 고른다(dateAxisTickFormatter — 300일 넘으면 "26.03") */
  dateTickFormatter?: (value: string) => string
  /** 세로 점선으로 표시할 날짜(rows의 date와 같은 값). 비어 있으면 범례 항목도 숨긴다 */
  markerDates?: string[]
  markerLabel?: string
  /** 차트 높이 — 가로로 긴 카드(성과 추이)는 lg로 추세가 눌리지 않게 한다 */
  height?: 'md' | 'lg'
}

export function EquityLineChart({
  rows,
  title,
  assetLabel = '내 자산',
  principalLabel = '투입 원금',
  valueFormatter = (value: number) => fmtDecimal(value, 1),
  // 지수 눈금은 범위가 좁으면 "102.5"처럼 소수가 붙는다 — 모바일 12px 글자에서 잘리지 않는 폭
  yAxisWidth = 40,
  yAxisTickFormatter,
  dateTickFormatter,
  markerDates = [],
  markerLabel,
  height = 'md',
}: Props) {
  if (rows.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">표시할 자산 추이 데이터가 없습니다.</p>
  }

  return (
    <div>
      <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap pb-3">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3.5 rounded-full bg-chart-1" />
          {assetLabel}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0 w-3.5 border-t-2 border-dashed border-muted-foreground" />
          {principalLabel}
        </span>
        {markerDates.length > 0 && markerLabel && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-0 border-l border-dashed border-muted-foreground" />
            {markerLabel}
          </span>
        )}
      </div>
      <ChartFrame
        data={rows}
        x="date"
        title={title}
        height={height}
        xFormat={dateTickFormatter ?? dateAxisTickFormatter(rows.map((r) => r.date))}
        // 기본 포맷터("26.03")를 쓸 때만 월 첫날 눈금으로 고정한다 — 직접 준 포맷터는 날짜 단위가 다를 수 있다
        xAxis={dateTickFormatter ? undefined : { ticks: monthStartTicks(rows.map((r) => r.date)) }}
        yFormat={yAxisTickFormatter}
        yWidth={yAxisWidth}
        tooltip={{
          labelFormatter: (label) => fmtDate(String(label)),
          formatter: (value, name) => [typeof value === 'number' ? valueFormatter(value) : String(value), String(name)],
        }}
      >
        {markerDates.map((d) => <ReferenceLine key={d} x={d} stroke="var(--muted-foreground)" strokeDasharray="2 4" />)}
        {/* 점이 하나뿐이면 선이 그려지지 않아 축만 보이므로 그때만 점을 찍는다 */}
        <Line type="monotone" dataKey="principal" name={principalLabel} stroke="var(--muted-foreground)" strokeWidth={2} strokeDasharray="5 4" dot={rows.length < 2} />
        <Line type="monotone" dataKey="asset" name={assetLabel} stroke="var(--chart-1)" strokeWidth={2.5} dot={rows.length < 2} />
      </ChartFrame>
    </div>
  )
}
