/** 전체 기간 — 서버가 KST 주별 마지막 값으로 축약한다. 나머지는 일별 값이다 */
export const FEAR_GREED_ALL_DAYS = 0

// 시장 차트 기간 토글(MARKET_CHART_RANGES)과 같은 말·순서(짧은 기간 → 전체). 일별은 달력 단위(한 달·분기·반년·1년)로 고른다
export const FEAR_GREED_RANGES = [
  { value: 30, label: '1개월' },
  { value: 90, label: '3개월' },
  { value: 180, label: '6개월' },
  { value: 365, label: '1년' },
  { value: FEAR_GREED_ALL_DAYS, label: '전체' },
] as const

export type FearGreedDays = (typeof FEAR_GREED_RANGES)[number]['value']

export type FearGreedRangeOption = { value: number; label: string }
