import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'
import type { FearGreedPoint, FearGreedSourceView } from '@domains/market/model/types'
import { Skeleton } from '@/components/ui/skeleton'
import { toKstDateString } from '@shared/lib/format/date'
import { chartLoader } from '@shared/ui/chart/chartLoader'
import { FearGreedScale } from './FearGreedScale'
import { deltas } from './fearGreedHistory'
import { zoneOf } from './fearGreedZones'

const FearGreedTrend = dynamic(chartLoader(() => import('./FearGreedTrend').then((m) => m.FearGreedTrend)), {
  ssr: false,
  loading: () => <Skeleton className="h-[100px] w-full" />,
})

interface Props {
  name: string
  current: FearGreedSourceView['current'] | undefined
  /** 추이 차트에 그릴 이력(고른 기간) */
  history: FearGreedPoint[]
  /** 증감 계산용 일별 이력 — 전체 기간의 추이는 주별로 축약돼 있어 따로 받는다 */
  dailyHistory: FearGreedPoint[]
  /** 여러 해에 걸친 추이 — 축에 연도를 적는다 */
  withYear: boolean
  /** 추이를 아직 못 받았거나 실패했을 때 차트 자리에 보일 것 */
  trendFallback: ReactNode
}

// 증감은 부호로만 전달한다 — 상승=빨강(--pos) 관례를 쓰면 구간색의 빨강(극공포)과 뜻이 충돌한다
function Delta({ label, value }: { label: string; value: number | null }) {
  if (value === null) return null
  return (
    <span>
      <span>{label}</span>{' '}
      <span className="font-semibold tabular-nums text-foreground">{value > 0 ? `+${value}` : value}</span>
    </span>
  )
}

/** 지수 하나 — 왼쪽에 현재값·등급·증감, 오른쪽에 추이. 데이터가 없으면 한 줄로 줄인다. */
export function FearGreedRow({ name, current, history, dailyHistory, withYear, trendFallback }: Props) {
  if (!current) {
    return (
      <div role="group" aria-label={name} className="flex items-baseline justify-between gap-3 py-3 text-sm last:pb-0">
        <span className="font-semibold">{name}</span>
        <span className="text-muted-foreground">표시할 데이터가 없습니다.</span>
      </div>
    )
  }

  const { day, week } = deltas(dailyHistory)
  const zone = zoneOf(current.value)

  return (
    <div role="group" aria-label={name} className="grid items-center gap-x-7 gap-y-3 py-3 last:pb-0 sm:grid-cols-[13rem_minmax(0,1fr)]">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold">{name}</span>
          {/* 두 지수는 수집 시각이 달라 기준일을 각각 적는다 */}
          <span className="text-xs text-muted-foreground">{toKstDateString(current.date).replace(/-/g, '.')} KST</span>
        </div>
        {/* 막대 구간색은 그대로 두고, 글자는 테마 전경색과 섞어 라이트·다크 모두 대비 4.5 이상을 확보한다 */}
        <p className="flex items-baseline gap-2" style={{ color: `color-mix(in oklab, ${zone.color} 55%, var(--foreground))` }}>
          <span className="text-3xl font-bold tabular-nums">{current.value}</span>
          <span className="text-sm font-semibold">{zone.label}</span>
        </p>
        <div className="mt-1 mb-2">
          <FearGreedScale value={current.value} />
        </div>
        <p className="flex gap-3 text-xs text-muted-foreground">
          <Delta label="전일" value={day} />
          <Delta label="전주" value={week} />
        </p>
      </div>
      {trendFallback ?? <FearGreedTrend history={history} title={`${name} 공포탐욕지수 추이`} withYear={withYear} />}
    </div>
  )
}
