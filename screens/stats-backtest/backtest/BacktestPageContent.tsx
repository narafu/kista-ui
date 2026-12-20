'use client'

import { useEffect, useRef } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { BacktestForm } from '@domains/strategy/run-backtest/BacktestForm'
import { useBacktestForm } from '@domains/strategy/run-backtest/model/useBacktestForm'
import { fmtCompactUsd, fmtUsd } from '@shared/lib/format'
import { BELOW_LG_QUERY } from '@shared/lib/breakpoints'
import { Surface } from '@shared/ui/Surface'
import { EquityLineChart } from '@shared/ui/chart/EquityLineChart'
import { BacktestSummaryCards } from './BacktestSummaryCards'
import { DcaBacktestSummaryCards } from './DcaBacktestSummaryCards'
import { DcaBacktestBreakdown } from './DcaBacktestBreakdown'

export function BacktestPageContent() {
  const backtest = useBacktestForm()
  const result = backtest.result
  const resultRef = useRef<HTMLDivElement>(null)

  // 모바일(1열)은 결과가 폼 아래에 생겨 눈에 띄지 않으므로 실행을 시작하면 결과 영역으로 내려준다
  useEffect(() => {
    if (!backtest.form.isPending || !window.matchMedia(BELOW_LG_QUERY).matches) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    resultRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }, [backtest.form.isPending])

  return (
    // PC에선 입력 폼(좌)과 결과(우)를 나란히 둬 폼이 화면 전체 너비로 늘어나지 않게 한다
    // 모바일 1열도 grid-cols-1(minmax(0,1fr))로 정한다 — 열을 안 주면 암묵 열이 auto라 줄바꿈 안 되는 내용이 열을 화면보다 넓힌다
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[26rem_minmax(0,1fr)] lg:items-start">
      <BacktestForm backtest={backtest} />
      {backtest.form.isPending ? (
        <div ref={resultRef} role="status" aria-label="백테스트 실행 중" className="flex min-w-0 scroll-mt-20 flex-col gap-5">
          <BacktestSummaryCards />
          <Skeleton className="h-[290px] w-full rounded-xl sm:h-[340px]" />
        </div>
      ) : result ? (
        <div ref={resultRef} className="flex min-w-0 scroll-mt-20 flex-col gap-5">
          {backtest.isResultStale && (
            <p role="status" className="text-sm text-muted-foreground">
              입력값이 바뀌었습니다. 아래 결과는 이전 입력 기준이며, 다시 실행하면 갱신됩니다.
            </p>
          )}
          {result.dca ? (
            <DcaBacktestSummaryCards summary={result.summary} dca={result.dca} />
          ) : (
            <BacktestSummaryCards
              summary={result.summary}
              excludesRecurringFlows={backtest.resultParams?.type === 'VR' && !!backtest.resultParams.vrRecurringAmount}
            />
          )}
          <Surface>
            <EquityLineChart
              title="백테스트 자산 추이"
              rows={result.points.map((p) => ({ date: p.date, asset: p.totalAsset, principal: p.principal }))}
              assetLabel="총자산"
              principalLabel="투입 원금"
              valueFormatter={(v) => `$${fmtUsd(v)}`}
              // "$12.3K" 같은 축약 금액은 모바일 12px 글자에서 약 40px + 눈금 여백 8px
              yAxisWidth={52}
              yAxisTickFormatter={fmtCompactUsd}
              markerDates={result.cycleStartDates}
              markerLabel="사이클 시작"
            />
          </Surface>
          {result.dca && (
            <DcaBacktestBreakdown dca={result.dca} rules={backtest.resultParams?.type === 'DCA' ? backtest.resultParams.rules : undefined} />
          )}
          <BacktestWarnings warnings={result.warnings} />
        </div>
      ) : (
        <div className="hidden min-h-[24rem] items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground lg:flex">
          조건을 입력하고 실행하면 결과가 여기에 표시됩니다.
        </div>
      )}
    </div>
  )
}

interface BacktestWarningsProps {
  warnings: string[]
}

function BacktestWarnings({ warnings }: BacktestWarningsProps) {
  if (warnings.length === 0) return null

  return (
    <div className="flex flex-col gap-2 rounded-sm border border-warn bg-warn-bg p-4">
      <p className="text-sm font-bold text-warn">해석 시 유의사항</p>
      <ul className="flex flex-col gap-1.5 text-sm text-warn">
        {warnings.map((warning, index) => (
          // 중복 가능한 정적 경고 문구 목록(재정렬 없음)
          <li key={index}>· {warning}</li>
        ))}
      </ul>
    </div>
  )
}
