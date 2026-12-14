// 시장 차트 표시 기간 — 단위 없는 캔들 개수(400·200·120·50) 대신 기간으로 고른다. 값은 그 기간의 대략적인 거래일 수다.
// 서버가 600봉까지만 주고(MA200 선행 구간 199봉 포함) 최대 400봉까지 보이므로 1년(252봉)이 최대다.
export const MARKET_CHART_RANGES = [
  { value: 21, label: '1개월' },
  { value: 63, label: '3개월' },
  { value: 126, label: '6개월' },
  { value: 252, label: '1년' },
] as const

export type MarketChartRange = (typeof MARKET_CHART_RANGES)[number]['value']

export const DEFAULT_MARKET_CHART_RANGE: MarketChartRange = 63
