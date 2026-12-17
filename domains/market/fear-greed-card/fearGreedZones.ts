// value(0~100) → 구간 라벨·색상. 게이지 색상/현재값 라벨의 SSOT.
// 색은 globals.css 토큰 — 라이트·다크 값이 달라 SVG fill·stop에 var()로 넘긴다
interface FearGreedZone {
  min: number
  max: number
  label: string
  color: string
}

export const FEAR_GREED_ZONES: FearGreedZone[] = [
  { min: 0, max: 24, label: '극공포', color: 'var(--fear-greed-1)' },
  { min: 25, max: 44, label: '공포', color: 'var(--fear-greed-2)' },
  { min: 45, max: 55, label: '중립', color: 'var(--fear-greed-3)' },
  { min: 56, max: 75, label: '탐욕', color: 'var(--fear-greed-4)' },
  { min: 76, max: 100, label: '극탐욕', color: 'var(--fear-greed-5)' },
]

export function zoneOf(value: number): FearGreedZone {
  return FEAR_GREED_ZONES.find((z) => value >= z.min && value <= z.max) ?? FEAR_GREED_ZONES[2]
}
