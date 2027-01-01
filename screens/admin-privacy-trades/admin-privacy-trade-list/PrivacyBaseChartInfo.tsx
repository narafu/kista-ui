'use client'

import { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { fmtSignedUsd, fmtUsd, roundMoney } from '@shared/lib/format/money'
import { fmtSignedPercent, fmtPercent } from '@shared/lib/format/number'
import { pnlTextClass } from '@shared/lib/format/pnl'
import { cn } from '@shared/lib/utils'
import { CASH_THRESHOLD, SWATCH, Swatch, avgGapLevel } from './privacyChartParts'
import type { PrivacyChartRow } from './model/privacyChartSeries'

// P 매매표 차트의 가리킨 날짜 정보 — PC 툴팁·하단 정보 줄(모바일·PC)과 그 날짜를 나르는 작은 스토어

function fmtPrices(prices: number[]) {
  return prices.length > 0 ? prices.map((p) => fmtUsd(p)).join(' · ') : '-'
}

// 평단가 + 종가 기준 평가 손익률. 예: 137.00(-19.3%)
export function fmtAvgPrice(avgPrice: number | null, close: number | null | undefined) {
  if (avgPrice == null) return '-'
  return close == null || avgPrice <= 0 ? fmtUsd(avgPrice) : `${fmtUsd(avgPrice)}(${fmtSignedPercent((close - avgPrice) / avgPrice)})`
}

// 괴리 강조가 켜졌을 때 평단가 값 글자색 — 차트 선과 같은 단계 색을 쓴다
function avgGapTextClass(row: PrivacyChartRow, showAvgGap: boolean) {
  if (!showAvgGap) return undefined
  const level = avgGapLevel(row.close, row.avgPrice)
  return level === 2 ? 'font-semibold text-avg-gap-2' : level === 1 ? 'text-avg-gap-1' : undefined
}

// 현금비중 + 추정 현금. 예: 21%(2,519.69)
export function fmtCash(row: PrivacyChartRow) {
  if (row.cashRatio == null) return '-'
  return row.cash == null ? fmtPercent(row.cashRatio) : `${fmtPercent(row.cashRatio)}(${fmtUsd(row.cash)})`
}

// 기간 표기 — 2026/09/15~2026/10/15
export function fmtPeriod(from: string, to: string) {
  return `${from.replaceAll('-', '/')}~${to.replaceAll('-', '/')}`
}

function TooltipRow({ label, value, swatch, className }: { label: string; value: string; swatch: string; className?: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <Swatch className={swatch} />
        {label}
      </span>
      <span className={cn('font-medium tabular-nums', className)}>{value}</span>
    </div>
  )
}

function pnlSwatch(value: number) {
  return value > 0 ? SWATCH.profit : value < 0 ? SWATCH.loss : SWATCH.flat
}

// 툴팁 묶음은 위에서 아래로 차트 패널 순서(가격 → 현금비중 → 누적 실현손익)와 같게 둔다
function TooltipSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-0.5 border-t border-border pt-1.5">
      <div className="text-[11px] text-muted-foreground">{title}</div>
      {children}
    </div>
  )
}

// PC 하단 정보 줄과 차트 툴팁이 같은 내용을 쓴다 — 묶음은 차트 패널 순서(가격 → 현금비중 → 누적 실현손익)
function InfoSections({ row, ticker, showAvgGap }: { row: PrivacyChartRow; ticker: string; showAvgGap: boolean }) {
  const cashLow = row.cashRatio != null && row.cashRatio < CASH_THRESHOLD
  return (
    <>
      <TooltipSection title={`${ticker} 가격`}>
        <TooltipRow label="종가" value={row.close == null ? '-' : fmtUsd(row.close)} swatch={SWATCH.close} />
        <TooltipRow label="평단가" value={fmtAvgPrice(row.avgPrice, row.close)} swatch={SWATCH.avgPrice} className={avgGapTextClass(row, showAvgGap)} />
        <TooltipRow label="매수" value={fmtPrices(row.buys)} swatch={SWATCH.buy} className="text-pos" />
        <TooltipRow label="매도" value={fmtPrices(row.sells)} swatch={SWATCH.sell} className="text-neg" />
      </TooltipSection>
      <TooltipSection title="현금비중">
        <TooltipRow
          label="현금비중"
          value={fmtCash(row)}
          swatch={cashLow ? SWATCH.cashLow : SWATCH.cash}
          className={cashLow ? 'text-warn' : undefined}
        />
      </TooltipSection>
      <TooltipSection title="누적 실현손익">
        <TooltipRow label="사이클 시작금액" value={fmtUsd(row.cycleStart)} swatch={SWATCH.flat} />
        <TooltipRow label="확정 손익" value={fmtSignedUsd(row.confirmedPnl)} swatch={pnlSwatch(row.confirmedPnl)} className={pnlTextClass(roundMoney(row.confirmedPnl, 'USD'))} />
        <TooltipRow label="진행 사이클 손익" value={fmtSignedUsd(row.realizedPnl)} swatch={pnlSwatch(row.realizedPnl)} className={pnlTextClass(roundMoney(row.realizedPnl, 'USD'))} />
        {row.yearlyReset && (
          <TooltipRow
            label="연초 재설정(추정)"
            value={row.resetEstimatedPnl == null ? '추정 불가' : fmtSignedUsd(row.resetEstimatedPnl)}
            swatch={pnlSwatch(row.resetEstimatedPnl ?? 0)}
            className={row.resetEstimatedPnl == null ? 'text-warn' : pnlTextClass(roundMoney(row.resetEstimatedPnl, 'USD'))}
          />
        )}
        <TooltipRow label="누적 실현손익" value={fmtSignedUsd(row.cumulativePnl)} swatch={SWATCH.cumulative} className={cn('font-semibold', pnlTextClass(roundMoney(row.cumulativePnl, 'USD')))} />
      </TooltipSection>
    </>
  )
}

