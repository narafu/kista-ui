'use client'

import { useState } from 'react'
import type { BenchmarkComparisonQuery, EtfBenchmarkSymbol, EtfRequestSymbol } from '@domains/stats/model/types'
import { CUSTOM_RANGE_LABEL } from '@domains/meta/model/rangeLabel'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { DEFAULT_HOUSING_REGION_CODE } from '@domains/stats/lib/housingRegionDefaults'
import type { PeriodQuery } from '@shared/lib/date-range'
import {
  BENCHMARK_PERIOD_CODES,
  fromMonthInput,
  subtractMonths,
  toMonthEnd,
  toMonthInput,
  type Period,
} from './benchmarkPeriods'

export type BenchmarkAsset = 'ETF' | 'HOUSING'

// 전략 드롭다운 하나로 고르는 비교 대상 — 전체 포트폴리오, 비교 없이 벤치마크 원본만, 개별 전략
export type StrategyPick = { kind: 'ALL' } | { kind: 'NONE' } | { kind: 'STRATEGY'; id: string }

// 직접 입력 기간 — ETF는 일 단위(YYYY-MM-DD), 아파트는 월 단위(YYYY-MM). 프리셋으로 바꿔도 값은 남겨 둔다
export interface CustomRange {
  from: string
  to: string
}

// 자산 탭마다 따로 기억하는 필터 — 탭을 오가도 각자 마지막 선택을 유지한다
export interface TabFilter {
  strategy: StrategyPick
  period: Period
  custom: CustomRange
}

export type BenchmarkSelection =
  | { type: 'HOUSING'; regionCode: string }
  | { type: 'ETF'; symbol: EtfBenchmarkSymbol }

interface RuntimeEtfConfig {
  symbols: EtfBenchmarkSymbol[]
  defaultSymbol: EtfBenchmarkSymbol
}

const ALL: StrategyPick = { kind: 'ALL' }

function initialTabs(defaultTo: string): Record<BenchmarkAsset, TabFilter> {
  return {
    ETF: { strategy: ALL, period: 'LAST_3_MONTHS', custom: { from: subtractMonths(defaultTo, 3), to: defaultTo } },
    HOUSING: {
      strategy: ALL,
      period: 'LAST_1_YEAR',
      custom: { from: toMonthInput(subtractMonths(defaultTo, 12)), to: toMonthInput(defaultTo) },
    },
  }
}

// 프리셋이면 range만, 직접 입력이면 from/to만 — 서버는 둘을 함께 받으면 400
export function resolvePeriod(asset: BenchmarkAsset, tab: TabFilter, defaultTo: string): PeriodQuery {
  if (tab.period !== 'CUSTOM') return { range: tab.period }
  const { from, to } = tab.custom
  if (asset === 'ETF') return { ...(from ? { from } : {}), to: to || defaultTo }
  return { ...(from ? { from: fromMonthInput(from) } : {}), to: to ? toMonthEnd(to, defaultTo) : defaultTo }
}

// 고른 전략이 목록에서 사라지면(삭제·재조회) 전체로 본다. 목록이 아직 확정되지 않았으면(undefined) 판단을 미룬다
export function effectiveStrategy(pick: StrategyPick, knownStrategyIds: readonly string[] | undefined): StrategyPick {
  return pick.kind === 'STRATEGY' && knownStrategyIds && !knownStrategyIds.includes(pick.id) ? ALL : pick
}

// 서버 계약 모양의 비교 요청 — '없음'은 요청하지 않으므로 포트폴리오와 같은 모양으로 둔다(쿼리는 비활성)
export function buildComparisonQuery(selection: BenchmarkSelection, strategy: StrategyPick, period: PeriodQuery): BenchmarkComparisonQuery {
  const scope = strategy.kind === 'STRATEGY'
    ? { scope: 'STRATEGY' as const, strategyId: strategy.id }
    : { scope: 'PORTFOLIO' as const }
  // 스펙 enum보다 앞선 심볼이 meta로 올 수 있어 요청 경계에서만 스펙 enum으로 좁힌다
  const target = selection.type === 'HOUSING'
    ? { benchmarkType: 'HOUSING' as const, regionCode: selection.regionCode }
    : { benchmarkType: 'ETF' as const, symbol: selection.symbol as EtfRequestSymbol }
  return { ...scope, ...target, ...period }
}

// 벤치마크 화면 필터 — 자산 탭, 탭별 전략·기간, 지역·심볼 선택과 그로부터 파생되는 요청 값을 모은다
export function useBenchmarkFilters(
  defaultTo: string,
  runtimeEtf: RuntimeEtfConfig,
  knownStrategyIds: readonly string[] | undefined,
) {
  const { labelOf } = useMeta()
  const [asset, setAsset] = useState<BenchmarkAsset>('ETF')
  const [tabs, setTabs] = useState(() => initialTabs(defaultTo))
  const [regionCode, setRegionCode] = useState<string>(DEFAULT_HOUSING_REGION_CODE)
  // 사용자가 고른 심볼이 런타임 허용 목록에 있을 때만 유지하고, 아니면(미선택 포함) 런타임 기본값을 따른다
  const [userEtfSymbol, setUserEtfSymbol] = useState<EtfBenchmarkSymbol | null>(null)
  const etfSymbol = userEtfSymbol !== null && runtimeEtf.symbols.includes(userEtfSymbol) ? userEtfSymbol : runtimeEtf.defaultSymbol

  const updateTab = (patch: Partial<TabFilter>) =>
    setTabs((current) => ({ ...current, [asset]: { ...current[asset], ...patch } }))
  const tab = tabs[asset]
  const strategy = effectiveStrategy(tab.strategy, knownStrategyIds)
  const selection: BenchmarkSelection = asset === 'ETF' ? { type: 'ETF', symbol: etfSymbol } : { type: 'HOUSING', regionCode }
  const periodQuery = resolvePeriod(asset, tab, defaultTo)
  const periodOptions = [
    ...BENCHMARK_PERIOD_CODES.map((code) => ({ value: code, label: labelOf('dateRangePresets', code) })),
    { value: 'CUSTOM' as const, label: CUSTOM_RANGE_LABEL },
  ]

  return {
    asset,
    setAsset,
    strategy,
    setStrategy: (next: StrategyPick) => updateTab({ strategy: next }),
    period: tab.period,
    setPeriod: (next: Period) => updateTab({ period: next }),
    custom: tab.custom,
    setCustom: (next: CustomRange) => updateTab({ custom: next }),
    periodOptions,
    regionCode,
    setRegionCode,
    etfSymbol,
    setEtfSymbol: setUserEtfSymbol,
    selection,
    periodQuery,
    comparisonQuery: buildComparisonQuery(selection, strategy, periodQuery),
  }
}

export type BenchmarkFilters = ReturnType<typeof useBenchmarkFilters>
