import { Surface } from '@shared/ui/Surface'
import type { Currency } from '@shared/lib/api-schema'
import { cn } from '@shared/lib/utils'
import { fmtSignedPercent, fmtSignedPercentPoint } from '@shared/lib/format/number'
import { pnlRatioTextClass } from '@shared/lib/format/pnl'
import type { BenchmarkSummary as BenchmarkSummaryData } from '@domains/stats/model/types'
import { TableHeadCell } from '@shared/ui/TableHeadCell'
import { TableDataCell } from '@shared/ui/TableDataCell'

interface Props {
  summary: BenchmarkSummaryData
  investmentLabel: string
  benchmarkLabel: string
  investmentCurrency: Currency
  benchmarkCurrency: Currency
}

// 누적 수익률은 위 카드가 보여주므로 표에는 넣지 않는다
const METRICS: {
  label: string
  investmentKey: keyof BenchmarkSummaryData
  benchmarkKey: keyof BenchmarkSummaryData
  /** 낙폭은 늘 0 이하라 손익색(파랑=하락)을 입히면 모든 값이 '나쁨'처럼 보인다 — 백테스트처럼 무채색으로 둔다 */
  neutral?: boolean
}[] = [
  {
    label: '연평균 수익률',
    investmentKey: 'investmentAnnualizedReturn',
    benchmarkKey: 'benchmarkAnnualizedReturn',
  },
  {
    label: '최대 낙폭',
    investmentKey: 'investmentMaxDrawdown',
    benchmarkKey: 'benchmarkMaxDrawdown',
    neutral: true,
  },
]

export function BenchmarkComparisonSummary({ summary, investmentLabel, investmentCurrency, benchmarkLabel, benchmarkCurrency }: Props) {
  // 양쪽 다 값이 없는 지표(1년 이하 비교의 연평균)는 행을 두지 않는다
  const metrics = METRICS.filter((metric) => summary[metric.investmentKey] != null || summary[metric.benchmarkKey] != null)
  const annualizedUnavailable = summary.investmentAnnualizedReturn == null && summary.benchmarkAnnualizedReturn == null

  return (
    <Surface size="flush" role="region" className="flex flex-col overflow-hidden text-sm" aria-label="초과 성과 요약">
      <div className="grid grid-cols-2 sm:grid-cols-3">
        <div className="col-span-2 border-b border-border p-4 sm:col-span-1 sm:border-b-0 sm:border-r sm:p-5">
          <p className="text-xs font-medium text-muted-foreground">초과 성과</p>
          <p className={cn(
            'mt-1 break-words text-3xl font-bold tabular-nums sm:text-4xl',
            summary.excessReturn != null && pnlRatioTextClass(summary.excessReturn),
          )}>
            {fmtSignedPercentPoint(summary.excessReturn)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">투자 누적 - 벤치마크 누적</p>
        </div>
        <div className="min-w-0 border-r border-border p-4 sm:p-5">
          <p className="text-xs font-medium text-muted-foreground">투자 누적 수익률</p>
          <p className={cn(
            'mt-1 break-words text-xl font-bold tabular-nums sm:text-2xl',
            summary.investmentCumulativeReturn != null && pnlRatioTextClass(summary.investmentCumulativeReturn),
          )}>
            {fmtSignedPercent(summary.investmentCumulativeReturn)}
          </p>
          <p className="mt-1 break-keep text-xs text-muted-foreground">
            {investmentLabel} · {investmentCurrency}
          </p>
        </div>
        <div className="min-w-0 p-4 sm:p-5">
          <p className="text-xs font-medium text-muted-foreground">벤치마크 누적 수익률</p>
          <p className={cn(
            'mt-1 break-words text-xl font-bold tabular-nums sm:text-2xl',
            summary.benchmarkCumulativeReturn != null && pnlRatioTextClass(summary.benchmarkCumulativeReturn),
          )}>
            {fmtSignedPercent(summary.benchmarkCumulativeReturn)}
          </p>
          <p className="mt-1 break-keep text-xs text-muted-foreground">
            {benchmarkLabel} · {benchmarkCurrency}
          </p>
        </div>
      </div>

      <div className="border-t border-border">
        <div className="px-3 pb-1 pt-4 sm:px-5">
          <h2 className="text-sm font-medium text-foreground">성과 지표</h2>
          {annualizedUnavailable ? (
            <p className="mt-1 text-xs text-muted-foreground">비교 기간이 1년(365일)을 넘지 않아 연평균 수익률은 표시하지 않습니다.</p>
          ) : null}
        </div>
        <table className="w-full table-fixed text-xs sm:text-sm" aria-label="성과 지표 비교">
          <thead className="bg-muted/50">
            <tr>
              <TableHeadCell className="w-[34%] px-2 sm:px-4">지표</TableHeadCell>
              <TableHeadCell className="w-[33%] px-2 sm:px-4">투자</TableHeadCell>
              <TableHeadCell className="w-[33%] px-2 sm:px-4">벤치마크</TableHeadCell>
            </tr>
          </thead>
          <tbody>
            {metrics.map((metric) => {
              const investmentValue = summary[metric.investmentKey]
              const benchmarkValue = summary[metric.benchmarkKey]
              return (
                <tr key={metric.label} className="border-t">
                  <th scope="row" className="px-2 py-3 text-center font-medium sm:px-4">
                    {metric.label}
                  </th>
                  <TableDataCell className={cn(
                    'px-2 tabular-nums sm:px-4',
                    !metric.neutral && investmentValue != null && pnlRatioTextClass(investmentValue, 2),
                  )}>
                    {fmtSignedPercent(investmentValue, 2)}
                  </TableDataCell>
                  <TableDataCell className={cn(
                    'px-2 tabular-nums sm:px-4',
                    !metric.neutral && benchmarkValue != null && pnlRatioTextClass(benchmarkValue, 2),
                  )}>
                    {fmtSignedPercent(benchmarkValue, 2)}
                  </TableDataCell>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Surface>
  )
}
