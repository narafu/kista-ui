'use client'

import { useState, type ReactNode } from 'react'
import type { EtfBenchmarkSymbol, HousingBenchmarkRegion } from '@domains/stats/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toSelectValue } from '@shared/lib/utils'
import { YearMonthSelect } from '@shared/ui/YearMonthSelect'
import { customRangeError, toMonthInput } from './model/benchmarkPeriods'
import type { CustomRange, StrategyPick } from './model/useBenchmarkFilters'
import type { StrategyChoices } from './model/useBenchmarkStrategyOptions'

export interface EtfOption {
  symbol: EtfBenchmarkSymbol
  label: string
}

// 목록이 비었을 때 안내용 비활성 항목 — disabled라 선택 불가이고 핸들러에서도 한 번 더 걸러낸다
const EMPTY_ITEM = '__empty'

type QueryStatus = { isLoading: boolean; isError: boolean }

function emptyListLabel(status: QueryStatus, loading: string, error: string, empty: string) {
  return status.isLoading ? loading : status.isError ? error : empty
}

// 드롭다운 값은 문자열이라 'ALL'·'NONE'·전략 id로 옮긴다(전략 id는 UUID라 두 예약어와 겹치지 않는다)
function toStrategyValue(pick: StrategyPick) {
  return pick.kind === 'STRATEGY' ? pick.id : pick.kind
}

function fromStrategyValue(value: string): StrategyPick {
  return value === 'ALL' || value === 'NONE' ? { kind: value } : { kind: 'STRATEGY', id: value }
}

