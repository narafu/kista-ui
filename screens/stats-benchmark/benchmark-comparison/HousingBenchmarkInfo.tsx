import type { EtfBenchmarkSymbol } from '@domains/stats/model/types'
import { fmtDate } from '@shared/lib/format'
import { ETF_BENCHMARK_CURRENCY_NOTICE_FALLBACK, getEtfBenchmarkContent } from './housingBenchmarkContent'

interface Props {
  symbol: EtfBenchmarkSymbol
  notice?: string           // 비교 응답의 통화·데이터 기준 안내 — 없으면('없음' 선택·응답 전) 클라이언트 기본 문구
  sourceUpdatedDate?: string
}

export function HousingBenchmarkInfo({ symbol, notice, sourceUpdatedDate }: Props) {
  const etfContent = getEtfBenchmarkContent(symbol)

  return (
    <section aria-labelledby="housing-benchmark-info-title" className="border-t border-border pt-5 text-sm">
      <h2 id="housing-benchmark-info-title" className="font-medium text-foreground">{etfContent.label} 안내</h2>
      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(16rem,1fr)]">
        <div>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">위험 구분</dt>
              <dd className="mt-1 font-medium">{etfContent.riskChipLabel}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted-foreground">설명</dt>
              <dd className="mt-1 leading-5">{etfContent.description}</dd>
            </div>
            {etfContent.riskNotice ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">유의 사항</dt>
                <dd className="mt-1 leading-5">{etfContent.riskNotice}</dd>
              </div>
            ) : null}
          </dl>
        </div>

        <div className="border-t border-border pt-4 text-xs leading-5 text-muted-foreground lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <p className="font-medium text-foreground">통화 및 데이터 기준</p>
          <p className="mt-2 text-foreground">{notice ?? ETF_BENCHMARK_CURRENCY_NOTICE_FALLBACK}</p>
          <p className="mt-1">
            데이터 출처: Alpaca Market Data (일별 종가)
            {sourceUpdatedDate ? <> · 업데이트 <time dateTime={sourceUpdatedDate}>{fmtDate(sourceUpdatedDate)}</time></> : null}
          </p>
        </div>
      </div>
    </section>
  )
}
