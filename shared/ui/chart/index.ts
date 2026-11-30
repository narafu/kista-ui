// recharts를 import하는 곳은 이 폴더뿐이다(틀에 담기지 않는 3패널·게이지 차트 제외).
// 차트 화면만 import한다 — 이 index를 불러오면 recharts가 그 청크에 실린다(차트는 `dynamic()` 안쪽 파일에서).
export { ChartFrame } from './ChartFrame'
export { EquityLineChart } from './EquityLineChart'
export { AXIS_TICK, CHART_INITIAL_DIMENSION, TOOLTIP_CONTENT_STYLE } from './styles'
export { Area, Bar, Line } from 'recharts'
export type { TooltipContentProps } from 'recharts'
export type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent'
