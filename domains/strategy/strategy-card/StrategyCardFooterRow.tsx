import type { ReactNode } from 'react'

// PC 카드 하단 정보 행 — 4개 유형(사이클·VR·DCA)이 같은 골격을 써서 카드 높이를 맞춘다
export function StrategyCardFooterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between pl-5 pr-4 py-2 border-t border-border">
      <span className="text-sm text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}
