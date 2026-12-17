'use client'

import type { ReactNode } from 'react'
import {
  AreaChart,
  BarChart,
  CartesianGrid,
  Legend,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
  type XAxisProps,
  type YAxisProps,
} from 'recharts'
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent'
import { cn } from '@shared/lib/utils'
import { AXIS_TICK, CHART_INITIAL_DIMENSION, TOOLTIP_CONTENT_STYLE, TOOLTIP_CURSOR } from './styles'

const CHART = { line: LineChart, area: AreaChart, bar: BarChart }

const HEIGHT = {
  sm: 'h-[120px]',
  md: 'h-[240px] sm:h-[280px]',
  lg: 'h-[240px] sm:h-[320px]',
  /** flex 부모의 남은 높이를 채운다(조작 행이 위에 있는 카드) */
  fill: 'min-h-[240px] flex-1 sm:min-h-[280px]',
}

interface Props<T> {
  kind?: keyof typeof CHART
  data: readonly T[]
  /** X축 데이터 키 */
  x: Extract<keyof T, string>
  /** svg의 접근 가능한 이름 — recharts 3의 accessibilityLayer(기본 켜짐)가 svg를 탭 순서에 넣는다 */
  title: string
  height?: keyof typeof HEIGHT
  xFormat?: (value: string) => string
  yFormat?: (value: number) => string
  yWidth?: number
  /** 기본값 위에 덮는 축·툴팁 속성(눈금 간격, 고정 눈금, 커스텀 툴팁 등) */
  xAxis?: Omit<XAxisProps, 'ref'>
  yAxis?: Omit<YAxisProps, 'ref'>
  tooltip?: Omit<TooltipProps<ValueType, NameType>, 'ref'>
  /** recharts 범례를 차트 아래에 둔다(계열이 여럿이고 손수 그린 범례가 없을 때) */
  legend?: boolean
  /** `<defs>`(그라데이션)와 계열(`Line`·`Area`·`Bar`·`ReferenceLine`) */
  children: ReactNode
}

/** recharts 차트의 틀: 크기·그리드·축·툴팁·범례 기본값. 계열만 children으로 넘긴다. */
export function ChartFrame<T>({
  kind = 'line',
  data,
  x,
  title,
  height = 'md',
  xFormat,
  yFormat,
  yWidth = 44,
  xAxis,
  yAxis,
  tooltip,
  legend = false,
  children,
}: Props<T>) {
  const Chart = CHART[kind]
  return (
    <figure aria-label={title} className={cn('w-full', HEIGHT[height])}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={height === 'fill' ? 200 : undefined} initialDimension={CHART_INITIAL_DIMENSION}>
        <Chart data={data as T[]} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} title={title}>
          {/* 가로선만 — 세로선은 날짜 축과 겹쳐 복잡해지고, stroke-muted(약 1.1:1)는 거의 안 보여 border-strong을 쓴다 */}
          <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border-strong" />
          <XAxis dataKey={x} tickFormatter={xFormat} tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={24} {...xAxis} />
          <YAxis
            tickFormatter={yFormat}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={yWidth}
            domain={['auto', 'auto']}
            {...yAxis}
          />
          <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} cursor={kind === 'bar' ? undefined : TOOLTIP_CURSOR} {...tooltip} />
          {legend && <Legend wrapperStyle={{ fontSize: 12, color: 'var(--muted-foreground)' }} />}
          {children}
        </Chart>
      </ResponsiveContainer>
    </figure>
  )
}
