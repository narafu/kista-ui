import { chartLoader } from './chartLoader'

/** `dynamic()`에 넘기는 자산 추이 차트 로더 — recharts를 화면의 첫 코드에서 뺀다. */
export const loadEquityLineChart = chartLoader(() => import('./EquityLineChart').then((m) => m.EquityLineChart))
