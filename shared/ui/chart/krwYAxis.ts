import type { YAxisProps } from 'recharts'
import { fmtKrwAxisTick, krwAxisScale } from '@shared/lib/format'

/**
 * ChartFrame의 yAxis에 넘기는 원화 축 — 그리는 계열의 값을 모두 준다.
 * snap125: 눈금 간격을 1·2·2.5·5 단위로 맞춘다(기본값은 8,500원 같은 간격을 골라 줄인 표기가 고르지 않다).
 * width auto: "207.5만"·"1.25억"처럼 길이가 달라지는 표기가 고정 폭에서 잘리지 않게 한다.
 */
export function krwYAxis(values: readonly number[]): Omit<YAxisProps, 'ref'> {
  return { tickFormatter: fmtKrwAxisTick, width: 'auto', niceTicks: 'snap125', ...krwAxisScale(values) }
}
