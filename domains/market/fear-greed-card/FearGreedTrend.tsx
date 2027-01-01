'use client'

import { useId } from 'react'
import { Area } from 'recharts'
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import type { FearGreedPoint } from '@domains/market/model/types'
import { zoneOf } from './fearGreedZones'
import { fmtMonthDay, toKstDateString } from '@shared/lib/format/date'

interface Props {
  history: FearGreedPoint[]
  title: string
  // 여러 해에 걸친 전체 기간 — 축은 연.월, 툴팁은 연.월.일로 표기한다
  withYear?: boolean
}

function buildLineStops(values: number[]) {
  if (values.length === 0) return []

  if (values.length === 1) {
    const color = zoneOf(values[0]).color
    return [
      { offset: '0%', color },
      { offset: '100%', color },
    ]
  }

  return values.flatMap((value, index) => {
    const color = zoneOf(value).color
    const left = index === 0 ? 0 : ((index - 0.5) / (values.length - 1)) * 100
    const right = index === values.length - 1 ? 100 : ((index + 0.5) / (values.length - 1)) * 100

    return [
      { offset: `${left}%`, color },
      { offset: `${right}%`, color },
    ]
  })
}

export function FearGreedTrend({ history, title, withYear = false }: Props) {
  const gradientId = useId().replace(/:/g, '')
  const data = history.map((p) => ({
    date: withYear ? toKstDateString(p.date).replace(/-/g, '.') : fmtMonthDay(p.date),
    value: p.value,
  }))
  const lineStops = buildLineStops(history.map((point) => point.value))
  const currentColor = history.length > 0 ? zoneOf(history[history.length - 1].value).color : 'var(--muted-foreground)'

  return (
    <ChartFrame
      kind="area"
      data={data}
      x="date"
      title={title}
      height="sm"
      xFormat={withYear ? (v) => v.slice(0, 7) : undefined}
      // "100"이 모바일 축 글자(12px)에서 약 22px + 눈금 여백 8px — 28px이면 앞자리가 잘린다
      yWidth={32}
      yAxis={{ domain: [0, 100], ticks: [0, 25, 50, 75, 100] }}
      tooltip={{ formatter: (v) => [String(v), '지수'], labelStyle: { fontSize: 12 } }}
    >
      <defs>
        <linearGradient id={`fg-line-${gradientId}`} x1="0" y1="0" x2="1" y2="0">
          {lineStops.map((stop, index) => (
            <stop key={`${stop.offset}-${index}`} offset={stop.offset} stopColor={stop.color} />
          ))}
        </linearGradient>
        <linearGradient id={`fg-fill-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={currentColor} stopOpacity={0.22} />
          <stop offset="100%" stopColor={currentColor} stopOpacity={0} />
        </linearGradient>
      </defs>
      <Area
        type="monotone"
        dataKey="value"
        stroke={`url(#fg-line-${gradientId})`}
        strokeWidth={2}
        fill={`url(#fg-fill-${gradientId})`}
        dot={false}
        activeDot={({ cx, cy, payload }) => (
          <circle cx={cx} cy={cy} r={4} fill={zoneOf(payload.value).color} stroke="var(--card)" strokeWidth={1.5} />
        )}
      />
    </ChartFrame>
  )
}