// PC 하단 정보 줄 — 모바일 정보 줄처럼 항상 차트 아래에 붙어 가리킨 날(없으면 최신)의 지표를 가로 3묶음으로 보여준다.
// 세 패널이 같은 syncId라 어느 패널을 가리켜도 같은 날짜로 바뀐다
function PcInfoBar({ row, ticker, showAvgGap }: { row: PrivacyChartRow; ticker: string; showAvgGap: boolean }) {
  return (
    <div className="sticky bottom-0 z-10 hidden grid-cols-3 gap-x-6 gap-y-1.5 border-t border-border bg-card/95 px-3 py-2 text-xs backdrop-blur lg:grid">
      <div className="col-span-3 font-semibold">{row.date}</div>
      <InfoSections row={row} ticker={ticker} showAvgGap={showAvgGap} />
    </div>
  )
}

// PC 차트 툴팁 — 그래프를 가려 토글로 켰을 때만 하단 정보 줄에 더해 가격 패널 위에 띄운다.
// payload는 값이 null인 계열을 걸러내 종가·평단가·주문이 모두 없는 날엔 비므로, 행은 label(날짜)로 찾는다
export function ChartTooltip({ row, ticker, showAvgGap }: { row: PrivacyChartRow | undefined; ticker: string; showAvgGap: boolean }) {
  if (!row) return null
  return (
    <div className="min-w-52 max-w-[calc(100vw-2rem)] space-y-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs shadow-md">
      <div className="font-semibold">{row.date}</div>
      <InfoSections row={row} ticker={ticker} showAvgGap={showAvgGap} />
    </div>
  )
}

// 모바일 전용 고정 정보 줄 — 떠다니는 툴팁은 가격 패널 안에만 떠서, 가격 패널이 화면 위로 스크롤된 상태에서
// 아래 패널을 누르면 헤더에 가린다. 좁은 화면에서는 툴팁 대신 화면 하단에 붙는 이 줄에 그날 값을 보여준다
function MobileInfoBar({ row, showAvgGap }: { row: PrivacyChartRow; showAvgGap: boolean }) {
  const cashLow = row.cashRatio != null && row.cashRatio < CASH_THRESHOLD
  return (
    <div className="sticky bottom-0 z-10 -mx-2 border-t border-border bg-card/95 px-3 py-2 text-xs backdrop-blur lg:hidden">
      <div className="mb-1 font-semibold">{row.date}</div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 tabular-nums">
        {/* 평단가에 손익률이 붙어 반칸 폭이면 잘려, 종가와 함께 내용 폭대로 양끝 정렬한다 */}
        <div className="col-span-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
          <InfoItem swatch={SWATCH.close} label="종가" value={row.close == null ? '-' : fmtUsd(row.close)} inline />
          <InfoItem swatch={SWATCH.avgPrice} label="평단가" value={fmtAvgPrice(row.avgPrice, row.close)} className={avgGapTextClass(row, showAvgGap)} inline />
        </div>
        <InfoItem swatch={SWATCH.buy} label="매수" value={fmtPrices(row.buys)} className="text-pos" wide />
        <InfoItem swatch={SWATCH.sell} label="매도" value={fmtPrices(row.sells)} className="text-neg" wide />
        {/* 현금비중·누적 실현손익은 비중/손익 요약끼리 한 줄로 묶는다 — 반칸 폭에 넣으면 긴 값이 잘려 내용 폭대로 양끝 정렬 */}
        <div className="col-span-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
          <InfoItem
            swatch={cashLow ? SWATCH.cashLow : SWATCH.cash}
            label="현금비중"
            value={fmtCash(row)}
            className={cashLow ? 'text-warn' : undefined}
            inline
          />
          <InfoItem swatch={SWATCH.cumulative} label="누적 실현손익" value={fmtSignedUsd(row.cumulativePnl)} className={cn('font-semibold', pnlTextClass(roundMoney(row.cumulativePnl, 'USD')))} inline />
        </div>
      </div>
    </div>
  )
}

function InfoItem({ swatch, label, value, className, wide, inline }: { swatch: string; label: string; value: string; className?: string; wide?: boolean; inline?: boolean }) {
  return (
    <div className={cn('flex min-w-0 items-center gap-1.5', wide && 'col-span-2', inline && 'shrink-0')}>
      <Swatch className={swatch} />
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className={cn('font-medium', inline ? 'ml-1' : 'ml-auto truncate', className)}>{value}</span>
    </div>
  )
}

// 가리킨 날짜는 하단 정보 줄만 구독하는 작은 스토어에 둔다 — Inner 상태로 두면 호버로 날짜가 바뀔 때마다
// 세 차트 전체가 다시 그려져 PC에서 마우스를 움직이면 버벅인다
export function createActiveDateStore() {
  let value: string | null = null
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set: (next: string) => {
      if (next === value) return
      value = next
      listeners.forEach((listener) => listener())
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
type ActiveDateStore = ReturnType<typeof createActiveDateStore>

export function ActiveInfoBars({ store, rowByDate, last, ticker, showAvgGap }: { store: ActiveDateStore; rowByDate: Map<string, PrivacyChartRow>; last: PrivacyChartRow; ticker: string; showAvgGap: boolean }) {
  const activeDate = useSyncExternalStore(store.subscribe, store.get, store.get)
  const row = (activeDate ? rowByDate.get(activeDate) : undefined) ?? last
  return (
    <>
      <MobileInfoBar row={row} showAvgGap={showAvgGap} />
      <PcInfoBar row={row} ticker={ticker} showAvgGap={showAvgGap} />
    </>
  )
}
