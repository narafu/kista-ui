import type { Schema } from '@shared/lib/api-schema'
import { fmtQuantity } from '@shared/lib/format'

export type StockSplit = Schema<'AdminStockSplitResponse'>
export type SplitApplication = Schema<'AdminSplitApplicationResponse'>

export interface SplitValues {
  holdings: number | null
  avgPrice: number | null
  closingPrice: number | null
}

/** "1 → 2". 비율을 아직 모르면 null */
export function splitRatioText({ fromQuantity, toQuantity }: StockSplit): string | null {
  return fromQuantity == null || toQuantity == null ? null : `${fmtQuantity(fromQuantity)} → ${fmtQuantity(toQuantity)}`
}

/** 반영했거나 해제한 분할은 서버가 확정·해제를 거절한다 */
export function isSplitEditable(split: StockSplit): boolean {
  return split.status === 'DETECTED' && split.appliedCount === 0
}

/** 사유가 필수인가 — 서버가 요구하거나, 계산값이 없거나, 하나라도 계산값과 다르면 필수다(서버 규칙과 같다) */
export function needsReason({ computed, reasonRequiredMessage }: SplitApplication, values: SplitValues): boolean {
  if (reasonRequiredMessage || !computed) return true
  return values.holdings !== computed.holdings
    || values.avgPrice !== (computed.avgPrice ?? null)
    || values.closingPrice !== (computed.closingPrice ?? null)
}
