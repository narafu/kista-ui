import type { MetaBundle } from '@domains/meta/model/types'
import type { DcaCashFlowMode } from '@domains/strategy/backtest/model/types'
import type { VrRecurringMode } from '@domains/strategy/model/vrRamp'
import type { BacktestFormValues } from './backtestFormSchema'

// 운영 전략 등록과 같은 범위로 백테스트한다 — 선택지·기본값과 VR 램프 기본값표는 meta가 SSOT.
// 사용자가 고르지 않은 값(null)은 읽는 시점에 meta 기본값으로 파생한다(서버 상태를 폼 값에 미러링 금지)
export function resolveBacktestOptions(meta: MetaBundle, values: BacktestFormValues) {
  const typeMeta = meta.strategyTypes.find((t) => t.code === values.type)
  const settings = typeMeta?.fields
  const availableTickers = typeMeta?.availableTickers ?? []
  const divisionCountOptions = settings?.divisionCount?.allowedValues ?? typeMeta?.divisionCounts ?? []
  const vrRecurringMode: VrRecurringMode = values.vrRecurringMode ?? settings?.recurringMode?.defaultValue ?? 'HOLD'
  return {
    settings,
    availableTickers,
    ticker: values.ticker ?? settings?.ticker?.defaultValue ?? availableTickers[0] ?? '',
    divisionCountOptions,
    divisionCount: values.divisionCount ?? settings?.divisionCount?.defaultValue ?? divisionCountOptions[0] ?? null,
    vrBandWidth: values.vrBandWidth ?? settings?.bandWidth?.defaultValue ?? null,
    vrIntervalWeeks: values.vrIntervalWeeks ?? settings?.intervalWeeks?.defaultValue ?? null,
    vrRecurringMode,
    rampDefaults: typeMeta?.vrRampDefaults?.[vrRecurringMode] ?? null,
    // 고르지 않았으면 서버가 cashFlowMode 생략 시 쓰는 기본값(meta)
    dcaCashFlowMode: (values.dcaCashFlowMode ?? meta.dcaCashFlowModeDefault) as DcaCashFlowMode,
  }
}

export type BacktestOptions = ReturnType<typeof resolveBacktestOptions>
