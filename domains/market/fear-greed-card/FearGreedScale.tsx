import { FEAR_GREED_ZONES } from './fearGreedZones'

/** 0~100 눈금 막대: 5개 구간 색과 현재값 표시. 값과 등급은 옆 글자가 말하므로 보조 기술에는 숨긴다. */
export function FearGreedScale({ value }: { value: number }) {
  return (
    <div className="relative flex gap-0.5" aria-hidden="true">
      {FEAR_GREED_ZONES.map((z) => (
        <span key={z.label} className="h-1.5 rounded-full" style={{ flexGrow: z.max - z.min + 1, backgroundColor: z.color }} />
      ))}
      <span
        className="absolute top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-card"
        style={{ left: `${Math.min(Math.max(value, 0), 100)}%` }}
      />
    </div>
  )
}
