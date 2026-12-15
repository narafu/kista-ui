'use client'

import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { BacktestDcaStats } from '@domains/strategy/backtest/model/types'
import { Surface } from '@shared/ui/Surface'

interface Props {
  dca: BacktestDcaStats
}

// DCA 결과 내역 — 건너뛴 회차의 사유별 건수와 규칙별 주문·체결 수. 둘 다 없으면 그리지 않는다
export function DcaBacktestBreakdown({ dca }: Props) {
  const { labelOf } = useMeta()
  if (dca.skips.length === 0 && dca.rules.length === 0) return null

  return (
    <Surface className="flex flex-col gap-4 text-sm">
      {dca.skips.length > 0 && (
        <div>
          <p className="mb-2 font-bold">건너뛴 회차</p>
          <ul className="flex flex-col gap-1.5">
            {dca.skips.map((s) => (
              <li key={s.reason} className="flex justify-between gap-3">
                <span>{labelOf('dcaSkipReasons', s.reason)}</span>
                <span className="tabular-nums">{s.count}회</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {dca.rules.length > 0 && (
        <div>
          <p className="mb-2 font-bold">규칙별 결과</p>
          <ul className="flex flex-col gap-1.5">
            {dca.rules.map((r) => (
              <li key={r.ruleNumber} className="flex justify-between gap-3">
                <span>규칙 {r.ruleNumber}</span>
                <span className="tabular-nums text-muted-foreground">
                  주문 {r.orderedCount} · 체결 {r.filledCount} · 건너뜀 {r.skippedCount}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Surface>
  )
}