export function StrategySelect({ choices, value, onChange }: {
  choices: StrategyChoices
  value: StrategyPick
  onChange: (pick: StrategyPick) => void
}) {
  const { labelOf } = useMeta()
  const { strategies, accountsById, status } = choices
  const strategyItems = strategies.map((strategy) => {
    const nickname = accountsById.get(strategy.accountId)?.nickname
    return { value: strategy.id, label: `${nickname ? `[${nickname}] ` : ''}${labelOf('strategyTypes', strategy.type)} · ${strategy.ticker}` }
  })
  const items = [{ value: 'ALL', label: '전체' }, { value: 'NONE', label: '없음 (벤치마크만 보기)' }, ...strategyItems]
  const emptyLabel = emptyListLabel(status, '전략 목록 불러오는 중', '전략 목록 조회 실패', '등록된 전략이 없습니다')
  return (
    <div className="grid grid-cols-1 gap-1">
      <Label htmlFor="benchmark-strategy-select" className="text-xs font-medium text-muted-foreground">전략</Label>
      <Select items={items} value={toSelectValue(items, toStrategyValue(value))} onValueChange={(next) => { if (next && next !== EMPTY_ITEM) onChange(fromStrategyValue(next)) }}>
        <SelectTrigger id="benchmark-strategy-select" aria-label="전략" className="h-10 w-full">
          <SelectValue placeholder={strategies.length === 0 ? emptyLabel : '전체'} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">전체</SelectItem>
          <SelectItem value="NONE">없음 (벤치마크만 보기)</SelectItem>
          {strategies.length === 0 ? <SelectItem value={EMPTY_ITEM} disabled>{emptyLabel}</SelectItem> : null}
          {strategyItems.map((item) => (
            <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function AssetSelectField({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1">
      <Label htmlFor="benchmark-asset-select" className="text-xs font-medium text-muted-foreground">벤치마크 자산</Label>
      {children}
    </div>
  )
}

function EtfSelect({ options, value, onChange }: {
  options: EtfOption[]
  value: EtfBenchmarkSymbol
  onChange: (symbol: EtfBenchmarkSymbol) => void
}) {
  const items = options.map((item) => ({ value: item.symbol, label: item.label }))
  return (
    <AssetSelectField>
      <Select items={items} value={toSelectValue(items, value)} onValueChange={(next) => { if (next) onChange(next) }}>
        <SelectTrigger id="benchmark-asset-select" aria-label="벤치마크 자산" className="h-10 w-full">
          <SelectValue placeholder="자산 선택" />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </AssetSelectField>
  )
}

function RegionSelect({ choices, value, onChange }: {
  choices: { regions: HousingBenchmarkRegion[]; status: QueryStatus }
  value: string
  onChange: (regionCode: string) => void
}) {
  // code는 생성 타입상 optional — 코드 없는 지역은 선택지에서 뺀다
  const items = choices.regions.flatMap((region) => (region.code ? [{ value: region.code, label: region.name ?? region.code }] : []))
  return (
    <AssetSelectField>
      <Select items={items} value={toSelectValue(items, value)} onValueChange={(next) => { if (next) onChange(next) }} disabled={items.length === 0}>
        <SelectTrigger id="benchmark-asset-select" aria-label="벤치마크 자산" className="h-10 w-full">
          <SelectValue placeholder={emptyListLabel(choices.status, '지역 목록 불러오는 중', '지역 목록 조회 실패', '선택할 지역이 없습니다')} />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </AssetSelectField>
  )
}

// 벤치마크 자산 선택 — ETF는 심볼, 아파트는 지역(같은 라벨·같은 자리)
export const BenchmarkAssetSelect = { Etf: EtfSelect, Region: RegionSelect }

interface CustomRangeProps {
  range: CustomRange
  onChange: (range: CustomRange) => void
  defaultTo: string
}

// 입력 중인 값은 여기서만 들고, 조회에 쓸 수 있는 기간이 됐을 때만 위로 알린다 — 그동안 결과는 마지막으로 적용한 기간 그대로다
export function CustomDateRange({ range, onChange, defaultTo }: CustomRangeProps) {
  const [draft, setDraft] = useState(range)
  const error = customRangeError(draft, defaultTo)
  const invalidProps = error ? { 'aria-invalid': true, 'aria-describedby': 'benchmark-custom-range-error' } : {}

  function change(next: CustomRange) {
    setDraft(next)
    if (customRangeError(next, defaultTo) === null) onChange(next)
  }

  return (
    <>
      {/* iOS 사파리의 date 입력은 고유 최소 폭이 있어 좁은 화면에서 둘을 한 줄에 두면 서로 겹친다 — 모바일은 세로로 쌓는다 */}
      <div className="mt-2 grid grid-cols-1 gap-2 sm:flex sm:items-center">
        <Input
          type="date"
          aria-label="시작일"
          value={draft.from}
          max={draft.to}
          {...invalidProps}
          onChange={(event) => change({ ...draft, from: event.target.value })}
          className="h-10"
        />
        <span aria-hidden className="hidden shrink-0 text-xs text-muted-foreground sm:inline">~</span>
        <Input
          type="date"
          aria-label="종료일"
          value={draft.to}
          min={draft.from}
          max={defaultTo}
          {...invalidProps}
          onChange={(event) => change({ ...draft, to: event.target.value })}
          className="h-10"
        />
      </div>
      {error ? <p id="benchmark-custom-range-error" role="alert" className="mt-2 text-sm text-destructive">{error}</p> : null}
    </>
  )
}

export function CustomMonthRange({ range, onChange, defaultTo }: CustomRangeProps) {
  const maxMonth = toMonthInput(defaultTo)
  // 네이티브 <input type="month">은 데스크탑 사파리가 피커를 지원하지 않아 YearMonthSelect로 대체한다.
  // 월 단위 min/max 교차 제약은 컴포넌트가 연 단위만 지원하므로 onValueChange에서 clamp한다.
  return (
    <div className="mt-2 flex items-center gap-2">
      <YearMonthSelect
        label="시작월"
        value={range.from}
        today={defaultTo}
        maxYear={Number(range.to.slice(0, 4))}
        onValueChange={(month) => onChange({ ...range, from: month > range.to ? range.to : month })}
        className="h-10 w-full"
      />
      <span className="shrink-0 text-xs text-muted-foreground">~</span>
      <YearMonthSelect
        label="종료월"
        value={range.to}
        today={defaultTo}
        minYear={Number(range.from.slice(0, 4))}
        maxYear={Number(maxMonth.slice(0, 4))}
        onValueChange={(month) => onChange({ ...range, to: month < range.from ? range.from : month > maxMonth ? maxMonth : month })}
        className="h-10 w-full"
      />
    </div>
  )
}
