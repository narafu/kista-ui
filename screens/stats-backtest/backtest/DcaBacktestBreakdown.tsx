'use client'

import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { BacktestDcaStats, DcaBacktestParams } from '@domains/strategy/backtest/model/types'
import { formatDcaRuleWhen, formatDcaSizing } from '@domains/strategy/model/dcaFormat'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'

interface Props {
  dca: BacktestDcaStats
  /** 결과를 만든 실행 입력의 규칙 — 서버 ruleNumber(요청 순번, 1부터) 자리의 규칙을 요약해 함께 보인다 */
  rules?: DcaBacktestParams['rules']
}

// DCA 결과 내역 — 건너뛴 회차의 사유별 건수와 규칙별 주문·체결 수. 둘 다 없으면 그리지 않는다
export function DcaBacktestBreakdown({ dca, rules }: Props) {
  const { labelOf } = useMeta()
  if (dca.skips.length === 0 && dca.rules.length === 0) return null

  return (
    <Surface className="flex flex-col gap-4 text-sm">
      {dca.skips.length > 0 && (
        <div>
          <SectionTitle className="mb-2">건너뛴 회차</SectionTitle>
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
          <SectionTitle className="mb-2">규칙별 결과</SectionTitle>
          <ul className="flex flex-col gap-1.5">
            {dca.rules.map((r) => {
              const rule = rules?.[r.ruleNumber - 1]
              return (
                <li key={r.ruleNumber} className="flex justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block">규칙 {r.ruleNumber}</span>
                    {/* 규칙 목록(DcaRuleList)과 같은 요약 문구 — 방향 · 주기 · 주문방식 · 금액 */}
                    {rule && (
                      <span className="block text-xs text-muted-foreground">
                        {[labelOf('orderDirections', rule.direction), formatDcaRuleWhen(rule, labelOf), formatDcaSizing(rule.sizing)].join(' · ')}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    주문 {r.orderedCount} · 체결 {r.filledCount} · 건너뜀 {r.skippedCount}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Surface>
  )
}
